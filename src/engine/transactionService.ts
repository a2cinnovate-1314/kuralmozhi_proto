import { computeInvoiceTotals, computeLineItem, getDateOffsetISO, round2 } from './calculations';
import type {
  AuditLog,
  BusinessSnapshot,
  CashBankTransaction,
  ExpenseRecord,
  IncomeRecord,
  InvoiceLineItem,
  JournalEntry,
  JournalLine,
  ModuleKey,
  PaymentMethod,
  PaymentRecord,
  PurchaseRecord,
  Quotation,
  SalesInvoice,
  StockMovement,
  StockMovementType,
} from '../types/business';

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function createAudit(
  snapshot: BusinessSnapshot,
  channel: 'ui' | 'voice' | 'system',
  action: string,
  module: ModuleKey,
  details: string,
): AuditLog {
  return {
    id: uid('aud'),
    businessId: snapshot.profile.id,
    timestamp: nowIso(),
    actor: snapshot.profile.ownerName,
    channel,
    action,
    module,
    details,
  };
}

function applyCashBankDelta(
  snapshot: BusinessSnapshot,
  method: Exclude<PaymentMethod, 'credit'>,
  type: 'in' | 'out',
  amount: number,
  description: string,
  referenceType: string,
  referenceId?: string,
): { accounts: BusinessSnapshot['cashBankAccounts']; tx?: CashBankTransaction } {
  if (amount <= 0) return { accounts: snapshot.cashBankAccounts };
  const targetKind = method === 'cash' ? 'cash' : 'bank';
  const targetAcc =
    snapshot.cashBankAccounts.find((a) => a.kind === targetKind) ?? snapshot.cashBankAccounts[0];
  if (!targetAcc) return { accounts: snapshot.cashBankAccounts };

  const delta = type === 'in' ? amount : -amount;
  const accounts = snapshot.cashBankAccounts.map((acc) =>
    acc.id === targetAcc.id ? { ...acc, currentBalance: round2(acc.currentBalance + delta) } : acc,
  );
  const tx: CashBankTransaction = {
    id: uid('cbt'),
    businessId: snapshot.profile.id,
    accountId: targetAcc.id,
    date: getDateOffsetISO(0),
    createdAt: nowIso(),
    type,
    amount: round2(amount),
    description,
    referenceType,
    referenceId,
  };
  return { accounts, tx };
}

export interface ConfirmSaleInput {
  items: Array<{ itemId: string; quantity: number; unitPrice?: number; discountPercent?: number }>;
  customerId?: string;
  customerName?: string;
  placeOfSupply?: string;
  extraDiscountPercent?: number;
  paymentMethod: PaymentMethod;
  paidAmount?: number;
  staffId?: string;
  staffName?: string;
  notes?: string;
  sourceQuotationId?: string;
  channel?: 'ui' | 'voice';
}

