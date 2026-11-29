import { create } from 'zustand';
import {
  MODULE_BY_ID,
  SECTION_TO_ROUTE,
  type ModuleSubTab,
  type VoiceFormId,
} from '../config/moduleRegistry';
import { getDefaultModulesForBusinessType } from '../data/businessPresets';
import { getDateOffsetISO, round2 } from '../engine/calculations';
import {
  adjustStockTransaction,
  cancelOrReturnSaleTransaction,
  confirmSaleTransaction,
  createQuotationTransaction,
  recordExpenseTransaction,
  recordIncomeTransaction,
  recordPartyPaymentTransaction,
  recordPurchaseTransaction,
  type ConfirmSaleInput,
} from '../engine/transactionService';
import {
  demoRepository,
  resolveAuthoritativeRepository,
  type IBusinessRepository,
} from '../repositories/BusinessRepository';
import type {
  BusinessProfile,
  BusinessSnapshot,
  BusinessType,
  CalculatorHistoryItem,
  ConversationContext,
  ConversationTurn,
  Customer,
  LanguageCode,
  ModuleKey,
  NavSectionId,
  PaymentMethod,
  ProductOrService,
  ReminderAlert,
  RobotState,
  StaffMember,
  StockMovementType,
  Supplier,
} from '../types/business';
import {
  getTimeOfDayGreeting,
  pickBestTranscriptAlternative,
  processVoiceCommand,
} from '../voice/intentEngine';
import {
  createInitialLiveFormState,
  isValidUIAction,
  resolveSectionFromModule,
  type LiveFormState,
  type UIAction,
} from '../voice/uiActionEngine';
import {
  speechRecognitionService,
  type MicPermissionState,
} from '../voice/speechRecognitionService';
import { speechSynthesisService } from '../voice/speechSynthesisService';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}

interface AppState {
  initialized: boolean;
  backendOnline: boolean;
  repository: IBusinessRepository;
  businesses: BusinessSnapshot[];
  activeBusinessId: string;
  activeSection: NavSectionId;
  previousSection: NavSectionId | null;
  sectionHistory: NavSectionId[];
  onboardingOpen: boolean;

  // Live Shared Form & UI Control State (Synchronized with Voice AI)
  liveForm: LiveFormState;
  committedOperationKeys: Record<string, boolean>;
  navigateCallback: ((route: string) => void) | null;
  lastDownloadRequest: { docType: 'invoice_pdf' | 'backup_json' | 'report_csv'; seq: number } | null;

  // Voice & AI Assistant State
  robotState: RobotState;
  micPermission: MicPermissionState;
  isListening: boolean;
  isSpeaking: boolean;
  liveTranscript: string;
  audioLevel: number;
  smartShopMode: boolean;
  smartShopAwake: boolean;
  voiceNotice: string | null;
  conversation: ConversationTurn[];
  context: ConversationContext;

  // Cross-module bridges
  calculatorHistory: CalculatorHistoryItem[];
  pendingBillingTransferAmount: number | null;
  printInvoiceId: string | null;
  toasts: ToastMessage[];

  // Initialization & Business Management
  initApp: () => Promise<void>;
  registerNavigator: (fn: ((route: string) => void) | null) => void;
  setActiveSection: (section: NavSectionId) => void;
  syncSectionFromRoute: (section: NavSectionId) => void;
  navigatePrevious: () => void;
  dispatchUIActions: (actions: UIAction[]) => void;
  setSubTab: <K extends keyof LiveFormState['subTabs']>(area: K, tab: LiveFormState['subTabs'][K]) => void;
  setOpenForm: (form: VoiceFormId | null, workflow?: LiveFormState['activeWorkflow']) => void;
  setFocusedField: (field: string | null) => void;
  updateInvoiceDraft: (patch: Partial<LiveFormState['invoiceDraft']>) => void;
  resetInvoiceDraft: () => void;
  updateExpenseDraft: (patch: Partial<LiveFormState['expenseDraft']>) => void;
  updateProductDraft: (patch: Partial<LiveFormState['productDraft']>) => void;
  updateReminderDraft: (patch: Partial<LiveFormState['reminderDraft']>) => void;
  setLiveFilters: (patch: Partial<LiveFormState['filters']>) => void;
  setSelectedPartyId: (partyId: string | null) => void;
  setOnboardingOpen: (open: boolean) => void;
  switchBusiness: (businessId: string) => void;
  createNewBusiness: (input: {
    name: string;
    ownerName: string;
    honorific: string;
    businessType: BusinessType;
    address: string;
    state: string;
    phone: string;
    preferredLanguage: LanguageCode;
    gstRegistered: boolean;
    gstin?: string;
    enabledModules: Record<ModuleKey, boolean>;
  }) => Promise<void>;
  updateProfile: (patch: Partial<BusinessProfile>) => Promise<void>;
  toggleModule: (key: ModuleKey, enabled: boolean) => Promise<void>;
  resetActiveDemo: () => Promise<void>;
  resetAllDemos: () => Promise<void>;
  exportBackupJson: () => Promise<string>;
  importBackupJson: (jsonText: string) => Promise<void>;

  // Voice Actions
  startMic: (continuous?: boolean) => Promise<void>;
  stopMic: () => void;
  toggleSmartShopMode: () => Promise<void>;
  stopSpeaking: () => void;
  replayLastSpeech: () => void;
  testVoice: () => void;
  submitVoiceOrTextCommand: (text: string, speakResponse?: boolean) => void;
  confirmPendingVoiceOperation: () => void;
  cancelPendingVoiceOperation: () => void;
  clearConversation: () => void;

