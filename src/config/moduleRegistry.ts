import type { ModuleKey, NavSectionId } from '../types/business';

export type ModuleSubTab =
  | 'new_bill'
  | 'history'
  | 'quotations'
  | 'inventory'
  | 'purchases'
  | 'movements'
  | 'customers'
  | 'suppliers'
  | 'expenses'
  | 'income'
  | 'payments'
  | 'cash_bank'
  | 'ledger'
  | 'pnl'
  | 'calculator'
  | 'gstr1'
  | 'gstr3b'
  | 'einvoice'
  | 'reports'
  | 'profile'
  | 'staff'
  | 'reminders'
  | 'security';

export type VoiceFormId =
  | 'new_invoice'
  | 'new_quotation'
  | 'new_product'
  | 'new_service'
  | 'new_purchase'
  | 'stock_adjust'
  | 'new_customer'
  | 'new_supplier'
  | 'record_payment'
  | 'new_expense'
  | 'new_income'
  | 'new_staff'
  | 'new_reminder'
  | 'backup_restore';

export interface ModuleRegistryEntry {
  moduleId: ModuleKey;
  section: NavSectionId;
  route: string;
  subTab?: ModuleSubTab;
  displayName: string;
  tamilAliases: string[];
  tanglishAliases: string[];
  englishAliases: string[];
  supportedForms: VoiceFormId[];
  supportedActions: string[];
  requiredPermission: string;
  sampleVoiceCommands: string[];
}

