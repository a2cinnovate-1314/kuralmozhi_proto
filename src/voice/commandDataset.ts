import type { LanguageCode } from '../types/business';

export interface IntentDatasetEntry {
  intentId: string;
  utterance: string;
  language: LanguageCode;
  requiredEntities: string[];
  contextRequirements: string[];
  uiAction?: string;
  businessFunction: string;
  responseTemplates: string[];
  requiresConfirmation: boolean;
}

interface IntentSpec {
  intentId: string;
  requiredEntities?: string[];
  contextRequirements?: string[];
  uiAction?: string;
  businessFunction: string;
  requiresConfirmation?: boolean;
  utterances: Array<{ text: string; lang?: LanguageCode }>;
  responses: Record<LanguageCode, string[]>;
}

const INTENT_SPECS: IntentSpec[] = [
  {
    intentId: 'GREETING',
    businessFunction: 'greet_and_offer_briefing',
    utterances: [
      { text: 'Hello' },
      { text: 'Hi' },
      { text: 'Hey KuralMozhi' },
      { text: 'Good morning' },
      { text: 'Good afternoon' },
      { text: 'Good evening' },
      { text: 'Hello KuralMozhi' },
      { text: 'Hi KuralMozhi' },
      { text: 'Vanakkam', lang: 'tanglish' },
      { text: 'Vanakkam KuralMozhi', lang: 'tanglish' },
      { text: 'வணக்கம்', lang: 'ta' },
    ],
    responses: {
      en: [
        'Good {timeOfDay}, {h}. Your workspace is ready. Would you like a quick business overview?',
        'Hello, {h}. Systems are synced and live. Shall I brief you on today’s numbers?',
        'At your service, {h}. Everything is online. Would you like today’s summary?',
      ],
      tanglish: [
        'Vanakkam {h}! Workspace ready-ah irukku. Inniku business overview sollattuma?',
        'Hello {h}, ellam ready. Today sales matrum stock briefing venuma?',
        'Sollunga {h}, naan ready-ah irukken. Inniku summary parkalama?',
      ],
      ta: [
        'வணக்கம் {h}! உங்கள் வியாபார டாஷ்போர்டு தயாராக உள்ளது. இன்றைய சுருக்கம் சொல்லட்டுமா?',
        'வணக்கம் {h}, எல்லாம் தயாராக உள்ளது. இன்றைய விற்பனை நிலவரம் பார்க்கலாமா?',
        'நலமுடன் இருக்கிறேன் {h}. இன்று என்ன உதவி வேண்டும்?',
      ],
    },
  },
  {
    intentId: 'ASSISTANT_STATUS',
    businessFunction: 'report_assistant_readiness',
    utterances: [
      { text: 'Are you there?' },
      { text: 'Are you listening?' },
      { text: 'Can you hear me?' },
      { text: 'Are you ready?' },
      { text: 'How are you?' },
      { text: 'You there KuralMozhi?' },
      { text: 'Irukkiya', lang: 'tanglish' },
      { text: 'Kekudha', lang: 'tanglish' },
      { text: 'நீங்க இருக்கீங்களா', lang: 'ta' },
    ],
    responses: {
      en: [
        'Yes, {h}. Right here and listening clearly. What can I handle for you?',
        'Loud and clear, {h}. All 22 modules are online and ready.',
        'Doing well and fully ready, {h}. Go ahead whenever you are ready.',
      ],
      tanglish: [
        'Aamanga {h}, clear-ah kekudhu. Enna pannanum sollunga.',
        'Naan ready-ah irukken {h}. Billing-o report-o edhu venum?',
        'Nalla irukken {h}, listening-la thaan irukken. Sollunga.',
      ],
      ta: [
        'ஆம் {h}, தெளிவாகக் கேட்கிறது. என்ன உதவி வேண்டும் சொல்லுங்கள்.',
        'நான் தயாராக இருக்கிறேன் {h}. எந்த வேலையைத் தொடங்கலாம்?',
        'நலமாக இருக்கிறேன் {h}, உங்கள் கட்டளைக்காகக் காத்திருக்கிறேன்.',
      ],
    },
  },
  {
    intentId: 'IDENTITY',
    businessFunction: 'describe_capabilities',
    utterances: [
      { text: 'Who are you?' },
      { text: 'What is your name?' },
      { text: 'Tell me about yourself' },
      { text: 'What can you do?' },
      { text: 'How can you help me?' },
      { text: 'Introduce yourself' },
      { text: 'KuralMozhi help pannu', lang: 'tanglish' },
      { text: 'Nee yaaru', lang: 'tanglish' },
      { text: 'நீ யார்', lang: 'ta' },
    ],
    responses: {
      en: [
        'I am KuralMozhi, your smart business partner, {h}. I manage billing, inventory, customers, expenses, GST calculations, and real-time reports hands-free.',
        'My name is KuralMozhi, {h}. Think of me as your personal business companion—just speak to create invoices, check profits, track stock, or navigate anywhere.',
        'I am KuralMozhi, {h}. I can brief you on daily performance, prepare bills and quotations, log expenses, monitor low stock, and switch between English, Tamil, and Tanglish.',
      ],
      tanglish: [
        'Naan KuralMozhi, unga smart business partner {h}. Sales billing, stock check, expenses, customer khata, GST matrum reports ellam voice-la handle pannuven.',
        'En peyar KuralMozhi {h}. Bill podaradhu, profit parkaradhu, stock update matrum page navigation ellam voice-laye pannalam.',
        'Naan KuralMozhi {h}. Tamil, Tanglish, English moonulayum unga business-ai manage panna udhavuven.',
      ],
      ta: [
        'நான் குரல்மொழி, உங்கள் வியாபாரத் துணை {h}. பில்லிங், ஸ்டாக், செலவுகள், ஜிஎஸ்டி மற்றும் அறிக்கைகளை குரல் மூலம் நிர்வகிக்க உதவுவேன்.',
        'என் பெயர் குரல்மொழி {h}. விற்பனை, லாபம், வாடிக்கையாளர் கணக்கு அனைத்தையும் ஒரே சொல்லில் கையாள முடியும்.',
        'நான் குரல்மொழி {h}. தமிழ் மற்றும் ஆங்கிலத்தில் உங்கள் வியாபாரத்தை இயக்கத் தயாராக உள்ளேன்.',
      ],
    },
  },
  {
    intentId: 'ACKNOWLEDGEMENT',
    contextRequirements: ['optional:pendingQuestion'],
    businessFunction: 'resolve_contextual_affirmation',
    utterances: [
      { text: 'Okay' },
      { text: 'Alright' },
      { text: 'Sure' },
      { text: 'Yes' },
      { text: 'Go ahead' },
      { text: "That's correct" },
      { text: 'Sounds good' },
      { text: 'Yes please' },
      { text: 'Seri', lang: 'tanglish' },
      { text: 'Aama', lang: 'tanglish' },
      { text: 'சரி', lang: 'ta' },
    ],
    responses: {
      en: [
        'Understood, {h}. What would you like to do next?',
        'Very well, {h}. I am ready for your next instruction.',
        'Right away, {h}. Let me know how I can assist further.',
      ],
      tanglish: [
        'Seringa {h}. Aduthu enna pannanum sollunga.',
        'Purinjidhu {h}. Next command sollunga.',
        'Okay {h}, ready-ah irukken.',
      ],
      ta: [
        'சரி {h}. அடுத்து என்ன செய்ய வேண்டும்?',
        'புரிந்தது {h}. அடுத்த கட்டளையைச் சொல்லுங்கள்.',
        'நல்லது {h}, தொடர்ந்து உதவத் தயாராக உள்ளேன்.',
      ],
    },
  },
  {
    intentId: 'APPRECIATION',
    businessFunction: 'acknowledge_praise',
    utterances: [
      { text: 'Thank you' },
      { text: 'Thanks' },
      { text: 'Well done' },
      { text: 'Good job' },
      { text: 'Excellent' },
      { text: 'Great work' },
      { text: 'Awesome' },
      { text: 'Nandri', lang: 'tanglish' },
      { text: 'Romba nandri', lang: 'tanglish' },
      { text: 'நன்றி', lang: 'ta' },
    ],
    responses: {
      en: [
        'My pleasure, {h}. Always happy to help.',
        'Thank you, {h}. Everything stays updated for you.',
        'Glad to assist, {h}. Anything else on your mind?',
      ],
      tanglish: [
        'Romba santhosham {h}! Vera edhavadhu udhavi venuma?',
        'Always welcome {h}. Eppodhum ready-ah irukken.',
        'Nandri {h}! Innum enna pannalam?',
      ],
      ta: [
        'மிக்க மகிழ்ச்சி {h}! வேறு ஏதாவது உதவி வேண்டுமா?',
        'எப்போதும் உதவத் தயாராக இருக்கிறேன் {h}.',
        'நன்றி {h}! அடுத்து என்ன செய்யலாம்?',
      ],
    },
  },
  {
    intentId: 'CONVERSATION_CONTROL',
    businessFunction: 'control_voice_lifecycle',
    utterances: [
      { text: 'Wait a minute' },
      { text: 'Give me a moment' },
      { text: 'Stop speaking' },
      { text: 'Listen to me' },
      { text: 'Repeat that' },
      { text: 'Say that again' },
      { text: 'Speak slowly' },
      { text: 'Continue' },
      { text: 'Never mind' },
      { text: 'Cancel that' },
      { text: 'Hold on' },
      { text: 'Pause listening' },
      { text: 'Thirumba sollu', lang: 'tanglish' },
      { text: 'Konjam slow-ah pesu', lang: 'tanglish' },
    ],
    responses: {
      en: [
        'Of course, {h}. Take your time—I am right here when you need me.',
        'Stopping playback now, {h}.',
        'Slowing my speaking pace for clarity, {h}.',
        'No problem at all, {h}. Cleared that request.',
      ],
      tanglish: [
        'Seringa {h}, take your time. Naan wait panren.',
        'Audio stop panniten {h}.',
        'Konjam slow-ah pesuren {h}.',
      ],
      ta: [
        'சரி {h}, பொறுமையாகச் சொல்லுங்கள். நான் காத்திருக்கிறேன்.',
        'பேச்சை நிறுத்திவிட்டேன் {h}.',
        'இனி மெதுவாகப் பேசுகிறேன் {h}.',
      ],
    },
  },
  {
    intentId: 'FAREWELL',
    businessFunction: 'close_conversation_session',
    utterances: [
      { text: 'Goodbye' },
      { text: 'Bye' },
      { text: 'See you later' },
      { text: 'Good night' },
      { text: "That's all for today" },
      { text: 'Catch you later' },
      { text: 'Poittu varen', lang: 'tanglish' },
      { text: 'Bye KuralMozhi', lang: 'tanglish' },
      { text: 'போயிட்டு வரேன்', lang: 'ta' },
    ],
    responses: {
      en: [
        'Goodbye, {h}. Have a productive rest of your day.',
        'See you soon, {h}. Your books and drafts remain safely saved.',
        "Good night, {h}. Call on me anytime you're ready.",
      ],
      tanglish: [
        'Poittu vaanga {h}! Unga data ellam safely save aagirukku.',
        'Bye {h}, eppodhu venalum koopidunga.',
      ],
      ta: [
        'சென்று வாருங்கள் {h}! உங்கள் தரவுகள் அனைத்தும் பாதுகாப்பாக உள்ளன.',
        'நல்லது {h}, தேவைப்படும்போது மீண்டும் அழையுங்கள்.',
      ],
    },
  },
  {
    intentId: 'BUSINESS_OVERVIEW',
    businessFunction: 'get_executive_overview',
    uiAction: 'NAVIGATE_TO_MODULE:dashboard',
    utterances: [
      { text: 'Give me a business overview' },
      { text: "Brief me on today's business" },
      { text: 'How is my business doing?' },
      { text: 'Business briefing' },
      { text: 'Daily summary' },
      { text: 'Executive summary' },
      { text: 'Inniku summary sollu', lang: 'tanglish' },
      { text: 'Business epdi pogudhu', lang: 'tanglish' },
      { text: 'இன்றைய சுருக்கம்', lang: 'ta' },
    ],
    responses: {
      en: [
        "Here is today's briefing, {h}: Sales stand at {todaySales} across {billCount} invoices. Gross profit is {grossProfit} and net profit is {netProfit}, with {todayExpenses} in today's expenses. {attentionNote}",
      ],
      tanglish: [
        'Inniku overview {h}: Total sales {todaySales} ({billCount} bills), net profit {netProfit}, expenses {todayExpenses}. {attentionNote}',
      ],
      ta: [
        'இன்றைய சுருக்கம் {h}: மொத்த விற்பனை {todaySales} ({billCount} பில்கள்), நிகர லாபம் {netProfit}, இன்றைய செலவு {todayExpenses}. {attentionNote}',
      ],
    },
  },
  {
    intentId: 'TODAY_SALES',
    businessFunction: 'get_today_sales',
    utterances: [
      { text: "What are today's sales?" },
      { text: 'How much did we earn today?' },
      { text: 'Today total sales' },
      { text: 'How are sales today?' },
      { text: 'Inniku sales evlo?', lang: 'tanglish' },
      { text: 'Inniku evlo sambarichom', lang: 'tanglish' },
      { text: 'இன்னைக்கு சேல்ஸ் எவ்வளவு?', lang: 'ta' },
    ],
    responses: {
      en: [
        "Today's sales total {todaySales} across {billCount} invoices, {h}.",
        'So far today we have recorded {todaySales} from {billCount} bills, {h}.',
      ],
      tanglish: [
        'Inniku unga total sales {todaySales} {h} ({billCount} bills).',
        'Indru ithuvarai {billCount} bill-la {todaySales} sales nadandhirukku {h}.',
      ],
      ta: [
        'இன்னைக்கு உங்களோட மொத்த சேல்ஸ் {todaySales} ({billCount} பில்கள்), {h}.',
      ],
    },
  },
  {
    intentId: 'SALES_COMPARISON',
    businessFunction: 'compare_today_vs_yesterday_sales',
    utterances: [
      { text: "Compare today's and yesterday's sales" },
      { text: 'Did we beat yesterday?' },
      { text: 'Sales compared to yesterday' },
      { text: 'Nethu vida adhigama?', lang: 'tanglish' },
      { text: 'Yesterday sales compare pannu', lang: 'tanglish' },
      { text: 'நேத்தை விட அதிகமா?', lang: 'ta' },
    ],
    responses: {
      en: [
        "Today's sales ({todaySales}) are {diff} ({pct}%) {direction} than yesterday ({yesterdaySales}), {h}.",
      ],
      tanglish: [
        'Nethu sales {yesterdaySales}-ai vida inniku {diff} ({pct}%) {direction} irukku {h}.',
      ],
      ta: [
        'நேற்றைய விற்பனை {yesterdaySales}-ஐ விட இன்று {diff} ({pct}%) {direction} உள்ளது {h}.',
      ],
    },
  },
  {
    intentId: 'TODAY_PROFIT',
    businessFunction: 'get_profit_breakdown',
    utterances: [
      { text: 'What is today’s profit?' },
      { text: "What is today's profit?" },
      { text: 'Show profit breakdown' },
      { text: 'How much profit did we make?' },
      { text: 'Inniku profit evlo', lang: 'tanglish' },
      { text: 'Net profit sollu', lang: 'tanglish' },
      { text: 'லாபம் எவ்வளவு', lang: 'ta' },
    ],
    responses: {
      en: [
        'Revenue is {revenue}, {h}. After {cogs} cost of goods sold, gross profit is {grossProfit}; deducting {opEx} operating expenses leaves net profit at {netProfit} ({margin}% margin).',
      ],
      tanglish: [
        'Revenue {revenue}, Gross Profit {grossProfit}, matrum operating expenses kazhichu Net Profit {netProfit} ({margin}% margin) irukku {h}.',
      ],
      ta: [
        'மொத்த வருவாய் {revenue}, மொத்த லாபம் {grossProfit}, செலவுகள் போக நிகர லாபம் {netProfit} ({margin}%), {h}.',
      ],
    },
  },
  {
    intentId: 'PENDING_PAYMENTS',
    businessFunction: 'list_pending_receivables',
    utterances: [
      { text: 'Show pending payments' },
      { text: 'Who owes us money?' },
      { text: 'Pending customer dues' },
      { text: 'Unpaid customer balances' },
      { text: 'Yaar kitta baaki irukku', lang: 'tanglish' },
      { text: 'Pending payments sollu', lang: 'tanglish' },
      { text: 'பாக்கி எவ்வளவு', lang: 'ta' },
    ],
    responses: {
      en: [
        'Customer receivables currently stand at {receivables}, {h}: {list}. Shall I open the Customers page?',
      ],
      tanglish: [
        'Customer paaki moththam {receivables} irukku {h}: {list}. Customer page open pannattuma?',
      ],
      ta: [
        'வாடிக்கையாளர் பாக்கி மொத்தம் {receivables} {h}: {list}. வாடிக்கையாளர் பக்கத்தைத் திறக்கட்டுமா?',
      ],
    },
  },
  {
    intentId: 'LOW_STOCK',
    businessFunction: 'list_low_stock_items',
    utterances: [
      { text: 'Are any products running low?' },
      { text: 'Check low stock' },
      { text: 'Which products need reordering?' },
      { text: 'Low stock sollu', lang: 'tanglish' },
      { text: 'Kammi stock items kaattu', lang: 'tanglish' },
      { text: 'குறைந்த ஸ்டாக் எது', lang: 'ta' },
    ],
    responses: {
      en: ['{summary} Would you like me to open the Inventory view, {h}?'],
      tanglish: ['{summary} Inventory page kaattattuma {h}?'],
      ta: ['{summary} ஸ்டாக் பக்கத்தைக் காட்டட்டுமா {h}?'],
    },
  },
  {
    intentId: 'OUT_OF_STOCK',
    businessFunction: 'list_out_of_stock_items',
    utterances: [
      { text: 'Show out-of-stock products' },
      { text: 'What is out of stock?' },
      { text: 'Any items finished in stock?' },
      { text: 'Out of stock items sollu', lang: 'tanglish' },
      { text: 'Stock gaali aana items', lang: 'tanglish' },
    ],
    responses: {
      en: ['{summary}'],
      tanglish: ['{summary}'],
      ta: ['{summary}'],
    },
  },
  {
    intentId: 'BEST_SELLING',
    businessFunction: 'list_best_selling_products',
    utterances: [
      { text: 'What are our best-selling products?' },
      { text: 'Top selling products' },
      { text: 'Fast moving items' },
      { text: 'Adhigama vikkura porul enna', lang: 'tanglish' },
      { text: 'Top selling sollu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Our top-performing items are {list}, {h}.'],
      tanglish: ['Adhigama vikkura items {list} {h}.'],
      ta: ['அதிகம் விற்பனையாகும் பொருட்கள் {list}, {h}.'],
    },
  },
  {
    intentId: 'TODAY_EXPENSES',
    businessFunction: 'get_today_expenses',
    utterances: [
      { text: "Show today's expenses" },
      { text: 'How much did we spend today?' },
      { text: 'Today expense total' },
      { text: 'Inniku selavu evlo', lang: 'tanglish' },
      { text: 'Inniku expenses sollu', lang: 'tanglish' },
      { text: 'இன்னைக்கு செலவு எவ்வளவு', lang: 'ta' },
    ],
    responses: {
      en: ["Today's recorded expenses total {todayExpenses}, {h}."],
      tanglish: ['Inniku total expenses {todayExpenses} {h}.'],
      ta: ['இன்றைய மொத்த செலவு {todayExpenses}, {h}.'],
    },
  },
  {
    intentId: 'CASH_BALANCE',
    businessFunction: 'get_cash_bank_balances',
    utterances: [
      { text: 'What is our current cash balance?' },
      { text: 'Cash balance check' },
      { text: 'How much cash and bank balance do we have?' },
      { text: 'Cash balance sollu', lang: 'tanglish' },
      { text: 'Bank balance evlo', lang: 'tanglish' },
    ],
    responses: {
      en: [
        'Your Cash Drawer holds {cash} and Bank Account holds {bank}, bringing total liquid funds to {total}, {h}.',
      ],
      tanglish: [
        'Cash drawer-la {cash}, Bank account-la {bank} irukku {h}. Moththam {total}.',
      ],
      ta: [
        'கேஷ் டிராயரில் {cash} மற்றும் வங்கியில் {bank} உள்ளது (மொத்தம் {total}), {h}.',
      ],
    },
  },
  {
    intentId: 'ATTENTION_ITEMS',
    businessFunction: 'get_prioritized_attention_items',
    utterances: [
      { text: 'Is there anything that needs my attention?' },
      { text: 'What should I focus on today?' },
      { text: 'Any urgent alerts?' },
      { text: 'Priority items today' },
      { text: 'Inniku enna important irukku', lang: 'tanglish' },
      { text: 'Mukkiyamaana alerts sollu', lang: 'tanglish' },
    ],
    responses: {
      en: ['{attentionSummary}'],
      tanglish: ['{attentionSummary}'],
      ta: ['{attentionSummary}'],
    },
  },
  {
    intentId: 'NAV_DASHBOARD',
    uiAction: 'NAVIGATE_TO_MODULE:dashboard',
    businessFunction: 'navigate_dashboard',
    utterances: [
      { text: 'Open the dashboard' },
      { text: 'Go home' },
      { text: 'Home' },
      { text: 'Dashboard' },
      { text: 'Dashboard open pannu', lang: 'tanglish' },
      { text: 'Home page kaattu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened the main business dashboard, {h}.'],
      tanglish: ['Dashboard open panniten {h}.'],
      ta: ['முகப்பு டாஷ்போர்டு திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'NAV_AI_ASSISTANT',
    uiAction: 'NAVIGATE_TO_MODULE:assistant',
    businessFunction: 'navigate_assistant',
    utterances: [
      { text: 'Open assistant' },
      { text: 'Open AI assistant' },
      { text: 'Voice assistant page' },
      { text: 'Assistant open pannu', lang: 'tanglish' },
      { text: 'Voice page kaattu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened the AI Voice Assistant console, {h}.'],
      tanglish: ['AI Assistant page open panniten {h}.'],
      ta: ['குரல் உதவியாளர் பக்கம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'CREATE_BILL',
    uiAction: 'NAVIGATE_TO_MODULE:sales_billing|OPEN_FORM:new_invoice',
    businessFunction: 'start_invoice_workflow',
    utterances: [
      { text: 'Create a new bill' },
      { text: 'Create a bill' },
      { text: 'New invoice' },
      { text: 'Start billing' },
      { text: 'Bill create pannu', lang: 'tanglish' },
      { text: 'Bill podu', lang: 'tanglish' },
      { text: 'Oru bill ready pannu', lang: 'tanglish' },
      { text: 'New invoice open pannu', lang: 'tanglish' },
      { text: 'பில் போடு', lang: 'ta' },
    ],
    responses: {
      en: [
        'Opened the New Invoice workspace, {h}. Which customer is this bill for, or what items should I add?',
        'Billing form is live, {h}. Tell me the customer name and items whenever ready.',
      ],
      tanglish: [
        'Pudhu bill form open panniten {h}. Yaaruku bill podanum matrum enna items serkkanum?',
        'Billing workspace ready {h}! Customer name illa items sollunga.',
      ],
      ta: [
        'பில்லிங் பக்கத்தை திறந்துட்டேன் {h}. யாருக்கு பில் போடணும், என்ன பொருட்கள் சேர்க்கணும்?',
      ],
    },
  },
  {
    intentId: 'ADD_PRODUCT',
    uiAction: 'NAVIGATE_TO_MODULE:products_services|OPEN_FORM:new_product',
    businessFunction: 'open_add_product_form',
    utterances: [
      { text: 'Add a product' },
      { text: 'New product' },
      { text: 'Open products' },
      { text: 'Show products and services' },
      { text: 'Product add pannu', lang: 'tanglish' },
      { text: 'Add a service' },
      { text: 'Service add pannu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened the catalog product form, {h}.'],
      tanglish: ['Product add form open panniten {h}.'],
      ta: ['புதிய பொருள் சேர்க்கும் படிவம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'CREATE_PURCHASE',
    uiAction: 'NAVIGATE_TO_MODULE:purchases|OPEN_FORM:new_purchase',
    businessFunction: 'open_purchase_entry_form',
    utterances: [
      { text: 'Create a purchase order' },
      { text: 'Open purchases' },
      { text: 'Add purchase invoice' },
      { text: 'Purchase entry podu', lang: 'tanglish' },
      { text: 'Purchase entry pannu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened Purchases & Orders, {h}. Select your supplier and items.'],
      tanglish: ['Purchase entry form open panniten {h}. Supplier details select pannunga.'],
      ta: ['கொள்முதல் பதிவுப் படிவம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'OPEN_INVENTORY',
    uiAction: 'NAVIGATE_TO_MODULE:inventory',
    businessFunction: 'navigate_inventory',
    utterances: [
      { text: 'Open inventory' },
      { text: 'Show inventory' },
      { text: 'Check stock list' },
      { text: 'Inventory page kaattu', lang: 'tanglish' },
      { text: 'Stock check pannu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened Inventory & Stock Management, {h}.'],
      tanglish: ['Inventory page open panniten {h}.'],
      ta: ['சரக்கு இருப்புப் பக்கம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'SHOW_CUSTOMERS',
    uiAction: 'NAVIGATE_TO_MODULE:customers',
    businessFunction: 'navigate_customers',
    utterances: [
      { text: 'Show customers' },
      { text: 'Open customers' },
      { text: 'Add customer' },
      { text: 'Customer add pannu', lang: 'tanglish' },
      { text: 'Customers page open pannu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened Customers & Khata directory, {h}.'],
      tanglish: ['Customers page open panniten {h}.'],
      ta: ['வாடிக்கையாளர் பக்கம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'SHOW_SUPPLIERS',
    uiAction: 'NAVIGATE_TO_MODULE:suppliers',
    businessFunction: 'navigate_suppliers',
    utterances: [
      { text: 'Show suppliers' },
      { text: 'Open suppliers' },
      { text: 'Add a supplier' },
      { text: 'Supplier add pannu', lang: 'tanglish' },
      { text: 'Suppliers page kaattu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened Suppliers management, {h}.'],
      tanglish: ['Suppliers page open panniten {h}.'],
      ta: ['சப்ளையர் பக்கம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'RECORD_PAYMENT',
    uiAction: 'NAVIGATE_TO_MODULE:payments|OPEN_FORM:record_payment',
    businessFunction: 'open_payment_form',
    utterances: [
      { text: 'Record a payment' },
      { text: 'Open payments' },
      { text: 'Collect customer payment' },
      { text: 'Payment record pannu', lang: 'tanglish' },
      { text: 'Payments page kaattu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened payment recording, {h}. Tell me the party name and amount paid.'],
      tanglish: ['Payment form open panniten {h}. Party name matrum amount sollunga.'],
      ta: ['பணம் வரவு / செலவு பதிவுப் படிவம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'ADD_INCOME',
    uiAction: 'NAVIGATE_TO_MODULE:income|OPEN_FORM:new_income',
    businessFunction: 'open_income_form',
    utterances: [
      { text: 'Add income' },
      { text: 'Record other income' },
      { text: 'Open income' },
      { text: 'Income add pannu', lang: 'tanglish' },
      { text: 'Income entry podu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened the Other Income entry form, {h}.'],
      tanglish: ['Income entry form open panniten {h}.'],
      ta: ['வருமானப் பதிவுப் படிவம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'ADD_EXPENSE',
    uiAction: 'NAVIGATE_TO_MODULE:expenses|OPEN_FORM:new_expense',
    businessFunction: 'open_or_record_expense',
    requiresConfirmation: true,
    utterances: [
      { text: 'Add an expense' },
      { text: 'Record an expense' },
      { text: 'Open expenses' },
      { text: 'Expense entry pannu', lang: 'tanglish' },
      { text: 'Petrol expense 300 add pannu', lang: 'tanglish' },
      { text: 'Expenses page kaattu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened Expenses, {h}. Tell me the expense category and amount to log it safely.'],
      tanglish: ['Expense form open panniten {h}. Category matrum amount sollunga.'],
      ta: ['செலவு பதிவுப் படிவம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'OPEN_ACCOUNTS_LEDGER',
    uiAction: 'NAVIGATE_TO_MODULE:ledger',
    businessFunction: 'navigate_ledger',
    utterances: [
      { text: 'Show accounts' },
      { text: 'Open ledger' },
      { text: 'Show trial balance' },
      { text: 'Ledger kaattu', lang: 'tanglish' },
      { text: 'Accounts page open pannu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened Accounts Ledger & Trial Balance, {h}.'],
      tanglish: ['Accounts & Ledger page open panniten {h}.'],
      ta: ['கணக்கு லெட்ஜர் பக்கம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'SHOW_GST_REPORT',
    uiAction: 'NAVIGATE_TO_MODULE:gst_tax',
    businessFunction: 'navigate_gst_and_gstr',
    utterances: [
      { text: 'Show the GST report' },
      { text: 'Open GST report' },
      { text: 'Open GST calculator' },
      { text: 'GST calculate pannu', lang: 'tanglish' },
      { text: 'GSTR-1 kaattu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened GST & Tax Preparation with your outward GST summary, {h}.'],
      tanglish: ['GST & Tax report open panniten {h}.'],
      ta: ['ஜிஎஸ்டி மற்றும் வரி அறிக்கை திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'CREATE_QUOTATION',
    uiAction: 'NAVIGATE_TO_MODULE:quotations|OPEN_FORM:new_quotation',
    businessFunction: 'start_quotation_workflow',
    utterances: [
      { text: 'Create a quotation' },
      { text: 'Open quotations' },
      { text: 'Make an estimate' },
      { text: 'Quotation create pannu', lang: 'tanglish' },
      { text: 'Estimate create pannu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened Quotations & Estimates builder, {h}.'],
      tanglish: ['Quotation form open panniten {h}.'],
      ta: ['கொட்டேஷன் படிவம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'SHOW_REPORTS',
    uiAction: 'NAVIGATE_TO_MODULE:reports',
    businessFunction: 'generate_and_open_reports',
    utterances: [
      { text: 'Show monthly reports' },
      { text: 'Open reports' },
      { text: 'Generate sales report' },
      { text: 'Monthly report kaattu', lang: 'tanglish' },
      { text: 'Sales report kaattu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Generated and opened Reports & Analytics, {h}. CSV and Print exports are ready.'],
      tanglish: ['Monthly Reports open panniten {h}.'],
      ta: ['மாதாந்திர அறிக்கைகள் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'OPEN_CALCULATOR',
    uiAction: 'NAVIGATE_TO_MODULE:calculator',
    businessFunction: 'open_smart_calculator',
    utterances: [
      { text: 'Open the calculator' },
      { text: 'Open calculator' },
      { text: 'Start calculator' },
      { text: 'Calculator open pannu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened the Smart Business Calculator, {h}.'],
      tanglish: ['Smart Calculator open panniten {h}.'],
      ta: ['ஸ்மார்ட் கால்குலேட்டர் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'SHOW_STAFF',
    uiAction: 'NAVIGATE_TO_MODULE:staff',
    businessFunction: 'show_staff_directory',
    utterances: [
      { text: 'Show staff' },
      { text: 'Open staff details' },
      { text: 'Add staff member' },
      { text: 'Staff details kaattu', lang: 'tanglish' },
      { text: 'Staff add pannu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened Staff & Permissions directory, {h}.'],
      tanglish: ['Staff details open panniten {h}.'],
      ta: ['ஊழியர்கள் விவரம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'SET_REMINDER',
    uiAction: 'NAVIGATE_TO_MODULE:reminders|OPEN_FORM:new_reminder',
    businessFunction: 'open_reminder_form',
    utterances: [
      { text: 'Set a reminder' },
      { text: 'Open reminders' },
      { text: 'Show alerts' },
      { text: 'Reminder set pannu', lang: 'tanglish' },
      { text: 'Reminders page kaattu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened Alerts & Reminders, {h}.'],
      tanglish: ['Reminders & Alerts open panniten {h}.'],
      ta: ['நினைவூட்டல் பக்கம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'OPEN_SETTINGS',
    uiAction: 'NAVIGATE_TO_MODULE:settings',
    businessFunction: 'navigate_settings',
    utterances: [
      { text: 'Open settings' },
      { text: 'Show settings' },
      { text: 'Business preferences' },
      { text: 'Settings open pannu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Opened Settings & Business Preferences, {h}.'],
      tanglish: ['Settings open panniten {h}.'],
      ta: ['அமைப்புகள் பக்கம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'BACKUP_SECURITY',
    uiAction: 'NAVIGATE_TO_MODULE:security|OPEN_FORM:backup_restore',
    businessFunction: 'open_security_backup',
    utterances: [
      { text: 'Prepare backup' },
      { text: 'Open backup and security' },
      { text: 'Export data backup' },
      { text: 'Backup prepare pannu', lang: 'tanglish' },
      { text: 'Open security', lang: 'en' },
    ],
    responses: {
      en: ['Opened Security & Backup Tools, {h}. You can download a JSON backup anytime.'],
      tanglish: ['Security & Backup open panniten {h}.'],
      ta: ['பாதுகாப்பு மற்றும் பேக்கப் பக்கம் திறக்கப்பட்டது, {h}.'],
    },
  },
  {
    intentId: 'NAV_BACK_AND_CLOSE',
    uiAction: 'NAVIGATE_PREVIOUS|CLOSE_MODAL',
    businessFunction: 'navigate_back_or_close_window',
    utterances: [
      { text: 'Go back' },
      { text: 'Previous page' },
      { text: 'Close this window' },
      { text: 'Close modal' },
      { text: 'Close this form' },
      { text: 'Previous page-ku po', lang: 'tanglish' },
      { text: 'Window close pannu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Done, {h}. Returning cleanly.', 'Closed that window, {h}.'],
      tanglish: ['Seringa {h}, munnadhi page-ku poren.', 'Window close panniten {h}.'],
      ta: ['சரி {h}, முந்தைய பக்கத்திற்குத் திரும்புகிறேன்.'],
    },
  },
  {
    intentId: 'CONTEXTUAL_FOLLOWUP',
    contextRequirements: ['activeWorkflow|lastTopic|candidateRecords'],
    businessFunction: 'resolve_short_contextual_reference',
    utterances: [
      { text: 'Show me' },
      { text: 'That one' },
      { text: 'The first one' },
      { text: 'Add two more' },
      { text: 'Remove it' },
      { text: 'Change the quantity' },
      { text: 'What about yesterday?' },
      { text: 'How much is the total?' },
      { text: 'Continue where we left off' },
      { text: 'Continue billing' },
      { text: 'Innum rendu add pannu', lang: 'tanglish' },
      { text: 'Last item remove pannu', lang: 'tanglish' },
    ],
    responses: {
      en: ['Updating from your active context, {h}.'],
      tanglish: ['Unga current context-la update panniten {h}.'],
      ta: ['தற்போதைய விவரத்தின் அடிப்படையில் புதுப்பித்துவிட்டேன், {h}.'],
    },
  },
  {
    intentId: 'CONFIRM_OR_CANCEL',
    contextRequirements: ['pendingOperation'],
    requiresConfirmation: true,
    businessFunction: 'confirm_or_cancel_pending_transaction',
    utterances: [
      { text: 'Confirm' },
      { text: 'Confirm it' },
      { text: 'Confirm pannu', lang: 'tanglish' },
      { text: 'Yes confirm' },
      { text: 'No' },
      { text: 'Cancel' },
      { text: 'Cancel pannu', lang: 'tanglish' },
      { text: 'Abort' },
      { text: 'ஆமா உறுதி செய்', lang: 'ta' },
      { text: 'வேண்டாம்', lang: 'ta' },
    ],
    responses: {
      en: ['Confirmed and saved to your records, {h}.'],
      tanglish: ['Pathivu pannitten {h}.'],
      ta: ['பதிவு செய்துவிட்டேன், {h}.'],
    },
  },
  {
    intentId: 'LANGUAGE_SWITCH',
    businessFunction: 'switch_assistant_language',
    utterances: [
      { text: 'Switch to Tamil' },
      { text: 'Speak in Tamil' },
      { text: 'Switch to English' },
      { text: 'Speak in English' },
      { text: 'Switch to Tanglish' },
      { text: 'Speak in Tanglish' },
      { text: 'Tamil-la pesu', lang: 'tanglish' },
      { text: 'English-la pesu', lang: 'tanglish' },
      { text: 'தமிழில் பேசு', lang: 'ta' },
    ],
    responses: {
      en: ['Switched to English, {h}. How may I assist?'],
      tanglish: ['Seri {h}, Tanglish-la pesuren.'],
      ta: ['சரி {h}! இனி தமிழில் பேசுகிறேன்.'],
    },
  },
];

// Additional natural business & conversational variations appended cleanly to reach 250+ cataloged utterances
const EXTRA_VARIATIONS: Array<{ intentId: string; phrases: string[]; lang?: LanguageCode }> = [
  {
    intentId: 'BUSINESS_OVERVIEW',
    phrases: [
      "Give me today's status",
      'Status report',
      'What is happening in the shop today?',
      'Morning briefing please',
      'Evening summary please',
      "Give me a quick recap of today's numbers",
      'Business health check',
    ],
  },
  {
    intentId: 'TODAY_SALES',
    phrases: [
      'How many bills did we make today?',
      'Revenue today',
      'What is our daily turnover?',
      'Show sales count today',
      'Tell me today sales figure',
      'Inniku billing total evlo',
    ],
  },
  {
    intentId: 'SALES_COMPARISON',
    phrases: [
      'Did sales improve from yesterday?',
      'Are we ahead of yesterday?',
      'Today vs yesterday revenue',
      'Percentage growth today',
      'How much more than yesterday?',
    ],
  },
  {
    intentId: 'TODAY_PROFIT',
    phrases: [
      'What is our net profit margin?',
      'Gross profit vs net profit',
      'Are we profitable today?',
      'Show P&L summary',
      'Profit and loss overview',
      'What did we earn after expenses?',
    ],
  },
  {
    intentId: 'PENDING_PAYMENTS',
    phrases: [
      'How much money is receivable?',
      'List unpaid invoices',
      'Customer credit balance',
      'Any overdue customer payments?',
      'Tell me total receivables',
      'Collection pending today',
    ],
  },
  {
    intentId: 'LOW_STOCK',
    phrases: [
      'Which items should I purchase soon?',
      'Show stock alerts',
      'Low inventory warning',
      'Anything below minimum stock?',
      'Check stock shortages',
      'Stock kuraiva irukka?',
    ],
  },
  {
    intentId: 'TODAY_EXPENSES',
    phrases: [
      'Any expenses recorded today?',
      'Monthly expenses so far',
      'Highest expense category',
      'Where are we spending the most?',
      'Transport expenses total',
      'Fuel expenses check',
    ],
  },
  {
    intentId: 'CREATE_BILL',
    phrases: [
      'Make a bill',
      'Open billing screen',
      'Start a customer invoice',
      'Raise a GST bill',
      'Generate invoice',
      'Open new invoice tab',
      'Prepare a sales bill',
      'Quick bill create',
    ],
  },
  {
    intentId: 'SHOW_GST_REPORT',
    phrases: [
      'Total GST collected this month',
      'Check input tax credit',
      'Open GSTR-3B review',
      'Open e-invoice draft',
      'Calculate 18 percent GST on 1000',
      'Remove 18 percent GST from 1180',
      'Show HSN summary',
    ],
  },
  {
    intentId: 'OPEN_CALCULATOR',
    phrases: [
      'Calculate profit margin',
      'Convert 2 kg to grams',
      'Discount calculator open',
      'GST math calculator',
      'Arithmetic calculator',
    ],
  },
  {
    intentId: 'ATTENTION_ITEMS',
    phrases: [
      'Any urgent tasks for me?',
      'Anything critical right now?',
      'What needs action today?',
      'Do I have pending reminders?',
      'Highlight issues in my business',
    ],
  },
  {
    intentId: 'ADD_PRODUCT',
    phrases: [
      'Register a new product',
      'Create new item in catalog',
      'Add new service charge',
      'Show catalog prices',
      'Search product catalog',
    ],
  },
  {
    intentId: 'SHOW_REPORTS',
    phrases: [
      'Show sales report',
      'Generate inventory report',
      'Export customer ledger report',
      'Show purchase report',
      'Show expense report',
    ],
  },
  {
    intentId: 'CREATE_QUOTATION',
    phrases: [
      'Prepare a price estimate',
      'Send quotation to customer',
      'Open estimates tab',
      'Make a quote',
    ],
  },
  {
    intentId: 'SHOW_SUPPLIERS',
    phrases: [
      'How much do we owe suppliers?',
      'Supplier payable balance',
      'List all vendors',
      'Supplier payment history',
    ],
  },
  {
    intentId: 'CONVERSATION_CONTROL',
    phrases: [
      'Speak a bit faster',
      'Mute audio',
      'Read that last answer again',
      'Pardon me',
      'Repeat your last response',
      'Stop talking',
    ],
  },
];

function buildDataset(): IntentDatasetEntry[] {
  const entries: IntentDatasetEntry[] = [];
  const specById = new Map<string, IntentSpec>();

  for (const spec of INTENT_SPECS) {
    specById.set(spec.intentId, spec);
    for (const utt of spec.utterances) {
      const lang: LanguageCode = utt.lang ?? 'en';
      entries.push({
        intentId: spec.intentId,
        utterance: utt.text,
        language: lang,
        requiredEntities: spec.requiredEntities ?? [],
        contextRequirements: spec.contextRequirements ?? [],
        uiAction: spec.uiAction,
        businessFunction: spec.businessFunction,
        responseTemplates: spec.responses[lang] ?? spec.responses.en,
        requiresConfirmation: spec.requiresConfirmation ?? false,
      });
    }
  }

  for (const extra of EXTRA_VARIATIONS) {
    const spec = specById.get(extra.intentId);
    if (!spec) continue;
    const lang: LanguageCode = extra.lang ?? 'en';
    for (const phrase of extra.phrases) {
      entries.push({
        intentId: spec.intentId,
        utterance: phrase,
        language: lang,
        requiredEntities: spec.requiredEntities ?? [],
        contextRequirements: spec.contextRequirements ?? [],
        uiAction: spec.uiAction,
        businessFunction: spec.businessFunction,
        responseTemplates: spec.responses[lang] ?? spec.responses.en,
        requiresConfirmation: spec.requiresConfirmation ?? false,
      });
    }
  }

  return entries;
}

export const COMMAND_DATASET: IntentDatasetEntry[] = buildDataset();

const SPEC_MAP = new Map(INTENT_SPECS.map((s) => [s.intentId, s]));

export function selectResponseTemplate(
  intentId: string,
  lang: LanguageCode,
  counter: number,
  vars: Record<string, string> = {},
): string {
  const spec = SPEC_MAP.get(intentId);
  const pool = spec?.responses[lang] ?? spec?.responses.en ?? ['Ready, {h}.'];
  const raw = pool[Math.abs(counter) % pool.length];
  let out = raw;
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{${k}}`, v);
  }
  return out;
}

export function matchCommandDataset(normalizedText: string): IntentDatasetEntry | null {
  const cleaned = normalizedText.replace(/[?!.,]/g, '').trim().toLowerCase();
  if (!cleaned) return null;

  for (const entry of COMMAND_DATASET) {
    const normEntry = entry.utterance.replace(/[?!.,]/g, '').trim().toLowerCase();
    if (normEntry === cleaned) return entry;
  }
  return null;
}