  // Business Transactions & CRUD
  addOrUpdateCatalogItem: (item: Omit<ProductOrService, 'id' | 'businessId' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<void>;
  addOrUpdateCustomer: (cust: Omit<Customer, 'id' | 'businessId' | 'createdAt'> & { id?: string }) => Promise<void>;
  addOrUpdateSupplier: (sup: Omit<Supplier, 'id' | 'businessId' | 'createdAt'> & { id?: string }) => Promise<void>;
  confirmSale: (input: ConfirmSaleInput) => Promise<string>;
  cancelOrReturnSale: (invoiceId: string, mode: 'cancelled' | 'returned') => Promise<void>;
  createQuotation: (input: {
    customerId?: string;
    customerName?: string;
    validUntil: string;
    items: Array<{ itemId: string; quantity: number; unitPrice?: number; discountPercent?: number }>;
    extraDiscountPercent?: number;
    notes?: string;
  }) => Promise<void>;
  convertQuotationToSale: (quotationId: string, paymentMethod: PaymentMethod) => Promise<void>;
  recordPurchase: (input: {
    kind: 'purchase_invoice' | 'purchase_order';
    supplierId?: string;
    supplierName?: string;
    supplierInvoiceNo?: string;
    items: Array<{ itemId: string; quantity: number; unitCost: number; gstRate: number }>;
    paymentMethod: PaymentMethod;
    paidAmount?: number;
    notes?: string;
  }) => Promise<void>;
  adjustStock: (input: {
    itemId: string;
    type: Extract<StockMovementType, 'stock_in' | 'stock_out' | 'damaged' | 'adjustment'>;
    quantity: number;
    reason: string;
  }) => Promise<void>;
  recordExpense: (input: {
    category: string;
    description: string;
    amount: number;
    paymentMethod: Exclude<PaymentMethod, 'credit'>;
    date?: string;
    receiptName?: string;
  }) => Promise<void>;
  recordIncome: (input: {
    category: 'sales_income' | 'service_income' | 'commission' | 'interest' | 'other';
    title: string;
    amount: number;
    paymentMethod: Exclude<PaymentMethod, 'credit'>;
    date?: string;
    notes?: string;
  }) => Promise<void>;
  recordPartyPayment: (input: {
    partyType: 'customer' | 'supplier';
    partyId: string;
    amount: number;
    method: Exclude<PaymentMethod, 'credit'>;
    allocatedInvoiceId?: string;
    notes?: string;
  }) => Promise<void>;
  dayOpenCloseCash: (action: 'open' | 'close', accountId: string, countedAmount?: number) => Promise<void>;
  addOrUpdateStaff: (member: Omit<StaffMember, 'id' | 'businessId' | 'joinedAt'> & { id?: string }) => Promise<void>;
  addReminder: (rem: Omit<ReminderAlert, 'id' | 'businessId' | 'createdAt'>) => Promise<void>;
  updateReminderStatus: (id: string, status: ReminderAlert['status']) => Promise<void>;

  // Utilities
  addCalculatorHistory: (item: CalculatorHistoryItem) => void;
  transferCalcToBilling: (amount: number) => void;
  clearBillingTransfer: () => void;
  setPrintInvoiceId: (id: string | null) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const ACTIVE_BIZ_KEY = 'kuralmozhi_v2_active_biz';

function buildGreeting(profile: BusinessProfile): string {
  const h = profile.honorific || 'Sir';
  const tod = getTimeOfDayGreeting();
  if (profile.preferredLanguage === 'ta') {
    return `வணக்கம் ${h}! நான் குரல்மொழி. உங்கள் வியாபார டாஷ்போர்டு தயாராக உள்ளது. இன்றைய சுருக்கம் சொல்லட்டுமா?`;
  }
  if (profile.preferredLanguage === 'en') {
    return `Good ${tod}, ${h}. Your business dashboard for ${profile.name} is ready. Would you like a quick overview?`;
  }
  return `Vanakkam ${h}! Naan KuralMozhi. ${profile.name} dashboard ready-ah irukku — inniku business overview sollattuma?`;
}

function applySubTabToLiveForm(
  subTabs: LiveFormState['subTabs'],
  subTab?: ModuleSubTab,
): LiveFormState['subTabs'] {
  if (!subTab) return subTabs;
  if (subTab === 'new_bill' || subTab === 'history' || subTab === 'quotations') {
    return { ...subTabs, billing: subTab };
  }
  if (subTab === 'inventory' || subTab === 'purchases' || subTab === 'movements') {
    return { ...subTabs, inventory: subTab };
  }
  if (subTab === 'customers' || subTab === 'suppliers') {
    return { ...subTabs, parties: subTab };
  }
  if (
    subTab === 'expenses' ||
    subTab === 'income' ||
    subTab === 'payments' ||
    subTab === 'cash_bank' ||
    subTab === 'ledger' ||
    subTab === 'pnl'
  ) {
    return { ...subTabs, finance: subTab };
  }
  if (subTab === 'calculator' || subTab === 'gstr1' || subTab === 'gstr3b' || subTab === 'einvoice') {
    return { ...subTabs, gst: subTab, reports: subTab === 'calculator' ? 'calculator' : subTabs.reports };
  }
  if (subTab === 'reports') {
    return { ...subTabs, reports: 'reports' };
  }
  if (subTab === 'profile' || subTab === 'staff' || subTab === 'reminders' || subTab === 'security') {
    return { ...subTabs, settings: subTab };
  }
  return subTabs;
}

export const useAppStore = create<AppState>((set, get) => {
  async function persistSnapshot(next: BusinessSnapshot) {
    const { repository } = get();
    try {
      await repository.saveBusiness(next);
      set((s) => ({
        businesses: s.businesses.map((b) => (b.profile.id === next.profile.id ? next : b)),
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Database save failed';
      get().pushToast({
        title: 'Save Failed',
        description: msg,
        tone: 'error',
      });
      throw err;
    }
  }

  function getActiveSnapshot(): BusinessSnapshot {
    const { businesses, activeBusinessId } = get();
    return businesses.find((b) => b.profile.id === activeBusinessId) ?? businesses[0];
  }

  function speakText(text: string, lang: LanguageCode, profile: BusinessProfile, onDone?: () => void) {
    speechRecognitionService.pauseForTts();
    set({ isSpeaking: true, robotState: 'speaking' });
    const res = speechSynthesisService.speak({
      text,
      language: lang,
      rate: profile.voiceSettings.rate,
      pitch: profile.voiceSettings.pitch,
      volume: profile.voiceSettings.volume ?? 1.0,
      femaleVoiceId: profile.voiceSettings.femaleVoiceId ?? (lang === 'en' ? 'en-IN-NeerjaNeural' : 'ta-IN-PallaviNeural'),
      preferredVoiceName: profile.voiceSettings.preferredVoiceName,
      neuralTtsEndpoint: profile.voiceSettings.neuralTtsEndpoint,
      onStart: () => {
        set({ isSpeaking: true, robotState: 'speaking' });
      },
      onEnd: () => {
        speechRecognitionService.resumeAfterTts();
        const st = get();
        const nextState: RobotState = st.context.pendingOperation
          ? 'waiting_confirmation'
          : st.isListening
            ? 'listening'
            : 'ready';
        set({ isSpeaking: false, robotState: nextState });
        onDone?.();
      },
      onError: (err) => {
        speechRecognitionService.resumeAfterTts();
        set({ isSpeaking: false, voiceNotice: err, robotState: 'ready' });
      },
    });
    void res;
  }

  return {
    initialized: false,
    backendOnline: false,
    repository: demoRepository,
    businesses: [],
    activeBusinessId: 'demo_retail',
    activeSection: 'dashboard',
    previousSection: null,
    sectionHistory: [],
    onboardingOpen: false,

    liveForm: createInitialLiveFormState(),
    committedOperationKeys: {},
    navigateCallback: null,
    lastDownloadRequest: null,

    robotState: 'ready',
    micPermission: 'prompt',
    isListening: false,
    isSpeaking: false,
    liveTranscript: '',
    audioLevel: 0,
    smartShopMode: false,
    smartShopAwake: false,
    voiceNotice: null,
    conversation: [],
    context: {
      activeSection: 'dashboard',
      currentDateRange: 'today',
    },

    calculatorHistory: [],
    pendingBillingTransferAmount: null,
    printInvoiceId: null,
    toasts: [],

    initApp: async () => {
      const { repository, backendOnline } = await resolveAuthoritativeRepository();
      let businesses: BusinessSnapshot[];
      try {
        businesses = await repository.listBusinesses();
      } catch {
        businesses = await demoRepository.listBusinesses();
      }
      const savedId = window.localStorage.getItem(ACTIVE_BIZ_KEY);
      const active = businesses.find((b) => b.profile.id === savedId) ?? businesses[0];
      const perm = await speechRecognitionService.checkMicPermission();
      const greeting = buildGreeting(active.profile);

      set({
        initialized: true,
        backendOnline,
        repository,
        businesses,
        activeBusinessId: active.profile.id,
        micPermission: perm,
        conversation: [
          {
            id: 'turn_welcome',
            role: 'assistant',
            text: greeting,
            spokenText: greeting,
            language: active.profile.preferredLanguage,
            timestamp: new Date().toISOString(),
            status: 'ok',
          },
        ],
        context: {
          activeSection: 'dashboard',
          currentIntent: 'GREETING',
          previousQuestion: 'offer_briefing',
          currentDateRange: 'today',
          lastAssistantSpeech: greeting,
        },
      });
    },

    registerNavigator: (fn) => set({ navigateCallback: fn }),

    setActiveSection: (section) => {
      const prev = get().activeSection;
      set((state) => ({
        previousSection: prev !== section ? prev : state.previousSection,
        sectionHistory:
          prev !== section ? [...state.sectionHistory.slice(-9), prev] : state.sectionHistory,
        activeSection: section,
        context: { ...state.context, activeSection: section },
      }));
      const targetRoute = SECTION_TO_ROUTE[section];
      if (targetRoute) {
        get().navigateCallback?.(targetRoute);
      }
    },

    syncSectionFromRoute: (section) => {
      const prev = get().activeSection;
      if (prev === section) return;
      set((state) => ({
        previousSection: prev,
        sectionHistory: [...state.sectionHistory.slice(-9), prev],
        activeSection: section,
        context: { ...state.context, activeSection: section },
      }));
    },

    navigatePrevious: () => {
      const { sectionHistory, previousSection } = get();
      const target =
        sectionHistory.length > 0
          ? sectionHistory[sectionHistory.length - 1]
          : previousSection ?? 'dashboard';
      set((state) => ({
        sectionHistory: state.sectionHistory.slice(0, -1),
        previousSection: state.activeSection,
        activeSection: target,
        context: { ...state.context, activeSection: target },
      }));
      const targetRoute = SECTION_TO_ROUTE[target];
      if (targetRoute) {
        get().navigateCallback?.(targetRoute);
      }
    },

    setSubTab: (area, tab) =>
      set((s) => ({
        liveForm: {
          ...s.liveForm,
          subTabs: { ...s.liveForm.subTabs, [area]: tab },
        },
      })),

    setOpenForm: (form, workflow) =>
      set((s) => ({
        liveForm: {
          ...s.liveForm,
          activeForm: form,
          activeWorkflow: workflow ?? (form ? s.liveForm.activeWorkflow : 'idle'),
          focusedField: null,
        },
      })),

    setFocusedField: (field) =>
      set((s) => ({
        liveForm: { ...s.liveForm, focusedField: field },
      })),

    updateInvoiceDraft: (patch) =>
      set((s) => ({
        liveForm: {
          ...s.liveForm,
          invoiceDraft: { ...s.liveForm.invoiceDraft, ...patch },
        },
      })),

    resetInvoiceDraft: () =>
      set((s) => ({
        liveForm: {
          ...s.liveForm,
          activeWorkflow: 'idle',
          invoiceDraft: createInitialLiveFormState().invoiceDraft,
        },
      })),

    updateExpenseDraft: (patch) =>
      set((s) => ({
        liveForm: {
          ...s.liveForm,
          expenseDraft: { ...s.liveForm.expenseDraft, ...patch },
        },
      })),

    updateProductDraft: (patch) =>
      set((s) => ({
        liveForm: {
          ...s.liveForm,
          productDraft: { ...s.liveForm.productDraft, ...patch },
        },
      })),

    updateReminderDraft: (patch) =>
      set((s) => ({
        liveForm: {
          ...s.liveForm,
          reminderDraft: { ...s.liveForm.reminderDraft, ...patch },
        },
      })),

    setLiveFilters: (patch) =>
      set((s) => ({
        liveForm: {
          ...s.liveForm,
          filters: { ...s.liveForm.filters, ...patch },
        },
      })),

    setSelectedPartyId: (partyId) =>
      set((s) => ({
        liveForm: { ...s.liveForm, selectedPartyId: partyId },
      })),

    dispatchUIActions: (actions) => {
      const valid = actions.filter(isValidUIAction);
      if (valid.length === 0) return;
      const snap = getActiveSnapshot();

      for (const act of valid) {
        switch (act.type) {
          case 'NAVIGATE_TO_MODULE': {
            const meta = MODULE_BY_ID[act.module];
            if (meta && !snap.profile.enabledModules[act.module]) {
              get().pushToast({
                title: `${meta.displayName} Disabled`,
                description: 'Enable this module in Settings to open it.',
                tone: 'warning',
              });
              break;
            }
            const resolved = resolveSectionFromModule(act.module);
            const subTab = act.subTab ?? resolved.subTab;
            set((s) => ({
              liveForm: {
                ...s.liveForm,
                subTabs: applySubTabToLiveForm(s.liveForm.subTabs, subTab),
              },
            }));
            get().setActiveSection(resolved.section);
            break;
          }
          case 'NAVIGATE_PREVIOUS': {
            get().navigatePrevious();
            break;
          }
          case 'OPEN_FORM': {
            set((s) => {
              let subTabs = s.liveForm.subTabs;
              let workflow = s.liveForm.activeWorkflow;
              let invoiceDraft = s.liveForm.invoiceDraft;
              let productDraft = s.liveForm.productDraft;

              if (act.form === 'new_invoice') {
                subTabs = { ...subTabs, billing: 'new_bill' };
                workflow = 'invoice_creation';
                invoiceDraft = { ...invoiceDraft, billMode: 'invoice' };
              } else if (act.form === 'new_quotation') {
                subTabs = { ...subTabs, billing: 'new_bill' };
                workflow = 'quotation_creation';
                invoiceDraft = { ...invoiceDraft, billMode: 'quotation' };
              } else if (act.form === 'new_product') {
                productDraft = { ...productDraft, kind: 'product' };
              } else if (act.form === 'new_service') {
                productDraft = { ...productDraft, kind: 'service' };
              } else if (act.form === 'new_purchase') {
                subTabs = { ...subTabs, inventory: 'purchases' };
                workflow = 'purchase_entry';
              } else if (act.form === 'stock_adjust') {
                subTabs = { ...subTabs, inventory: 'inventory' };
                workflow = 'stock_adjustment';
              } else if (act.form === 'new_customer') {
                subTabs = { ...subTabs, parties: 'customers' };
              } else if (act.form === 'new_supplier') {
                subTabs = { ...subTabs, parties: 'suppliers' };
              } else if (act.form === 'new_expense') {
                subTabs = { ...subTabs, finance: 'expenses' };
                workflow = 'expense_entry';
              } else if (act.form === 'new_income') {
                subTabs = { ...subTabs, finance: 'income' };
              } else if (act.form === 'record_payment') {
                subTabs = { ...subTabs, finance: 'payments' };
                workflow = 'party_payment';
              } else if (act.form === 'new_reminder') {
                subTabs = { ...subTabs, settings: 'reminders' };
              } else if (act.form === 'new_staff') {
                subTabs = { ...subTabs, settings: 'staff' };
              }

              return {
                liveForm: {
                  ...s.liveForm,
                  activeForm: act.form,
                  activeWorkflow: workflow,
                  subTabs,
                  invoiceDraft,
                  productDraft,
                },
              };
            });
            break;
          }
          case 'OPEN_RECORD': {
            if (act.entity === 'invoice') {
              set({ printInvoiceId: act.id });
            } else if (act.entity === 'customer' || act.entity === 'supplier') {
              get().setSelectedPartyId(act.id);
            } else if (act.entity === 'item') {
              get().setLiveFilters({ catalogSearch: act.id });
            }
            break;
          }
          case 'CREATE_DRAFT': {
            set((s) => {
              let nextLive: LiveFormState;
              if (act.workflow === 'invoice' || act.workflow === 'quotation') {
                nextLive = {
                  ...s.liveForm,
                  activeWorkflow:
                    act.workflow === 'quotation' ? 'quotation_creation' : 'invoice_creation',
                  subTabs: { ...s.liveForm.subTabs, billing: 'new_bill' },
                  invoiceDraft: {
                    ...s.liveForm.invoiceDraft,
                    billMode: act.workflow === 'quotation' ? 'quotation' : 'invoice',
                  },
                };
              } else if (act.workflow === 'expense') {
                nextLive = {
                  ...s.liveForm,
                  activeWorkflow: 'expense_entry',
                  activeForm: 'new_expense',
                  subTabs: { ...s.liveForm.subTabs, finance: 'expenses' },
                };
              } else {
                nextLive = {
                  ...s.liveForm,
                  activeWorkflow: 'purchase_entry',
                  activeForm: 'new_purchase',
                  subTabs: { ...s.liveForm.subTabs, inventory: 'purchases' },
                };
              }
              return { liveForm: nextLive };
            });
            break;
          }
          case 'UPDATE_FORM_FIELD': {
            set((s) => {
              const lf = s.liveForm;
              if (act.form === 'new_invoice' || act.form === 'new_quotation') {
                const nextDraft = { ...lf.invoiceDraft };
                if (act.field === 'customerId') nextDraft.customerId = String(act.value ?? '');
                else if (act.field === 'customerName') nextDraft.customerName = String(act.value ?? '');
                else if (act.field === 'paymentMethod') nextDraft.paymentMethod = act.value as PaymentMethod;
                else if (act.field === 'extraDiscount') nextDraft.extraDiscount = Number(act.value ?? 0);
                else if (act.field === 'partialPaid') nextDraft.partialPaid = String(act.value ?? '');
                else if (act.field === 'notes') nextDraft.notes = String(act.value ?? '');
                else if (act.field === 'billMode') {
                  nextDraft.billMode = act.value === 'quotation' ? 'quotation' : 'invoice';
                }
                return {
                  liveForm: { ...lf, invoiceDraft: nextDraft, focusedField: act.field },
                };
              }
              if (act.form === 'new_expense') {
                const nextExp = { ...lf.expenseDraft };
                if (act.field === 'category') nextExp.category = String(act.value ?? 'Other');
                else if (act.field === 'description') nextExp.description = String(act.value ?? '');
                else if (act.field === 'amount') nextExp.amount = String(act.value ?? '');
                else if (act.field === 'paymentMethod') {
                  nextExp.paymentMethod = act.value as Exclude<PaymentMethod, 'credit'>;
                }
                return {
                  liveForm: { ...lf, expenseDraft: nextExp, focusedField: act.field },
                };
              }
              if (act.form === 'new_product' || act.form === 'new_service') {
                const nextProd = { ...lf.productDraft };
                if (act.field === 'name') nextProd.name = String(act.value ?? '');
                else if (act.field === 'sellingPrice') nextProd.sellingPrice = String(act.value ?? '');
                else if (act.field === 'unit') nextProd.unit = String(act.value ?? 'pcs');
                else if (act.field === 'kind') nextProd.kind = act.value === 'service' ? 'service' : 'product';
                return {
                  liveForm: { ...lf, productDraft: nextProd, focusedField: act.field },
                };
              }
              if (act.form === 'new_reminder') {
                const nextRem = { ...lf.reminderDraft };
                if (act.field === 'title') nextRem.title = String(act.value ?? '');
                else if (act.field === 'description') nextRem.description = String(act.value ?? '');
                return {
                  liveForm: { ...lf, reminderDraft: nextRem, focusedField: act.field },
                };
              }
              return { liveForm: { ...lf, focusedField: act.field } };
            });
            break;
          }
          case 'ADD_FORM_ITEM': {
            set((s) => {
              const items = [...s.liveForm.invoiceDraft.items];
              const existingIdx = items.findIndex((x) => x.itemId === act.itemId);
              if (existingIdx >= 0) {
                items[existingIdx] = {
                  ...items[existingIdx],
                  quantity: round2(items[existingIdx].quantity + act.quantity),
                };
              } else {
                items.push({
                  itemId: act.itemId,
                  quantity: act.quantity,
                  unitPrice: act.unitPrice,
                  discountPercent: 0,
                });
              }
              return {
                liveForm: {
                  ...s.liveForm,
                  focusedField: 'items',
                  invoiceDraft: { ...s.liveForm.invoiceDraft, items },
                },
              };
            });
            break;
          }
          case 'REMOVE_FORM_ITEM': {
            set((s) => ({
              liveForm: {
                ...s.liveForm,
                focusedField: 'items',
                invoiceDraft: {
                  ...s.liveForm.invoiceDraft,
                  items: s.liveForm.invoiceDraft.items.filter((x) => x.itemId !== act.itemId),
                },
              },
            }));
            break;
          }
          case 'SELECT_RECORD': {
            set((s) => {
              if (act.entity === 'customer') {
                return {
                  liveForm: {
                    ...s.liveForm,
                    selectedPartyId: act.id,
                    focusedField: 'customerId',
                    invoiceDraft: {
                      ...s.liveForm.invoiceDraft,
                      customerId: act.id,
                      customerName: act.label ?? s.liveForm.invoiceDraft.customerName,
                    },
                  },
                };
              }
              return {
                liveForm: {
                  ...s.liveForm,
                  selectedPartyId: act.id,
                },
              };
            });
            break;
          }
          case 'APPLY_FILTER': {
            set((s) => {
              const nextFilters = { ...s.liveForm.filters };
              if (act.target === 'catalog' && act.filter.kind) {
                const k = act.filter.kind;
                if (k === 'all' || k === 'product' || k === 'service') {
                  nextFilters.catalogKind = k;
                }
              }
              if (act.filter.search !== undefined) {
                if (act.target === 'catalog') nextFilters.catalogSearch = act.filter.search;
                if (act.target === 'sales') nextFilters.salesSearch = act.filter.search;
              }
              if (act.target === 'reports' && act.filter.reportKind) {
                nextFilters.reportKind = act.filter.reportKind;
              }
              return { liveForm: { ...s.liveForm, filters: nextFilters } };
            });
            break;
          }
          case 'CLEAR_FILTER': {
            set((s) => ({
              liveForm: {
                ...s.liveForm,
                filters: createInitialLiveFormState().filters,
              },
            }));
            break;
          }
          case 'SEARCH_RECORDS': {
            set((s) => ({
              liveForm: {
                ...s.liveForm,
                filters: {
                  ...s.liveForm.filters,
                  catalogSearch: act.query,
                  salesSearch: act.query,
                  partiesSearch: act.query,
                },
              },
            }));
            break;
          }
          case 'SHOW_PREVIEW': {
            if (act.kind === 'invoice') {
              const targetId = act.id ?? snap.sales[0]?.id ?? null;
              set((s) => ({
                printInvoiceId: targetId,
                liveForm: {
                  ...s.liveForm,
                  subTabs: { ...s.liveForm.subTabs, billing: 'history' },
                },
              }));
            } else {
              set((s) => ({
                liveForm: {
                  ...s.liveForm,
                  subTabs: { ...s.liveForm.subTabs, billing: 'quotations' },
                },
              }));
            }
            break;
          }
          case 'SUBMIT_FORM': {
            set((s) => ({
              liveForm: {
                ...s.liveForm,
                activeForm: null,
                activeWorkflow: 'idle',
                focusedField: null,
                invoiceDraft:
                  act.form === 'new_invoice' || act.form === 'new_quotation'
                    ? createInitialLiveFormState().invoiceDraft
                    : s.liveForm.invoiceDraft,
              },
            }));
            break;
          }
          case 'CANCEL_OPERATION':
          case 'CLOSE_MODAL': {
            set((s) => ({
              printInvoiceId: null,
              liveForm: {
                ...s.liveForm,
                activeForm: null,
                activeWorkflow: 'idle',
                focusedField: null,
              },
            }));
            break;
          }
          case 'GENERATE_REPORT': {
            set((s) => ({
              liveForm: {
                ...s.liveForm,
                subTabs: { ...s.liveForm.subTabs, reports: 'reports' },
                filters: { ...s.liveForm.filters, reportKind: act.reportType },
              },
            }));
            if (get().activeSection !== 'reports') {
              get().setActiveSection('reports');
            }
            break;
          }
          case 'DOWNLOAD_DOCUMENT': {
            set({ lastDownloadRequest: { docType: act.docType, seq: Date.now() } });
            get().pushToast({
              title: 'Document Ready',
              description: `Prepared ${act.docType.replace('_', ' ')} download.`,
              tone: 'info',
            });
            break;
          }
          case 'SHOW_NOTIFICATION': {
            get().pushToast({
              title: act.title,
              description: act.description,
              tone: act.tone ?? 'info',
            });
            break;
          }
          case 'FOCUS_FIELD': {
            set((s) => ({
              liveForm: { ...s.liveForm, focusedField: act.field },
            }));
            break;
          }
          case 'SCROLL_TO_SECTION': {
            if (typeof document !== 'undefined') {
              const el = document.getElementById(act.elementId);
              el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            break;
          }
          default:
            break;
        }
      }
    },

    setOnboardingOpen: (open) => set({ onboardingOpen: open }),

    switchBusiness: (businessId) => {
      const biz = get().businesses.find((b) => b.profile.id === businessId);
      if (!biz) return;
      window.localStorage.setItem(ACTIVE_BIZ_KEY, businessId);
      speechSynthesisService.stop();
      const greeting = buildGreeting(biz.profile);
      set({
        activeBusinessId: businessId,
        activeSection: 'dashboard',
        robotState: 'ready',
        conversation: [
          {
            id: `turn_${Date.now()}`,
            role: 'assistant',
            text: greeting,
            spokenText: greeting,
            language: biz.profile.preferredLanguage,
            timestamp: new Date().toISOString(),
            status: 'ok',
          },
        ],
        context: {
          activeSection: 'dashboard',
          currentIntent: 'GREETING',
          previousQuestion: 'offer_briefing',
          currentDateRange: 'today',
          lastAssistantSpeech: greeting,
        },
      });
      get().pushToast({
        title: `Switched to ${biz.profile.name}`,
        description: `${biz.profile.businessType.toUpperCase()} profile loaded`,
        tone: 'info',
      });
    },

    createNewBusiness: async (input) => {
      const id = `biz_${Date.now().toString(36)}`;
      const today = getDateOffsetISO(0);
      const snapshot: BusinessSnapshot = {
        profile: {
          id,
          name: input.name,
          ownerName: input.ownerName,
          honorific: input.honorific || 'sir',
          businessType: input.businessType,
          address: input.address,
          state: input.state || 'Tamil Nadu',
          phone: input.phone,
          email: '',
          preferredLanguage: input.preferredLanguage,
          currencySymbol: '₹',
          currencyCode: 'INR',
          financialYear: '2026-27',
          gstRegistered: input.gstRegistered,
          gstin: input.gstin,
          invoicePrefix: 'KM',
          quotationPrefix: 'QT',
          enabledModules: input.enabledModules ?? getDefaultModulesForBusinessType(input.businessType),
          units: ['pcs', 'kg', 'litre', 'service', 'hour', 'box'],
          voiceSettings: {
            rate: 0.97,
            pitch: 1.02,
            volume: 1.0,
            autoSpeak: true,
            continuousConversation: false,
            micSensitivity: 'balanced',
            femaleVoiceId: input.preferredLanguage === 'en' ? 'en-IN-NeerjaNeural' : 'ta-IN-PallaviNeural',
            smartShopMode: false,
            wakePhrase: 'Hey KuralMozhi',
          },
          securitySettings: { requireConfirmationForFinance: true, requirePinForSettings: false, demoPin: '1234' },
          isDemo: false,
          onboardingCompleted: true,
        },
        catalog: [],
        customers: [],
        suppliers: [],
        sales: [],
        quotations: [],
        purchases: [],
        stockMovements: [],
        payments: [],
        incomes: [],
        expenses: [],
        journalEntries: [],
        cashBankAccounts: [
          { id: `cb_${id}_cash`, businessId: id, name: 'Cash Drawer', kind: 'cash', openingBalance: 0, currentBalance: 0, dayOpenedDate: today },
          { id: `cb_${id}_bank`, businessId: id, name: 'Primary Bank Account', kind: 'bank', openingBalance: 0, currentBalance: 0 },
        ],
        cashBankTransactions: [],
        staff: [
          { id: `stf_${id}_1`, businessId: id, name: input.ownerName, role: 'Owner', phone: input.phone, active: true, permissions: ['all'], joinedAt: today },
        ],
        reminders: [],
        auditLogs: [],
      };
      await get().repository.createBusiness(snapshot);
      window.localStorage.setItem(ACTIVE_BIZ_KEY, id);
      const greeting = buildGreeting(snapshot.profile);
      set((s) => ({
        businesses: [...s.businesses, snapshot],
        activeBusinessId: id,
        activeSection: 'dashboard',
        onboardingOpen: false,
        conversation: [
          {
            id: `turn_${Date.now()}`,
            role: 'assistant',
            text: greeting,
            language: snapshot.profile.preferredLanguage,
            timestamp: new Date().toISOString(),
            status: 'ok',
          },
        ],
      }));
      get().pushToast({ title: 'Business Profile Created', description: input.name, tone: 'success' });
    },

    updateProfile: async (patch) => {
      const snap = getActiveSnapshot();
      const next: BusinessSnapshot = {
        ...snap,
        profile: { ...snap.profile, ...patch },
      };
      await persistSnapshot(next);
    },

    toggleModule: async (key, enabled) => {
      const snap = getActiveSnapshot();
      const next: BusinessSnapshot = {
        ...snap,
        profile: {
          ...snap.profile,
          enabledModules: { ...snap.profile.enabledModules, [key]: enabled },
        },
      };
      await persistSnapshot(next);
    },

    resetActiveDemo: async () => {
      const active = getActiveSnapshot();
      const fresh = await get().repository.resetDemoBusiness(active.profile.id);
      set((s) => ({
        businesses: s.businesses.map((b) => (b.profile.id === fresh.profile.id ? fresh : b)),
        context: { activeSection: 'dashboard', currentDateRange: 'today' },
      }));
      get().pushToast({ title: 'Demo Data Reset', description: `${fresh.profile.name} restored to initial sample records.`, tone: 'success' });
    },

    resetAllDemos: async () => {
      const freshAll = await get().repository.resetAllDemoData();
      set({
        businesses: freshAll,
        activeBusinessId: freshAll[0].profile.id,
        activeSection: 'dashboard',
      });
      get().pushToast({ title: 'All Demo Businesses Reset', tone: 'success' });
    },

    exportBackupJson: async () => {
      return get().repository.exportBackup();
    },

    importBackupJson: async (jsonText) => {
      const imported = await get().repository.importBackup(jsonText);
      set({
        businesses: imported,
        activeBusinessId: imported[0].profile.id,
        activeSection: 'dashboard',
      });
      get().pushToast({ title: 'Backup Restored', description: `Restored ${imported.length} business profile(s).`, tone: 'success' });
    },

    startMic: async (continuous = false) => {
      const snap = getActiveSnapshot();
      speechSynthesisService.stop();
      set({ voiceNotice: null, robotState: 'listening', liveTranscript: '' });

      const ok = await speechRecognitionService.start({
        language: snap.profile.preferredLanguage,
        inputLangMode: snap.profile.voiceSettings.inputLangMode,
        micSensitivity: snap.profile.voiceSettings.micSensitivity ?? 'balanced',
        inactivityTimeoutSec: snap.profile.voiceSettings.inactivityTimeoutSec ?? 15,
        continuous:
          continuous ||
          get().smartShopMode ||
          Boolean(snap.profile.voiceSettings.continuousConversation),
        smartShopStandby: get().smartShopMode && !get().smartShopAwake,
        wakePhrase: snap.profile.voiceSettings.wakePhrase,
        onInterim: (txt) => set({ liveTranscript: txt }),
        onAudioLevel: (lvl) => set({ audioLevel: lvl }),
        onStateChange: (listening) => {
          set((s) => ({
            isListening: listening,
            robotState: listening ? 'listening' : s.isSpeaking ? 'speaking' : s.context.pendingOperation ? 'waiting_confirmation' : 'ready',
          }));
        },
        onFinal: (transcript, isWakeTrigger, alternatives) => {
          set({ liveTranscript: '' });
          const st = get();
          const currentSnap = getActiveSnapshot();
          const bestHeard = pickBestTranscriptAlternative(alternatives, currentSnap) || transcript;

          if (st.smartShopMode && !st.smartShopAwake) {
            if (isWakeTrigger) {
              const remainder = bestHeard
                .replace(/hey\s+kural\s*mozhi|hi\s+kural\s*mozhi|ok\s+kural\s*mozhi|coral\s*modi|coral\s*mozhi|kural\s*mori|kural\s*mozhi|குரல்மொழி/gi, '')
                .trim();
              set({ smartShopAwake: true });
              if (remainder.length > 2) {
                st.submitVoiceOrTextCommand(remainder, true);
              } else {
                const greet =
                  currentSnap.profile.preferredLanguage === 'ta'
                    ? 'சொல்லுங்க, என்ன உதவி வேண்டும்?'
                    : currentSnap.profile.preferredLanguage === 'en'
                      ? 'Yes, I am listening. How can I help?'
                      : `Sollunga ${currentSnap.profile.honorific || 'anna'}, enna help venum?`;
                set((prev) => ({
                  conversation: [
                    ...prev.conversation,
                    { id: `u_${Date.now()}`, role: 'user', text: bestHeard, language: currentSnap.profile.preferredLanguage, timestamp: new Date().toISOString() },
                    { id: `a_${Date.now()}`, role: 'assistant', text: greet, spokenText: greet, language: currentSnap.profile.preferredLanguage, timestamp: new Date().toISOString(), status: 'ok' },
                  ],
                }));
                speakText(greet, currentSnap.profile.preferredLanguage, currentSnap.profile);
              }
            }
            return;
          }

          st.submitVoiceOrTextCommand(bestHeard, true);
          if (st.smartShopMode && !get().context.pendingOperation && !get().context.slotFilling) {
            set({ smartShopAwake: false });
          }
        },
        onError: (code, msg) => {
          set({
            isListening: false,
            smartShopMode: false,
            smartShopAwake: false,
            micPermission: code === 'not-allowed' ? 'denied' : code === 'unsupported' ? 'unsupported' : get().micPermission,
            voiceNotice: msg,
            robotState: 'error',
          });
        },
      });

      if (ok) {
        set({ micPermission: 'granted', isListening: true });
      }
    },

    stopMic: () => {
      speechRecognitionService.stop();
      set({
        isListening: false,
        smartShopMode: false,
        smartShopAwake: false,
        liveTranscript: '',
        audioLevel: 0,
        robotState: get().context.pendingOperation ? 'waiting_confirmation' : 'ready',
      });
    },

    toggleSmartShopMode: async () => {
      const current = get().smartShopMode;
      if (current) {
        get().stopMic();
        set({ smartShopMode: false, smartShopAwake: false });
        get().pushToast({ title: 'Smart Shop Mode Off', tone: 'info' });
      } else {
        set({ smartShopMode: true, smartShopAwake: false });
        await get().startMic(true);
        if (get().isListening) {
          get().pushToast({
            title: 'Smart Shop Mode Active',
            description: 'Active-session wake phrase: say "Hey KuralMozhi" while this tab is open.',
            tone: 'success',
          });
        }
      }
    },

    stopSpeaking: () => {
      speechSynthesisService.stop();
      speechRecognitionService.resumeAfterTts();
      set({ isSpeaking: false, robotState: get().isListening ? 'listening' : 'ready' });
    },

    replayLastSpeech: () => {
      const snap = getActiveSnapshot();
      const last = get().context.lastAssistantSpeech;
      if (!last) return;
      speakText(last, snap.profile.preferredLanguage, snap.profile);
    },

    testVoice: () => {
      const snap = getActiveSnapshot();
      const msg = buildGreeting(snap.profile);
      speakText(msg, snap.profile.preferredLanguage, snap.profile);
    },

    submitVoiceOrTextCommand: (text, speakResponse = true) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const snap = getActiveSnapshot();
      const prevContext = get().context;

      // Guard duplicate rapid confirmations while the same pending operation is committing
      const isConfirmWord = /^(yes|confirm|ok|seri|aamam|aama|proceed|save|confirm\s+pannu)/i.test(
        trimmed,
      );
      if (isConfirmWord && prevContext.pendingOperation) {
        const opKey = `${prevContext.pendingOperation.type}:${JSON.stringify(prevContext.pendingOperation.payload)}`;
        if (get().committedOperationKeys[opKey]) {
          get().pushToast({
            title: 'Already Processing',
            description: 'Prevented duplicate transaction commit.',
            tone: 'info',
          });
          return;
        }
        set((s) => ({
          committedOperationKeys: { ...s.committedOperationKeys, [opKey]: true },
        }));
        globalThis.setTimeout(() => {
          set((s) => {
            const nextKeys = { ...s.committedOperationKeys };
            delete nextKeys[opKey];
            return { committedOperationKeys: nextKeys };
          });
        }, 4000);
      }

      set({ robotState: 'thinking' });

      const userTurn: ConversationTurn = {
        id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        role: 'user',
        text: trimmed,
        language: snap.profile.preferredLanguage,
        timestamp: new Date().toISOString(),
      };

      const res = processVoiceCommand({
        rawInput: trimmed,
        snapshot: snap,
        context: prevContext,
      });

      let updatedProfile = snap.profile;
      let langToUse = snap.profile.preferredLanguage;

      if (res.switchLanguageTo) {
        langToUse = res.switchLanguageTo;
        updatedProfile = { ...updatedProfile, preferredLanguage: res.switchLanguageTo };
      }
      if (res.adjustSpeechRate !== undefined) {
        updatedProfile = {
          ...updatedProfile,
          voiceSettings: { ...updatedProfile.voiceSettings, rate: res.adjustSpeechRate },
        };
      }

      if (res.nextSnapshot) {
        const snapWithProfile =
          res.switchLanguageTo || res.adjustSpeechRate !== undefined
            ? { ...res.nextSnapshot, profile: updatedProfile }
            : res.nextSnapshot;
        // Optimistic update + rollback on DB error
        set((s) => ({
          businesses: s.businesses.map((b) => (b.profile.id === snapWithProfile.profile.id ? snapWithProfile : b)),
        }));
        void persistSnapshot(snapWithProfile).catch(() => {
          set((s) => ({
            businesses: s.businesses.map((b) => (b.profile.id === snap.profile.id ? snap : b)),
            robotState: 'error',
          }));
        });
      } else if (res.switchLanguageTo || res.adjustSpeechRate !== undefined) {
        const profileSnap = { ...snap, profile: updatedProfile };
        void persistSnapshot(profileSnap).catch(() => {});
      }

      if (res.calculatorItem) {
        set((s) => ({ calculatorHistory: [res.calculatorItem!, ...s.calculatorHistory] }));
      }

      // Execute structured allowlisted UI actions (navigation, form open, draft updates, etc.)
      if ((res.uiActions && res.uiActions.length > 0) || res.nextSnapshot || res.navigateTo) {
        set({ robotState: 'executing' });
      }
      if (res.uiActions && res.uiActions.length > 0) {
        get().dispatchUIActions(res.uiActions);
      }
      const hasNavUiAction = Boolean(
        res.uiActions?.some(
          (a) => a.type === 'NAVIGATE_TO_MODULE' || a.type === 'NAVIGATE_PREVIOUS',
        ),
      );
      if (res.navigateTo && !hasNavUiAction) {
        get().setActiveSection(res.navigateTo);
      }

      // Keep shared liveForm.invoiceDraft synchronized with context & completed transactions
      const saleCommitted =
        Boolean(res.nextSnapshot) && res.nextSnapshot!.sales.length > snap.sales.length;
      const quoteCommitted =
        Boolean(res.nextSnapshot) && res.nextSnapshot!.quotations.length > snap.quotations.length;
      if (saleCommitted || quoteCommitted) {
        set((s) => ({
          liveForm: {
            ...s.liveForm,
            activeWorkflow: 'idle',
            focusedField: null,
            invoiceDraft: createInitialLiveFormState().invoiceDraft,
            subTabs: {
              ...s.liveForm.subTabs,
              billing: quoteCommitted ? 'quotations' : s.liveForm.subTabs.billing,
            },
          },
        }));
      } else if (res.nextContext.draftBill !== prevContext.draftBill) {
        const draft = res.nextContext.draftBill;
        set((s) => ({
          liveForm: {
            ...s.liveForm,
            invoiceDraft: draft
              ? {
                  ...s.liveForm.invoiceDraft,
                  customerId: draft.customerId ?? s.liveForm.invoiceDraft.customerId,
                  customerName: draft.customerName || s.liveForm.invoiceDraft.customerName,
                  paymentMethod: draft.paymentMethod ?? s.liveForm.invoiceDraft.paymentMethod,
                  items: draft.items.map((it) => ({
                    itemId: it.itemId,
                    quantity: it.quantity,
                    unitPrice: it.unitPrice,
                    discountPercent: 0,
                  })),
                }
              : s.liveForm.invoiceDraft,
          },
        }));
      }

      if (res.triggerPrintInvoice && snap.sales.length > 0) {
        set({ printInvoiceId: res.nextSnapshot?.sales[0]?.id ?? snap.sales[0].id });
      }

      const assistantTurn: ConversationTurn = {
        id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        role: 'assistant',
        text: res.replyText,
        spokenText: res.spokenText,
        language: langToUse,
        timestamp: new Date().toISOString(),
        module: res.navigateTo,
        status: res.status,
        dataCard: res.dataCard,
      };

      const nextRobotState: RobotState =
        res.status === 'confirm'
          ? 'waiting_confirmation'
          : res.status === 'error'
            ? 'error'
            : 'success';

      set((s) => ({
        conversation: [...s.conversation, userTurn, assistantTurn],
        context: res.nextContext,
        robotState: nextRobotState,
      }));

      if (res.pauseMicStandby) {
        speechRecognitionService.stop();
        set({ isListening: false, smartShopMode: false, smartShopAwake: false });
      } else if (res.resumeMicNow) {
        void get().startMic(true);
      }

      if (res.stopSpeakingNow) {
        speechSynthesisService.stop();
        speechRecognitionService.resumeAfterTts();
        set({ isSpeaking: false, robotState: get().isListening ? 'listening' : 'ready' });
      } else if (res.replayLast) {
        get().replayLastSpeech();
      } else if (speakResponse && (updatedProfile.voiceSettings.autoSpeak ?? true)) {
        speakText(res.spokenText, langToUse, updatedProfile);
      } else {
        globalThis.setTimeout(() => {
          if (get().robotState === 'success') set({ robotState: 'ready' });
        }, 1600);
      }
    },

    confirmPendingVoiceOperation: () => {
      if (!get().context.pendingOperation) return;
      get().submitVoiceOrTextCommand('Yes confirm', true);
    },

    cancelPendingVoiceOperation: () => {
      get().submitVoiceOrTextCommand('Cancel', true);
    },

    clearConversation: () => {
      const snap = getActiveSnapshot();
      const greeting = buildGreeting(snap.profile);
      set({
        conversation: [
          {
            id: `turn_${Date.now()}`,
            role: 'assistant',
            text: greeting,
            language: snap.profile.preferredLanguage,
            timestamp: new Date().toISOString(),
            status: 'ok',
          },
        ],
        context: {
          activeSection: get().activeSection,
          currentIntent: 'GREETING',
          previousQuestion: 'offer_briefing',
          currentDateRange: 'today',
          lastAssistantSpeech: greeting,
        },
        robotState: 'ready',
      });
    },

    addOrUpdateCatalogItem: async (item) => {
      const snap = getActiveSnapshot();
      const today = getDateOffsetISO(0);
      if (item.id) {
        const next: BusinessSnapshot = {
          ...snap,
          catalog: snap.catalog.map((c) =>
            c.id === item.id ? { ...c, ...item, updatedAt: today } : c,
          ),
        };
        await persistSnapshot(next);
      } else {
        const newItem: ProductOrService = {
          ...item,
          id: `cat_${Date.now().toString(36)}`,
          businessId: snap.profile.id,
          createdAt: today,
          updatedAt: today,
        };
        await persistSnapshot({ ...snap, catalog: [newItem, ...snap.catalog] });
      }
      get().pushToast({ title: `${item.kind === 'service' ? 'Service' : 'Product'} Saved`, description: item.name, tone: 'success' });
    },

    addOrUpdateCustomer: async (cust) => {
      const snap = getActiveSnapshot();
      const today = getDateOffsetISO(0);
      if (cust.id) {
        await persistSnapshot({
          ...snap,
          customers: snap.customers.map((c) => (c.id === cust.id ? { ...c, ...cust } : c)),
        });
      } else {
        const newCust: Customer = {
          ...cust,
          id: `cust_${Date.now().toString(36)}`,
          businessId: snap.profile.id,
          createdAt: today,
        };
        await persistSnapshot({ ...snap, customers: [newCust, ...snap.customers] });
      }
      get().pushToast({ title: 'Customer Saved', description: cust.name, tone: 'success' });
    },

    addOrUpdateSupplier: async (sup) => {
      const snap = getActiveSnapshot();
      const today = getDateOffsetISO(0);
      if (sup.id) {
        await persistSnapshot({
          ...snap,
          suppliers: snap.suppliers.map((s) => (s.id === sup.id ? { ...s, ...sup } : s)),
        });
      } else {
        const newSup: Supplier = {
          ...sup,
          id: `sup_${Date.now().toString(36)}`,
          businessId: snap.profile.id,
          createdAt: today,
        };
        await persistSnapshot({ ...snap, suppliers: [newSup, ...snap.suppliers] });
      }
      get().pushToast({ title: 'Supplier Saved', description: sup.name, tone: 'success' });
    },

    confirmSale: async (input) => {
      const snap = getActiveSnapshot();
      const res = confirmSaleTransaction(snap, input);
      await persistSnapshot(res.next);
      get().pushToast({
        title: `Invoice ${res.invoice.invoiceNumber} Saved`,
        description: `Total ₹${res.invoice.grandTotal} · ${res.invoice.status.toUpperCase()}`,
        tone: 'success',
      });
      return res.invoice.id;
    },

    cancelOrReturnSale: async (invoiceId, mode) => {
      const snap = getActiveSnapshot();
      const next = cancelOrReturnSaleTransaction(snap, invoiceId, mode);
      await persistSnapshot(next);
      get().pushToast({ title: `Invoice ${mode}`, tone: 'warning' });
    },

    createQuotation: async (input) => {
      const snap = getActiveSnapshot();
      const res = createQuotationTransaction(snap, input);
      await persistSnapshot(res.next);
      get().pushToast({
        title: `Quotation ${res.quotation.quotationNumber} Created`,
        tone: 'success',
      });
    },

    convertQuotationToSale: async (quotationId, paymentMethod) => {
      const snap = getActiveSnapshot();
      const q = snap.quotations.find((x) => x.id === quotationId);
      if (!q) throw new Error('Quotation not found.');
      const res = confirmSaleTransaction(snap, {
        items: q.items.map((li) => ({
          itemId: li.itemId,
          quantity: li.quantity,
          unitPrice: li.unitPrice,
          discountPercent: li.discountPercent,
        })),
        customerId: q.customerId,
        customerName: q.customerName,
        placeOfSupply: q.placeOfSupply,
        paymentMethod,
        sourceQuotationId: q.id,
        notes: `Converted from ${q.quotationNumber}`,
      });
      await persistSnapshot(res.next);
      get().pushToast({
        title: `Converted ${q.quotationNumber} to ${res.invoice.invoiceNumber}`,
        tone: 'success',
      });
    },

    recordPurchase: async (input) => {
      const snap = getActiveSnapshot();
      const res = recordPurchaseTransaction(snap, input);
      await persistSnapshot(res.next);
      get().pushToast({
        title: `${res.purchase.purchaseNumber} Recorded`,
        description: `${res.purchase.supplierName} · ₹${res.purchase.grandTotal}`,
        tone: 'success',
      });
    },

    adjustStock: async (input) => {
      const snap = getActiveSnapshot();
      const next = adjustStockTransaction(snap, input);
      await persistSnapshot(next);
      get().pushToast({ title: 'Inventory Updated', description: input.reason, tone: 'success' });
    },

    recordExpense: async (input) => {
      const snap = getActiveSnapshot();
      const res = recordExpenseTransaction(snap, input);
      await persistSnapshot(res.next);
      get().pushToast({
        title: 'Expense Recorded',
        description: `${input.category} · ₹${input.amount}`,
        tone: 'success',
      });
    },

    recordIncome: async (input) => {
      const snap = getActiveSnapshot();
      const next = recordIncomeTransaction(snap, input);
      await persistSnapshot(next);
      get().pushToast({ title: 'Income Recorded', description: `${input.title} · ₹${input.amount}`, tone: 'success' });
    },

    recordPartyPayment: async (input) => {
      const snap = getActiveSnapshot();
      const next = recordPartyPaymentTransaction(snap, input);
      await persistSnapshot(next);
      get().pushToast({ title: 'Payment Recorded', description: `₹${input.amount}`, tone: 'success' });
    },

    dayOpenCloseCash: async (action, accountId, countedAmount) => {
      const snap = getActiveSnapshot();
      const today = getDateOffsetISO(0);
      const nextAccounts = snap.cashBankAccounts.map((acc) => {
        if (acc.id !== accountId) return acc;
        if (action === 'open') {
          return { ...acc, dayOpenedDate: today, dayOpeningBalance: countedAmount ?? acc.currentBalance };
        }
        return {
          ...acc,
          dayClosedDate: today,
          currentBalance: countedAmount !== undefined ? round2(countedAmount) : acc.currentBalance,
        };
      });
      await persistSnapshot({ ...snap, cashBankAccounts: nextAccounts });
      get().pushToast({
        title: action === 'open' ? 'Cash Day Opened' : 'Cash Day Closed & Reconciled',
        tone: 'success',
      });
    },

    addOrUpdateStaff: async (member) => {
      const snap = getActiveSnapshot();
      const today = getDateOffsetISO(0);
      if (member.id) {
        await persistSnapshot({
          ...snap,
          staff: snap.staff.map((st) => (st.id === member.id ? { ...st, ...member } : st)),
        });
      } else {
        const nextMember: StaffMember = {
          ...member,
          id: `stf_${Date.now().toString(36)}`,
          businessId: snap.profile.id,
          joinedAt: today,
        };
        await persistSnapshot({ ...snap, staff: [...snap.staff, nextMember] });
      }
      get().pushToast({ title: 'Staff Directory Updated', description: member.name, tone: 'success' });
    },

    addReminder: async (rem) => {
      const snap = getActiveSnapshot();
      const newRem: ReminderAlert = {
        ...rem,
        id: `rem_${Date.now().toString(36)}`,
        businessId: snap.profile.id,
        createdAt: getDateOffsetISO(0),
      };
      await persistSnapshot({ ...snap, reminders: [newRem, ...snap.reminders] });
      get().pushToast({ title: 'Reminder Added', description: rem.title, tone: 'success' });
    },

    updateReminderStatus: async (id, status) => {
      const snap = getActiveSnapshot();
      await persistSnapshot({
        ...snap,
        reminders: snap.reminders.map((r) => (r.id === id ? { ...r, status } : r)),
      });
    },

    addCalculatorHistory: (item) =>
      set((s) => ({ calculatorHistory: [item, ...s.calculatorHistory].slice(0, 30) })),

    transferCalcToBilling: (amount) =>
      set({ pendingBillingTransferAmount: round2(amount), activeSection: 'billing' }),

    clearBillingTransfer: () => set({ pendingBillingTransferAmount: null }),

    setPrintInvoiceId: (id) => set({ printInvoiceId: id }),

    pushToast: (toast) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
      globalThis.setTimeout(() => {
        get().dismissToast(id);
      }, 4200);
    },

    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  };
});

export function useActiveSnapshot(): BusinessSnapshot {
  const businesses = useAppStore((s) => s.businesses);
  const activeBusinessId = useAppStore((s) => s.activeBusinessId);
  return businesses.find((b) => b.profile.id === activeBusinessId) ?? businesses[0];
}