export function confirmSaleTransaction(
  snapshot: BusinessSnapshot,
  input: ConfirmSaleInput,
): { next: BusinessSnapshot; invoice: SalesInvoice } {
  if (input.items.length === 0) {
    throw new Error('Cannot confirm an empty bill. Add at least one product or service.');
  }

  const catalogMap = new Map(snapshot.catalog.map((c) => [c.id, c]));
  const placeOfSupply = input.placeOfSupply || snapshot.profile.state;
  const isInterstate = placeOfSupply.trim().toLowerCase() !== snapshot.profile.state.trim().toLowerCase();

  // Aggregate requested quantities per item to prevent negative stock across duplicate lines
  const requestedQtyByItem = new Map<string, number>();
  for (const row of input.items) {
    if (row.quantity <= 0) throw new Error('Item quantity must be greater than zero.');
    requestedQtyByItem.set(row.itemId, (requestedQtyByItem.get(row.itemId) ?? 0) + row.quantity);
  }

  for (const [itemId, qty] of requestedQtyByItem.entries()) {
    const item = catalogMap.get(itemId);
    if (!item) throw new Error(`Catalog item ${itemId} not found.`);
    if (snapshot.profile.enabledModules.inventory && item.trackInventory && item.stock < qty) {
      throw new Error(
        `Insufficient stock for ${item.name}. Available: ${item.stock} ${item.unit}, Requested: ${qty} ${item.unit}.`,
      );
    }
  }

  const lineItems: InvoiceLineItem[] = input.items.map((row, idx) => {
    const item = catalogMap.get(row.itemId)!;
    return computeLineItem({
      id: uid(`li_${idx}`),
      item,
      quantity: row.quantity,
      unitPrice: row.unitPrice,
      discountPercent: row.discountPercent,
      gstEnabled: snapshot.profile.gstRegistered,
      isInterstate,
    });
  });

  const totals = computeInvoiceTotals(lineItems, input.extraDiscountPercent ?? 0);
  const grandTotal = totals.grandTotal;

  let paidAmount = grandTotal;
  if (input.paymentMethod === 'credit') {
    paidAmount = 0;
  } else if (input.paidAmount !== undefined) {
    paidAmount = round2(Math.min(grandTotal, Math.max(0, input.paidAmount)));
  }

  const balanceDue = round2(grandTotal - paidAmount);
  const status: SalesInvoice['status'] =
    balanceDue <= 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';

  const customer = input.customerId
    ? snapshot.customers.find((c) => c.id === input.customerId)
    : undefined;
  const customerName = customer?.name || input.customerName || 'Walk-in Customer';

  if (balanceDue > 0 && !customer) {
    throw new Error('Please select a registered customer when recording a credit or partial balance.');
  }

  const invoiceNumber = `${snapshot.profile.invoicePrefix}-${String(snapshot.sales.length + 101).padStart(4, '0')}`;
  const today = getDateOffsetISO(0);

  const invoice: SalesInvoice = {
    id: uid('inv'),
    businessId: snapshot.profile.id,
    invoiceNumber,
    date: today,
    createdAt: nowIso(),
    customerId: customer?.id,
    customerName,
    placeOfSupply,
    isInterstate,
    isGstInvoice: snapshot.profile.gstRegistered,
    items: lineItems,
    subtotal: totals.subtotal,
    discountTotal: totals.discountTotal,
    taxTotal: totals.taxTotal,
    cgstTotal: totals.cgstTotal,
    sgstTotal: totals.sgstTotal,
    igstTotal: totals.igstTotal,
    grandTotal,
    paidAmount,
    balanceDue,
    paymentMethod: input.paymentMethod,
    status,
    staffId: input.staffId,
    staffName: input.staffName ?? snapshot.profile.ownerName,
    notes: input.notes,
    sourceQuotationId: input.sourceQuotationId,
  };

  // Reduce stock & create movements
  const newMovements: StockMovement[] = [];
  const nextCatalog = snapshot.catalog.map((catItem) => {
    const qty = requestedQtyByItem.get(catItem.id);
    if (!qty || !snapshot.profile.enabledModules.inventory || !catItem.trackInventory) {
      return catItem;
    }
    const nextStock = round2(catItem.stock - qty);
    newMovements.push({
      id: uid('sm'),
      businessId: snapshot.profile.id,
      itemId: catItem.id,
      itemName: catItem.name,
      date: today,
      createdAt: nowIso(),
      type: 'sale',
      quantityDelta: -qty,
      balanceAfter: nextStock,
      referenceId: invoice.id,
      reason: `Sales Invoice ${invoiceNumber}`,
    });
    return { ...catItem, stock: nextStock, updatedAt: today };
  });

  // Update customer outstanding
  const nextCustomers = snapshot.customers.map((c) =>
    c.id === customer?.id ? { ...c, outstanding: round2(c.outstanding + balanceDue) } : c,
  );

  // Payment record & cash/bank update
  const nextPayments = [...snapshot.payments];
  let nextAccounts = snapshot.cashBankAccounts;
  const nextCbTx = [...snapshot.cashBankTransactions];

  if (paidAmount > 0 && input.paymentMethod !== 'credit') {
    const payRec: PaymentRecord = {
      id: uid('pay'),
      businessId: snapshot.profile.id,
      date: today,
      createdAt: nowIso(),
      direction: 'incoming',
      partyType: customer ? 'customer' : 'other',
      partyId: customer?.id,
      partyName: customerName,
      amount: paidAmount,
      method: input.paymentMethod,
      referenceNo: `${input.paymentMethod.toUpperCase()}-${Date.now().toString().slice(-6)}`,
      allocatedInvoiceId: invoice.id,
      notes: `Payment for ${invoiceNumber}`,
    };
    nextPayments.unshift(payRec);
    const cb = applyCashBankDelta(
      { ...snapshot, cashBankAccounts: nextAccounts },
      input.paymentMethod,
      'in',
      paidAmount,
      `Sales Receipt ${invoiceNumber} (${customerName})`,
      'sale',
      invoice.id,
    );
    nextAccounts = cb.accounts;
    if (cb.tx) nextCbTx.unshift(cb.tx);
  }

  // Balanced Journal Entry
  const jeLines: JournalLine[] = [];
  if (paidAmount > 0) {
    const isCash = input.paymentMethod === 'cash';
    jeLines.push({
      accountCode: isCash ? '1001' : '1002',
      accountName: isCash ? 'Cash in Hand' : 'Bank / UPI Account',
      accountType: 'Asset',
      debit: paidAmount,
      credit: 0,
    });
  }
  if (balanceDue > 0) {
    jeLines.push({
      accountCode: '1101',
      accountName: 'Accounts Receivable',
      accountType: 'Asset',
      debit: balanceDue,
      credit: 0,
      partyId: customer?.id,
    });
  }
  jeLines.push({
    accountCode: '4001',
    accountName: 'Sales & Service Revenue',
    accountType: 'Income',
    debit: 0,
    credit: totals.subtotal,
  });
  if (totals.taxTotal > 0) {
    jeLines.push({
      accountCode: '2101',
      accountName: 'GST Output Payable',
      accountType: 'Liability',
      debit: 0,
      credit: totals.taxTotal,
    });
  }

  const journalEntry: JournalEntry = {
    id: uid('je'),
    businessId: snapshot.profile.id,
    date: today,
    createdAt: nowIso(),
    referenceType: 'sale',
    referenceId: invoice.id,
    narration: `Sales Invoice ${invoiceNumber} — ${customerName}`,
    lines: jeLines,
  };

  // Mark quotation converted if applicable
  const nextQuotations = input.sourceQuotationId
    ? snapshot.quotations.map((q) =>
        q.id === input.sourceQuotationId
          ? { ...q, status: 'converted' as const, convertedInvoiceId: invoice.id }
          : q,
      )
    : snapshot.quotations;

  const audit = createAudit(
    snapshot,
    input.channel ?? 'ui',
    `Created Invoice ${invoiceNumber}`,
    'sales_billing',
    `${customerName} · Total ₹${grandTotal} · ${input.paymentMethod.toUpperCase()}`,
  );

  return {
    invoice,
    next: {
      ...snapshot,
      catalog: nextCatalog,
      customers: nextCustomers,
      sales: [invoice, ...snapshot.sales],
      quotations: nextQuotations,
      stockMovements: [...newMovements, ...snapshot.stockMovements],
      payments: nextPayments,
      cashBankAccounts: nextAccounts,
      cashBankTransactions: nextCbTx,
      journalEntries: [journalEntry, ...snapshot.journalEntries],
      auditLogs: [audit, ...snapshot.auditLogs],
    },
  };
}

