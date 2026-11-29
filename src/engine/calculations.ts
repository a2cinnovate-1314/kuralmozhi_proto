import type {
  ExpenseRecord,
  IncomeRecord,
  InvoiceLineItem,
  JournalEntry,
  ProductOrService,
  PurchaseRecord,
  SalesInvoice,
} from '../types/business';

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatINR(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const neg = safe < 0 ? '-' : '';
  const abs = Math.abs(round2(safe));
  return `${neg}${symbol}${abs.toLocaleString('en-IN', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getDateOffsetISO(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function computeLineItem(params: {
  id: string;
  item: ProductOrService;
  quantity: number;
  unitPrice?: number;
  discountPercent?: number;
  gstEnabled: boolean;
  isInterstate: boolean;
}): InvoiceLineItem {
  const unitPrice = params.unitPrice ?? params.item.sellingPrice;
  const qty = Math.max(0, params.quantity);
  const discountPct = Math.min(100, Math.max(0, params.discountPercent ?? 0));
  const gstRate = params.gstEnabled ? params.item.gstRate : 0;

  const gross = round2(qty * unitPrice);
  const afterDiscount = round2(gross * (1 - discountPct / 100));

  let taxableAmount = afterDiscount;
  let taxAmount = 0;
  let totalAmount = afterDiscount;

  if (gstRate > 0) {
    if (params.item.taxInclusive) {
      taxableAmount = round2(afterDiscount / (1 + gstRate / 100));
      taxAmount = round2(afterDiscount - taxableAmount);
      totalAmount = afterDiscount;
    } else {
      taxableAmount = afterDiscount;
      taxAmount = round2((taxableAmount * gstRate) / 100);
      totalAmount = round2(taxableAmount + taxAmount);
    }
  }

  const cgstAmount = params.isInterstate ? 0 : round2(taxAmount / 2);
  const sgstAmount = params.isInterstate ? 0 : round2(taxAmount - cgstAmount);
  const igstAmount = params.isInterstate ? taxAmount : 0;

  return {
    id: params.id,
    itemId: params.item.id,
    kind: params.item.kind,
    name: params.item.name,
    unit: params.item.unit,
    quantity: qty,
    unitPrice,
    costPrice: params.item.purchaseCost,
    discountPercent: discountPct,
    gstRate,
    taxInclusive: params.item.taxInclusive,
    hsnOrSac: params.item.hsnOrSac,
    taxableAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    totalAmount,
  };
}

export function computeInvoiceTotals(
  items: InvoiceLineItem[],
  extraDiscountPercent = 0,
): {
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  grandTotal: number;
} {
  let subtotal = 0;
  let lineDiscount = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  let totalBeforeExtra = 0;

  for (const li of items) {
    const gross = round2(li.quantity * li.unitPrice);
    const disc = round2(gross * (li.discountPercent / 100));
    subtotal += li.taxableAmount;
    lineDiscount += disc;
    cgst += li.cgstAmount;
    sgst += li.sgstAmount;
    igst += li.igstAmount;
    totalBeforeExtra += li.totalAmount;
  }

  const extraFactor = 1 - Math.min(100, Math.max(0, extraDiscountPercent)) / 100;
  const extraDiscountAmount = round2(totalBeforeExtra * (1 - extraFactor));

  const adjSubtotal = round2(subtotal * extraFactor);
  const adjCgst = round2(cgst * extraFactor);
  const adjSgst = round2(sgst * extraFactor);
  const adjIgst = round2(igst * extraFactor);
  const taxTotal = round2(adjCgst + adjSgst + adjIgst);
  const grandTotal = round2(totalBeforeExtra - extraDiscountAmount);

  return {
    subtotal: adjSubtotal,
    discountTotal: round2(lineDiscount + extraDiscountAmount),
    taxTotal,
    cgstTotal: adjCgst,
    sgstTotal: adjSgst,
    igstTotal: adjIgst,
    grandTotal,
  };
}

export interface GstCalculationResult {
  mode: 'exclusive' | 'inclusive' | 'reverse';
  baseAmount: number;
  gstRate: number;
  gstAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  cessAmount: number;
  totalAmount: number;
}

export function calculateGst(params: {
  amount: number;
  gstRate: number;
  mode: 'exclusive' | 'inclusive' | 'reverse';
  isInterstate?: boolean;
  cessRate?: number;
}): GstCalculationResult {
  const rate = Math.max(0, params.gstRate);
  const cessRate = Math.max(0, params.cessRate ?? 0);
  const totalRate = rate + cessRate;

  let baseAmount = 0;
  let gstAmount = 0;
  let cessAmount = 0;
  let totalAmount = 0;

  if (params.mode === 'exclusive') {
    baseAmount = round2(params.amount);
    gstAmount = round2((baseAmount * rate) / 100);
    cessAmount = round2((baseAmount * cessRate) / 100);
    totalAmount = round2(baseAmount + gstAmount + cessAmount);
  } else {
    // inclusive or reverse GST extraction
    totalAmount = round2(params.amount);
    baseAmount = totalRate > 0 ? round2(totalAmount / (1 + totalRate / 100)) : totalAmount;
    const totalTax = round2(totalAmount - baseAmount);
    if (totalRate > 0) {
      gstAmount = round2((totalTax * rate) / totalRate);
      cessAmount = round2(totalTax - gstAmount);
    }
  }

  const cgst = params.isInterstate ? 0 : round2(gstAmount / 2);
  const sgst = params.isInterstate ? 0 : round2(gstAmount - cgst);
  const igst = params.isInterstate ? gstAmount : 0;

  return {
    mode: params.mode,
    baseAmount,
    gstRate: rate,
    gstAmount,
    cgst,
    sgst,
    igst,
    cessAmount,
    totalAmount,
  };
}

export interface ProfitAndLossSummary {
  salesRevenue: number;
  otherIncome: number;
  totalRevenue: number;
  cogs: number;
  grossProfit: number;
  operatingExpenses: number;
  netProfit: number;
  grossMarginPercent: number;
  netMarginPercent: number;
  missingCostItemCount: number;
  hasInsufficientCostData: boolean;
  itemProfitability: Array<{
    itemId: string;
    name: string;
    kind: 'product' | 'service';
    qtySold: number;
    revenue: number;
    cost: number;
    profit: number;
    marginPercent: number;
    costMissing: boolean;
  }>;
}

export function calculateProfitAndLoss(params: {
  sales: SalesInvoice[];
  incomes: IncomeRecord[];
  expenses: ExpenseRecord[];
  catalog: ProductOrService[];
  fromDate?: string;
  toDate?: string;
}): ProfitAndLossSummary {
  const inRange = (d: string) =>
    (!params.fromDate || d >= params.fromDate) && (!params.toDate || d <= params.toDate);

  const activeSales = params.sales.filter(
    (s) => s.status !== 'cancelled' && s.status !== 'returned' && inRange(s.date),
  );
  // Prevent double counting: exclude incomes linked to a sales invoice
  const nonInvoiceIncome = params.incomes
    .filter((inc) => !inc.linkedInvoiceId && inRange(inc.date))
    .reduce((acc, inc) => acc + inc.amount, 0);

  const operatingExpenses = params.expenses
    .filter((exp) => inRange(exp.date))
    .reduce((acc, exp) => acc + exp.amount, 0);

  const catalogMap = new Map(params.catalog.map((c) => [c.id, c]));
  const itemPerf = new Map<
    string,
    {
      itemId: string;
      name: string;
      kind: 'product' | 'service';
      qtySold: number;
      revenue: number;
      cost: number;
      costMissing: boolean;
    }
  >();

  let salesRevenue = 0;
  let totalCogs = 0;
  let missingCostItemCount = 0;

  for (const inv of activeSales) {
    salesRevenue += inv.subtotal; // Revenue net of GST
    for (const li of inv.items) {
      const catItem = catalogMap.get(li.itemId);
      const unitCost = li.costPrice ?? catItem?.purchaseCost;
      const isCostMissing =
        li.kind === 'product' && (unitCost === undefined || unitCost === null || unitCost <= 0);
      if (isCostMissing) missingCostItemCount += 1;
      const lineCost = unitCost ? round2(unitCost * li.quantity) : 0;
      totalCogs += lineCost;

      const existing = itemPerf.get(li.itemId) ?? {
        itemId: li.itemId,
        name: li.name,
        kind: li.kind,
        qtySold: 0,
        revenue: 0,
        cost: 0,
        costMissing: false,
      };
      existing.qtySold += li.quantity;
      existing.revenue = round2(existing.revenue + li.taxableAmount);
      existing.cost = round2(existing.cost + lineCost);
      existing.costMissing = existing.costMissing || isCostMissing;
      itemPerf.set(li.itemId, existing);
    }
  }

  salesRevenue = round2(salesRevenue);
  const otherIncome = round2(nonInvoiceIncome);
  const totalRevenue = round2(salesRevenue + otherIncome);
  const cogs = round2(totalCogs);
  const grossProfit = round2(salesRevenue - cogs);
  const netProfit = round2(grossProfit + otherIncome - operatingExpenses);

  const grossMarginPercent = salesRevenue > 0 ? round2((grossProfit / salesRevenue) * 100) : 0;
  const netMarginPercent = totalRevenue > 0 ? round2((netProfit / totalRevenue) * 100) : 0;

  const itemProfitability = Array.from(itemPerf.values())
    .map((it) => {
      const profit = round2(it.revenue - it.cost);
      const marginPercent = it.revenue > 0 ? round2((profit / it.revenue) * 100) : 0;
      return { ...it, profit, marginPercent };
    })
    .sort((a, b) => b.profit - a.profit);

  return {
    salesRevenue,
    otherIncome,
    totalRevenue,
    cogs,
    grossProfit,
    operatingExpenses: round2(operatingExpenses),
    netProfit,
    grossMarginPercent,
    netMarginPercent,
    missingCostItemCount,
    hasInsufficientCostData: missingCostItemCount > 0,
    itemProfitability,
  };
}

export interface TrialBalanceRow {
  accountCode: string;
  accountName: string;
  accountType: string;
  debitTotal: number;
  creditTotal: number;
  netBalance: number;
}

export function computeTrialBalance(entries: JournalEntry[]): {
  rows: TrialBalanceRow[];
  totalDebit: number;
  totalCredit: number;
  isBalanced: boolean;
} {
  const map = new Map<string, TrialBalanceRow>();
  let totalDebit = 0;
  let totalCredit = 0;

  for (const je of entries) {
    for (const line of je.lines) {
      totalDebit += line.debit;
      totalCredit += line.credit;
      const cur = map.get(line.accountCode) ?? {
        accountCode: line.accountCode,
        accountName: line.accountName,
        accountType: line.accountType,
        debitTotal: 0,
        creditTotal: 0,
        netBalance: 0,
      };
      cur.debitTotal = round2(cur.debitTotal + line.debit);
      cur.creditTotal = round2(cur.creditTotal + line.credit);
      cur.netBalance = round2(cur.debitTotal - cur.creditTotal);
      map.set(line.accountCode, cur);
    }
  }

  totalDebit = round2(totalDebit);
  totalCredit = round2(totalCredit);
  return {
    rows: Array.from(map.values()).sort((a, b) => a.accountCode.localeCompare(b.accountCode)),
    totalDebit,
    totalCredit,
    isBalanced: Math.abs(totalDebit - totalCredit) < 0.05,
  };
}

export function computeDashboardMetrics(params: {
  sales: SalesInvoice[];
  purchases: PurchaseRecord[];
  incomes: IncomeRecord[];
  expenses: ExpenseRecord[];
  customers: Array<{ outstanding: number }>;
  suppliers: Array<{ outstanding: number }>;
  catalog: ProductOrService[];
}) {
  const today = getDateOffsetISO(0);
  const yesterday = getDateOffsetISO(-1);

  const validSales = params.sales.filter((s) => s.status !== 'cancelled' && s.status !== 'returned');
  const todaySalesList = validSales.filter((s) => s.date === today);
  const yesterdaySalesList = validSales.filter((s) => s.date === yesterday);

  const todaySales = round2(todaySalesList.reduce((sum, s) => sum + s.grandTotal, 0));
  const yesterdaySales = round2(yesterdaySalesList.reduce((sum, s) => sum + s.grandTotal, 0));
  const todayBillCount = todaySalesList.length;

  const totalSalesIncome = round2(validSales.reduce((sum, s) => sum + s.grandTotal, 0));
  const otherIncome = round2(
    params.incomes.filter((i) => !i.linkedInvoiceId).reduce((sum, i) => sum + i.amount, 0),
  );
  const totalIncome = round2(totalSalesIncome + otherIncome);

  const todayExpenses = round2(
    params.expenses.filter((e) => e.date === today).reduce((sum, e) => sum + e.amount, 0),
  );
  const totalExpenses = round2(params.expenses.reduce((sum, e) => sum + e.amount, 0));

  const pendingReceivables = round2(
    params.customers.reduce((sum, c) => sum + Math.max(0, c.outstanding), 0),
  );
  const pendingPayables = round2(
    params.suppliers.reduce((sum, s) => sum + Math.max(0, s.outstanding), 0),
  );

  const lowStockItems = params.catalog.filter(
    (item) => item.active && item.trackInventory && item.stock > 0 && item.stock <= item.minStock,
  );
  const outOfStockItems = params.catalog.filter(
    (item) => item.active && item.trackInventory && item.stock <= 0,
  );

  const inventoryValuation = round2(
    params.catalog
      .filter((item) => item.active && item.trackInventory)
      .reduce((sum, item) => sum + item.stock * (item.purchaseCost ?? item.sellingPrice * 0.75), 0),
  );

  return {
    today,
    yesterday,
    todaySales,
    yesterdaySales,
    todayBillCount,
    totalSalesIncome,
    otherIncome,
    totalIncome,
    todayExpenses,
    totalExpenses,
    pendingReceivables,
    pendingPayables,
    lowStockItems,
    outOfStockItems,
    inventoryValuation,
  };
}

// Smart Calculator helpers
export function convertUnit(value: number, fromUnit: string, toUnit: string): number | null {
  const f = fromUnit.toLowerCase();
  const t = toUnit.toLowerCase();
  if (f === t) return value;
  const factors: Record<string, Record<string, number>> = {
    kg: { g: 1000, gm: 1000, quintal: 0.01, ton: 0.001 },
    g: { kg: 0.001 },
    gm: { kg: 0.001 },
    litre: { ml: 1000, l: 1 },
    l: { ml: 1000, litre: 1 },
    ml: { litre: 0.001, l: 0.001 },
    dozen: { pcs: 12, unit: 12 },
    pcs: { dozen: 1 / 12 },
  };
  const ratio = factors[f]?.[t];
  return ratio !== undefined ? round2(value * ratio) : null;
}

export function evaluateSafeArithmetic(expr: string): number | null {
  const cleaned = expr.replace(/[^0-9+\-*/().\s]/g, '').trim();
  if (!cleaned) return null;
  try {
    // Tokenized recursive-descent / Function restricted to pure arithmetic characters
    const fn = new Function(`"use strict"; return (${cleaned});`);
    const val = fn();
    if (typeof val === 'number' && Number.isFinite(val)) {
      return round2(val);
    }
    return null;
  } catch {
    return null;
  }
}
