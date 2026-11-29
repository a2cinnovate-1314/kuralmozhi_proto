import {
  calculateGst,
  calculateProfitAndLoss,
  computeDashboardMetrics,
  computeInvoiceTotals,
  computeLineItem,
  evaluateSafeArithmetic,
  formatINR,
  getDateOffsetISO,
  round2,
} from '../engine/calculations';
import {
  adjustStockTransaction,
  confirmSaleTransaction,
  createQuotationTransaction,
  recordExpenseTransaction,
  recordPartyPaymentTransaction,
} from '../engine/transactionService';
import type { UIAction } from './uiActionEngine';
import {
  COMMAND_DATASET,
  matchCommandDataset,
  selectResponseTemplate,
} from './commandDataset';
import type {
  BusinessSnapshot,
  CalculatorHistoryItem,
  ConversationContext,
  Customer,
  DraftBillState,
  LanguageCode,
  NavSectionId,
  PaymentMethod,
  ProductOrService,
  Supplier,
} from '../types/business';

export interface VoiceActionOutput {
  replyText: string;
  spokenText: string;
  nextContext: ConversationContext;
  nextSnapshot?: BusinessSnapshot;
  navigateTo?: NavSectionId;
  uiActions?: UIAction[];
  switchLanguageTo?: LanguageCode;
  adjustSpeechRate?: number;
  replayLast?: boolean;
  stopSpeakingNow?: boolean;
  pauseMicStandby?: boolean;
  resumeMicNow?: boolean;
  triggerPrintInvoice?: boolean;
  calculatorItem?: CalculatorHistoryItem;
  dataCard?: {
    title: string;
    metrics?: Array<{ label: string; value: string }>;
  };
  status: 'ok' | 'clarify' | 'confirm' | 'error';
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, oru: 1, onnu: 1, ondru: 1, 'ஒன்று': 1, 'ஒரு': 1,
  two: 2, rendu: 2, irandu: 2, 'இரண்டு': 2, 'ரெண்டு': 2,
  three: 3, moonu: 3, moondru: 3, 'மூன்று': 3, 'மூணு': 3,
  four: 4, naalu: 4, naangu: 4, 'நான்கு': 4, 'நாலு': 4,
  five: 5, anju: 5, ainthu: 5, 'ஐந்து': 5, 'அஞ்சு': 5,
  six: 6, aaru: 6, 'ஆறு': 6,
  seven: 7, ezhu: 7, 'ஏழு': 7,
  eight: 8, ettu: 8, 'எட்டு': 8,
  nine: 9, onbadhu: 9, 'ஒன்பது': 9,
  ten: 10, pathu: 10, 'பத்து': 10,
  half: 0.5, arai: 0.5, 'அரை': 0.5,
  quarter: 0.25, kaal: 0.25, 'கால்': 0.25,
};

const TANGLISH_PHONETIC_FIXES: Array<[RegExp, string]> = [
  [/\b(in a queue|in the queue|any queue|in ecu|innick|inikku|iniku|innaki|innaiku|innaikku)\b/gi, 'inniku'],
  [/\b(net to|netu|nedu|naitu|nattu)\b/gi, 'nethu'],
  [/\b(everlow|evallow|how low|eblo|evvalavu|evalo|avlo|evlavu|yellow)\b/gi, 'evlo'],
  [/\b(adigama|adiga ma|adi gama|aadhigama|athigama|adhikam|athikam)\b/gi, 'adhigama'],
  [/\b(pan new|panu|pano|panna|panunga|pannunga|pannungo)\b/gi, 'pannu'],
  [/\b(solo|so low|cellu|sollunga|sollungo)\b/gi, 'sollu'],
  [/\b(card to|cat to|katu|kaatu|kaattunga)\b/gi, 'kaattu'],
  [/\b(kita|keeta|guitar|kitna)\b/gi, 'kitta'],
  [/\b(rise|arishi|arici)\b/gi, 'rice'],
  [/\b(shugar|sakkarai|sarkkarai)\b/gi, 'sugar'],
  [/\b(rubai|roobai|roopa|rupa)\b/gi, 'rupees'],
  [/\b(kill|killo|kilos|kgs)\b/gi, 'kilo'],
  [/\b(liters|litres|ltr|ltrs)\b/gi, 'litre'],
  [/\b(in num|enum|in um)\b/gi, 'innum'],
  [/\b(conform|confirmed)\b/gi, 'confirm'],
  [/\b(persent|satavitham)\b/gi, 'percent'],
  [/\b(coral modi|coral mozhi|keralam|kural mori|koral|kural modi)\b/gi, 'kuralmozhi'],
  [/\b(aachu|iruku|irukku|irukka)\b/gi, 'irukku'],
  [/\b(podu|podunga|poda)\b/gi, 'create pannu'],
  [/\b(eludhu|ezhudhu|note pannu)\b/gi, 'add pannu'],
];

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function normalizeSpokenText(raw: string): string {
  let s = raw.trim().toLowerCase();
  for (const [pattern, replacement] of TANGLISH_PHONETIC_FIXES) {
    s = s.replace(pattern, replacement);
  }
  // Replace Tamil/Tanglish number words when isolated
  for (const [word, val] of Object.entries(NUMBER_WORDS)) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(`(^|\\s)${escaped}(?=\\s|$)`, 'gi'), `$1${val}`);
  }
  s = s
    .replace(/கிலோ/g, 'kilo')
    .replace(/லிட்டர்/g, 'litre')
    .replace(/ரூபாய்/g, 'rupees')
    .replace(/சதவீதம்/g, 'percent')
    .replace(/பில்/g, 'bill')
    .replace(/சேல்ஸ்|விற்பனை/g, 'sales')
    .replace(/ஸ்டாக்|இருப்பு/g, 'stock')
    .replace(/செலவு/g, 'expense')
    .replace(/லாபம்/g, 'profit')
    .replace(/வரவு/g, 'income')
    .replace(/பேலன்ஸ்|பாக்கி/g, 'pending')
    .replace(/இன்னைக்கு|இன்று/g, 'inniku')
    .replace(/நேற்று|நேத்து/g, 'nethu')
    .replace(/எவ்வளவு/g, 'evlo')
    .replace(/அதிகமா|அதிகம்/g, 'adhigama')
    .replace(/பில்\s*போடு(?:ங்க)?/g, 'bill create pannu')
    .replace(/சேர்/g, 'add pannu')
    .replace(/போடு(?:ங்க)?/g, 'create pannu')
    .replace(/சொல்லு|சொல்லுங்க/g, 'sollu')
    .replace(/காட்டு|காட்டுங்க/g, 'kaattu');
  return s.replace(/\s+/g, ' ').trim();
}

const DOMAIN_KEYWORDS = [
  'inniku', 'nethu', 'sales', 'evlo', 'adhigama', 'percent', 'bill', 'confirm',
  'rice', 'sugar', 'oil', 'soap', 'tea', 'stock', 'expense', 'profit', 'gst',
  'income', 'pending', 'payment', 'quotation', 'kuralmozhi', 'pannu', 'add', 'kilo',
];

export function pickBestTranscriptAlternative(
  alternatives: string[],
  snapshot: BusinessSnapshot,
): string {
  if (alternatives.length <= 1) return alternatives[0] ?? '';
  let best = alternatives[0];
  let bestScore = -1;

  for (const alt of alternatives) {
    const rawLower = alt.toLowerCase();
    const norm = normalizeSpokenText(alt);
    let score = 0;
    for (const kw of DOMAIN_KEYWORDS) {
      if (norm.includes(kw)) score += 3;
      if (rawLower.includes(kw)) score += 1;
    }
    for (const item of snapshot.catalog) {
      if (norm.includes(item.name.toLowerCase()) || item.aliases.some((a) => norm.includes(a.toLowerCase()))) {
        score += 5;
      }
    }
    for (const c of snapshot.customers) {
      if (norm.includes(c.name.toLowerCase().split(' ')[0])) score += 4;
    }
    if (score > bestScore) {
      bestScore = score;
      best = alt;
    }
  }
  return best;
}

function tMsg(
  lang: LanguageCode,
  honorific: string,
  msgs: { ta: string; tanglish: string; en: string },
): string {
  const raw = msgs[lang] || msgs.tanglish;
  return raw.replace(/\{h\}/g, honorific || 'anna');
}

function isAffirmative(text: string): boolean {
  return /^(yes|yeah|yep|ok|okay|confirm|confirm pannu|proceed|sure|aama|aamam|seri|sari|pannu|pannunga|do it|ஆமா|சரி|உறுதி)\b/i.test(
    text.trim(),
  );
}

function isCancellation(text: string): boolean {
  if (/\bstop\s+(?:speaking|talking)\b/i.test(text)) return false;
  return /\b(cancel|stop|abort|no|nope|vendaam|venam|vendam|clear context|reset context|வேண்டாம்|நிறுத்து)\b/i.test(
    text,
  );
}

function extractAmounts(text: string): number[] {
  const matches = text.match(/\d+(?:\.\d+)?/g) ?? [];
  return matches.map((m) => Number(m)).filter((n) => Number.isFinite(n));
}

function findCustomerInText(text: string, customers: Customer[]): Customer | undefined {
  const lower = text.toLowerCase();
  const words = lower.split(/\s+/).filter((w) => w.length >= 3);
  for (const c of customers) {
    const first = c.name.toLowerCase().split(' ')[0];
    if (lower.includes(c.name.toLowerCase()) || (first.length >= 3 && lower.includes(first))) {
      return c;
    }
    if (first.length >= 4 && words.some((w) => levenshtein(w, first) <= 1)) {
      return c;
    }
  }
  return undefined;
}

function findSupplierInText(text: string, suppliers: Supplier[]): Supplier | undefined {
  const lower = text.toLowerCase();
  const words = lower.split(/\s+/).filter((w) => w.length >= 3);
  for (const s of suppliers) {
    const first = s.name.toLowerCase().split(' ')[0];
    if (lower.includes(s.name.toLowerCase()) || (first.length >= 3 && lower.includes(first))) {
      return s;
    }
    if (first.length >= 4 && words.some((w) => levenshtein(w, first) <= 1)) {
      return s;
    }
  }
  return undefined;
}

function matchCatalogItems(text: string, catalog: ProductOrService[]): ProductOrService[] {
  const lower = text.toLowerCase();
  const words = lower.split(/\s+/).filter((w) => w.length >= 3);
  const matches: Array<{ item: ProductOrService; score: number }> = [];

  for (const item of catalog) {
    if (!item.active) continue;
    let best = 0;
    const candidates = [item.name.toLowerCase(), ...item.aliases.map((a) => a.toLowerCase())];
    for (const alias of candidates) {
      if (!alias) continue;
      if (lower.includes(alias)) {
        best = Math.max(best, alias.length + 10);
      } else {
        const tokens = alias.split(/\s+/).filter((t) => t.length >= 3);
        const hits = tokens.filter((t) => lower.includes(t)).length;
        if (hits > 0) best = Math.max(best, hits * 3);
        else if (alias.length >= 4 && words.some((w) => levenshtein(w, alias) <= 1)) {
          best = Math.max(best, 4);
        }
      }
    }
    if (best > 0) matches.push({ item, score: best });
  }

  return matches.sort((a, b) => b.score - a.score).map((m) => m.item);
}

function parseMultipleBillSegments(
  text: string,
  catalog: ProductOrService[],
): Array<{ item: ProductOrService; quantity: number; customPrice?: number }> {
  const segments = text.split(/\b(?:and|matrum|plus|,)\b/i);
  const results: Array<{ item: ProductOrService; quantity: number; customPrice?: number }> = [];

  for (const seg of segments) {
    const matched = matchCatalogItems(seg, catalog);
    if (matched.length === 0) continue;
    const item = matched[0];
    const nums = extractAmounts(seg);
    let qty = 1;
    let customPrice: number | undefined;

    if (seg.includes('rupees') || seg.includes('rs')) {
      const priceMatch = seg.match(/(\d+(?:\.\d+)?)\s*(?:rupees|rs)/i);
      if (priceMatch && item.kind === 'service') {
        customPrice = Number(priceMatch[1]);
      } else if (nums.length > 0) {
        qty = nums[0];
      }
    } else if (nums.length > 0) {
      qty = nums[0];
    }
    if (qty <= 0) qty = 1;
    results.push({ item, quantity: qty, customPrice });
  }
  return results;
}

function detectPaymentMethod(text: string): PaymentMethod | undefined {
  if (/\bupi|gpay|phonepe|paytm\b/i.test(text)) return 'upi';
  if (/\bcard|swipe|debit|credit card\b/i.test(text)) return 'card';
  if (/\bbank|neft|imps|transfer\b/i.test(text)) return 'bank';
  if (/\bcredit|khata|udhar|kadan\b/i.test(text)) return 'credit';
  if (/\bcash|panam\b/i.test(text)) return 'cash';
  return undefined;
}