export function cancelOrReturnSaleTransaction(
  snapshot: BusinessSnapshot,
  invoiceId: string,
  mode: 'cancelled' | 'returned',
): BusinessSnapshot {
  const inv = snapshot.sales.find((s) => s.id === invoiceId);
  if (!inv || inv.status === 'cancelled' || inv.status === 'returned') {
    throw new Error('Invoice is already cancelled or returned.');
  }
  const today = getDateOffsetISO(0);
  const qtyByItem = new Map<string, number>();
  for (const li of inv.items) {
    qtyByItem.set(li.itemId, (qtyByItem.get(li.itemId) ?? 0) + li.quantity);
  }

  const movements: StockMovement[] = [];
  const nextCatalog = snapshot.catalog.map((c) => {
    const qty = qtyByItem.get(c.id);
    if (!qty || !c.trackInventory) return c;
    const nextStock = round2(c.stock + qty);
    movements.push({
      id: uid('sm'),
      businessId: snapshot.profile.id,
      itemId: c.id,
      itemName: c.name,
      date: today,
      createdAt: nowIso(),
      type: 'sale_return',
      quantityDelta: qty,
      balanceAfter: nextStock,
      referenceId: inv.id,
      reason: `${mode === 'returned' ? 'Sales Return' : 'Cancelled'} ${inv.invoiceNumber}`,
    });
    return { ...c, stock: nextStock, updatedAt: today };
  });

  const nextCustomers = snapshot.customers.map((c) =>
    c.id === inv.customerId
      ? { ...c, outstanding: round2(Math.max(0, c.outstanding - inv.balanceDue)) }
      : c,
  );

  let nextAccounts = snapshot.cashBankAccounts;
  const nextCbTx = [...snapshot.cashBankTransactions];
  if (inv.paidAmount > 0 && inv.paymentMethod !== 'credit') {
    const cb = applyCashBankDelta(
      { ...snapshot, cashBankAccounts: nextAccounts },
      inv.paymentMethod,
      'out',
      inv.paidAmount,
      `Refund for ${mode} invoice ${inv.invoiceNumber}`,
      'sale_return',
      inv.id,
    );
    nextAccounts = cb.accounts;
    if (cb.tx) nextCbTx.unshift(cb.tx);
  }

  const nextSales = snapshot.sales.map((s) =>
    s.id === invoiceId ? { ...s, status: mode, balanceDue: 0 } : s,
  );

  const audit = createAudit(
    snapshot,
    'ui',
    `${mode === 'returned' ? 'Returned' : 'Cancelled'} Invoice ${inv.invoiceNumber}`,
    'sales_billing',
    `Reversed stock and customer balance for ₹${inv.grandTotal}`,
  );

  return {
    ...snapshot,
    catalog: nextCatalog,
    customers: nextCustomers,
    sales: nextSales,
    stockMovements: [...movements, ...snapshot.stockMovements],
    cashBankAccounts: nextAccounts,
    cashBankTransactions: nextCbTx,
    auditLogs: [audit, ...snapshot.auditLogs],
  };
}

