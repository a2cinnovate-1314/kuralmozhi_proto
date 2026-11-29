export type BusinessType =
  | 'retail'
  | 'wholesale'
  | 'manufacturing'
  | 'trading'
  | 'service'
  | 'freelancer'
  | 'other';

export type LanguageCode = 'ta' | 'tanglish' | 'en';

export type NavSectionId =
  | 'dashboard'
  | 'assistant'
  | 'billing'
  | 'catalog'
  | 'inventory'
  | 'parties'
  | 'finance'
  | 'gst'
  | 'reports'
  | 'settings';

export type ModuleKey =
  | 'dashboard'
  | 'assistant'
  | 'sales_billing'
  | 'products_services'
  | 'purchases'
  | 'inventory'
  | 'customers'
  | 'suppliers'
  | 'payments'
  | 'income'
  | 'expenses'
  | 'ledger'
  | 'cash_bank'
  | 'gst_tax'
  | 'profit_loss'
  | 'quotations'
  | 'reports'
  | 'calculator'
  | 'staff'
  | 'reminders'
  | 'settings'
  | 'security';

export interface BusinessProfile {
  id: string;
  name: string;
  ownerName: string;
  honorific: string; // e.g., 'anna', 'sir', 'madam', 'boss'
  businessType: BusinessType;
  address: string;
  state: string;
  phone: string;
  email: string;
  preferredLanguage: LanguageCode;
  currencySymbol: string;
  currencyCode: string;
  financialYear: string;
  gstRegistered: boolean;
  gstin?: string;
  invoicePrefix: string;
  quotationPrefix: string;
  enabledModules: Record<ModuleKey, boolean>;
  units: string[];
  voiceSettings: {
    rate: number;
    pitch: number;
    volume: number;
    autoSpeak: boolean;
    continuousConversation: boolean;
    micSensitivity: 'low' | 'balanced' | 'high';
    femaleVoiceId: 'auto' | 'ta-IN-PallaviNeural' | 'en-IN-NeerjaNeural' | 'en-IN-NeerjaExpressiveNeural';
    preferredVoiceName?: string;
    inputLangMode?: 'auto' | 'en-IN' | 'ta-IN';
    inactivityTimeoutSec?: number;
    neuralTtsEndpoint?: string;
    smartShopMode: boolean;
    wakePhrase: string;
  };
  securitySettings: {
    requireConfirmationForFinance: boolean;
    requirePinForSettings: boolean;
    demoPin: string;
  };
  isDemo: boolean;
  onboardingCompleted: boolean;
}

export type CatalogItemKind = 'product' | 'service';

export interface ProductOrService {
  id: string;
  businessId: string;
  kind: CatalogItemKind;
  name: string;
  aliases: string[];
  category: string;
  sku?: string;
  barcode?: string;
  hsnOrSac: string;
  unit: string;
  purchaseCost?: number;
  sellingPrice: number;
  gstRate: number; // percentage: 0, 5, 12, 18, 28
  taxInclusive: boolean;
  trackInventory: boolean;
  stock: number;
  minStock: number;
  batchNumber?: string;
  expiryDate?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  state?: string;
  gstin?: string;
  openingBalance: number;
  outstanding: number; // positive = receivable from customer
  creditLimit?: number;
  notes?: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  state?: string;
  gstin?: string;
  openingBalance: number;
  outstanding: number; // positive = payable to supplier
  notes?: string;
  createdAt: string;
}

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank' | 'credit';

export interface InvoiceLineItem {
  id: string;
  itemId: string;
  kind: CatalogItemKind;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  costPrice?: number;
  discountPercent: number;
  gstRate: number;
  taxInclusive: boolean;
  hsnOrSac: string;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalAmount: number;
}

export type InvoiceStatus = 'paid' | 'partial' | 'unpaid' | 'cancelled' | 'returned';

export interface SalesInvoice {
  id: string;
  businessId: string;
  invoiceNumber: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  customerId?: string;
  customerName: string;
  placeOfSupply: string;
  isInterstate: boolean;
  isGstInvoice: boolean;
  items: InvoiceLineItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  paymentMethod: PaymentMethod;
  status: InvoiceStatus;
  staffId?: string;
  staffName?: string;
  notes?: string;
  sourceQuotationId?: string;
}

export type QuotationStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'converted';