function buildDraftBillSummary(draft: DraftBillState, snapshot: BusinessSnapshot) {
  const map = new Map(snapshot.catalog.map((c) => [c.id, c]));
  const lineItems = draft.items
    .map((di, idx) => {
      const cat = map.get(di.itemId);
      if (!cat) return null;
      return computeLineItem({
        id: `draft_${idx}`,
        item: cat,
        quantity: di.quantity,
        unitPrice: di.unitPrice,
        gstEnabled: snapshot.profile.gstRegistered,
        isInterstate: false,
      });
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const totals = computeInvoiceTotals(lineItems, draft.discountPercent);
  return { lineItems, totals };
}

export function getTimeOfDayGreeting(now: Date = new Date()): 'morning' | 'afternoon' | 'evening' {
  const hr = now.getHours();
  if (hr < 12) return 'morning';
  if (hr < 17) return 'afternoon';
  return 'evening';
}

function buildBusinessBriefingText(params: {
  snapshot: BusinessSnapshot;
  lang: LanguageCode;
  honorific: string;
}): {
  text: string;
  metrics: Array<{ label: string; value: string }>;
  candidateItems: Array<{ entity: 'item' | 'customer'; id: string; label: string }>;
} {
  const { snapshot, lang, honorific } = params;
  const dash = computeDashboardMetrics({
    sales: snapshot.sales,
    purchases: snapshot.purchases,
    incomes: snapshot.incomes,
    expenses: snapshot.expenses,
    customers: snapshot.customers,
    suppliers: snapshot.suppliers,
    catalog: snapshot.catalog,
  });
  const pnl = calculateProfitAndLoss({
    sales: snapshot.sales,
    incomes: snapshot.incomes,
    expenses: snapshot.expenses,
    catalog: snapshot.catalog,
  });
  const activeReminders = snapshot.reminders.filter((r) => r.status === 'active');
  const lowNames = dash.lowStockItems.slice(0, 3).map((i) => `${i.name} (${i.stock} ${i.unit})`);

  const candidateItems: Array<{ entity: 'item' | 'customer'; id: string; label: string }> = [
    ...dash.lowStockItems.slice(0, 3).map((i) => ({ entity: 'item' as const, id: i.id, label: i.name })),
    ...snapshot.customers
      .filter((c) => c.outstanding > 0)
      .slice(0, 2)
      .map((c) => ({ entity: 'customer' as const, id: c.id, label: c.name })),
  ];

  const stockNote =
    dash.lowStockItems.length > 0
      ? `${dash.lowStockItems.length} item(s) are low in stock (${lowNames.join(', ')}).`
      : 'All stock levels look healthy.';
  const remNote =
    activeReminders.length > 0
      ? `You also have ${activeReminders.length} active reminder(s), led by "${activeReminders[0].title}".`
      : '';

  const text = tMsg(lang, honorific, {
    ta: `இன்றைய சுருக்கம் {h}: மொத்த விற்பனை ${formatINR(dash.todaySales)} (${dash.todayBillCount} பில்கள்). வருவாய் ${formatINR(pnl.totalRevenue)}, மொத்த லாபம் ${formatINR(pnl.grossProfit)}, நிகர லாபம் ${formatINR(pnl.netProfit)}. இன்றைய செலவு ${formatINR(dash.todayExpenses)}. வாடிக்கையாளர் பாக்கி ${formatINR(dash.pendingReceivables)}. ${stockNote}`,
    tanglish: `Inniku briefing {h}: Total sales ${formatINR(dash.todaySales)} (${dash.todayBillCount} bills). Revenue ${formatINR(pnl.totalRevenue)}, Gross Profit ${formatINR(pnl.grossProfit)}, Net Profit ${formatINR(pnl.netProfit)}. Today expenses ${formatINR(dash.todayExpenses)}, customer pending ${formatINR(dash.pendingReceivables)}. ${stockNote} ${remNote}`.trim(),
    en: `Here is your overview, {h}: Today's sales total ${formatINR(dash.todaySales)} across ${dash.todayBillCount} invoices, with ${formatINR(dash.todayExpenses)} in expenses. Revenue stands at ${formatINR(pnl.totalRevenue)}, gross profit is ${formatINR(pnl.grossProfit)}, and net profit is ${formatINR(pnl.netProfit)}. Pending customer receivables total ${formatINR(dash.pendingReceivables)}. ${stockNote} ${remNote}`.trim(),
  });

  return {
    text,
    metrics: [
      { label: 'Today Sales', value: `${formatINR(dash.todaySales)} (${dash.todayBillCount} bills)` },
      { label: 'Gross Profit', value: formatINR(pnl.grossProfit) },
      { label: 'Net Profit', value: formatINR(pnl.netProfit) },
      { label: 'Low Stock', value: `${dash.lowStockItems.length} items` },
    ],
    candidateItems,
  };
}

export function processVoiceCommand(params: {
  rawInput: string;
  snapshot: BusinessSnapshot;
  context: ConversationContext;
}): VoiceActionOutput {
  const { rawInput, snapshot, context } = params;
  const lang = snapshot.profile.preferredLanguage;
  const h = snapshot.profile.honorific || 'Sir';
  const counter = (context.responseCounter ?? 0) + 1;
  // Strip optional leading wake phrase ("KuralMozhi, bill create pannu" -> "bill create pannu")
  const strippedWake = rawInput
    .replace(/^\s*(?:hey|hi|ok)?\s*(?:kural\s*mozhi|குரல்மொழி)[,:\s-]*/i, '')
    .trim();
  const effectiveInput = strippedWake.length >= 2 ? strippedWake : rawInput;
  const normalized = normalizeSpokenText(effectiveInput);
  const datasetHit = COMMAND_DATASET.length > 0 ? matchCommandDataset(normalized) : null;

  if (!normalized) {
    const msg = tMsg(lang, h, {
      ta: 'மன்னிக்கவும், நீங்கள் சொன்னது தெளிவாகக் கேட்கவில்லை. மீண்டும் சொல்லுங்கள்.',
      tanglish: 'Sorry {h}, konjam clear-ah sollunga.',
      en: `Sorry, ${h}, I did not catch that. Could you please repeat?`,
    });
    return { replyText: msg, spokenText: msg, nextContext: context, status: 'clarify' };
  }

  // Decline proactive offer smoothly (without falsely wiping active invoice draft)
  if (!context.pendingOperation && context.previousQuestion && /^(no|nope|not now|later|illai|vendaam|vendam)$/i.test(normalized)) {
    const msg = tMsg(lang, h, {
      ta: 'சரி {h}, தேவைப்படும்போது சொல்லுங்கள்.',
      tanglish: 'Seringa {h}, epovum help venumna sollunga.',
      en: `Very well, ${h}. Let me know whenever you need anything.`,
    });
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: {
        ...context,
        previousIntent: datasetHit?.intentId ?? context.currentIntent,
        currentIntent: 'ACKNOWLEDGEMENT',
        previousQuestion: undefined,
        responseCounter: counter,
        lastAssistantSpeech: msg,
      },
      status: 'ok',
    };
  }

  // 1. Cancellation / Clear Context
  if (isCancellation(normalized)) {
    const hadPending = Boolean(context.pendingOperation || context.slotFilling || context.draftBill);
    const nextCtx: ConversationContext = {
      activeSection: context.activeSection,
      currentDateRange: 'today',
      previousIntent: context.currentIntent,
      currentIntent: 'CONVERSATION_CONTROL',
      responseCounter: counter,
    };
    const msg = hadPending
      ? tMsg(lang, h, {
          ta: 'சரி, இந்த செயல்பாடு ரத்து செய்யப்பட்டது. எந்த மாற்றமும் செய்யப்படவில்லை.',
          tanglish: 'Seri {h}, indha operation cancel panniten. Endha change-um pannala.',
          en: `Understood, ${h}. Operation cancelled and no database changes were made.`,
        })
      : tMsg(lang, h, {
          ta: 'சரி {h}, எந்த மாற்றமும் செய்யவில்லை.',
          tanglish: 'Seri {h}, clear panniten.',
          en: `No problem, ${h}. Ready for your next instruction.`,
        });
    return {
      replyText: msg,
      spokenText: msg,
      uiActions: [{ type: 'CANCEL_OPERATION' }, { type: 'CLOSE_MODAL' }],
      nextContext: { ...nextCtx, lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  // 2. Pending Confirmation Execution (Safeguard: generic "yes" only authorizes immediately disclosed confirmation)
  if (context.pendingOperation) {
    if (isAffirmative(normalized)) {
      const op = context.pendingOperation;
      const isGenericYesOnly = /^(yes|yeah|yep|ok|okay|sure|alright|go ahead|aama|seri|ஆமா|சரி)$/i.test(
        normalized,
      );
      if (
        isGenericYesOnly &&
        context.lastAssistantSpeech &&
        op.promptSpeech &&
        context.lastAssistantSpeech !== op.promptSpeech
      ) {
        const clarifyPrompt = `Before I proceed, ${h}, please confirm explicitly: ${op.summary}. Say "Confirm" to execute or "Cancel" to discard.`;
        return {
          replyText: clarifyPrompt,
          spokenText: clarifyPrompt,
          nextContext: { ...context, lastAssistantSpeech: clarifyPrompt },
          status: 'confirm',
        };
      }
      try {
        if (op.type === 'confirm_bill') {
          const draft = op.payload.draft as DraftBillState;
          const res = confirmSaleTransaction(snapshot, {
            items: draft.items.map((i) => ({
              itemId: i.itemId,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
            })),
            customerId: draft.customerId,
            customerName: draft.customerName,
            extraDiscountPercent: draft.discountPercent,
            paymentMethod: draft.paymentMethod,
            channel: 'voice',
          });
          const msg = tMsg(lang, h, {
            ta: `பில் ${res.invoice.invoiceNumber} வெற்றிகரமாக பதிவு செய்யப்பட்டது. மொத்தம் ${formatINR(res.invoice.grandTotal)}.`,
            tanglish: `Bill ${res.invoice.invoiceNumber} successfully confirm panniten {h}! Total ${formatINR(res.invoice.grandTotal)} (${draft.paymentMethod.toUpperCase()}). Stock matrum accounts update aayiduchu.`,
            en: `Invoice ${res.invoice.invoiceNumber} confirmed for ${formatINR(res.invoice.grandTotal)} via ${draft.paymentMethod.toUpperCase()}. Inventory and accounts are updated.`,
          });
          return {
            replyText: msg,
            spokenText: msg,
            nextSnapshot: res.next,
            nextContext: {
              ...context,
              pendingOperation: undefined,
              draftBill: undefined,
              lastTopic: 'sales',
              lastAssistantSpeech: msg,
            },
            dataCard: {
              title: `Invoice ${res.invoice.invoiceNumber}`,
              metrics: [
                { label: 'Total', value: formatINR(res.invoice.grandTotal) },
                { label: 'Payment', value: res.invoice.paymentMethod.toUpperCase() },
                { label: 'Status', value: res.invoice.status.toUpperCase() },
              ],
            },
            status: 'ok',
          };
        }

        if (op.type === 'record_expense') {
          const { category, description, amount, method } = op.payload as {
            category: string;
            description: string;
            amount: number;
            method: Exclude<PaymentMethod, 'credit'>;
          };
          const res = recordExpenseTransaction(snapshot, {
            category,
            description,
            amount,
            paymentMethod: method || 'cash',
            channel: 'voice',
          });
          const msg = tMsg(lang, h, {
            ta: `பதிவு பண்ணிட்டேன்! ${formatINR(amount)} ${category} செலவு சேர்க்கப்பட்டது. வேற ஏதாவது உதவி வேணுமா?`,
            tanglish: `Pathivu pannitten! ${formatINR(amount)} ${category} expense record panniten {h}. Vera edhavadhu udhavi venuma?`,
            en: `Recorded ${category} expense of ${formatINR(amount)}. Anything else I can help with?`,
          });
          return {
            replyText: msg,
            spokenText: msg,
            nextSnapshot: res.next,
            nextContext: {
              ...context,
              pendingOperation: undefined,
              slotFilling: undefined,
              lastTopic: 'expenses',
              lastAssistantSpeech: msg,
            },
            dataCard: {
              title: 'Expense Recorded',
              metrics: [
                { label: 'Category', value: category },
                { label: 'Amount', value: formatINR(amount) },
              ],
            },
            status: 'ok',
          };
        }

        if (op.type === 'customer_payment') {
          const { customerId, customerName, amount, method } = op.payload as {
            customerId: string;
            customerName: string;
            amount: number;
            method: Exclude<PaymentMethod, 'credit'>;
          };
          const next = recordPartyPaymentTransaction(snapshot, {
            partyType: 'customer',
            partyId: customerId,
            amount,
            method: method || 'cash',
            channel: 'voice',
          });
          const updatedCust = next.customers.find((c) => c.id === customerId);
          const msg = tMsg(lang, h, {
            ta: `${customerName} இடமிருந்து ${formatINR(amount)} வரவு வைக்கப்பட்டது. மீதமுள்ள பாக்கி ${formatINR(updatedCust?.outstanding ?? 0)}.`,
            tanglish: `${customerName} kitta ${formatINR(amount)} payment receive panniten {h}. Meedhi balance ${formatINR(updatedCust?.outstanding ?? 0)}.`,
            en: `Recorded ${formatINR(amount)} payment from ${customerName}. Remaining balance: ${formatINR(updatedCust?.outstanding ?? 0)}.`,
          });
          return {
            replyText: msg,
            spokenText: msg,
            nextSnapshot: next,
            nextContext: {
              ...context,
              pendingOperation: undefined,
              selectedCustomerId: customerId,
              lastAssistantSpeech: msg,
            },
            status: 'ok',
          };
        }

        if (op.type === 'supplier_payment') {
          const { supplierId, supplierName, amount, method } = op.payload as {
            supplierId: string;
            supplierName: string;
            amount: number;
            method: Exclude<PaymentMethod, 'credit'>;
          };
          const next = recordPartyPaymentTransaction(snapshot, {
            partyType: 'supplier',
            partyId: supplierId,
            amount,
            method: method || 'bank',
            channel: 'voice',
          });
          const updatedSup = next.suppliers.find((s) => s.id === supplierId);
          const msg = tMsg(lang, h, {
            ta: `${supplierName}-க்கு ${formatINR(amount)} செலுத்தப்பட்டது. மீதமுள்ள பாக்கி ${formatINR(updatedSup?.outstanding ?? 0)}.`,
            tanglish: `${supplierName}-ku ${formatINR(amount)} supplier payment record panniten {h}. Meedhi payable ${formatINR(updatedSup?.outstanding ?? 0)}.`,
            en: `Recorded ${formatINR(amount)} payment to ${supplierName}. Remaining payable: ${formatINR(updatedSup?.outstanding ?? 0)}.`,
          });
          return {
            replyText: msg,
            spokenText: msg,
            nextSnapshot: next,
            nextContext: {
              ...context,
              pendingOperation: undefined,
              selectedSupplierId: supplierId,
              lastAssistantSpeech: msg,
            },
            status: 'ok',
          };
        }

        if (op.type === 'adjust_stock') {
          const { itemId, itemName, unit, quantity, type, reason } = op.payload as {
            itemId: string;
            itemName: string;
            unit: string;
            quantity: number;
            type: 'stock_in' | 'damaged';
            reason: string;
          };
          const next = adjustStockTransaction(snapshot, {
            itemId,
            type,
            quantity,
            reason,
            channel: 'voice',
          });
          const updated = next.catalog.find((c) => c.id === itemId);
          const msg = tMsg(lang, h, {
            ta: `${itemName} இருப்பு ${updated?.stock ?? 0} ${unit} ஆக புதுப்பிக்கப்பட்டது.`,
            tanglish: `${itemName} stock update panniten {h}. Ippo current stock ${updated?.stock ?? 0} ${unit}.`,
            en: `Updated ${itemName} stock. Current stock is ${updated?.stock ?? 0} ${unit}.`,
          });
          return {
            replyText: msg,
            spokenText: msg,
            nextSnapshot: next,
            nextContext: {
              ...context,
              pendingOperation: undefined,
              slotFilling: undefined,
              selectedItemId: itemId,
              lastAssistantSpeech: msg,
            },
            status: 'ok',
          };
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Transaction failed.';
        return {
          replyText: errMsg,
          spokenText: errMsg,
          nextContext: { ...context, pendingOperation: undefined },
          status: 'error',
        };
      }
    } else if (detectPaymentMethod(normalized) && context.pendingOperation.type === 'confirm_bill') {
      // Allow switching payment method right at confirmation step
      const method = detectPaymentMethod(normalized)!;
      const draft = { ...(context.pendingOperation.payload.draft as DraftBillState), paymentMethod: method };
      const { totals } = buildDraftBillSummary(draft, snapshot);
      const ask = tMsg(lang, h, {
        ta: `${method.toUpperCase()} மூலம் ${formatINR(totals.grandTotal)} பில் உறுதி செய்யலாமா?`,
        tanglish: `${method.toUpperCase()} payment-la ${formatINR(totals.grandTotal)} bill confirm pannalama {h}?`,
        en: `Confirm bill for ${formatINR(totals.grandTotal)} via ${method.toUpperCase()}?`,
      });
      return {
        replyText: ask,
        spokenText: ask,
        nextContext: {
          ...context,
          draftBill: draft,
          pendingOperation: {
            ...context.pendingOperation,
            promptSpeech: ask,
            payload: { draft },
          },
        },
        status: 'confirm',
      };
    } else if (/^(?:are you there|are you listening|can you hear me|are you ready|how are you|who are you)$/i.test(normalized.replace(/[?!.]/g, '').trim())) {
      const statusReply = selectResponseTemplate('ASSISTANT_STATUS', lang, counter, { h });
      const msg = `${statusReply} (${context.pendingOperation.summary} is still waiting for confirmation — say "Confirm" or "Cancel".)`;
      return {
        replyText: msg,
        spokenText: statusReply,
        nextContext: { ...context, lastAssistantSpeech: msg, responseCounter: counter },
        status: 'confirm',
      };
    } else {
      const msg = tMsg(lang, h, {
        ta: 'தயவுசெய்து "ஆம்" (Yes) அல்லது "ரத்து செய்" (Cancel) என்று சொல்லுங்கள்.',
        tanglish: 'Confirm panna "Confirm" sollunga {h}, illana "Cancel" sollunga.',
        en: `Please say "Confirm" to proceed with ${context.pendingOperation.summary}, or say "Cancel" to abort.`,
      });
      return {
        replyText: msg,
        spokenText: msg,
        nextContext: { ...context, lastAssistantSpeech: msg },
        status: 'confirm',
      };
    }
  }

  // 3. Slot Filling Continuation (e.g., Expense add pannu -> "Transport 300 rupees")
  if (context.slotFilling) {
    if (context.slotFilling.intent === 'add_expense') {
      const nums = extractAmounts(normalized);
      const amount = nums[0] ?? (context.slotFilling.collected.amount as number | undefined);
      const knownCats = ['Rent', 'Salary', 'Electricity', 'Transport', 'Fuel', 'Maintenance', 'Office', 'Packaging'];
      const foundCat =
        knownCats.find((c) => normalized.includes(c.toLowerCase())) ??
        (context.slotFilling.collected.category as string | undefined) ??
        (normalized.replace(/\d+/g, '').replace(/rupees|rs|add|pannu|expense/gi, '').trim() || undefined);

      if (!foundCat || !amount) {
        const missingMsg = tMsg(lang, h, {
          ta: 'எந்த செலவு மற்றும் எவ்வளவு தொகை என்பதைச் சொல்லுங்கள்.',
          tanglish: !foundCat
            ? 'Enna expense category {h}? (Transport, Rent, Electricity...)'
            : 'Amount evlo {h}?',
          en: !foundCat ? 'Which expense category is this?' : 'What is the expense amount?',
        });
        return {
          replyText: missingMsg,
          spokenText: missingMsg,
          nextContext: {
            ...context,
            slotFilling: {
              intent: 'add_expense',
              missingSlots: [!foundCat ? 'category' : '', !amount ? 'amount' : ''].filter(Boolean),
              collected: { category: foundCat, amount },
            },
          },
          status: 'clarify',
        };
      }

      const category = foundCat.charAt(0).toUpperCase() + foundCat.slice(1);
      const method = (detectPaymentMethod(normalized) ?? 'cash') as Exclude<PaymentMethod, 'credit'>;
      const ask = tMsg(lang, h, {
        ta: `${category} செலவு ${formatINR(amount)} சேர்க்கலாமா?`,
        tanglish: `${category} expense ${formatINR(amount)} add pannalama {h}?`,
        en: `Should I record a ${category} expense of ${formatINR(amount)}?`,
      });
      return {
        replyText: ask,
        spokenText: ask,
        nextContext: {
          ...context,
          slotFilling: undefined,
          pendingOperation: {
            id: `op_${Date.now()}`,
            type: 'record_expense',
            summary: `${category} expense ${formatINR(amount)} (${method.toUpperCase()})`,
            promptSpeech: ask,
            payload: { category, description: `${category} expense (Voice)`, amount, method },
          },
        },
        status: 'confirm',
      };
    }

    if (context.slotFilling.intent === 'damaged_stock') {
      const matched = matchCatalogItems(normalized, snapshot.catalog);
      const item =
        matched[0] ??
        (context.slotFilling.collected.itemId
          ? snapshot.catalog.find((c) => c.id === context.slotFilling?.collected.itemId)
          : undefined);
      const qty = extractAmounts(normalized)[0] ?? (context.slotFilling.collected.quantity as number | undefined);

      if (!item || !qty) {
        const askSlot = !item
          ? 'Which damaged product and quantity should I record?'
          : `How many ${item.unit} of ${item.name} were damaged?`;
        return {
          replyText: askSlot,
          spokenText: askSlot,
          nextContext: {
            ...context,
            slotFilling: {
              intent: 'damaged_stock',
              missingSlots: [!item ? 'item' : '', !qty ? 'quantity' : ''].filter(Boolean),
              collected: { itemId: item?.id, quantity: qty },
            },
          },
          status: 'clarify',
        };
      }

      const ask = `Record ${qty} ${item.unit} of ${item.name} as damaged stock?`;
      return {
        replyText: ask,
        spokenText: ask,
        nextContext: {
          ...context,
          slotFilling: undefined,
          pendingOperation: {
            id: `op_${Date.now()}`,
            type: 'adjust_stock',
            summary: `Damaged stock: ${item.name} (-${qty} ${item.unit})`,
            promptSpeech: ask,
            payload: {
              itemId: item.id,
              itemName: item.name,
              unit: item.unit,
              quantity: qty,
              type: 'damaged',
              reason: 'Damaged stock reported via voice',
            },
          },
        },
        status: 'confirm',
      };
    }
  }

  // 4. Language Switching & Speech Controls
  if (/\b(tamil-la|tamil la|speak in tamil|switch to tamil|தமிழில் பேசு)\b/i.test(normalized)) {
    const msg = 'சரி அண்ணா! இனி நான் தமிழில் பேசுகிறேன். இன்று என்ன உதவி வேண்டும்?';
    return {
      replyText: msg,
      spokenText: msg,
      switchLanguageTo: 'ta',
      nextContext: { ...context, lastAssistantSpeech: msg },
      status: 'ok',
    };
  }
  if (/\b(english-la|english la|speak in english|switch to english)\b/i.test(normalized)) {
    const msg = 'Sure! Switching to English. How can I help your business today?';
    return {
      replyText: msg,
      spokenText: msg,
      switchLanguageTo: 'en',
      nextContext: { ...context, lastAssistantSpeech: msg },
      status: 'ok',
    };
  }
  if (/\b(tanglish-la|tanglish la|speak in tanglish|switch to tanglish)\b/i.test(normalized)) {
    const msg = `Seri ${h}! Ippo Tanglish-la pesuren. Enna help venum?`;
    return {
      replyText: msg,
      spokenText: msg,
      switchLanguageTo: 'tanglish',
      nextContext: { ...context, lastAssistantSpeech: msg },
      status: 'ok',
    };
  }
  if (/\b(repeat pannu|repeat|say again|repeat your last response|pardon me|thirumba sollu)\b/i.test(normalized)) {
    const prev = context.lastAssistantSpeech || `Nothing to repeat yet, ${h}.`;
    return {
      replyText: prev,
      spokenText: prev,
      replayLast: true,
      nextContext: { ...context, responseCounter: counter },
      status: 'ok',
    };
  }
  if (/\b(slow-ah|slowly|slow down|speak slowly|konjam slow)\b/i.test(normalized)) {
    const msg = selectResponseTemplate('CONVERSATION_CONTROL', lang, 2, { h });
    return {
      replyText: msg,
      spokenText: msg,
      adjustSpeechRate: 0.85,
      nextContext: { ...context, responseCounter: counter, lastAssistantSpeech: msg },
      status: 'ok',
    };
  }
  if (/\b(stop speaking|stop talking|mute audio)\b/i.test(normalized)) {
    const msg = selectResponseTemplate('CONVERSATION_CONTROL', lang, 1, { h });
    return {
      replyText: msg,
      spokenText: msg,
      stopSpeakingNow: true,
      nextContext: { ...context, responseCounter: counter, lastAssistantSpeech: msg },
      status: 'ok',
    };
  }
  if (/\b(wait a minute|give me a moment|hold on|pause listening)\b/i.test(normalized)) {
    const msg = selectResponseTemplate('CONVERSATION_CONTROL', lang, 0, { h });
    return {
      replyText: msg,
      spokenText: msg,
      pauseMicStandby: true,
      nextContext: {
        ...context,
        conversationPaused: true,
        responseCounter: counter,
        lastAssistantSpeech: msg,
      },
      status: 'ok',
    };
  }
  if (/^(?:listen to me|continue|resume listening)$/i.test(normalized)) {
    const msg = `Listening closely, ${h}. Go ahead.`;
    return {
      replyText: msg,
      spokenText: msg,
      resumeMicNow: true,
      nextContext: {
        ...context,
        conversationPaused: false,
        responseCounter: counter,
        lastAssistantSpeech: msg,
      },
      status: 'ok',
    };
  }
  if (/\b(close this window|close window|close modal|close this form|window close)\b/i.test(normalized)) {
    const msg = selectResponseTemplate('NAV_BACK_AND_CLOSE', lang, 1, { h });
    return {
      replyText: msg,
      spokenText: msg,
      uiActions: [{ type: 'CLOSE_MODAL' }],
      nextContext: { ...context, responseCounter: counter, lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  // 5. JARVIS Conversational Intents (Greetings, Status, Identity, Appreciation, Farewell, Short Affirmation)
  const dash = computeDashboardMetrics({
    sales: snapshot.sales,
    purchases: snapshot.purchases,
    incomes: snapshot.incomes,
    expenses: snapshot.expenses,
    customers: snapshot.customers,
    suppliers: snapshot.suppliers,
    catalog: snapshot.catalog,
  });

  if (/\b(goodbye|bye|see you later|good night|that's all for today|thats all for today|catch you later|poittu varen)\b/i.test(normalized)) {
    const msg = selectResponseTemplate('FAREWELL', lang, counter, { h });
    return {
      replyText: msg,
      spokenText: msg,
      pauseMicStandby: true,
      nextContext: {
        ...context,
        previousIntent: context.currentIntent,
        currentIntent: 'FAREWELL',
        previousQuestion: undefined,
        responseCounter: counter,
        lastAssistantSpeech: msg,
      },
      status: 'ok',
    };
  }

  if (/\b(are you there|are you listening|can you hear me|are you ready|how are you|irukkiya|kekudha)\b/i.test(normalized)) {
    const msg = selectResponseTemplate('ASSISTANT_STATUS', lang, counter, { h });
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: {
        ...context,
        previousIntent: context.currentIntent,
        currentIntent: 'ASSISTANT_STATUS',
        responseCounter: counter,
        lastAssistantSpeech: msg,
      },
      status: 'ok',
    };
  }

  if (/\b(who are you|what is your name|tell me about yourself|what can you do|how can you help me|introduce yourself|nee yaaru)\b/i.test(normalized)) {
    const msg = selectResponseTemplate('IDENTITY', lang, counter, { h });
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: {
        ...context,
        previousIntent: context.currentIntent,
        currentIntent: 'IDENTITY',
        responseCounter: counter,
        lastAssistantSpeech: msg,
      },
      status: 'ok',
    };
  }

  if (/\b(hey kuralmozhi|hi kuralmozhi|ok kuralmozhi|hello kuralmozhi|vanakkam|good morning|good afternoon|good evening|hello|hi)\b/i.test(normalized) && normalized.split(' ').length <= 4) {
    const msg = selectResponseTemplate('GREETING', lang, counter, {
      h,
      timeOfDay: getTimeOfDayGreeting(),
    });
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: {
        ...context,
        previousIntent: context.currentIntent,
        currentIntent: 'GREETING',
        previousQuestion: 'offer_briefing',
        responseCounter: counter,
        lastAssistantSpeech: msg,
      },
      status: 'ok',
    };
  }

  if (/\b(thank you|thanks|well done|good job|excellent|great work|awesome|nandri|romba nandri)\b/i.test(normalized)) {
    const msg = selectResponseTemplate('APPRECIATION', lang, counter, { h });
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: {
        ...context,
        previousIntent: context.currentIntent,
        currentIntent: 'APPRECIATION',
        responseCounter: counter,
        lastAssistantSpeech: msg,
      },
      status: 'ok',
    };
  }

  // Contextual Affirmations ("Yes", "Sure", "Go ahead", "Okay", "Alright", "That's correct", "Sounds good")
  if (/^(yes|yes please|yeah|okay|ok|alright|sure|go ahead|thats correct|that's correct|sounds good|seri|aama|ஆமா|சரி)$/i.test(normalized)) {
    if (context.previousQuestion === 'offer_briefing') {
      const brief = buildBusinessBriefingText({ snapshot, lang, honorific: h });
      return {
        replyText: brief.text,
        spokenText: brief.text,
        nextContext: {
          ...context,
          previousIntent: context.currentIntent,
          currentIntent: 'BUSINESS_OVERVIEW',
          previousQuestion: undefined,
          candidateRecords: brief.candidateItems,
          lastTopic: 'sales',
          responseCounter: counter,
          lastAssistantSpeech: brief.text,
        },
        dataCard: { title: "Today's Business Briefing", metrics: brief.metrics },
        status: 'ok',
      };
    }
    if (context.previousQuestion === 'offer_low_stock') {
      const low = dash.lowStockItems;
      const msg =
        low.length > 0
          ? `Opened Inventory, ${h}. Low-stock items: ${low.map((i) => `${i.name} (${i.stock} ${i.unit} left)`).join(', ')}.`
          : `All tracked stock levels look healthy, ${h}.`;
      return {
        replyText: msg,
        spokenText: msg,
        navigateTo: 'inventory',
        uiActions: [{ type: 'NAVIGATE_TO_MODULE', module: 'inventory', subTab: 'inventory' }],
        nextContext: {
          ...context,
          activeSection: 'inventory',
          previousQuestion: undefined,
          candidateRecords: low.map((i) => ({ entity: 'item' as const, id: i.id, label: i.name })),
          lastTopic: 'inventory',
          responseCounter: counter,
          lastAssistantSpeech: msg,
        },
        status: 'ok',
      };
    }
    if (context.previousQuestion === 'offer_pending_customers') {
      const debtors = snapshot.customers.filter((c) => c.outstanding > 0);
      const msg = `Opened Customers, ${h}. Receivables from ${debtors.map((d) => `${d.name} (${formatINR(d.outstanding)})`).join(', ')}.`;
      return {
        replyText: msg,
        spokenText: msg,
        navigateTo: 'parties',
        uiActions: [{ type: 'NAVIGATE_TO_MODULE', module: 'customers', subTab: 'customers' }],
        nextContext: {
          ...context,
          activeSection: 'parties',
          previousQuestion: undefined,
          candidateRecords: debtors.map((d) => ({ entity: 'customer' as const, id: d.id, label: d.name })),
          lastTopic: 'customer',
          responseCounter: counter,
          lastAssistantSpeech: msg,
        },
        status: 'ok',
      };
    }
    const ack = selectResponseTemplate('ACKNOWLEDGEMENT', lang, counter, { h });
    return {
      replyText: ack,
      spokenText: ack,
      nextContext: {
        ...context,
        previousIntent: context.currentIntent,
        currentIntent: 'ACKNOWLEDGEMENT',
        responseCounter: counter,
        lastAssistantSpeech: ack,
      },
      status: 'ok',
    };
  }

  if (/\b(kuralmozhi help|assistant help|enna help pannuva|help pannu)\b/i.test(normalized)) {
    const wantsNav = /\b(kuralmozhi|assistant|help pannu|open)\b/i.test(normalized);
    const msg = selectResponseTemplate('IDENTITY', lang, counter, { h });
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: wantsNav ? 'assistant' : undefined,
      uiActions: wantsNav ? [{ type: 'NAVIGATE_TO_MODULE', module: 'assistant' }] : undefined,
      nextContext: {
        ...context,
        activeSection: wantsNav ? 'assistant' : context.activeSection,
        responseCounter: counter,
        lastAssistantSpeech: msg,
      },
      status: 'ok',
    };
  }

  // Executive Business Overview & Proactive Attention / Focus Commands
  if (
    /\b(business overview|brief me|how is my business|business epdi|executive summary|daily summary|inniku summary|business briefing)\b/i.test(
      normalized,
    )
  ) {
    const brief = buildBusinessBriefingText({ snapshot, lang, honorific: h });
    return {
      replyText: brief.text,
      spokenText: brief.text,
      nextContext: {
        ...context,
        previousIntent: context.currentIntent,
        currentIntent: 'BUSINESS_OVERVIEW',
        previousQuestion: undefined,
        candidateRecords: brief.candidateItems,
        lastTopic: 'sales',
        responseCounter: counter,
        lastAssistantSpeech: brief.text,
      },
      dataCard: { title: "Today's Business Overview", metrics: brief.metrics },
      status: 'ok',
    };
  }

  if (
    /\b(needs my attention|focus on today|urgent alerts|priority items|inniku enna important|anything critical)\b/i.test(
      normalized,
    )
  ) {
    const activeReminders = snapshot.reminders.filter((r) => r.status === 'active');
    const items: string[] = [];
    if (dash.outOfStockItems.length > 0) {
      items.push(`${dash.outOfStockItems.length} out-of-stock item(s): ${dash.outOfStockItems.map((i) => i.name).join(', ')}`);
    }
    if (dash.lowStockItems.length > 0) {
      items.push(`${dash.lowStockItems.length} low-stock item(s): ${dash.lowStockItems.slice(0, 3).map((i) => `${i.name} (${i.stock} left)`).join(', ')}`);
    }
    if (dash.pendingReceivables > 0) {
      items.push(`${formatINR(dash.pendingReceivables)} in pending customer receivables`);
    }
    if (activeReminders.length > 0) {
      items.push(`${activeReminders.length} active reminder(s) including "${activeReminders[0].title}"`);
    }
    const msg =
      items.length > 0
        ? `Here is what needs your attention today, ${h}: ${items.join('; ')}. Would you like me to open Inventory or Customers?`
        : `Everything looks well balanced today, ${h}—no critical stockouts or overdue alerts right now.`;
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: {
        ...context,
        previousIntent: context.currentIntent,
        currentIntent: 'ATTENTION_ITEMS',
        previousQuestion: dash.lowStockItems.length > 0 ? 'offer_low_stock' : undefined,
        candidateRecords: dash.lowStockItems.map((i) => ({ entity: 'item' as const, id: i.id, label: i.name })),
        lastTopic: dash.lowStockItems.length > 0 ? 'inventory' : 'sales',
        responseCounter: counter,
        lastAssistantSpeech: msg,
      },
      dataCard: {
        title: 'Priority Focus Areas',
        metrics: [
          { label: 'Low Stock', value: String(dash.lowStockItems.length) },
          { label: 'Receivables', value: formatINR(dash.pendingReceivables) },
          { label: 'Active Reminders', value: String(activeReminders.length) },
        ],
      },
      status: 'ok',
    };
  }

  // Short Contextual Follow-Ups ("What about yesterday?", "Show me", "The first one", "That one")
  if (/\b(what about yesterday|how about yesterday|and yesterday)\b/i.test(normalized)) {
    const diff = round2(dash.todaySales - dash.yesterdaySales);
    const pct = dash.yesterdaySales > 0 ? round2((diff / dash.yesterdaySales) * 100) : 0;
    const msg =
      context.lastTopic === 'expenses'
        ? `Yesterday's sales were ${formatINR(dash.yesterdaySales)}, while today's expenses total ${formatINR(dash.todayExpenses)}, ${h}.`
        : `Yesterday's total sales were ${formatINR(dash.yesterdaySales)}, ${h} — today is ${formatINR(Math.abs(diff))} (${Math.abs(pct)}%) ${diff >= 0 ? 'higher' : 'lower'} at ${formatINR(dash.todaySales)}.`;
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: {
        ...context,
        previousIntent: context.currentIntent,
        currentIntent: 'SALES_COMPARISON',
        lastTopic: 'sales',
        lastSalesComparison: {
          todaySales: dash.todaySales,
          yesterdaySales: dash.yesterdaySales,
          diff,
          percentChange: pct,
        },
        responseCounter: counter,
        lastAssistantSpeech: msg,
      },
      status: 'ok',
    };
  }

  if (/^(show me|open it|view it|let me see)$/i.test(normalized)) {
    const targetSection: NavSectionId =
      context.lastTopic === 'inventory'
        ? 'inventory'
        : context.lastTopic === 'customer' || context.lastTopic === 'supplier'
          ? 'parties'
          : context.lastTopic === 'billing'
            ? 'billing'
            : context.lastTopic === 'expenses' || context.lastTopic === 'profit'
              ? 'finance'
              : context.lastTopic === 'gst'
                ? 'gst'
                : 'dashboard';
    const modMap: Record<NavSectionId, import('../types/business').ModuleKey> = {
      dashboard: 'dashboard',
      assistant: 'assistant',
      billing: 'sales_billing',
      catalog: 'products_services',
      inventory: 'inventory',
      parties: 'customers',
      finance: 'expenses',
      gst: 'gst_tax',
      reports: 'reports',
      settings: 'settings',
    };
    const msg = `Opening ${targetSection} for you now, ${h}.`;
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: targetSection,
      uiActions: [{ type: 'NAVIGATE_TO_MODULE', module: modMap[targetSection] }],
      nextContext: {
        ...context,
        activeSection: targetSection,
        responseCounter: counter,
        lastAssistantSpeech: msg,
      },
      status: 'ok',
    };
  }

  if (/^(?:the\s+first\s+(?:one|1)|first\s+(?:one|1)|that\s+(?:one|1)|select\s+the\s+first\s+(?:one|1))$/i.test(normalized)) {
    const candidate =
      context.candidateRecords?.[0] ??
      (context.lastQueriedRecord && context.lastQueriedRecord.entity !== 'invoice'
        ? context.lastQueriedRecord
        : undefined);
    if (!candidate) {
      const clarify = `Which item or customer are you referring to, ${h}?`;
      return {
        replyText: clarify,
        spokenText: clarify,
        nextContext: { ...context, lastAssistantSpeech: clarify },
        status: 'clarify',
      };
    }
    if (candidate.entity === 'item') {
      const it = snapshot.catalog.find((c) => c.id === candidate.id);
      const msg = it
        ? `${it.name} currently has ${it.stock} ${it.unit} in stock at ${formatINR(it.sellingPrice)}/${it.unit}, ${h}. Would you like to add it to a bill or restock?`
        : `Selected ${candidate.label}, ${h}.`;
      return {
        replyText: msg,
        spokenText: msg,
        nextContext: {
          ...context,
          selectedItemId: candidate.id,
          lastQueriedRecord: candidate,
          lastAssistantSpeech: msg,
        },
        status: 'ok',
      };
    }
    if (candidate.entity === 'customer') {
      const c = snapshot.customers.find((x) => x.id === candidate.id);
      const msg = c
        ? `${c.name} (${c.phone}) has a pending balance of ${formatINR(c.outstanding)}, ${h}.`
        : `Selected ${candidate.label}, ${h}.`;
      return {
        replyText: msg,
        spokenText: msg,
        nextContext: {
          ...context,
          selectedCustomerId: candidate.id,
          lastQueriedRecord: candidate,
          lastAssistantSpeech: msg,
        },
        status: 'ok',
      };
    }
  }

  // 6. Contextual Follow-ups on Previous Sales Comparison

  if (/\b(nethu vida adhigama|more than yesterday|compare yesterday|higher than yesterday|adhigama)\b/i.test(normalized)) {
    const diff = round2(dash.todaySales - dash.yesterdaySales);
    const pct = dash.yesterdaySales > 0 ? round2((diff / dash.yesterdaySales) * 100) : 0;
    const isUp = diff >= 0;
    const msg = tMsg(lang, h, {
      ta: isUp
        ? `ஆமாங்க! நேத்த விட ${formatINR(diff)} அதிகமா இருக்கு (நேற்று ${formatINR(dash.yesterdaySales)}).`
        : `இல்லைங்க, நேத்த விட ${formatINR(Math.abs(diff))} கம்மியா இருக்கு (நேற்று ${formatINR(dash.yesterdaySales)}).`,
      tanglish: isUp
        ? `Aamanga! Nethu vida ${formatINR(diff)} adhigama irukku {h}. Nethu sales ${formatINR(dash.yesterdaySales)}.`
        : `Illa {h}. Nethu sales ${formatINR(dash.yesterdaySales)}. Inniku ${formatINR(Math.abs(diff))} kammi.`,
      en: isUp
        ? `Yes! Today is ${formatINR(diff)} higher than yesterday's sales of ${formatINR(dash.yesterdaySales)}.`
        : `No, yesterday's sales were ${formatINR(dash.yesterdaySales)}, which is ${formatINR(Math.abs(diff))} higher than today.`,
    });
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: {
        ...context,
        lastTopic: 'sales',
        lastSalesComparison: {
          todaySales: dash.todaySales,
          yesterdaySales: dash.yesterdaySales,
          diff,
          percentChange: pct,
        },
        lastAssistantSpeech: msg,
      },
      dataCard: {
        title: 'Sales Comparison',
        metrics: [
          { label: 'Today', value: formatINR(dash.todaySales) },
          { label: 'Yesterday', value: formatINR(dash.yesterdaySales) },
          { label: 'Difference', value: `${diff >= 0 ? '+' : ''}${formatINR(diff)}` },
        ],
      },
      status: 'ok',
    };
  }

  if (
    (/\b(percentage evlo|what percentage|percent evlo|how much percent)\b/i.test(normalized)) &&
    (context.lastTopic === 'sales' || context.lastSalesComparison)
  ) {
    const diff = round2(dash.todaySales - dash.yesterdaySales);
    const pct = dash.yesterdaySales > 0 ? round2((diff / dash.yesterdaySales) * 100) : 0;
    const msg = tMsg(lang, h, {
      ta: `தோராயமாக ${Math.abs(pct)} சதவீதம் ${pct >= 0 ? 'அதிகரித்துள்ளது' : 'குறைந்துள்ளது'}.`,
      tanglish: `Approximate-ah ${Math.abs(pct)} percent ${pct >= 0 ? 'increase' : 'decrease'} aagirukku {h}.`,
      en: `That is approximately a ${Math.abs(pct)}% ${pct >= 0 ? 'increase' : 'decrease'} compared to yesterday.`,
    });
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: { ...context, lastAssistantSpeech: msg },
      dataCard: {
        title: 'Growth Percentage',
        metrics: [
          { label: 'Today vs Yesterday', value: `${pct >= 0 ? '+' : ''}${pct}%` },
          { label: 'Variance', value: formatINR(diff) },
        ],
      },
      status: 'ok',
    };
  }

  // 7. Navigation, Form Opening & Previous Page Commands (All 22 Modules)
  if (/\b(previous page|go back|back po|munnadhi page)\b/i.test(normalized)) {
    const msg = tMsg(lang, h, {
      ta: 'முந்தைய பக்கத்திற்கு திரும்புகிறேன்.',
      tanglish: 'Previous page-ku poren {h}.',
      en: 'Going back to the previous page.',
    });
    return {
      replyText: msg,
      spokenText: msg,
      uiActions: [{ type: 'NAVIGATE_PREVIOUS' }],
      nextContext: { ...context, lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  if (/\b(continue billing|resume billing|back to bill|continue where we left off)\b/i.test(normalized)) {
    const itemCount = context.draftBill?.items.length ?? 0;
    const msg = tMsg(lang, h, {
      ta: `பில்லிங் பக்கத்திற்கு வருகிறேன். ${itemCount} பொருட்கள் தயாராக உள்ளன.`,
      tanglish: `Billing-ku vandhuten {h}. Unga draft bill-la ${itemCount} item(s) apdiye irukku.`,
      en: `Returning to your active invoice draft (${itemCount} item(s) preserved).`,
    });
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'billing',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'sales_billing', subTab: 'new_bill' },
        { type: 'OPEN_FORM', form: 'new_invoice' },
      ],
      nextContext: { ...context, activeSection: 'billing', lastTopic: 'billing', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  // Open specific creation forms across modules
  if (/\b(product add|puthusa product|new product|add product)\b/i.test(normalized)) {
    const msg = tMsg(lang, h, {
      ta: 'புதிய பொருள் சேர்க்கும் படிவத்தை திறந்துவிட்டேன்.',
      tanglish: 'Product add form open panniten {h}. Product name matrum price sollunga.',
      en: 'Opened the Add Product form.',
    });
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'catalog',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'products_services' },
        { type: 'OPEN_FORM', form: 'new_product' },
        { type: 'FOCUS_FIELD', field: 'product_name' },
      ],
      nextContext: { ...context, activeSection: 'catalog', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  if (/\b(service add|new service|add service|installation service create)\b/i.test(normalized)) {
    const msg = tMsg(lang, h, {
      ta: 'புதிய சேவை சேர்க்கும் படிவத்தை திறந்துவிட்டேன்.',
      tanglish: 'Service add form open panniten {h}. Service name matrum charge sollunga.',
      en: 'Opened the Add Service form.',
    });
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'catalog',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'products_services' },
        { type: 'OPEN_FORM', form: 'new_service' },
        { type: 'FOCUS_FIELD', field: 'product_name' },
      ],
      nextContext: { ...context, activeSection: 'catalog', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  if (/\b(purchase entry|new purchase|purchase podu|add purchase|create a purchase order|create purchase order|purchase order)\b/i.test(normalized)) {
    if (!snapshot.profile.enabledModules.purchases) {
      const msg = 'Purchases module is disabled for this business profile.';
      return { replyText: msg, spokenText: msg, nextContext: context, status: 'clarify' };
    }
    const msg = 'Opened New Purchase Entry form. Select supplier and product details.';
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'inventory',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'purchases', subTab: 'purchases' },
        { type: 'OPEN_FORM', form: 'new_purchase' },
      ],
      nextContext: { ...context, activeSection: 'inventory', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  if (/\b(supplier add|new supplier|add supplier)\b/i.test(normalized)) {
    const msg = 'Opened Add Supplier form.';
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'parties',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'suppliers', subTab: 'suppliers' },
        { type: 'OPEN_FORM', form: 'new_supplier' },
      ],
      nextContext: { ...context, activeSection: 'parties', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  if (/\b(customer add|new customer|add customer)\b/i.test(normalized)) {
    const msg = 'Opened Add Customer form.';
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'parties',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'customers', subTab: 'customers' },
        { type: 'OPEN_FORM', form: 'new_customer' },
      ],
      nextContext: { ...context, activeSection: 'parties', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  if (/\b(income entry|income add|add income|new income|income create)\b/i.test(normalized)) {
    const msg = 'Opened Other Income form.';
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'finance',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'income', subTab: 'income' },
        { type: 'OPEN_FORM', form: 'new_income' },
      ],
      nextContext: { ...context, activeSection: 'finance', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  if (/\b(staff details|staff list|staff directory|staff yaar)\b/i.test(normalized) || /\b(staff add|add staff|new staff)\b/i.test(normalized)) {
    const isAdd = /\b(add|new|create)\b/i.test(normalized);
    const activeStaff = snapshot.staff.filter((s) => s.active);
    const msg = isAdd
      ? 'Opened Add Staff Member form.'
      : `You have ${activeStaff.length} active staff member(s): ${activeStaff.map((s) => `${s.name} (${s.role})`).join(', ')}.`;
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'settings',
      uiActions: isAdd
        ? [
            { type: 'NAVIGATE_TO_MODULE', module: 'staff', subTab: 'staff' },
            { type: 'OPEN_FORM', form: 'new_staff' },
          ]
        : [{ type: 'NAVIGATE_TO_MODULE', module: 'staff', subTab: 'staff' }],
      nextContext: { ...context, activeSection: 'settings', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  if (/\b(expense entry|expense podu|open expense form)\b/i.test(normalized)) {
    const msg = 'Opened Add Expense form. Tell me the category and amount.';
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'finance',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'expenses', subTab: 'expenses' },
        { type: 'OPEN_FORM', form: 'new_expense' },
      ],
      nextContext: {
        ...context,
        activeSection: 'finance',
        slotFilling: { intent: 'add_expense', missingSlots: ['category', 'amount'], collected: {} },
        lastAssistantSpeech: msg,
      },
      status: 'clarify',
    };
  }

  if (/\b(payment record pannu|record payment)\b/i.test(normalized) && (!context.draftBill || context.draftBill.items.length === 0)) {
    const msg = 'Opened Customers & Payments. Select a customer or tell me who paid.';
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'parties',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'customers', subTab: 'customers' },
        { type: 'OPEN_FORM', form: 'record_payment' },
      ],
      nextContext: { ...context, activeSection: 'parties', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  if (/\b(reminder set|new reminder|add reminder|remind pannu)\b/i.test(normalized)) {
    const msg = 'Opened Alerts & Reminders form. Tell me the reminder title and date.';
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'settings',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'reminders', subTab: 'reminders' },
        { type: 'OPEN_FORM', form: 'new_reminder' },
      ],
      nextContext: { ...context, activeSection: 'settings', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  if (/\b(backup prepare|prepare backup|open backup)\b/i.test(normalized)) {
    const msg = 'Opened Security & Backup. You can export a JSON backup or restore from file.';
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'settings',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'security', subTab: 'security' },
        { type: 'OPEN_FORM', form: 'backup_restore' },
      ],
      nextContext: { ...context, activeSection: 'settings', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  const navTargets: Array<{ regex: RegExp; section: NavSectionId; moduleKey: import('../types/business').ModuleKey; subTab?: import('./uiActionEngine').UIAction extends never ? never : import('../config/moduleRegistry').ModuleSubTab; label: string }> = [
    { regex: /\bgo\s+home\b|\b(dashboard|home)\b.*\b(open|kaattu|show|go|po)\b|\b(open|go to|show)\s+(?:the\s+)?(dashboard|home)\b/i, section: 'dashboard', moduleKey: 'dashboard', label: 'Dashboard' },
    { regex: /\b(assistant|voice page|voice assistant)\b.*\b(open|kaattu|show|go)\b|\b(open|show)\s+(?:the\s+)?(assistant|voice assistant)\b/i, section: 'assistant', moduleKey: 'assistant', label: 'AI Voice Assistant' },
    { regex: /\b(sales history|bill history|invoice list|past bills)\b.*\b(open|kaattu|show|check)?\b/i, section: 'billing', moduleKey: 'sales_billing', subTab: 'history', label: 'Sales History' },
    { regex: /\b(billing|sales)\s*(page|screen)?\s*(open|kaattu|show|go)\b|\b(open|go to|show)\s+(?:the\s+)?(billing|sales)\b/i, section: 'billing', moduleKey: 'sales_billing', subTab: 'new_bill', label: 'Sales & Billing' },
    { regex: /\b(quotations?|estimates?)\s*(list|page)?\s*(open|kaattu|show|list)\b|\b(open|show)\s+(?:the\s+)?(quotations?|estimates?)\b/i, section: 'billing', moduleKey: 'quotations', subTab: 'quotations', label: 'Quotations & Estimates' },
    { regex: /\b(purchases?|purchase list)\s*(page|list|history)?\s*(kaattu|open|show|check)\b|\b(open|show)\s+(?:the\s+)?purchases?\b/i, section: 'inventory', moduleKey: 'purchases', subTab: 'purchases', label: 'Purchases' },
    { regex: /\b(inventory|stock)\s*(page|list|overview)?\s*(kaattu|open|show)\b|\b(open|show)\s+(?:the\s+)?(inventory|stock)\b/i, section: 'inventory', moduleKey: 'inventory', subTab: 'inventory', label: 'Inventory Management' },
    { regex: /\b(products?|services?|catalog)\s*(page|list)?\s*(kaattu|open|show)\b|\b(open|show)\s+(?:the\s+)?(products?|services?|catalog)\b/i, section: 'catalog', moduleKey: 'products_services', label: 'Products & Services' },
    { regex: /\b(customer|customers|party|parties)\s*(page|list)?\s*(open|kaattu|show)\b|\b(open|show)\s+(?:the\s+)?(customers?|parties)\b/i, section: 'parties', moduleKey: 'customers', subTab: 'customers', label: 'Customers' },
    { regex: /\b(suppliers?)\s*(page|list)?\s*(open|kaattu|show)\b|\b(open|show)\s+(?:the\s+)?suppliers?\b/i, section: 'parties', moduleKey: 'suppliers', subTab: 'suppliers', label: 'Suppliers' },
    { regex: /\b(payments?)\s*(page|list|history)?\s*(open|kaattu|show)\b|\b(open|show)\s+(?:the\s+)?payments?\b/i, section: 'finance', moduleKey: 'payments', subTab: 'payments', label: 'Payments' },
    { regex: /\b(income)\s*(page|list|summary)?\s*(open|kaattu|show)\b|\b(open|show)\s+(?:the\s+)?income\b/i, section: 'finance', moduleKey: 'income', subTab: 'income', label: 'Income Register' },
    { regex: /\b(ledger|trial balance|accounts)\s*(page|list)?\s*(open|kaattu|show)\b|\b(open|show)\s+(?:the\s+)?(ledger|trial balance|accounts)\b/i, section: 'finance', moduleKey: 'ledger', subTab: 'ledger', label: 'Accounts & Ledger' },
    { regex: /\b(cashbook|cash book|cash and bank|cash bank|bank account)\s*(page)?\s*(open|kaattu|show)\b|\b(open|show)\s+(?:the\s+)?(cashbook|cash and bank|bank)\b/i, section: 'finance', moduleKey: 'cash_bank', subTab: 'cash_bank', label: 'Cash & Bank' },
    { regex: /\b(expense|expenses|finance)\s*(page|list)?\s*(open|kaattu|show)\b|\b(open|show)\s+(?:the\s+)?(expenses?|finance)\b/i, section: 'finance', moduleKey: 'expenses', subTab: 'expenses', label: 'Expenses' },
    { regex: /\b(gst calculator|gst|tax)\s*(page|screen)?\s*(open|kaattu|show)\b|\b(open|show)\s+(?:the\s+)?(gst|tax|gst calculator)\b/i, section: 'gst', moduleKey: 'gst_tax', subTab: 'calculator', label: 'GST & Tax' },
    { regex: /\b(reports?)\s*(page)?\s*(open|kaattu|show)\b|\b(open|show)\s+(?:the\s+)?(monthly\s+)?reports?\b/i, section: 'reports', moduleKey: 'reports', subTab: 'reports', label: 'Reports & Analytics' },
    { regex: /\b(calculator)\s*(open|kaattu|show)\b|\b(open|show)\s+(?:the\s+)?calculator\b/i, section: 'reports', moduleKey: 'calculator', subTab: 'calculator', label: 'Smart Calculator' },
    { regex: /\b(staff)\s*(details|list|page)?\s*(open|kaattu|show)\b|\b(open|show)\s+(?:the\s+)?staff\b/i, section: 'settings', moduleKey: 'staff', subTab: 'staff', label: 'Staff Management' },
    { regex: /\b(reminders?|alerts?)\s*(page|list)?\s*(open|kaattu|show)\b|\b(open|show)\s+(?:the\s+)?(reminders?|alerts?)\b/i, section: 'settings', moduleKey: 'reminders', subTab: 'reminders', label: 'Alerts & Reminders' },
    { regex: /\b(security|backup)\s*(page|settings)?\s*(open|kaattu|show)\b|\b(open|show)\s+(?:the\s+)?(security|backup)\b/i, section: 'settings', moduleKey: 'security', subTab: 'security', label: 'Security & Backup' },
    { regex: /\b(settings)\s*(page)?\s*(open|kaattu|show)\b|\b(open|show)\s+(?:the\s+)?settings\b/i, section: 'settings', moduleKey: 'settings', subTab: 'profile', label: 'Settings' },
  ];
  for (const nt of navTargets) {
    if (nt.regex.test(normalized)) {
      if (nt.section === 'inventory' && !snapshot.profile.enabledModules.inventory) {
        const disabledMsg = `Inventory module is currently disabled for your ${snapshot.profile.businessType} profile. You can enable it in Settings.`;
        return { replyText: disabledMsg, spokenText: disabledMsg, nextContext: context, status: 'clarify' };
      }
      const msg = tMsg(lang, h, {
        ta: `${nt.label} பக்கம் திறக்கப்பட்டது.`,
        tanglish: `${nt.label} open panniten {h}.`,
        en: `Opened ${nt.label}.`,
      });
      return {
        replyText: msg,
        spokenText: msg,
        navigateTo: nt.section,
        uiActions: [{ type: 'NAVIGATE_TO_MODULE', module: nt.moduleKey, subTab: nt.subTab }],
        nextContext: { ...context, activeSection: nt.section, lastAssistantSpeech: msg },
        status: 'ok',
      };
    }
  }

  // 8. Smart Calculator & GST Math Commands
  if (
    /\b(gst remove|remove gst|reverse gst|gst calculate|calculate gst)\b/i.test(normalized) ||
    (/\bgst\b/i.test(normalized) && extractAmounts(normalized).length >= 1)
  ) {
    const nums = extractAmounts(normalized);
    const amount = nums[0];
    const rate = nums[1] ?? 18;
    if (!amount) {
      const ask = tMsg(lang, h, {
        ta: 'ஜிஎஸ்டி கால்குலேட்டர் திறந்துட்டேன். தொகை மற்றும் ஜிஎஸ்டி சதவீதம் சொல்லுங்க.',
        tanglish: 'GST calculator open panniten {h}. Amount matrum GST percent sollunga (e.g. 1000 rupees 18 percent).',
        en: 'Opened the GST calculator. Please tell me the amount and GST rate (for example, 1000 rupees at 18 percent).',
      });
      return {
        replyText: ask,
        spokenText: ask,
        navigateTo: 'gst',
        uiActions: [{ type: 'NAVIGATE_TO_MODULE', module: 'gst_tax', subTab: 'calculator' }],
        nextContext: { ...context, activeSection: 'gst', lastTopic: 'gst', lastAssistantSpeech: ask },
        status: 'clarify',
      };
    }
    const isReverse = /\b(remove|reverse|inclusive)\b/i.test(normalized);
    const res = calculateGst({
      amount,
      gstRate: rate,
      mode: isReverse ? 'reverse' : 'exclusive',
    });
    const calcItem: CalculatorHistoryItem = {
      id: `calc_${Date.now()}`,
      expression: `${isReverse ? 'Reverse' : 'Add'} ${rate}% GST on ${formatINR(amount)}`,
      resultText: isReverse
        ? `Base: ${formatINR(res.baseAmount)}, GST: ${formatINR(res.gstAmount)}`
        : `GST: ${formatINR(res.gstAmount)}, Total: ${formatINR(res.totalAmount)}`,
      numericValue: isReverse ? res.baseAmount : res.totalAmount,
      mode: 'GST',
      timestamp: new Date().toISOString(),
    };
    const msg = isReverse
      ? `${formatINR(amount)}-la ${rate}% GST remove panna base amount ${formatINR(res.baseAmount)}, GST ${formatINR(res.gstAmount)} (CGST ${formatINR(res.cgst)} + SGST ${formatINR(res.sgst)}).`
      : `${formatINR(amount)}-ku ${rate}% GST ${formatINR(res.gstAmount)}. Total ${formatINR(res.totalAmount)} (CGST ${formatINR(res.cgst)} + SGST ${formatINR(res.sgst)}).`;
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'gst',
      uiActions: [{ type: 'NAVIGATE_TO_MODULE', module: 'gst_tax', subTab: 'calculator' }],
      calculatorItem: calcItem,
      nextContext: { ...context, activeSection: 'gst', previousCalculation: calcItem, lastTopic: 'gst', lastAssistantSpeech: msg },
      dataCard: {
        title: `GST Breakdown (${rate}%)`,
        metrics: [
          { label: 'Base', value: formatINR(res.baseAmount) },
          { label: 'GST', value: formatINR(res.gstAmount) },
          { label: 'Total', value: formatINR(res.totalAmount) },
        ],
      },
      status: 'ok',
    };
  }

  if (/\b(purchase price|selling price|margin|markup)\b/i.test(normalized) && extractAmounts(normalized).length >= 2) {
    const [cost, sell] = extractAmounts(normalized);
    const profit = round2(sell - cost);
    const margin = sell > 0 ? round2((profit / sell) * 100) : 0;
    const markup = cost > 0 ? round2((profit / cost) * 100) : 0;
    const calcItem: CalculatorHistoryItem = {
      id: `calc_${Date.now()}`,
      expression: `Cost ${formatINR(cost)} vs Sell ${formatINR(sell)}`,
      resultText: `Profit ${formatINR(profit)} (${margin}% margin)`,
      numericValue: profit,
      mode: 'Profit',
      timestamp: new Date().toISOString(),
    };
    const msg = `Purchase price ${formatINR(cost)}, selling price ${formatINR(sell)} na profit ${formatINR(profit)}. Profit margin ${margin}% and markup ${markup}%.`;
    return {
      replyText: msg,
      spokenText: msg,
      calculatorItem: calcItem,
      nextContext: { ...context, previousCalculation: calcItem, lastAssistantSpeech: msg },
      dataCard: {
        title: 'Profit & Margin Calculation',
        metrics: [
          { label: 'Profit', value: formatINR(profit) },
          { label: 'Margin', value: `${margin}%` },
          { label: 'Markup', value: `${markup}%` },
        ],
      },
      status: 'ok',
    };
  }

  if (/\bdiscount calculate|percent discount\b/i.test(normalized) && extractAmounts(normalized).length >= 2) {
    const [amount, discPct] = extractAmounts(normalized);
    const discAmt = round2((amount * discPct) / 100);
    const finalAmt = round2(amount - discAmt);
    const calcItem: CalculatorHistoryItem = {
      id: `calc_${Date.now()}`,
      expression: `${formatINR(amount)} - ${discPct}%`,
      resultText: `Final ${formatINR(finalAmt)} (Saved ${formatINR(discAmt)})`,
      numericValue: finalAmt,
      mode: 'Discount',
      timestamp: new Date().toISOString(),
    };
    const msg = `${formatINR(amount)}-ku ${discPct}% discount ${formatINR(discAmt)}. Final amount ${formatINR(finalAmt)}.`;
    return {
      replyText: msg,
      spokenText: msg,
      calculatorItem: calcItem,
      nextContext: { ...context, previousCalculation: calcItem, lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  if (/\b(calculate|plus|minus|times|multiply|divided by)\b/i.test(normalized) && !normalized.includes('gst')) {
    const expr = normalized
      .replace(/plus/g, '+')
      .replace(/minus/g, '-')
      .replace(/times|multiply by|into/g, '*')
      .replace(/divided by|by/g, '/')
      .replace(/[^0-9+\-*/().]/g, ' ');
    const val = evaluateSafeArithmetic(expr);
    if (val !== null) {
      const calcItem: CalculatorHistoryItem = {
        id: `calc_${Date.now()}`,
        expression: expr.trim(),
        resultText: String(val),
        numericValue: val,
        mode: 'Arithmetic',
        timestamp: new Date().toISOString(),
      };
      const msg = `Result is ${val}.`;
      return {
        replyText: msg,
        spokenText: msg,
        calculatorItem: calcItem,
        nextContext: { ...context, previousCalculation: calcItem, lastAssistantSpeech: msg },
        status: 'ok',
      };
    }
  }

  // 9. Read-Only Business Queries (Dashboard, Sales, Income, Expenses, Profit, GST)
  if (/\b(inniku|today)\b.*\bsales\b|\bsales evlo\b|\bhow much did we earn today\b|\btoday'?s? sales\b|\bdaily turnover\b|\bearn today\b/i.test(normalized)) {
    const msg = tMsg(lang, h, {
      ta: `இன்னைக்கு உங்களோட மொத்த சேல்ஸ் ${formatINR(dash.todaySales)} (${dash.todayBillCount} பில்கள்).`,
      tanglish: `Inniku unga total sales ${formatINR(dash.todaySales)} {h} (${dash.todayBillCount} bills).`,
      en: `Today's total sales are ${formatINR(dash.todaySales)} across ${dash.todayBillCount} bills.`,
    });
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: { ...context, lastTopic: 'sales', lastAssistantSpeech: msg },
      dataCard: {
        title: "Today's Sales",
        metrics: [
          { label: 'Revenue', value: formatINR(dash.todaySales) },
          { label: 'Bills', value: String(dash.todayBillCount) },
        ],
      },
      status: 'ok',
    };
  }

  if (/\b(nethu|yesterday)\b.*\bsales\b/i.test(normalized)) {
    const msg = tMsg(lang, h, {
      ta: `நேற்று உங்கள் மொத்த விற்பனை ${formatINR(dash.yesterdaySales)}.`,
      tanglish: `Nethu total sales ${formatINR(dash.yesterdaySales)} {h}.`,
      en: `Yesterday's total sales were ${formatINR(dash.yesterdaySales)}.`,
    });
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: { ...context, lastTopic: 'sales', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  if (/\bbusiness summary|daily summary|inniku summary\b/i.test(normalized)) {
    const msg = tMsg(lang, h, {
      ta: `இன்று விற்பனை ${formatINR(dash.todaySales)}, செலவு ${formatINR(dash.todayExpenses)}, வாடிக்கையாளர் பாக்கி ${formatINR(dash.pendingReceivables)}.`,
      tanglish: `Inniku summary {h}: Sales ${formatINR(dash.todaySales)} (${dash.todayBillCount} bills), Expenses ${formatINR(dash.todayExpenses)}, Customer pending ${formatINR(dash.pendingReceivables)}, Low stock items ${dash.lowStockItems.length}.`,
      en: `Daily summary: Today's sales ${formatINR(dash.todaySales)} (${dash.todayBillCount} bills), expenses ${formatINR(dash.todayExpenses)}, pending receivables ${formatINR(dash.pendingReceivables)}, and ${dash.lowStockItems.length} low-stock alerts.`,
    });
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: { ...context, lastTopic: 'sales', lastAssistantSpeech: msg },
      dataCard: {
        title: 'Daily Business Summary',
        metrics: [
          { label: 'Sales', value: formatINR(dash.todaySales) },
          { label: 'Expenses', value: formatINR(dash.todayExpenses) },
          { label: 'Receivables', value: formatINR(dash.pendingReceivables) },
        ],
      },
      status: 'ok',
    };
  }

  if (/\b(month income|indha month income|total income)\b/i.test(normalized)) {
    const msg = tMsg(lang, h, {
      ta: `மொத்த வருமானம் ${formatINR(dash.totalIncome)}.`,
      tanglish: `Indha month total income ${formatINR(dash.totalIncome)} {h}.`,
      en: `Total recorded income for the current period is ${formatINR(dash.totalIncome)}.`,
    });
    return { replyText: msg, spokenText: msg, nextContext: { ...context, lastAssistantSpeech: msg }, status: 'ok' };
  }

  if (/\b(pending payments|service payment pending|pending customer payments|who owes us money|who owes|how much money is receivable|pending customer dues)\b/i.test(normalized)) {
    const debtors = snapshot.customers.filter((c) => c.outstanding > 0);
    const listText = debtors.map((d) => `${d.name}: ${formatINR(d.outstanding)}`).join(', ');
    const msg =
      debtors.length > 0
        ? `Pending customer receivables total ${formatINR(dash.pendingReceivables)}, ${h} (${listText}). Supplier payables total ${formatINR(dash.pendingPayables)}. Would you like me to open Customers?`
        : `No pending customer payments, ${h}! Supplier payables total ${formatINR(dash.pendingPayables)}.`;
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: {
        ...context,
        lastTopic: 'customer',
        previousQuestion: debtors.length > 0 ? 'offer_pending_customers' : undefined,
        candidateRecords: debtors.map((d) => ({ entity: 'customer' as const, id: d.id, label: d.name })),
        lastAssistantSpeech: msg,
      },
      dataCard: {
        title: 'Pending Balances',
        metrics: [
          { label: 'Receivables', value: formatINR(dash.pendingReceivables) },
          { label: 'Payables', value: formatINR(dash.pendingPayables) },
        ],
      },
      status: 'ok',
    };
  }

  if (/\bhighest expense|top expense\b/i.test(normalized)) {
    const byCat = new Map<string, number>();
    for (const e of snapshot.expenses) {
      byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount);
    }
    const sorted = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1]);
    const msg =
      sorted.length > 0
        ? `Highest expense category is ${sorted[0][0]} at ${formatINR(sorted[0][1])}.`
        : 'No expenses recorded yet.';
    return { replyText: msg, spokenText: msg, nextContext: { ...context, lastTopic: 'expenses', lastAssistantSpeech: msg }, status: 'ok' };
  }

  if (/\b(inniku|today)\b.*\bexpenses?\b|\bmonthly expenses?\b|\bexpenses? evlo\b/i.test(normalized)) {
    const isToday = /\b(inniku|today)\b/i.test(normalized);
    const amt = isToday ? dash.todayExpenses : dash.totalExpenses;
    const msg = isToday
      ? `Inniku total expenses ${formatINR(amt)} ${h}.`
      : `Total monthly expenses ${formatINR(amt)} ${h}.`;
    return { replyText: msg, spokenText: msg, nextContext: { ...context, lastTopic: 'expenses', lastAssistantSpeech: msg }, status: 'ok' };
  }

  if (/\b(cash balance|cash drawer|bank balance|cash and bank balance)\b/i.test(normalized)) {
    const cashAcc = snapshot.cashBankAccounts.find((a) => a.kind === 'cash');
    const bankAcc = snapshot.cashBankAccounts.find((a) => a.kind === 'bank');
    const cashBal = cashAcc?.currentBalance ?? 0;
    const bankBal = bankAcc?.currentBalance ?? 0;
    const totalBal = round2(cashBal + bankBal);
    const msg = tMsg(lang, h, {
      ta: `கேஷ் டிராயர் பேலன்ஸ் ${formatINR(cashBal)}, வங்கி பேலன்ஸ் ${formatINR(bankBal)}. மொத்தம் ${formatINR(totalBal)}.`,
      tanglish: `Cash drawer balance ${formatINR(cashBal)}, Bank account balance ${formatINR(bankBal)} {h}. Total ${formatINR(totalBal)}.`,
      en: `Cash drawer balance is ${formatINR(cashBal)} and Bank balance is ${formatINR(bankBal)} (Total ${formatINR(totalBal)}).`,
    });
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'finance',
      uiActions: [{ type: 'NAVIGATE_TO_MODULE', module: 'cash_bank', subTab: 'cash_bank' }],
      nextContext: { ...context, activeSection: 'finance', lastAssistantSpeech: msg },
      dataCard: {
        title: 'Cash & Bank Balance',
        metrics: [
          { label: 'Cash Drawer', value: formatINR(cashBal) },
          { label: 'Bank Account', value: formatINR(bankBal) },
          { label: 'Total', value: formatINR(totalBal) },
        ],
      },
      status: 'ok',
    };
  }

  if (/\b(profit|profit and loss|p&l)\b/i.test(normalized) && !/\breport\b/i.test(normalized)) {
    const pnl = calculateProfitAndLoss({
      sales: snapshot.sales,
      incomes: snapshot.incomes,
      expenses: snapshot.expenses,
      catalog: snapshot.catalog,
    });
    const warn = pnl.hasInsufficientCostData
      ? ' Note: some sold items are missing purchase cost.'
      : '';
    const msg = `Revenue ${formatINR(pnl.totalRevenue)}, COGS ${formatINR(pnl.cogs)}, Gross Profit ${formatINR(pnl.grossProfit)}, Operating Expenses ${formatINR(pnl.operatingExpenses)}, Net Profit ${formatINR(pnl.netProfit)} (${pnl.netMarginPercent}% margin).${warn}`;
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: { ...context, lastTopic: 'profit', lastAssistantSpeech: msg },
      dataCard: {
        title: 'Profit & Loss Snapshot',
        metrics: [
          { label: 'Revenue', value: formatINR(pnl.totalRevenue) },
          { label: 'Gross Profit', value: formatINR(pnl.grossProfit) },
          { label: 'Net Profit', value: formatINR(pnl.netProfit) },
        ],
      },
      status: 'ok',
    };
  }

  if (/\bmonthly gst|gst collection\b/i.test(normalized)) {
    const totalGst = round2(
      snapshot.sales
        .filter((s) => s.status !== 'cancelled' && s.status !== 'returned')
        .reduce((sum, s) => sum + s.taxTotal, 0),
    );
    const msg = `Total GST collected on active sales invoices is ${formatINR(totalGst)}.`;
    return { replyText: msg, spokenText: msg, nextContext: { ...context, lastTopic: 'gst', lastAssistantSpeech: msg }, status: 'ok' };
  }

  if (/\bhsn details\b/i.test(normalized)) {
    const hsnList = snapshot.catalog
      .slice(0, 5)
      .map((c) => `${c.name}: ${c.hsnOrSac} (${c.gstRate}%)`)
      .join(' | ');
    const msg = `Top HSN/SAC codes: ${hsnList}.`;
    return { replyText: msg, spokenText: msg, navigateTo: 'gst', nextContext: { ...context, lastAssistantSpeech: msg }, status: 'ok' };
  }

  if (/\b(gstr-1|gstr1|gst report|the gst report)\b/i.test(normalized)) {
    const msg = `Opened GST & Tax Preparation with your GSTR-1 outward supply draft and GST summary ready for review, ${h}. Note: government filing requires authorized GSTN portal integration.`;
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'gst',
      uiActions: [{ type: 'NAVIGATE_TO_MODULE', module: 'gst_tax', subTab: 'gstr1' }],
      nextContext: { ...context, activeSection: 'gst', lastTopic: 'gst', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  // 10. Reports
  if (/\b(top selling|best selling|best-selling|fast moving)\b/i.test(normalized)) {
    const pnl = calculateProfitAndLoss({
      sales: snapshot.sales,
      incomes: snapshot.incomes,
      expenses: snapshot.expenses,
      catalog: snapshot.catalog,
    });
    const top = pnl.itemProfitability.slice(0, 3);
    const msg =
      top.length > 0
        ? `Our best-selling items are ${top.map((t) => `${t.name} (${t.qtySold} units, ${formatINR(t.revenue)})`).join(', ')}, ${h}.`
        : 'No sales items recorded yet.';
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: {
        ...context,
        candidateRecords: top.map((t) => ({ entity: 'item' as const, id: t.itemId, label: t.name })),
        lastAssistantSpeech: msg,
      },
      status: 'ok',
    };
  }

  if (/\b(profit report|monthly profit and loss report|profit and loss report)\b/i.test(normalized)) {
    const pnl = calculateProfitAndLoss({
      sales: snapshot.sales,
      incomes: snapshot.incomes,
      expenses: snapshot.expenses,
      catalog: snapshot.catalog,
    });
    const msg = `Profit report ready. Net profit ${formatINR(pnl.netProfit)} (${pnl.netMarginPercent}% margin).`;
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'finance',
      uiActions: [{ type: 'NAVIGATE_TO_MODULE', module: 'profit_loss', subTab: 'pnl' }],
      nextContext: { ...context, activeSection: 'finance', lastTopic: 'profit', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  if (
    /\b(monthly reports?|weekly reports?|daily reports?|sales reports?|monthly sales reports?|purchase reports?|expense reports?|inventory reports?|customer ledger export|report kaattu|report open|report generate)\b/i.test(
      normalized,
    )
  ) {
    const rpt = normalized.includes('inventory')
      ? 'inventory'
      : normalized.includes('customer')
        ? 'customer'
        : normalized.includes('expense')
          ? 'expense'
          : normalized.includes('purchase')
            ? 'purchase'
            : normalized.includes('gst')
              ? 'gst'
              : 'sales';
    const msg = `Generated the ${rpt} report in Reports & Analytics. You can export it as CSV, Excel, or Print PDF.`;
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'reports',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'reports', subTab: 'reports' },
        { type: 'GENERATE_REPORT', reportType: rpt },
      ],
      nextContext: { ...context, activeSection: 'reports', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  // 11. Inventory Queries & Adjustments
  if (/\b(low stock|running low)\b/i.test(normalized)) {
    if (!snapshot.profile.enabledModules.inventory) {
      const msg = 'Inventory module is disabled for this business profile.';
      return { replyText: msg, spokenText: msg, nextContext: context, status: 'clarify' };
    }
    const low = dash.lowStockItems;
    const msg =
      low.length > 0
        ? `${low.length} product(s) are running low, ${h}: ${low.map((i) => `${i.name} (${i.stock} ${i.unit} left)`).join(', ')}. Shall I open Inventory?`
        : `All tracked items are well above minimum stock levels, ${h}.`;
    return {
      replyText: msg,
      spokenText: msg,
      nextContext: {
        ...context,
        lastTopic: 'inventory',
        previousQuestion: low.length > 0 ? 'offer_low_stock' : undefined,
        candidateRecords: low.map((i) => ({ entity: 'item' as const, id: i.id, label: i.name })),
        lastAssistantSpeech: msg,
      },
      status: 'ok',
    };
  }

  if (/\bout of stock\b/i.test(normalized)) {
    if (!snapshot.profile.enabledModules.inventory) {
      const msg = 'Inventory module is disabled for this business profile.';
      return { replyText: msg, spokenText: msg, nextContext: context, status: 'clarify' };
    }
    const oos = dash.outOfStockItems;
    const msg =
      oos.length > 0
        ? `Out of stock items: ${oos.map((i) => i.name).join(', ')}.`
        : 'No items are currently out of stock.';
    return { replyText: msg, spokenText: msg, navigateTo: 'inventory', nextContext: { ...context, lastAssistantSpeech: msg }, status: 'ok' };
  }

  if (/\bdamaged stock\b/i.test(normalized)) {
    const matched = matchCatalogItems(normalized, snapshot.catalog);
    const qty = extractAmounts(normalized)[0];
    if (matched.length === 0 || !qty) {
      const ask = 'Which damaged product and quantity should I record?';
      return {
        replyText: ask,
        spokenText: ask,
        nextContext: {
          ...context,
          slotFilling: {
            intent: 'damaged_stock',
            missingSlots: [matched.length === 0 ? 'item' : '', !qty ? 'quantity' : ''].filter(Boolean),
            collected: { itemId: matched[0]?.id, quantity: qty },
          },
        },
        status: 'clarify',
      };
    }
    const item = matched[0];
    const ask = `Record ${qty} ${item.unit} of ${item.name} as damaged stock?`;
    return {
      replyText: ask,
      spokenText: ask,
      nextContext: {
        ...context,
        pendingOperation: {
          id: `op_${Date.now()}`,
          type: 'adjust_stock',
          summary: `Damaged stock: ${item.name} (-${qty} ${item.unit})`,
          promptSpeech: ask,
          payload: {
            itemId: item.id,
            itemName: item.name,
            unit: item.unit,
            quantity: qty,
            type: 'damaged',
            reason: 'Damaged stock via voice',
          },
        },
      },
      status: 'confirm',
    };
  }

  if (/\bstock\b.*\b(increase|add|restock)\b|\b(increase|add)\b.*\bstock\b/i.test(normalized)) {
    const matched = matchCatalogItems(normalized, snapshot.catalog);
    const qty = extractAmounts(normalized)[0];
    if (matched.length === 0 || !qty) {
      const msg = 'Please specify the product name and quantity to increase stock.';
      return { replyText: msg, spokenText: msg, nextContext: context, status: 'clarify' };
    }
    const item = matched[0];
    const ask = `${item.name} stock-ah ${qty} ${item.unit} increase pannalama ${h}? (Current: ${item.stock} ${item.unit})`;
    return {
      replyText: ask,
      spokenText: ask,
      nextContext: {
        ...context,
        pendingOperation: {
          id: `op_${Date.now()}`,
          type: 'adjust_stock',
          summary: `Increase ${item.name} by +${qty} ${item.unit}`,
          promptSpeech: ask,
          payload: {
            itemId: item.id,
            itemName: item.name,
            unit: item.unit,
            quantity: qty,
            type: 'stock_in',
            reason: 'Voice stock-in adjustment',
          },
        },
      },
      status: 'confirm',
    };
  }

  if (/\bstock\b.*\b(evlo|check|balance|irukku|kaattu|show)\b/i.test(normalized)) {
    const matched = matchCatalogItems(normalized, snapshot.catalog);
    if (matched.length === 0) {
      const msg = 'Which product stock would you like me to check?';
      return { replyText: msg, spokenText: msg, nextContext: context, status: 'clarify' };
    }
    const item = matched[0];
    const msg = `${item.name} current stock ${item.stock} ${item.unit} irukku ${h} (Selling price ${formatINR(item.sellingPrice)}/${item.unit}).`;
    return {
      replyText: msg,
      spokenText: msg,
      // Preserve active draftBill while showing stock info
      uiActions: /\b(kaattu|show|open)\b/i.test(normalized)
        ? [{ type: 'NAVIGATE_TO_MODULE', module: 'inventory', subTab: 'inventory' }]
        : undefined,
      nextContext: { ...context, selectedItemId: item.id, lastTopic: 'inventory', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  // 12. Customer & Supplier Queries + Payments (or binding customer + items into live billing!)
  const matchedCustomer = findCustomerInText(normalized, snapshot.customers);
  if (matchedCustomer) {
    const inlineSegments = parseMultipleBillSegments(normalized, snapshot.catalog);
    const wantsBillingForCustomer =
      !/\b(details|balance|history|payment received|paid|received)\b/i.test(normalized) &&
      (/\b(bill|invoice|create pannu|add pannu)\b/i.test(normalized) ||
        inlineSegments.length > 0 ||
        context.lastTopic === 'billing' ||
        context.activeSection === 'billing');

    if (wantsBillingForCustomer) {
      for (const seg of inlineSegments) {
        if (snapshot.profile.enabledModules.inventory && seg.item.trackInventory && seg.item.stock < seg.quantity) {
          const msg = `Insufficient stock for ${seg.item.name}. Available: ${seg.item.stock} ${seg.item.unit}.`;
          return { replyText: msg, spokenText: msg, nextContext: context, status: 'error' };
        }
      }
      const baseDraft: DraftBillState = context.draftBill ?? {
        customerName: matchedCustomer.name,
        paymentMethod: 'cash',
        discountPercent: 0,
        items: [],
      };
      const nextItems = [...baseDraft.items];
      const uiActions: UIAction[] = [
        { type: 'NAVIGATE_TO_MODULE', module: 'sales_billing', subTab: 'new_bill' },
        { type: 'OPEN_FORM', form: 'new_invoice' },
        { type: 'SELECT_RECORD', entity: 'customer', id: matchedCustomer.id, label: matchedCustomer.name },
        { type: 'UPDATE_FORM_FIELD', form: 'new_invoice', field: 'customerId', value: matchedCustomer.id },
      ];
      for (const seg of inlineSegments) {
        const idx = nextItems.findIndex((i) => i.itemId === seg.item.id);
        if (idx >= 0) {
          nextItems[idx] = {
            ...nextItems[idx],
            quantity: round2(nextItems[idx].quantity + seg.quantity),
            unitPrice: seg.customPrice ?? nextItems[idx].unitPrice,
          };
        } else {
          nextItems.push({
            itemId: seg.item.id,
            name: seg.item.name,
            unit: seg.item.unit,
            quantity: seg.quantity,
            unitPrice: seg.customPrice ?? seg.item.sellingPrice,
            gstRate: seg.item.gstRate,
          });
        }
        uiActions.push({
          type: 'ADD_FORM_ITEM',
          itemId: seg.item.id,
          name: seg.item.name,
          unit: seg.item.unit,
          quantity: seg.quantity,
          unitPrice: seg.customPrice ?? seg.item.sellingPrice,
          gstRate: seg.item.gstRate,
        });
      }
      uiActions.push({ type: 'FOCUS_FIELD', field: 'items' });
      const nextDraft: DraftBillState = {
        ...baseDraft,
        customerId: matchedCustomer.id,
        customerName: matchedCustomer.name,
        items: nextItems,
      };
      if (inlineSegments.length > 0) {
        const { totals } = buildDraftBillSummary(nextDraft, snapshot);
        const addedList = inlineSegments.map((s) => `${s.quantity} ${s.item.unit} ${s.item.name}`).join(', ');
        const msg = tMsg(lang, h, {
          ta: `${matchedCustomer.name}-க்கு ${addedList} சேர்த்துட்டேன். மொத்தம் ${formatINR(totals.grandTotal)}. வேற ஏதாவது சேர்க்கணுமா?`,
          tanglish: `${matchedCustomer.name}-ku ${addedList} add panniten {h}. Subtotal ${formatINR(totals.grandTotal)}. Vera edhavadhu serkkanuma?`,
          en: `Added ${addedList} for ${matchedCustomer.name}. Subtotal is ${formatINR(totals.grandTotal)}. Anything else to add?`,
        });
        return {
          replyText: msg,
          spokenText: msg,
          navigateTo: 'billing',
          uiActions,
          nextContext: {
            ...context,
            activeSection: 'billing',
            selectedCustomerId: matchedCustomer.id,
            selectedItemId: inlineSegments[inlineSegments.length - 1].item.id,
            draftBill: nextDraft,
            lastTopic: 'billing',
            lastAssistantSpeech: msg,
          },
          status: 'ok',
        };
      }
      const msg = tMsg(lang, h, {
        ta: `${matchedCustomer.name} தேர்வு செஞ்சிட்டேன். என்ன பொருட்கள் சேர்க்கணும்?`,
        tanglish: `${matchedCustomer.name} select panniten {h}. Enna items add pannanum?`,
        en: `Selected ${matchedCustomer.name} for this invoice. What products or services should I add?`,
      });
      return {
        replyText: msg,
        spokenText: msg,
        navigateTo: 'billing',
        uiActions,
        nextContext: {
          ...context,
          activeSection: 'billing',
          selectedCustomerId: matchedCustomer.id,
          draftBill: nextDraft,
          lastTopic: 'billing',
          lastAssistantSpeech: msg,
        },
        status: 'ok',
      };
    }

    if (/\b(payment received|paid|kitta.*received|received)\b/i.test(normalized)) {
      const amt = extractAmounts(normalized)[0];
      if (!amt) {
        const msg = `How much payment did ${matchedCustomer.name} pay?`;
        return { replyText: msg, spokenText: msg, nextContext: { ...context, selectedCustomerId: matchedCustomer.id }, status: 'clarify' };
      }
      const method = (detectPaymentMethod(normalized) ?? 'cash') as Exclude<PaymentMethod, 'credit'>;
      const ask = `${matchedCustomer.name} kitta ${formatINR(amt)} (${method.toUpperCase()}) payment record pannalama ${h}?`;
      return {
        replyText: ask,
        spokenText: ask,
        nextContext: {
          ...context,
          selectedCustomerId: matchedCustomer.id,
          pendingOperation: {
            id: `op_${Date.now()}`,
            type: 'customer_payment',
            summary: `Collect ${formatINR(amt)} from ${matchedCustomer.name}`,
            promptSpeech: ask,
            payload: { customerId: matchedCustomer.id, customerName: matchedCustomer.name, amount: amt, method },
          },
        },
        status: 'confirm',
      };
    }

    if (/\b(purchase history|invoice history|history)\b/i.test(normalized)) {
      const invs = snapshot.sales.filter((s) => s.customerId === matchedCustomer.id);
      const msg =
        invs.length > 0
          ? `${matchedCustomer.name} has ${invs.length} invoice(s): ${invs.slice(0, 3).map((i) => `${i.invoiceNumber} (${formatINR(i.grandTotal)})`).join(', ')}.`
          : `${matchedCustomer.name} has no recorded invoices yet.`;
      return { replyText: msg, spokenText: msg, nextContext: { ...context, selectedCustomerId: matchedCustomer.id, lastAssistantSpeech: msg }, status: 'ok' };
    }

    const msg = `${matchedCustomer.name} (${matchedCustomer.phone}) — Pending balance: ${formatINR(matchedCustomer.outstanding)}.`;
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: /\b(details|kaattu|open|show)\b/i.test(normalized) ? 'parties' : undefined,
      uiActions: /\b(details|kaattu|open|show)\b/i.test(normalized)
        ? [
            { type: 'NAVIGATE_TO_MODULE', module: 'customers', subTab: 'customers' },
            { type: 'OPEN_RECORD', entity: 'customer', id: matchedCustomer.id },
          ]
        : undefined,
      nextContext: { ...context, selectedCustomerId: matchedCustomer.id, lastTopic: 'customer', lastAssistantSpeech: msg },
      dataCard: {
        title: matchedCustomer.name,
        metrics: [
          { label: 'Phone', value: matchedCustomer.phone },
          { label: 'Outstanding', value: formatINR(matchedCustomer.outstanding) },
        ],
      },
      status: 'ok',
    };
  }

  const matchedSupplier = findSupplierInText(normalized, snapshot.suppliers);
  if (matchedSupplier || /\bsupplier payment\b|\bpurchase history\b/i.test(normalized)) {
    const sup =
      matchedSupplier ??
      (context.selectedSupplierId
        ? snapshot.suppliers.find((s) => s.id === context.selectedSupplierId)
        : snapshot.suppliers[0]);

    if (sup) {
      if (/\bsupplier payment\b/i.test(normalized)) {
        const amt = extractAmounts(normalized)[0] ?? sup.outstanding;
        if (!amt || amt <= 0) {
          const msg = `${sup.name} has zero pending payable. Please specify an amount to pay.`;
          return { replyText: msg, spokenText: msg, nextContext: context, status: 'clarify' };
        }
        const method = (detectPaymentMethod(normalized) ?? 'bank') as Exclude<PaymentMethod, 'credit'>;
        const ask = `${sup.name}-ku ${formatINR(amt)} supplier payment record pannalama ${h}?`;
        return {
          replyText: ask,
          spokenText: ask,
          nextContext: {
            ...context,
            selectedSupplierId: sup.id,
            pendingOperation: {
              id: `op_${Date.now()}`,
              type: 'supplier_payment',
              summary: `Pay ${formatINR(amt)} to ${sup.name}`,
              promptSpeech: ask,
              payload: { supplierId: sup.id, supplierName: sup.name, amount: amt, method },
            },
          },
          status: 'confirm',
        };
      }
      if (/\bpurchase history\b/i.test(normalized)) {
        const purs = snapshot.purchases.filter((p) => p.supplierId === sup.id);
        const msg =
          purs.length > 0
            ? `${sup.name} purchase history: ${purs.slice(0, 3).map((p) => `${p.purchaseNumber} (${formatINR(p.grandTotal)})`).join(', ')}.`
            : `No purchases recorded for ${sup.name} yet.`;
        return { replyText: msg, spokenText: msg, nextContext: { ...context, selectedSupplierId: sup.id, lastAssistantSpeech: msg }, status: 'ok' };
      }

      const msg = `${sup.name} (${sup.phone}) — Pending payable: ${formatINR(sup.outstanding)}.`;
      return {
        replyText: msg,
        spokenText: msg,
        nextContext: { ...context, selectedSupplierId: sup.id, lastTopic: 'supplier', lastAssistantSpeech: msg },
        status: 'ok',
      };
    }
  }

  // 13. Expenses Recording (supports Petrol/Diesel -> Fuel)
  if (/\b(expense|petrol|diesel)\b/i.test(normalized) && /\b(add|record|enter|pannu)\b/i.test(normalized)) {
    const nums = extractAmounts(normalized);
    const amount = nums[0];
    const knownCats = ['Rent', 'Salary', 'Electricity', 'Transport', 'Fuel', 'Maintenance', 'Office', 'Packaging'];
    const foundCat = /\b(petrol|diesel)\b/i.test(normalized)
      ? 'Fuel'
      : knownCats.find((c) => normalized.includes(c.toLowerCase()));

    if (!foundCat || !amount) {
      const msg = tMsg(lang, h, {
        ta: 'என்ன செலவு மற்றும் தொகை எவ்வளவு என்பதைச் சொல்லுங்கள்?',
        tanglish: 'Enna expense {h}? Amount evlo?',
        en: 'What is the expense category and amount?',
      });
      return {
        replyText: msg,
        spokenText: msg,
        navigateTo: 'finance',
        uiActions: [
          { type: 'NAVIGATE_TO_MODULE', module: 'expenses', subTab: 'expenses' },
          { type: 'OPEN_FORM', form: 'new_expense' },
        ],
        nextContext: {
          ...context,
          slotFilling: {
            intent: 'add_expense',
            missingSlots: [!foundCat ? 'category' : '', !amount ? 'amount' : ''].filter(Boolean),
            collected: { category: foundCat, amount },
          },
        },
        status: 'clarify',
      };
    }

    const method = (detectPaymentMethod(normalized) ?? 'cash') as Exclude<PaymentMethod, 'credit'>;
    const ask = tMsg(lang, h, {
      ta: `சரிங்க, ${formatINR(amount)} ${foundCat} செலவு பதிவு பண்ணலாமா?`,
      tanglish: `Seringa, ${formatINR(amount)} ${foundCat} expense add pannalama {h}?`,
      en: `Sure, should I record a ${foundCat} expense of ${formatINR(amount)}?`,
    });
    return {
      replyText: ask,
      spokenText: ask,
      navigateTo: 'finance',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'expenses', subTab: 'expenses' },
        { type: 'OPEN_FORM', form: 'new_expense' },
        { type: 'UPDATE_FORM_FIELD', form: 'new_expense', field: 'category', value: foundCat },
        { type: 'UPDATE_FORM_FIELD', form: 'new_expense', field: 'amount', value: String(amount) },
        { type: 'REQUEST_CONFIRMATION', summary: `${foundCat} expense ${formatINR(amount)}` },
      ],
      nextContext: {
        ...context,
        pendingOperation: {
          id: `op_${Date.now()}`,
          type: 'record_expense',
          summary: `${foundCat} expense ${formatINR(amount)} (${method.toUpperCase()})`,
          promptSpeech: ask,
          payload: { category: foundCat, description: `${foundCat} expense (Voice)`, amount, method },
        },
      },
      status: 'confirm',
    };
  }

  // 14. Quotations
  if (/\b(quotation|estimate)\b/i.test(normalized) && /\b(create|new|pannu)\b/i.test(normalized)) {
    const cust = matchedCustomer ?? snapshot.customers[0];
    const defaultItem = snapshot.catalog[0];
    if (defaultItem && context.draftBill && context.draftBill.items.length > 0) {
      const res = createQuotationTransaction(snapshot, {
        customerId: cust?.id,
        customerName: cust?.name,
        validUntil: getDateOffsetISO(7),
        items: context.draftBill.items.map((i) => ({ itemId: i.itemId, quantity: i.quantity, unitPrice: i.unitPrice })),
        channel: 'voice',
      });
      const msg = `Quotation ${res.quotation.quotationNumber} created for ${res.quotation.customerName} (${formatINR(res.quotation.grandTotal)}).`;
      return {
        replyText: msg,
        spokenText: msg,
        nextSnapshot: res.next,
        navigateTo: 'billing',
        uiActions: [{ type: 'NAVIGATE_TO_MODULE', module: 'quotations', subTab: 'quotations' }],
        nextContext: { ...context, draftBill: undefined, lastAssistantSpeech: msg },
        status: 'ok',
      };
    }
    const msg = 'Opened Quotations & Estimates form. Select customer and items to create a quotation.';
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'billing',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'quotations', subTab: 'new_bill' },
        { type: 'CREATE_DRAFT', workflow: 'quotation' },
        { type: 'OPEN_FORM', form: 'new_quotation' },
      ],
      nextContext: { ...context, activeSection: 'billing', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  // 15. Interactive Voice Billing Workflow
  if (
    /\b(new bill|new service invoice|gst invoice create|create bill|create a bill|bill create|new invoice|open invoice|create a new invoice|bill ready pannu|ready pannu bill|start billing)\b/i.test(
      normalized,
    ) ||
    /^(?:\d+\s+)?bill\s+(?:ready\s+pannu|create\s+pannu|open\s+pannu|pannu)$/i.test(normalized)
  ) {
    const draft: DraftBillState = context.draftBill ?? {
      customerName: 'Walk-in Customer',
      paymentMethod: 'cash',
      discountPercent: 0,
      items: [],
    };
    const msg = tMsg(lang, h, {
      ta: 'சரிங்க, பில்லிங் பக்கத்தை திறந்துட்டேன். யாருக்கு பில் போடணும்?',
      tanglish: 'Seringa, pudhu bill form open panniten {h}. Yaaruku bill podanum?',
      en: 'Opened the New Invoice form. Who is this invoice for?',
    });
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'billing',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'sales_billing', subTab: 'new_bill' },
        { type: 'CREATE_DRAFT', workflow: 'invoice' },
        { type: 'OPEN_FORM', form: 'new_invoice' },
        { type: 'FOCUS_FIELD', field: 'customerId' },
      ],
      nextContext: { ...context, activeSection: 'billing', draftBill: draft, lastTopic: 'billing', lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  if (/\b(invoice print|print invoice|print bill)\b/i.test(normalized)) {
    const msg = 'Opening invoice print preview.';
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'billing',
      triggerPrintInvoice: true,
      nextContext: { ...context, lastAssistantSpeech: msg },
      status: 'ok',
    };
  }

  // Draft bill modifications: discount, payment method, remove item, quantity change, add items, confirm
  const currentDraft: DraftBillState = context.draftBill ?? {
    customerName: 'Walk-in Customer',
    paymentMethod: 'cash',
    discountPercent: 0,
    items: [],
  };

  if (/\bdiscount kudu|give discount|percent discount\b/i.test(normalized)) {
    const pct = extractAmounts(normalized)[0];
    if (pct !== undefined && pct >= 0 && pct <= 100) {
      const nextDraft = { ...currentDraft, discountPercent: pct };
      const { totals } = buildDraftBillSummary(nextDraft, snapshot);
      const msg = `${pct}% discount apply panniten ${h}. Updated bill total ${formatINR(totals.grandTotal)}.`;
      return {
        replyText: msg,
        spokenText: msg,
        nextContext: { ...context, draftBill: nextDraft, lastTopic: 'billing', lastAssistantSpeech: msg },
        status: 'ok',
      };
    }
  }

  if (/\b(remove pannu|remove|last item remove)\b/i.test(normalized)) {
    if (/\b(?:last item|it|that)\b/i.test(normalized) && currentDraft.items.length > 0) {
      const target = currentDraft.items[currentDraft.items.length - 1];
      const nextItems = currentDraft.items.slice(0, -1);
      const nextDraft = { ...currentDraft, items: nextItems };
      const { totals } = buildDraftBillSummary(nextDraft, snapshot);
      const msg = `${target.name} bill-la irundhu remove panniten ${h}. Current total ${formatINR(totals.grandTotal)}.`;
      return {
        replyText: msg,
        spokenText: msg,
        uiActions: [{ type: 'REMOVE_FORM_ITEM', itemId: target.itemId }],
        nextContext: { ...context, draftBill: nextDraft, lastTopic: 'billing', lastAssistantSpeech: msg },
        status: 'ok',
      };
    }
    const matched = matchCatalogItems(normalized, snapshot.catalog);
    if (matched.length > 0 && currentDraft.items.length > 0) {
      const target = matched[0];
      const nextItems = currentDraft.items.filter((i) => i.itemId !== target.id);
      const nextDraft = { ...currentDraft, items: nextItems };
      const { totals } = buildDraftBillSummary(nextDraft, snapshot);
      const msg = `${target.name} bill-la irundhu remove panniten ${h}. Current total ${formatINR(totals.grandTotal)}.`;
      return {
        replyText: msg,
        spokenText: msg,
        uiActions: [{ type: 'REMOVE_FORM_ITEM', itemId: target.id }],
        nextContext: { ...context, draftBill: nextDraft, lastTopic: 'billing', lastAssistantSpeech: msg },
        status: 'ok',
      };
    }
  }

  if (/\b(quantity|change pannu|update quantity)\b/i.test(normalized)) {
    const matched = matchCatalogItems(normalized, snapshot.catalog);
    const qty = extractAmounts(normalized)[0];
    if (matched.length > 0 && qty && qty > 0) {
      const target = matched[0];
      const exists = currentDraft.items.some((i) => i.itemId === target.id);
      const nextItems = exists
        ? currentDraft.items.map((i) => (i.itemId === target.id ? { ...i, quantity: qty } : i))
        : [
            ...currentDraft.items,
            {
              itemId: target.id,
              name: target.name,
              unit: target.unit,
              quantity: qty,
              unitPrice: target.sellingPrice,
              gstRate: target.gstRate,
            },
          ];
      const nextDraft = { ...currentDraft, items: nextItems };
      const { totals } = buildDraftBillSummary(nextDraft, snapshot);
      const msg = `${target.name} quantity ${qty} ${target.unit}-ah change panniten ${h}. Subtotal ${formatINR(totals.grandTotal)}.`;
      return {
        replyText: msg,
        spokenText: msg,
        uiActions: [
          exists
            ? { type: 'UPDATE_FORM_FIELD', form: 'new_invoice', field: `itemQty:${target.id}`, value: qty }
            : {
                type: 'ADD_FORM_ITEM',
                itemId: target.id,
                name: target.name,
                unit: target.unit,
                quantity: qty,
                unitPrice: target.sellingPrice,
                gstRate: target.gstRate,
              },
        ],
        nextContext: {
          ...context,
          selectedItemId: target.id,
          draftBill: nextDraft,
          lastTopic: 'billing',
          lastAssistantSpeech: msg,
        },
        status: 'ok',
      };
    }
    const ask = tMsg(lang, h, {
      ta: 'எந்த பொருளின் அளவை மாற்ற வேண்டும்? எவ்வளவு அளவு வேண்டும்?',
      tanglish: 'Endha item quantity change pannanum matrum evlo venum {h}? (e.g. "Rice 3 kilo change pannu")',
      en: 'Which product quantity would you like to change, and to what amount?',
    });
    return {
      replyText: ask,
      spokenText: ask,
      nextContext: { ...context, lastTopic: 'billing', lastAssistantSpeech: ask },
      status: 'clarify',
    };
  }

  // Follow-up repeat-add on last item (e.g., "Innum rendu add pannu", "Add 2 more")
  if (/\b(innum|more|again|extra)\b/i.test(normalized) && /\b(add pannu|add)\b/i.test(normalized)) {
    const qty = extractAmounts(normalized)[0] ?? 1;
    const matched = matchCatalogItems(normalized, snapshot.catalog);
    const target =
      matched[0] ??
      (currentDraft.items.length > 0
        ? snapshot.catalog.find((c) => c.id === currentDraft.items[currentDraft.items.length - 1].itemId)
        : context.selectedItemId
          ? snapshot.catalog.find((c) => c.id === context.selectedItemId)
          : undefined);

    if (!target) {
      const msg = 'Endha product add pannanum? Product name matrum quantity sollunga.';
      return { replyText: msg, spokenText: msg, nextContext: context, status: 'clarify' };
    }
    if (snapshot.profile.enabledModules.inventory && target.trackInventory) {
      const existingQty = currentDraft.items.find((i) => i.itemId === target.id)?.quantity ?? 0;
      if (target.stock < existingQty + qty) {
        const msg = `Insufficient stock for ${target.name}. Available: ${target.stock} ${target.unit}.`;
        return { replyText: msg, spokenText: msg, nextContext: context, status: 'error' };
      }
    }
    const nextItems = [...currentDraft.items];
    const idx = nextItems.findIndex((i) => i.itemId === target.id);
    if (idx >= 0) {
      nextItems[idx] = { ...nextItems[idx], quantity: round2(nextItems[idx].quantity + qty) };
    } else {
      nextItems.push({
        itemId: target.id,
        name: target.name,
        unit: target.unit,
        quantity: qty,
        unitPrice: target.sellingPrice,
        gstRate: target.gstRate,
      });
    }
    const nextDraft = { ...currentDraft, items: nextItems };
    const { totals } = buildDraftBillSummary(nextDraft, snapshot);
    const msg = `Innum ${qty} ${target.unit} ${target.name} add panniten ${h}. Subtotal ${formatINR(totals.grandTotal)}.`;
    return {
      replyText: msg,
      spokenText: msg,
      navigateTo: 'billing',
      uiActions: [
        { type: 'NAVIGATE_TO_MODULE', module: 'sales_billing', subTab: 'new_bill' },
        {
          type: 'ADD_FORM_ITEM',
          itemId: target.id,
          name: target.name,
          unit: target.unit,
          quantity: qty,
          unitPrice: target.sellingPrice,
          gstRate: target.gstRate,
        },
      ],
      nextContext: {
        ...context,
        activeSection: 'billing',
        selectedItemId: target.id,
        draftBill: nextDraft,
        lastTopic: 'billing',
        lastAssistantSpeech: msg,
      },
      status: 'ok',
    };
  }

  if (/\b(bill total sollu|draft total|current bill|how much is the total)\b/i.test(normalized)) {
    if (currentDraft.items.length === 0) {
      if (/\bhow much is the total\b/i.test(normalized)) {
        const msg = `There is no active draft invoice right now, ${h}. Today's recorded sales total is ${formatINR(dash.todaySales)}.`;
        return {
          replyText: msg,
          spokenText: msg,
          nextContext: { ...context, lastAssistantSpeech: msg },
          status: 'ok',
        };
      }
      const msg = 'Your draft bill is currently empty. Tell me items to add first.';
      return { replyText: msg, spokenText: msg, nextContext: context, status: 'clarify' };
    }
    const { totals } = buildDraftBillSummary(currentDraft, snapshot);
    const msg = `Current draft bill has ${currentDraft.items.length} item(s). Grand total is ${formatINR(totals.grandTotal)}, ${h}.`;
    return { replyText: msg, spokenText: msg, nextContext: { ...context, lastAssistantSpeech: msg }, status: 'ok' };
  }

  // Add items to draft bill (also works seamlessly without "add pannu" while inside active invoice workflow!)
  if (
    (/\badd pannu|add\b/i.test(normalized) || context.lastTopic === 'billing' || context.activeSection === 'billing') &&
    !/\b(expense|confirm|payment)\b/i.test(normalized)
  ) {
    const segments = parseMultipleBillSegments(normalized, snapshot.catalog);
    if (segments.length > 0) {
      // Check stock before adding
      for (const seg of segments) {
        if (snapshot.profile.enabledModules.inventory && seg.item.trackInventory && seg.item.stock < seg.quantity) {
          const msg = `Insufficient stock for ${seg.item.name}. Available: ${seg.item.stock} ${seg.item.unit}.`;
          return { replyText: msg, spokenText: msg, nextContext: context, status: 'error' };
        }
      }
      const nextItems = [...currentDraft.items];
      const uiActions: UIAction[] = [
        { type: 'NAVIGATE_TO_MODULE', module: 'sales_billing', subTab: 'new_bill' },
        { type: 'OPEN_FORM', form: 'new_invoice' },
      ];
      for (const seg of segments) {
        const idx = nextItems.findIndex((i) => i.itemId === seg.item.id);
        if (idx >= 0) {
          nextItems[idx] = {
            ...nextItems[idx],
            quantity: round2(nextItems[idx].quantity + seg.quantity),
            unitPrice: seg.customPrice ?? nextItems[idx].unitPrice,
          };
        } else {
          nextItems.push({
            itemId: seg.item.id,
            name: seg.item.name,
            unit: seg.item.unit,
            quantity: seg.quantity,
            unitPrice: seg.customPrice ?? seg.item.sellingPrice,
            gstRate: seg.item.gstRate,
          });
        }
        uiActions.push({
          type: 'ADD_FORM_ITEM',
          itemId: seg.item.id,
          name: seg.item.name,
          unit: seg.item.unit,
          quantity: seg.quantity,
          unitPrice: seg.customPrice ?? seg.item.sellingPrice,
          gstRate: seg.item.gstRate,
        });
      }
      const nextDraft = { ...currentDraft, items: nextItems };
      const { totals } = buildDraftBillSummary(nextDraft, snapshot);
      const addedList = segments
        .map((s) => `${s.item.name} ${s.quantity} ${s.item.unit}`)
        .join(', ');
      const msg = `${addedList} add panniten ${h}. Subtotal ${formatINR(totals.grandTotal)}.`;
      return {
        replyText: msg,
        spokenText: msg,
        navigateTo: 'billing',
        uiActions,
        nextContext: { ...context, activeSection: 'billing', draftBill: nextDraft, lastTopic: 'billing', lastAssistantSpeech: msg },
        dataCard: {
          title: 'Active Draft Bill',
          metrics: [
            ...nextDraft.items.map((it) => ({
              label: `${it.name} (${it.quantity} ${it.unit})`,
              value: formatINR(round2(it.quantity * it.unitPrice)),
            })),
            { label: 'Total', value: formatINR(totals.grandTotal) },
          ],
        },
        status: 'ok',
      };
    }
  }

  // Confirm bill or set payment method on draft bill
  const payMethod = detectPaymentMethod(normalized);
  if (/\bbill confirm|confirm bill|payment record pannu\b/i.test(normalized) || (payMethod && context.draftBill && context.draftBill.items.length > 0)) {
    if (!context.draftBill || context.draftBill.items.length === 0) {
      const msg = 'No items in the draft bill yet. Add items like "2 kilo rice add pannu" first.';
      return { replyText: msg, spokenText: msg, nextContext: context, status: 'clarify' };
    }
    const nextDraft: DraftBillState = {
      ...context.draftBill,
      paymentMethod: payMethod ?? context.draftBill.paymentMethod,
    };
    const { totals } = buildDraftBillSummary(nextDraft, snapshot);
    const wantsConfirmNow = /\bconfirm\b/i.test(normalized);
    if (wantsConfirmNow || snapshot.profile.securitySettings.requireConfirmationForFinance) {
      const ask = tMsg(lang, h, {
        ta: `${nextDraft.paymentMethod.toUpperCase()} மூலம் ${formatINR(totals.grandTotal)} பில் உறுதி செய்யலாமா?`,
        tanglish: `${nextDraft.paymentMethod.toUpperCase()} payment-la ${formatINR(totals.grandTotal)} bill confirm pannalama {h}?`,
        en: `Confirm bill for ${formatINR(totals.grandTotal)} via ${nextDraft.paymentMethod.toUpperCase()}?`,
      });
      return {
        replyText: ask,
        spokenText: ask,
        navigateTo: 'billing',
        uiActions: [
          { type: 'NAVIGATE_TO_MODULE', module: 'sales_billing', subTab: 'new_bill' },
          { type: 'UPDATE_FORM_FIELD', form: 'new_invoice', field: 'paymentMethod', value: nextDraft.paymentMethod },
          { type: 'REQUEST_CONFIRMATION', summary: `Confirm Bill · ${formatINR(totals.grandTotal)}` },
        ],
        nextContext: {
          ...context,
          draftBill: nextDraft,
          lastAssistantSpeech: ask,
          pendingOperation: {
            id: `op_${Date.now()}`,
            type: 'confirm_bill',
            summary: `Confirm Bill (${nextDraft.items.length} items) · ${formatINR(totals.grandTotal)} via ${nextDraft.paymentMethod.toUpperCase()}`,
            promptSpeech: ask,
            payload: { draft: nextDraft },
          },
        },
        status: 'confirm',
      };
    }
  }

  // 16. Fallback / Unrecognized Command
  const fallbackMsg = tMsg(lang, h, {
    ta: 'மன்னிக்கவும் {h}, அந்த கட்டளை எனக்குப் புரியவில்லை. நான் விற்பனை, பில்லிங், ஸ்டாக், செலவு, ஜிஎஸ்டி, லாபம் மற்றும் அறிக்கைகளில் உதவ முடியும்.',
    tanglish: 'Sorry {h}, adhu puriyala. Naan sales billing, stock check, expenses, customer khata, GST, profit reports matrum navigation handle pannuven.',
    en: `I am sorry, ${h}, I do not handle that yet. I can assist you with sales briefings, billing, inventory checks, customers, expenses, GST calculations, reports, and screen navigation.`,
  });
  return {
    replyText: fallbackMsg,
    spokenText: fallbackMsg,
    nextContext: { ...context, lastAssistantSpeech: fallbackMsg },
    status: 'clarify',
  };
}