export function recordPurchaseTransaction(
  snapshot: BusinessSnapshot,
  input: {
    kind: 'purchase_invoice' | 'purchase_order';
    supplierId?: string;
    supplierName?: string;
    supplierInvoiceNo?: string;
    items: Array<{ itemId: string; quantity: number; unitCost: number; gstRate: number }>;
    paymentMethod: PaymentMethod;
    paidAmount?: number;
    notes?: string;
  },
): { next: BusinessSnapshot; purchase: PurchaseRecord } {
  if (input.items.length === 0) throw new Error('Add at least one purchase item.');
  const catalogMap = new Map(snapshot.catalog.map((c) => [c.id, c]));
  const supplier = input.supplierId
    ? snapshot.suppliers.find((s) => s.id === input.supplierId)
    : undefined;
  const supplierName = supplier?.name || input.supplierName || 'General Supplier';

  let subtotal = 0;
  let taxTotal = 0;
  const purchaseItems = input.items.map((row, idx) => {
    const cat = catalogMap.get(row.itemId);
    if (!cat) throw new Error('Selected product not found.');
    const lineSub = round2(row.quantity * row.unitCost);
    const lineTax = snapshot.profile.gstRegistered ? round2((lineSub * row.gstRate) / 100) : 0;
    subtotal = round2(subtotal + lineSub);
    taxTotal = round2(taxTotal + lineTax);
    return {
      id: uid(`pli_${idx}`),
      itemId: cat.id,
      name: cat.name,
      unit: cat.unit,
      quantity: row.quantity,
      unitCost: row.unitCost,
      gstRate: row.gstRate,
      taxAmount: lineTax,
      totalAmount: round2(lineSub + lineTax),
    };
  });

  const grandTotal = round2(subtotal + taxTotal);
  const paidAmount =
    input.kind === 'purchase_order' || input.paymentMethod === 'credit'
      ? 0
      : round2(Math.min(grandTotal, Math.max(0, input.paidAmount ?? grandTotal)));
  const balanceDue = round2(grandTotal - paidAmount);
  const status: PurchaseRecord['status'] =
    input.kind === 'purchase_order'
      ? 'ordered'
      : balanceDue <= 0
        ? 'paid'
        : paidAmount > 0
          ? 'partial'
          : 'received';

  const today = getDateOffsetISO(0);
  const purchaseNumber = `${input.kind === 'purchase_order' ? 'PO' : 'PUR'}-${String(snapshot.purchases.length + 101).padStart(4, '0')}`;

  const purchase: PurchaseRecord = {
    id: uid('pur'),
    businessId: snapshot.profile.id,
    purchaseNumber,
    kind: input.kind,
    date: today,
    createdAt: nowIso(),
    supplierId: supplier?.id,
    supplierName,
    supplierInvoiceNo: input.supplierInvoiceNo,
    items: purchaseItems,
    subtotal,
    taxTotal,
    grandTotal,
    paidAmount,
    balanceDue,
    paymentMethod: input.paymentMethod,
    status,
    notes: input.notes,
  };

  let nextCatalog = snapshot.catalog;
  const newMovements: StockMovement[] = [];
  if (input.kind === 'purchase_invoice') {
    const qtyByItem = new Map<string, { qty: number; cost: number }>();
    for (const pi of purchaseItems) {
      qtyByItem.set(pi.itemId, { qty: (qtyByItem.get(pi.itemId)?.qty ?? 0) + pi.quantity, cost: pi.unitCost });
    }
    nextCatalog = snapshot.catalog.map((cat) => {
      const entry = qtyByItem.get(cat.id);
      if (!entry || !cat.trackInventory) return cat;
      const nextStock = round2(cat.stock + entry.qty);
      newMovements.push({
        id: uid('sm'),
        businessId: snapshot.profile.id,
        itemId: cat.id,
        itemName: cat.name,
        date: today,
        createdAt: nowIso(),
        type: 'purchase',
        quantityDelta: entry.qty,
        balanceAfter: nextStock,
        referenceId: purchase.id,
        reason: `Purchase ${purchaseNumber} from ${supplierName}`,
      });
      return { ...cat, stock: nextStock, purchaseCost: entry.cost, updatedAt: today };
    });
  }

  const nextSuppliers =
    input.kind === 'purchase_invoice' && supplier
      ? snapshot.suppliers.map((s) =>
          s.id === supplier.id ? { ...s, outstanding: round2(s.outstanding + balanceDue) } : s,
        )
      : snapshot.suppliers;

  let nextAccounts = snapshot.cashBankAccounts;
  const nextCbTx = [...snapshot.cashBankTransactions];
  const nextPayments = [...snapshot.payments];

  if (paidAmount > 0 && input.paymentMethod !== 'credit') {
    nextPayments.unshift({
      id: uid('pay'),
      businessId: snapshot.profile.id,
      date: today,
      createdAt: nowIso(),
      direction: 'outgoing',
      partyType: 'supplier',
      partyId: supplier?.id,
      partyName: supplierName,
      amount: paidAmount,
      method: input.paymentMethod,
      referenceNo: `${input.paymentMethod.toUpperCase()}-${Date.now().toString().slice(-6)}`,
      notes: `Payment for ${purchaseNumber}`,
    });
    const cb = applyCashBankDelta(
      { ...snapshot, cashBankAccounts: nextAccounts },
      input.paymentMethod,
      'out',
      paidAmount,
      `Purchase Payment ${purchaseNumber} (${supplierName})`,
      'purchase',
      purchase.id,
    );
    nextAccounts = cb.accounts;
    if (cb.tx) nextCbTx.unshift(cb.tx);
  }

  const audit = createAudit(
    snapshot,
    'ui',
    `Recorded ${purchaseNumber}`,
    'purchases',
    `${supplierName} · ₹${grandTotal}`,
  );

  return {
    purchase,
    next: {
      ...snapshot,
      catalog: nextCatalog,
      suppliers: nextSuppliers,
      purchases: [purchase, ...snapshot.purchases],
      stockMovements: [...newMovements, ...snapshot.stockMovements],
      payments: nextPayments,
      cashBankAccounts: nextAccounts,
      cashBankTransactions: nextCbTx,
      auditLogs: [audit, ...snapshot.auditLogs],
    },
  };
}