export const MODULE_REGISTRY: ModuleRegistryEntry[] = [
  {
    moduleId: 'dashboard',
    section: 'dashboard',
    route: '/',
    displayName: 'Dashboard',
    tamilAliases: ['முகப்பு', 'டேஷ்போர்டு'],
    tanglishAliases: ['dashboard', 'home', 'mukappu'],
    englishAliases: ['dashboard', 'home', 'overview'],
    supportedForms: [],
    supportedActions: ['NAVIGATE_TO_MODULE', 'SCROLL_TO_SECTION'],
    requiredPermission: 'dashboard',
    sampleVoiceCommands: ['Dashboard-ku po', 'Inniku sales evlo?'],
  },
  {
    moduleId: 'assistant',
    section: 'assistant',
    route: '/assistant',
    displayName: 'AI Assistant',
    tamilAliases: ['குரல் உதவியாளர்', 'உதவி'],
    tanglishAliases: ['assistant', 'voice assistant', 'ai assistant'],
    englishAliases: ['assistant', 'ai assistant', 'voice'],
    supportedForms: [],
    supportedActions: ['NAVIGATE_TO_MODULE'],
    requiredPermission: 'read',
    sampleVoiceCommands: ['Assistant open pannu', 'Hey KuralMozhi'],
  },
  {
    moduleId: 'sales_billing',
    section: 'billing',
    route: '/billing',
    subTab: 'new_bill',
    displayName: 'Sales & Billing',
    tamilAliases: ['பில்', 'விற்பனை', 'பில்லிங்'],
    tanglishAliases: ['bill', 'billing', 'sales', 'invoice'],
    englishAliases: ['sales', 'billing', 'invoice', 'pos'],
    supportedForms: ['new_invoice'],
    supportedActions: ['NAVIGATE_TO_MODULE', 'OPEN_FORM', 'CREATE_DRAFT', 'ADD_FORM_ITEM', 'UPDATE_FORM_FIELD', 'REMOVE_FORM_ITEM', 'REQUEST_CONFIRMATION', 'SUBMIT_FORM', 'SHOW_PREVIEW'],
    requiredPermission: 'sales_billing',
    sampleVoiceCommands: ['KuralMozhi, bill create pannu', 'Billing page open pannu', 'பில் போடு'],
  },
  {
    moduleId: 'products_services',
    section: 'catalog',
    route: '/catalog',
    displayName: 'Products & Services',
    tamilAliases: ['பொருட்கள்', 'சேவைகள்'],
    tanglishAliases: ['product', 'products', 'service', 'services', 'catalog'],
    englishAliases: ['products', 'services', 'catalog', 'items'],
    supportedForms: ['new_product', 'new_service'],
    supportedActions: ['NAVIGATE_TO_MODULE', 'OPEN_FORM', 'SEARCH_RECORDS', 'APPLY_FILTER'],
    requiredPermission: 'products_services',
    sampleVoiceCommands: ['Product add pannu', 'Service add pannu', 'Rice price evlo?'],
  },
  {
    moduleId: 'purchases',
    section: 'inventory',
    route: '/inventory',
    subTab: 'purchases',
    displayName: 'Purchase Management',
    tamilAliases: ['கொள்முதல்'],
    tanglishAliases: ['purchase', 'purchases', 'kolmudhal', 'po'],
    englishAliases: ['purchase', 'purchases', 'purchase order'],
    supportedForms: ['new_purchase'],
    supportedActions: ['NAVIGATE_TO_MODULE', 'OPEN_FORM', 'UPDATE_FORM_FIELD'],
    requiredPermission: 'purchases',
    sampleVoiceCommands: ['Purchase entry podu', 'Purchase history kaattu'],
  },
  {
    moduleId: 'inventory',
    section: 'inventory',
    route: '/inventory',
    subTab: 'inventory',
    displayName: 'Inventory Management',
    tamilAliases: ['ஸ்டாக்', 'இருப்பு'],
    tanglishAliases: ['inventory', 'stock', 'iruppu'],
    englishAliases: ['inventory', 'stock', 'warehouse'],
    supportedForms: ['stock_adjust'],
    supportedActions: ['NAVIGATE_TO_MODULE', 'OPEN_FORM', 'APPLY_FILTER', 'REQUEST_CONFIRMATION'],
    requiredPermission: 'inventory',
    sampleVoiceCommands: ['Inventory open pannu', 'Rice stock kaattu', 'Low stock products sollu'],
  },
  {
    moduleId: 'customers',
    section: 'parties',
    route: '/parties',
    subTab: 'customers',
    displayName: 'Customers',
    tamilAliases: ['வாடிக்கையாளர்'],
    tanglishAliases: ['customer', 'customers', 'khata'],
    englishAliases: ['customer', 'customers', 'receivables'],
    supportedForms: ['new_customer', 'record_payment'],
    supportedActions: ['NAVIGATE_TO_MODULE', 'OPEN_FORM', 'SELECT_RECORD', 'SEARCH_RECORDS'],
    requiredPermission: 'customers',
    sampleVoiceCommands: ['Ravi customer details kaattu', 'Customer page open pannu'],
  },
  {
    moduleId: 'suppliers',
    section: 'parties',
    route: '/parties',
    subTab: 'suppliers',
    displayName: 'Suppliers',
    tamilAliases: ['சப்ளையர்', 'விற்பனையாளர்'],
    tanglishAliases: ['supplier', 'suppliers', 'vendor'],
    englishAliases: ['supplier', 'suppliers', 'vendor'],
    supportedForms: ['new_supplier', 'record_payment'],
    supportedActions: ['NAVIGATE_TO_MODULE', 'OPEN_FORM', 'SELECT_RECORD'],
    requiredPermission: 'suppliers',
    sampleVoiceCommands: ['Supplier add pannu', 'Murugan-ku evlo pending?'],
  },
  {
    moduleId: 'payments',
    section: 'finance',
    route: '/finance',
    subTab: 'payments',
    displayName: 'Payments',
    tamilAliases: ['பணம்', 'பேமெண்ட்'],
    tanglishAliases: ['payment', 'payments', 'receipt'],
    englishAliases: ['payment', 'payments', 'collections'],
    supportedForms: ['record_payment'],
    supportedActions: ['NAVIGATE_TO_MODULE', 'OPEN_FORM', 'SELECT_RECORD'],
    requiredPermission: 'payments',
    sampleVoiceCommands: ['Payment record pannu', 'Pending payments evlo?'],
  },
  {
    moduleId: 'income',
    section: 'finance',
    route: '/finance',
    subTab: 'income',
    displayName: 'Income',
    tamilAliases: ['வருமானம்', 'வரவு'],
    tanglishAliases: ['income', 'varavu', 'varumanam'],
    englishAliases: ['income', 'other income', 'revenue'],
    supportedForms: ['new_income'],
    supportedActions: ['NAVIGATE_TO_MODULE', 'OPEN_FORM'],
    requiredPermission: 'income',
    sampleVoiceCommands: ['Income entry podu', 'Indha month income evlo?'],
  },
  {
    moduleId: 'expenses',
    section: 'finance',
    route: '/finance',
    subTab: 'expenses',
    displayName: 'Expenses',
    tamilAliases: ['செலவு'],
    tanglishAliases: ['expense', 'expenses', 'selavu'],
    englishAliases: ['expense', 'expenses', 'spending'],
    supportedForms: ['new_expense'],
    supportedActions: ['NAVIGATE_TO_MODULE', 'OPEN_FORM', 'UPDATE_FORM_FIELD', 'REQUEST_CONFIRMATION'],
    requiredPermission: 'expenses',
    sampleVoiceCommands: ['Expense entry podu', 'Petrol expense 300 add pannu'],
  },
  {
    moduleId: 'ledger',
    section: 'finance',
    route: '/finance',
    subTab: 'ledger',
    displayName: 'Accounts & Ledger',
    tamilAliases: ['கணக்கு', 'லெட்ஜர்'],
    tanglishAliases: ['ledger', 'accounts', 'trial balance', 'journal'],
    englishAliases: ['ledger', 'accounts', 'trial balance', 'accounting'],
    supportedForms: [],
    supportedActions: ['NAVIGATE_TO_MODULE', 'SCROLL_TO_SECTION'],
    requiredPermission: 'ledger',
    sampleVoiceCommands: ['Ledger kaattu', 'Trial balance kaattu'],
  },
  {
    moduleId: 'cash_bank',
    section: 'finance',
    route: '/finance',
    subTab: 'cash_bank',
    displayName: 'Cash & Bank',
    tamilAliases: ['பணப்பெட்டி', 'வங்கி'],
    tanglishAliases: ['cashbook', 'cash book', 'cash and bank', 'bank'],
    englishAliases: ['cashbook', 'cash and bank', 'bank balance'],
    supportedForms: [],
    supportedActions: ['NAVIGATE_TO_MODULE'],
    requiredPermission: 'cash_bank',
    sampleVoiceCommands: ['Cashbook open pannu', 'Cash balance evlo?'],
  },
  {
    moduleId: 'gst_tax',
    section: 'gst',
    route: '/gst',
    subTab: 'calculator',
    displayName: 'GST & Tax',
    tamilAliases: ['ஜிஎஸ்டி', 'வரி'],
    tanglishAliases: ['gst', 'tax', 'gstr'],
    englishAliases: ['gst', 'tax', 'gst calculator'],
    supportedForms: [],
    supportedActions: ['NAVIGATE_TO_MODULE', 'UPDATE_FORM_FIELD'],
    requiredPermission: 'gst_tax',
    sampleVoiceCommands: ['GST calculator open pannu', 'GSTR-1 report prepare pannu'],
  },
  {
    moduleId: 'profit_loss',
    section: 'finance',
    route: '/finance',
    subTab: 'pnl',
    displayName: 'Profit & Loss',
    tamilAliases: ['லாப நஷ்டம்', 'லாபம்'],
    tanglishAliases: ['profit', 'profit and loss', 'pnl', 'labam'],
    englishAliases: ['profit', 'profit and loss', 'pnl'],
    supportedForms: [],
    supportedActions: ['NAVIGATE_TO_MODULE', 'APPLY_FILTER'],
    requiredPermission: 'profit_loss',
    sampleVoiceCommands: ['Profit report kaattu', 'Enakku profit evlo?'],
  },
  {
    moduleId: 'quotations',
    section: 'billing',
    route: '/billing',
    subTab: 'quotations',
    displayName: 'Quotations & Estimates',
    tamilAliases: ['கொட்டேஷன்', 'மதிப்பீடு'],
    tanglishAliases: ['quotation', 'quote', 'estimate'],
    englishAliases: ['quotation', 'estimate', 'quote'],
    supportedForms: ['new_quotation'],
    supportedActions: ['NAVIGATE_TO_MODULE', 'OPEN_FORM', 'CREATE_DRAFT'],
    requiredPermission: 'quotations',
    sampleVoiceCommands: ['Quotation create pannu', 'Quotations kaattu'],
  },
  {
    moduleId: 'reports',
    section: 'reports',
    route: '/reports',
    subTab: 'reports',
    displayName: 'Reports & Analytics',
    tamilAliases: ['அறிக்கை', 'ரிப்போர்ட்'],
    tanglishAliases: ['report', 'reports', 'analytics'],
    englishAliases: ['reports', 'analytics', 'statements'],
    supportedForms: [],
    supportedActions: ['NAVIGATE_TO_MODULE', 'GENERATE_REPORT', 'APPLY_FILTER', 'DOWNLOAD_DOCUMENT'],
    requiredPermission: 'reports',
    sampleVoiceCommands: ['Reports page open pannu', 'Monthly sales report kaattu'],
  },
  {
    moduleId: 'calculator',
    section: 'reports',
    route: '/reports',
    subTab: 'calculator',
    displayName: 'Smart Calculator',
    tamilAliases: ['கால்குலேட்டர்', 'கணக்குப்பொறி'],
    tanglishAliases: ['calculator', 'calc'],
    englishAliases: ['calculator', 'smart calculator'],
    supportedForms: [],
    supportedActions: ['NAVIGATE_TO_MODULE', 'UPDATE_FORM_FIELD'],
    requiredPermission: 'calculator',
    sampleVoiceCommands: ['Calculator open pannu', '500 plus 250'],
  },
  {
    moduleId: 'staff',
    section: 'settings',
    route: '/settings',
    subTab: 'staff',
    displayName: 'Staff Management',
    tamilAliases: ['ஊழியர்கள்', 'ஸ்டாப்'],
    tanglishAliases: ['staff', 'team', 'employee'],
    englishAliases: ['staff', 'employees', 'team'],
    supportedForms: ['new_staff'],
    supportedActions: ['NAVIGATE_TO_MODULE', 'OPEN_FORM'],
    requiredPermission: 'staff',
    sampleVoiceCommands: ['Staff details kaattu', 'Staff-wise sales sollu'],
  },
  {
    moduleId: 'reminders',
    section: 'settings',
    route: '/settings',
    subTab: 'reminders',
    displayName: 'Alerts & Reminders',
    tamilAliases: ['நினைவூட்டல்', 'அலர்ட்'],
    tanglishAliases: ['reminder', 'reminders', 'alert', 'alerts'],
    englishAliases: ['reminder', 'reminders', 'alerts'],
    supportedForms: ['new_reminder'],
    supportedActions: ['NAVIGATE_TO_MODULE', 'OPEN_FORM'],
    requiredPermission: 'reminders',
    sampleVoiceCommands: ['Reminder set pannu', 'Pending reminders kaattu'],
  },
  {
    moduleId: 'settings',
    section: 'settings',
    route: '/settings',
    subTab: 'profile',
    displayName: 'Business Settings',
    tamilAliases: ['அமைப்புகள்', 'செட்டிங்ஸ்'],
    tanglishAliases: ['settings', 'profile', 'config'],
    englishAliases: ['settings', 'business settings', 'preferences'],
    supportedForms: [],
    supportedActions: ['NAVIGATE_TO_MODULE'],
    requiredPermission: 'settings',
    sampleVoiceCommands: ['Settings open pannu', 'Tamil language-ku change pannu'],
  },
  {
    moduleId: 'security',
    section: 'settings',
    route: '/settings',
    subTab: 'security',
    displayName: 'Security & Backup',
    tamilAliases: ['பாதுகாப்பு', 'பேக்கப்'],
    tanglishAliases: ['security', 'backup', 'restore', 'audit'],
    englishAliases: ['security', 'backup', 'restore', 'audit logs'],
    supportedForms: ['backup_restore'],
    supportedActions: ['NAVIGATE_TO_MODULE', 'OPEN_FORM', 'DOWNLOAD_DOCUMENT'],
    requiredPermission: 'security',
    sampleVoiceCommands: ['Backup prepare pannu', 'Audit logs kaattu'],
  },
];

export const MODULE_BY_ID: Record<ModuleKey, ModuleRegistryEntry> = Object.fromEntries(
  MODULE_REGISTRY.map((entry) => [entry.moduleId, entry]),
) as Record<ModuleKey, ModuleRegistryEntry>;

export const SECTION_TO_ROUTE: Record<NavSectionId, string> = {
  dashboard: '/',
  assistant: '/assistant',
  billing: '/billing',
  catalog: '/catalog',
  inventory: '/inventory',
  parties: '/parties',
  finance: '/finance',
  gst: '/gst',
  reports: '/reports',
  settings: '/settings',
};

export const ROUTE_TO_SECTION: Record<string, NavSectionId> = {
  '/': 'dashboard',
  '/assistant': 'assistant',
  '/billing': 'billing',
  '/catalog': 'catalog',
  '/inventory': 'inventory',
  '/parties': 'parties',
  '/finance': 'finance',
  '/gst': 'gst',
  '/reports': 'reports',
  '/settings': 'settings',
};