export interface Quotation {
  id: string;
  businessId: string;
  quotationNumber: string;
  date: string;
  validUntil: string;
  customerId?: string;
  customerName: string;
  placeOfSupply: string;
  items: InvoiceLineItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  status: QuotationStatus;
  notes?: string;
  convertedInvoiceId?: string;
  createdAt: string;
}

export type PurchaseStatus = 'ordered' | 'received' | 'paid' | 'partial' | 'returned';

export interface PurchaseLineItem {
  id: string;
  itemId: string;
  name: string;
  unit: string;
  quantity: number;
  unitCost: number;
  gstRate: number;
  taxAmount: number;
  totalAmount: number;
}

export interface PurchaseRecord {
  id: string;
  businessId: string;
  purchaseNumber: string;
  kind: 'purchase_invoice' | 'purchase_order';
  date: string;
  createdAt: string;
  supplierId?: string;
  supplierName: string;
  supplierInvoiceNo?: string;
  items: PurchaseLineItem[];
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  paymentMethod: PaymentMethod;
  status: PurchaseStatus;
  notes?: string;
}

export type StockMovementType =
  | 'stock_in'
  | 'stock_out'
  | 'sale'
  | 'sale_return'
  | 'purchase'
  | 'purchase_return'
  | 'damaged'
  | 'adjustment';

export interface StockMovement {
  id: string;
  businessId: string;
  itemId: string;
  itemName: string;
  date: string;
  createdAt: string;
  type: StockMovementType;
  quantityDelta: number;
  balanceAfter: number;
  referenceId?: string;
  reason: string;
}

export interface PaymentRecord {
  id: string;
  businessId: string;
  date: string;
  createdAt: string;
  direction: 'incoming' | 'outgoing';
  partyType: 'customer' | 'supplier' | 'other';
  partyId?: string;
  partyName: string;
  amount: number;
  method: Exclude<PaymentMethod, 'credit'>;
  referenceNo: string;
  allocatedInvoiceId?: string;
  notes?: string;
}

export interface IncomeRecord {
  id: string;
  businessId: string;
  date: string;
  createdAt: string;
  category: 'sales_income' | 'service_income' | 'commission' | 'interest' | 'other';
  title: string;
  amount: number;
  paymentMethod: Exclude<PaymentMethod, 'credit'>;
  linkedInvoiceId?: string;
  notes?: string;
}

export type ExpenseCategory =
  | 'Rent'
  | 'Salary'
  | 'Electricity'
  | 'Transport'
  | 'Fuel'
  | 'Maintenance'
  | 'Office'
  | 'Packaging'
  | 'Marketing'
  | 'Other';

export interface ExpenseRecord {
  id: string;
  businessId: string;
  date: string;
  createdAt: string;
  category: ExpenseCategory | string;
  description: string;
  amount: number;
  paymentMethod: Exclude<PaymentMethod, 'credit'>;
  receiptName?: string;
  notes?: string;
}

export type AccountType = 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense';

export interface JournalLine {
  accountCode: string;
  accountName: string;
  accountType: AccountType;
  debit: number;
  credit: number;
  partyId?: string;
}

export interface JournalEntry {
  id: string;
  businessId: string;
  date: string;
  createdAt: string;
  referenceType: 'sale' | 'purchase' | 'payment' | 'expense' | 'income' | 'opening' | 'manual';
  referenceId?: string;
  narration: string;
  lines: JournalLine[];
}

export interface CashBankAccount {
  id: string;
  businessId: string;
  name: string;
  kind: 'cash' | 'bank';
  accountNumberMasked?: string;
  openingBalance: number;
  currentBalance: number;
  dayOpenedDate?: string;
  dayOpeningBalance?: number;
  dayClosedDate?: string;
}

export interface CashBankTransaction {
  id: string;
  businessId: string;
  accountId: string;
  date: string;
  createdAt: string;
  type: 'in' | 'out';
  amount: number;
  description: string;
  referenceType: string;
  referenceId?: string;
}

export type StaffRole = 'Owner' | 'Manager' | 'Cashier' | 'Accountant' | 'Staff';

export interface StaffMember {
  id: string;
  businessId: string;
  name: string;
  role: StaffRole;
  phone: string;
  email?: string;
  active: boolean;
  permissions: string[];
  joinedAt: string;
}