export function adjustStockTransaction(
  snapshot: BusinessSnapshot,
  input: {
    itemId: string;
    type: Extract<StockMovementType, 'stock_in' | 'stock_out' | 'damaged' | 'adjustment'>;
    quantity: number;
    reason: string;
    channel?: 'ui' | 'voice';
  },
): BusinessSnapshot {
  const item = snapshot.catalog.find((c) => c.id === input.itemId);
  if (!item) throw new Error('Product not found.');
  if (input.quantity <= 0 && input.type !== 'adjustment') {
    throw new Error('Quantity must be greater than zero.');
  }
  const today = getDateOffsetISO(0);
  const delta =
    input.type === 'stock_in'
      ? input.quantity
      : input.type === 'adjustment'
        ? input.quantity - item.stock
        : -input.quantity;

  const nextStock = round2(item.stock + delta);
  if (nextStock < 0) {
    throw new Error(`Stock cannot go below zero. Current stock is ${item.stock} ${item.unit}.`);
  }

  const movement: StockMovement = {
    id: uid('sm'),
    businessId: snapshot.profile.id,
    itemId: item.id,
    itemName: item.name,
    date: today,
    createdAt: nowIso(),
    type: input.type,
    quantityDelta: round2(delta),
    balanceAfter: nextStock,
    reason: input.reason || input.type,
  };

  const nextCatalog = snapshot.catalog.map((c) =>
    c.id === item.id ? { ...c, stock: nextStock, updatedAt: today } : c,
  );

  const audit = createAudit(
    snapshot,
    input.channel ?? 'ui',
    `Stock ${input.type}: ${item.name}`,
    'inventory',
    `Delta ${delta >= 0 ? '+' : ''}${delta} ${item.unit} -> Balance ${nextStock} ${item.unit}`,
  );

  return {
    ...snapshot,
    catalog: nextCatalog,
    stockMovements: [movement, ...snapshot.stockMovements],
    auditLogs: [audit, ...snapshot.auditLogs],
  };
}

