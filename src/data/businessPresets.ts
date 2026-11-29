import type { BusinessType, ModuleKey } from '../types/business';

export const ALL_MODULE_KEYS: ModuleKey[] = [
  'dashboard',
  'assistant',
  'sales_billing',
  'products_services',
  'purchases',
  'inventory',
  'customers',
  'suppliers',
  'payments',
  'income',
  'expenses',
  'ledger',
  'cash_bank',
  'gst_tax',
  'profit_loss',
  'quotations',
  'reports',
  'calculator',
  'staff',
  'reminders',
  'settings',
  'security',
];

export const MODULE_METADATA: Record<
  ModuleKey,
  { label: string; category: string; description: string; alwaysOn?: boolean }
> = {
  dashboard: { label: 'Dashboard', category: 'Core', description: 'Live business overview & KPIs', alwaysOn: true },
  assistant: { label: 'AI Voice Assistant', category: 'Core', description: 'Tamil, Tanglish & English voice partner', alwaysOn: true },
  sales_billing: { label: 'Sales & Billing', category: 'Operations', description: 'Create product & service invoices' },
  products_services: { label: 'Products & Services', category: 'Operations', description: 'Catalog, pricing, HSN/SAC & aliases' },
  purchases: { label: 'Purchase Management', category: 'Operations', description: 'Purchase entries, POs & returns' },
  inventory: { label: 'Inventory & Stock', category: 'Operations', description: 'Stock levels, movements & valuation' },
  customers: { label: 'Customer Management', category: 'Parties', description: 'Customer profiles, khata & collections' },
  suppliers: { label: 'Supplier Management', category: 'Parties', description: 'Vendor ledgers, payables & returns' },
  payments: { label: 'Payment Management', category: 'Finance', description: 'Incoming & outgoing cash/UPI/bank records' },
  income: { label: 'Income Management', category: 'Finance', description: 'Sales, service & other business income' },
  expenses: { label: 'Expense Management', category: 'Finance', description: 'Rent, salary, transport & operating costs' },
  ledger: { label: 'Accounts & Ledger', category: 'Finance', description: 'Journal entries, receivables & trial balance' },
  cash_bank: { label: 'Cash & Bank', category: 'Finance', description: 'Cashbook, day open/close & bank records' },
  gst_tax: { label: 'GST & Tax', category: 'Compliance', description: 'GST calculator, ITC, GSTR-1/3B drafts' },
  profit_loss: { label: 'Profit & Loss', category: 'Finance', description: 'COGS, gross & net profit analysis' },
  quotations: { label: 'Quotations & Estimates', category: 'Operations', description: 'Quotes & one-click invoice conversion' },
  reports: { label: 'Reports & Analytics', category: 'Insights', description: 'Business reports with PDF/CSV export' },
  calculator: { label: 'Smart Calculator', category: 'Tools', description: 'GST, margin, discount & unit conversions' },
  staff: { label: 'Staff Management', category: 'Admin', description: 'Team roles, permissions & performance' },
  reminders: { label: 'Alerts & Reminders', category: 'Admin', description: 'Stock, payment & GST reminders' },
  settings: { label: 'Business Settings', category: 'Admin', description: 'Profile, voice, tax & module toggles', alwaysOn: true },
  security: { label: 'Security & Backup', category: 'Admin', description: 'Audit logs, backup, restore & demo reset', alwaysOn: true },
};

export function getDefaultModulesForBusinessType(type: BusinessType): Record<ModuleKey, boolean> {
  const base: Record<ModuleKey, boolean> = {
    dashboard: true,
    assistant: true,
    sales_billing: true,
    products_services: true,
    purchases: true,
    inventory: true,
    customers: true,
    suppliers: true,
    payments: true,
    income: true,
    expenses: true,
    ledger: true,
    cash_bank: true,
    gst_tax: true,
    profit_loss: true,
    quotations: true,
    reports: true,
    calculator: true,
    staff: true,
    reminders: true,
    settings: true,
    security: true,
  };

  if (type === 'service' || type === 'freelancer') {
    base.inventory = false;
    base.purchases = type === 'service';
    base.suppliers = type === 'service';
    base.staff = type === 'service';
  }

  return base;
}

export const BUSINESS_TYPE_LABELS: Record<BusinessType, { title: string; subtitle: string }> = {
  retail: { title: 'Retail Business', subtitle: 'POS billing, stock tracking, quick customer checkout' },
  wholesale: { title: 'Wholesale Business', subtitle: 'Bulk orders, credit khata, purchase & dispatch' },
  manufacturing: { title: 'Manufacturing Business', subtitle: 'Raw materials, finished goods, production costs' },
  trading: { title: 'Trading Business', subtitle: 'Buy & sell distribution, supplier & GST tracking' },
  service: { title: 'Service Business', subtitle: 'Service billing, quotations, appointments & expenses' },
  freelancer: { title: 'Freelancer / Consultant', subtitle: 'Time/project invoices, quotes, income & tax' },
  other: { title: 'General Business', subtitle: 'Custom mix of universal business modules' },
};
