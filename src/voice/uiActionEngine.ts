import { MODULE_BY_ID, type ModuleSubTab, type VoiceFormId } from '../config/moduleRegistry';
import type { ModuleKey, NavSectionId, PaymentMethod } from '../types/business';

export type UIAction =
  | { type: 'NAVIGATE_TO_MODULE'; module: ModuleKey; subTab?: ModuleSubTab }
  | { type: 'NAVIGATE_PREVIOUS' }
  | { type: 'OPEN_FORM'; form: VoiceFormId }
  | { type: 'OPEN_RECORD'; entity: 'customer' | 'supplier' | 'invoice' | 'item'; id: string }
  | { type: 'CREATE_DRAFT'; workflow: 'invoice' | 'quotation' | 'expense' | 'purchase' }
  | { type: 'UPDATE_FORM_FIELD'; form: VoiceFormId | 'gst_calc' | 'smart_calc'; field: string; value: unknown }
  | {
      type: 'ADD_FORM_ITEM';
      itemId: string;
      name: string;
      unit: string;
      quantity: number;
      unitPrice: number;
      gstRate: number;
    }
  | { type: 'REMOVE_FORM_ITEM'; itemId: string }
  | { type: 'SELECT_RECORD'; entity: 'customer' | 'supplier' | 'item'; id: string; label?: string }
  | { type: 'APPLY_FILTER'; target: 'catalog' | 'sales' | 'reports' | 'inventory'; filter: Record<string, string> }
  | { type: 'CLEAR_FILTER'; target?: string }
  | { type: 'SEARCH_RECORDS'; query: string }
  | { type: 'SHOW_PREVIEW'; kind: 'invoice' | 'quotation'; id?: string }
  | { type: 'REQUEST_CONFIRMATION'; summary: string }
  | { type: 'SUBMIT_FORM'; form: VoiceFormId }
  | { type: 'CANCEL_OPERATION' }
  | { type: 'CLOSE_MODAL' }
  | { type: 'GENERATE_REPORT'; reportType: string }
  | { type: 'DOWNLOAD_DOCUMENT'; docType: 'invoice_pdf' | 'backup_json' | 'report_csv' }
  | { type: 'SHOW_NOTIFICATION'; title: string; description?: string; tone?: 'success' | 'info' | 'warning' | 'error' }
  | { type: 'FOCUS_FIELD'; field: string }
  | { type: 'SCROLL_TO_SECTION'; elementId: string };

const ALLOWLISTED_ACTION_TYPES = new Set<UIAction['type']>([
  'NAVIGATE_TO_MODULE',
  'NAVIGATE_PREVIOUS',
  'OPEN_FORM',
  'OPEN_RECORD',
  'CREATE_DRAFT',
  'UPDATE_FORM_FIELD',
  'ADD_FORM_ITEM',
  'REMOVE_FORM_ITEM',
  'SELECT_RECORD',
  'APPLY_FILTER',
  'CLEAR_FILTER',
  'SEARCH_RECORDS',
  'SHOW_PREVIEW',
  'REQUEST_CONFIRMATION',
  'SUBMIT_FORM',
  'CANCEL_OPERATION',
  'CLOSE_MODAL',
  'GENERATE_REPORT',
  'DOWNLOAD_DOCUMENT',
  'SHOW_NOTIFICATION',
  'FOCUS_FIELD',
  'SCROLL_TO_SECTION',
]);

export function isValidUIAction(candidate: unknown): candidate is UIAction {
  if (!candidate || typeof candidate !== 'object') return false;
  const act = candidate as { type?: unknown };
  if (typeof act.type !== 'string') return false;
  return ALLOWLISTED_ACTION_TYPES.has(act.type as UIAction['type']);
}

export interface LiveFormState {
  activeForm: VoiceFormId | null;
  activeWorkflow: 'idle' | 'invoice_creation' | 'quotation_creation' | 'expense_entry' | 'purchase_entry' | 'stock_adjustment' | 'party_payment';
  focusedField: string | null;
  subTabs: {
    billing: 'new_bill' | 'history' | 'quotations';
    inventory: 'inventory' | 'purchases' | 'movements';
    parties: 'customers' | 'suppliers';
    finance: 'expenses' | 'income' | 'payments' | 'cash_bank' | 'ledger' | 'pnl';
    gst: 'calculator' | 'gstr1' | 'gstr3b' | 'einvoice';
    reports: 'reports' | 'calculator';
    settings: 'profile' | 'staff' | 'reminders' | 'security';
  };
  invoiceDraft: {
    billMode: 'invoice' | 'quotation';
    customerId: string;
    customerName: string;
    paymentMethod: PaymentMethod;
    extraDiscount: number;
    partialPaid: string;
    notes: string;
    items: Array<{
      itemId: string;
      quantity: number;
      unitPrice: number;
      discountPercent: number;
    }>;
  };
  expenseDraft: {
    category: string;
    description: string;
    amount: string;
    paymentMethod: Exclude<PaymentMethod, 'credit'>;
  };
  productDraft: {
    kind: 'product' | 'service';
    name: string;
    sellingPrice: string;
    unit: string;
  };
  reminderDraft: {
    title: string;
    description: string;
  };
  filters: {
    catalogSearch: string;
    catalogKind: 'all' | 'product' | 'service';
    salesSearch: string;
    partiesSearch: string;
    reportKind: string;
  };
  selectedPartyId: string | null;
}

export function createInitialLiveFormState(): LiveFormState {
  return {
    activeForm: null,
    activeWorkflow: 'idle',
    focusedField: null,
    subTabs: {
      billing: 'new_bill',
      inventory: 'inventory',
      parties: 'customers',
      finance: 'expenses',
      gst: 'calculator',
      reports: 'reports',
      settings: 'profile',
    },
    invoiceDraft: {
      billMode: 'invoice',
      customerId: '',
      customerName: 'Walk-in Customer',
      paymentMethod: 'cash',
      extraDiscount: 0,
      partialPaid: '',
      notes: '',
      items: [],
    },
    expenseDraft: {
      category: 'Transport',
      description: '',
      amount: '',
      paymentMethod: 'cash',
    },
    productDraft: {
      kind: 'product',
      name: '',
      sellingPrice: '',
      unit: 'pcs',
    },
    reminderDraft: {
      title: '',
      description: '',
    },
    filters: {
      catalogSearch: '',
      catalogKind: 'all',
      salesSearch: '',
      partiesSearch: '',
      reportKind: 'sales',
    },
    selectedPartyId: null,
  };
}

export function voiceHighlightClass(active: boolean): string {
  return active
    ? 'ring-2 ring-[#F47750]/70 bg-[#FFF4EE] transition-all duration-300'
    : '';
}

export function resolveSectionFromModule(moduleId: ModuleKey): {
  section: NavSectionId;
  subTab?: ModuleSubTab;
} {
  const entry = MODULE_BY_ID[moduleId];
  return {
    section: entry?.section ?? 'dashboard',
    subTab: entry?.subTab,
  };
}