export function recordExpenseTransaction(
  snapshot: BusinessSnapshot,
  input: {
    category: string;
    description: string;
    amount: number;
    paymentMethod: Exclude<PaymentMethod, 'credit'>;
    date?: string;
    receiptName?: string;
    channel?: 'ui' | 'voice';
  },
): { next: BusinessSnapshot; expense: ExpenseRecord } {
  if (input.amount <= 0) throw new Error('Expense amount must be greater than zero.');
  const date = input.date || getDateOffsetISO(0);
  const expense: ExpenseRecord = {
    id: uid('exp'),
    businessId: snapshot.profile.id,
    date,
    createdAt: nowIso(),
    category: input.category || 'Other',
    description: input.description || input.category,
    amount: round2(input.amount),
    paymentMethod: input.paymentMethod,
    receiptName: input.receiptName,
  };

  const cb = applyCashBankDelta(
    snapshot,
    input.paymentMethod,
    'out',
    expense.amount,
    `Expense: ${expense.category} (${expense.description})`,
    'expense',
    expense.id,
  );

  const je: JournalEntry = {
    id: uid('je'),
    businessId: snapshot.profile.id,
    date,
    createdAt: nowIso(),
    referenceType: 'expense',
    referenceId: expense.id,
    narration: `${expense.category}: ${expense.description}`,
    lines: [
      { accountCode: '5101', accountName: `${expense.category} Expense`, accountType: 'Expense', debit: expense.amount, credit: 0 },
      {
        accountCode: input.paymentMethod === 'cash' ? '1001' : '1002',
        accountName: input.paymentMethod === 'cash' ? 'Cash in Hand' : 'Bank / UPI Account',
        accountType: 'Asset',
        debit: 0,
        credit: expense.amount,
      },
    ],
  };

  const audit = createAudit(
    snapshot,
    input.channel ?? 'ui',
    `Expense ${expense.category} ₹${expense.amount}`,
    'expenses',
    expense.description,
  );

  return {
    expense,
    next: {
      ...snapshot,
      expenses: [expense, ...snapshot.expenses],
      cashBankAccounts: cb.accounts,
      cashBankTransactions: cb.tx ? [cb.tx, ...snapshot.cashBankTransactions] : snapshot.cashBankTransactions,
      journalEntries: [je, ...snapshot.journalEntries],
      auditLogs: [audit, ...snapshot.auditLogs],
    },
  };
}

export function recordIncomeTransaction(
  snapshot: BusinessSnapshot,
  input: {
    category: IncomeRecord['category'];
    title: string;
    amount: number;
    paymentMethod: Exclude<PaymentMethod, 'credit'>;
    date?: string;
    notes?: string;
  },
): BusinessSnapshot {
  if (input.amount <= 0) throw new Error('Income amount must be greater than zero.');
  const date = input.date || getDateOffsetISO(0);
  const inc: IncomeRecord = {
    id: uid('inc'),
    businessId: snapshot.profile.id,
    date,
    createdAt: nowIso(),
    category: input.category,
    title: input.title,
    amount: round2(input.amount),
    paymentMethod: input.paymentMethod,
    notes: input.notes,
  };

  const cb = applyCashBankDelta(
    snapshot,
    input.paymentMethod,
    'in',
    inc.amount,
    `Income: ${inc.title}`,
    'income',
    inc.id,
  );

  const je: JournalEntry = {
    id: uid('je'),
    businessId: snapshot.profile.id,
    date,
    createdAt: nowIso(),
    referenceType: 'income',
    referenceId: inc.id,
    narration: `Other Income: ${inc.title}`,
    lines: [
      {
        accountCode: input.paymentMethod === 'cash' ? '1001' : '1002',
        accountName: input.paymentMethod === 'cash' ? 'Cash in Hand' : 'Bank / UPI Account',
        accountType: 'Asset',
        debit: inc.amount,
        credit: 0,
      },
      { accountCode: '4101', accountName: 'Other Business Income', accountType: 'Income', debit: 0, credit: inc.amount },
    ],
  };

  return {
    ...snapshot,
    incomes: [inc, ...snapshot.incomes],
    cashBankAccounts: cb.accounts,
    cashBankTransactions: cb.tx ? [cb.tx, ...snapshot.cashBankTransactions] : snapshot.cashBankTransactions,
    journalEntries: [je, ...snapshot.journalEntries],
    auditLogs: [
      createAudit(snapshot, 'ui', `Recorded Income ₹${inc.amount}`, 'income', inc.title),
      ...snapshot.auditLogs,
    ],
  };
}