export interface ReminderAlert {
  id: string;
  businessId: string;
  type: 'low_stock' | 'expiry' | 'customer_payment' | 'supplier_payment' | 'gst' | 'daily_summary' | 'custom';
  title: string;
  description: string;
  dueDate: string;
  recurring?: 'none' | 'daily' | 'weekly' | 'monthly';
  status: 'active' | 'snoozed' | 'done';
  severity: 'info' | 'warning' | 'critical';
  relatedId?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  businessId: string;
  timestamp: string;
  actor: string;
  channel: 'ui' | 'voice' | 'system';
  action: string;
  module: ModuleKey;
  details: string;
}

export interface CalculatorHistoryItem {
  id: string;
  expression: string;
  resultText: string;
  numericValue: number;
  mode: string;
  timestamp: string;
}

// Voice & Conversational AI Types
export type RobotState =
  | 'idle'
  | 'ready'
  | 'listening'
  | 'thinking'
  | 'executing'
  | 'speaking'
  | 'waiting_confirmation'
  | 'success'
  | 'error';

export type IntentActionType =
  | 'read'
  | 'create'
  | 'update'
  | 'finance'
  | 'navigate'
  | 'calculate'
  | 'report'
  | 'conversation';

export interface DraftBillState {
  customerId?: string;
  customerName: string;
  paymentMethod: PaymentMethod;
  discountPercent: number;
  items: Array<{
    itemId: string;
    name: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    gstRate: number;
  }>;
}

export interface PendingVoiceOperation {
  id: string;
  type:
    | 'confirm_bill'
    | 'record_expense'
    | 'customer_payment'
    | 'supplier_payment'
    | 'adjust_stock'
    | 'create_quotation'
    | 'reset_demo';
  summary: string;
  promptSpeech: string;
  payload: Record<string, unknown>;
}

export interface SlotFillingState {
  intent: string;
  missingSlots: string[];
  collected: Record<string, unknown>;
}

export interface ConversationContext {
  activeSection: NavSectionId;
  currentIntent?: string;
  previousIntent?: string;
  previousQuestion?:
    | 'offer_briefing'
    | 'offer_low_stock'
    | 'offer_pending_customers'
    | 'clarify_customer'
    | 'clarify_quantity'
    | 'clarify_expense';
  activeWorkflow?: string;
  selectedCustomerId?: string;
  selectedSupplierId?: string;
  selectedItemId?: string;
  lastQueriedRecord?: {
    entity: 'customer' | 'supplier' | 'item' | 'invoice';
    id: string;
    label: string;
  };
  candidateRecords?: Array<{
    entity: 'customer' | 'supplier' | 'item';
    id: string;
    label: string;
  }>;
  conversationPaused?: boolean;
  responseCounter?: number;
  currentDateRange: 'today' | 'yesterday' | 'week' | 'month';
  draftBill?: DraftBillState;
  pendingOperation?: PendingVoiceOperation;
  slotFilling?: SlotFillingState;
  previousCalculation?: CalculatorHistoryItem;
  lastTopic?: 'sales' | 'expenses' | 'profit' | 'inventory' | 'customer' | 'supplier' | 'gst' | 'billing';
  lastSalesComparison?: {
    todaySales: number;
    yesterdaySales: number;
    diff: number;
    percentChange: number;
  };
  lastAssistantSpeech?: string;
}

export interface ConversationTurn {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  spokenText?: string;
  language: LanguageCode;
  timestamp: string;
  intent?: string;
  module?: NavSectionId;
  status?: 'ok' | 'clarify' | 'confirm' | 'error';
  dataCard?: {
    title: string;
    metrics?: Array<{ label: string; value: string }>;
  };
}

export interface BusinessSnapshot {
  profile: BusinessProfile;
  catalog: ProductOrService[];
  customers: Customer[];
  suppliers: Supplier[];
  sales: SalesInvoice[];
  quotations: Quotation[];
  purchases: PurchaseRecord[];
  stockMovements: StockMovement[];
  payments: PaymentRecord[];
  incomes: IncomeRecord[];
  expenses: ExpenseRecord[];
  journalEntries: JournalEntry[];
  cashBankAccounts: CashBankAccount[];
  cashBankTransactions: CashBankTransaction[];
  staff: StaffMember[];
  reminders: ReminderAlert[];
  auditLogs: AuditLog[];
}