export function recordPartyPaymentTransaction(
  snapshot: BusinessSnapshot,
  input: {
    partyType: 'customer' | 'supplier';
    partyId: string;
    amount: number;
    method: Exclude<PaymentMethod, 'credit'>;
    allocatedInvoiceId?: string;
    notes?: string;
    channel?: 'ui' | 'voice';
  },
): BusinessSnapshot {
  if (input.amount <= 0) throw new Error('Payment amount must be greater than zero.');
  const today = getDateOffsetISO(0);
  const amount = round2(input.amount);

  if (input.partyType === 'customer') {
    const cust = snapshot.customers.find((c) => c.id === input.partyId);
    if (!cust) throw new Error('Customer not found.');
    const nextOutstanding = round2(Math.max(0, cust.outstanding - amount));
    const pay: PaymentRecord = {
      id: uid('pay'),
      businessId: snapshot.profile.id,
      date: today,
      createdAt: nowIso(),
      direction: 'incoming',
      partyType: 'customer',
      partyId: cust.id,
      partyName: cust.name,
      amount,
      method: input.method,
      referenceNo: `${input.method.toUpperCase()}-${Date.now().toString().slice(-6)}`,
      allocatedInvoiceId: input.allocatedInvoiceId,
      notes: input.notes,
    };

    // Allocate against unpaid customer invoices
    let remainingToAllocate = amount;
    const nextSales = snapshot.sales.map((inv) => {
      if (inv.customerId !== cust.id || inv.balanceDue <= 0 || remainingToAllocate <= 0) return inv;
      if (input.allocatedInvoiceId && inv.id !== input.allocatedInvoiceId) return inv;
      const apply = round2(Math.min(inv.balanceDue, remainingToAllocate));
      remainingToAllocate = round2(remainingToAllocate - apply);
      const newPaid = round2(inv.paidAmount + apply);
      const newBal = round2(inv.balanceDue - apply);
      return {
        ...inv,
        paidAmount: newPaid,
        balanceDue: newBal,
        status: (newBal <= 0 ? 'paid' : 'partial') as SalesInvoice['status'],
      };
    });

    const cb = applyCashBankDelta(
      snapshot,
      input.method,
      'in',
      amount,
      `Customer Payment from ${cust.name}`,
      'payment',
      pay.id,
    );

    const je: JournalEntry = {
      id: uid('je'),
      businessId: snapshot.profile.id,
      date: today,
      createdAt: nowIso(),
      referenceType: 'payment',
      referenceId: pay.id,
      narration: `Receipt from ${cust.name}`,
      lines: [
        {
          accountCode: input.method === 'cash' ? '1001' : '1002',
          accountName: input.method === 'cash' ? 'Cash in Hand' : 'Bank / UPI Account',
          accountType: 'Asset',
          debit: amount,
          credit: 0,
        },
        { accountCode: '1101', accountName: 'Accounts Receivable', accountType: 'Asset', debit: 0, credit: amount, partyId: cust.id },
      ],
    };

    return {
      ...snapshot,
      customers: snapshot.customers.map((c) => (c.id === cust.id ? { ...c, outstanding: nextOutstanding } : c)),
      sales: nextSales,
      payments: [pay, ...snapshot.payments],
      cashBankAccounts: cb.accounts,
      cashBankTransactions: cb.tx ? [cb.tx, ...snapshot.cashBankTransactions] : snapshot.cashBankTransactions,
      journalEntries: [je, ...snapshot.journalEntries],
      auditLogs: [
        createAudit(
          snapshot,
          input.channel ?? 'ui',
          `Collected ₹${amount} from ${cust.name}`,
          'customers',
          `Remaining outstanding: ₹${nextOutstanding}`,
        ),
        ...snapshot.auditLogs,
      ],
    };
  } else {
    const sup = snapshot.suppliers.find((s) => s.id === input.partyId);
    if (!sup) throw new Error('Supplier not found.');
    const nextOutstanding = round2(Math.max(0, sup.outstanding - amount));
    const pay: PaymentRecord = {
      id: uid('pay'),
      businessId: snapshot.profile.id,
      date: today,
      createdAt: nowIso(),
      direction: 'outgoing',
      partyType: 'supplier',
      partyId: sup.id,
      partyName: sup.name,
      amount,
      method: input.method,
      referenceNo: `${input.method.toUpperCase()}-${Date.now().toString().slice(-6)}`,
      notes: input.notes,
    };

    const cb = applyCashBankDelta(
      snapshot,
      input.method,
      'out',
      amount,
      `Supplier Payment to ${sup.name}`,
      'payment',
      pay.id,
    );

    const je: JournalEntry = {
      id: uid('je'),
      businessId: snapshot.profile.id,
      date: today,
      createdAt: nowIso(),
      referenceType: 'payment',
      referenceId: pay.id,
      narration: `Payment to ${sup.name}`,
      lines: [
        { accountCode: '2001', accountName: 'Accounts Payable', accountType: 'Liability', debit: amount, credit: 0, partyId: sup.id },
        {
          accountCode: input.method === 'cash' ? '1001' : '1002',
          accountName: input.method === 'cash' ? 'Cash in Hand' : 'Bank / UPI Account',
          accountType: 'Asset',
          debit: 0,
          credit: amount,
        },
      ],
    };

    return {
      ...snapshot,
      suppliers: snapshot.suppliers.map((s) => (s.id === sup.id ? { ...s, outstanding: nextOutstanding } : s)),
      payments: [pay, ...snapshot.payments],
      cashBankAccounts: cb.accounts,
      cashBankTransactions: cb.tx ? [cb.tx, ...snapshot.cashBankTransactions] : snapshot.cashBankTransactions,
      journalEntries: [je, ...snapshot.journalEntries],
      auditLogs: [
        createAudit(
          snapshot,
          input.channel ?? 'ui',
          `Paid ₹${amount} to ${sup.name}`,
          'suppliers',
          `Remaining payable: ₹${nextOutstanding}`,
        ),
        ...snapshot.auditLogs,
      ],
    };
  }
}

export function createQuotationTransaction(
  snapshot: BusinessSnapshot,
  input: {
    customerId?: string;
    customerName?: string;
    validUntil: string;
    items: Array<{ itemId: string; quantity: number; unitPrice?: number; discountPercent?: number }>;
    extraDiscountPercent?: number;
    notes?: string;
    channel?: 'ui' | 'voice';
  },
): { next: BusinessSnapshot; quotation: Quotation } {
  if (input.items.length === 0) throw new Error('Add at least one item to create a quotation.');
  const catalogMap = new Map(snapshot.catalog.map((c) => [c.id, c]));
  const customer = input.customerId
    ? snapshot.customers.find((c) => c.id === input.customerId)
    : undefined;
  const customerName = customer?.name || input.customerName || 'Prospective Customer';

  const lineItems = input.items.map((row, idx) => {
    const item = catalogMap.get(row.itemId);
    if (!item) throw new Error('Item not found in catalog.');
    return computeLineItem({
      id: uid(`qli_${idx}`),
      item,
      quantity: row.quantity,
      unitPrice: row.unitPrice,
      discountPercent: row.discountPercent,
      gstEnabled: snapshot.profile.gstRegistered,
      isInterstate: false,
    });
  });

  const totals = computeInvoiceTotals(lineItems, input.extraDiscountPercent ?? 0);
  const today = getDateOffsetISO(0);
  const quotationNumber = `${snapshot.profile.quotationPrefix}-${String(snapshot.quotations.length + 101).padStart(4, '0')}`;

  const quotation: Quotation = {
    id: uid('quo'),
    businessId: snapshot.profile.id,
    quotationNumber,
    date: today,
    validUntil: input.validUntil || getDateOffsetISO(7),
    customerId: customer?.id,
    customerName,
    placeOfSupply: snapshot.profile.state,
    items: lineItems,
    subtotal: totals.subtotal,
    discountTotal: totals.discountTotal,
    taxTotal: totals.taxTotal,
    grandTotal: totals.grandTotal,
    status: 'sent',
    notes: input.notes,
    createdAt: nowIso(),
  };

  return {
    quotation,
    next: {
      ...snapshot,
      quotations: [quotation, ...snapshot.quotations],
      auditLogs: [
        createAudit(snapshot, input.channel ?? 'ui', `Created Quotation ${quotationNumber}`, 'quotations', `${customerName} · ₹${totals.grandTotal}`),
        ...snapshot.auditLogs,
      ],
    },
  };
}
