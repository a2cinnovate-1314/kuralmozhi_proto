import { useMemo, useState } from 'react';
import { Download, Printer, ArrowRight, Calculator as CalcIcon } from 'lucide-react';
import {
  calculateGst,
  calculateProfitAndLoss,
  convertUnit,
  evaluateSafeArithmetic,
  formatINR,
  getDateOffsetISO,
  round2,
} from '../engine/calculations';
import { useActiveSnapshot, useAppStore } from '../store/useAppStore';
import {
  GlassCard,
  InputField,
  PrimaryButton,
  SectionHeader,
  SelectField,
} from '../components/ui/Primitives';

type ReportKind =
  | 'sales'
  | 'purchase'
  | 'income'
  | 'expense'
  | 'inventory'
  | 'customer'
  | 'supplier'
  | 'payment'
  | 'pnl'
  | 'gst'
  | 'staff';

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsCalculatorModule() {
  const snapshot = useActiveSnapshot();
  const {
    calculatorHistory,
    addCalculatorHistory,
    transferCalcToBilling,
    liveForm,
    setSubTab,
    setLiveFilters,
  } = useAppStore();
  const em = snapshot.profile.enabledModules;

  const tab: 'reports' | 'calculator' =
    liveForm.subTabs.reports === 'reports' && !em.reports ? 'calculator' : liveForm.subTabs.reports;
  const setTab = (next: 'reports' | 'calculator') => setSubTab('reports', next);
  const reportKind = (liveForm.filters.reportKind || 'sales') as ReportKind;
  const setReportKind = (k: ReportKind) => setLiveFilters({ reportKind: k });
  const [fromDate, setFromDate] = useState(getDateOffsetISO(-30));
  const [toDate, setToDate] = useState(getDateOffsetISO(0));

  // Smart Calculator state
  const [calcMode, setCalcMode] = useState<
    'standard' | 'discount' | 'gst' | 'profit' | 'unit'
  >('standard');
  const [expr, setExpr] = useState('500 + 250');
  const [valA, setValA] = useState('1000');
  const [valB, setValB] = useState('15');
  const [gstInclusive, setGstInclusive] = useState(false);
  const [fromUnit, setFromUnit] = useState('kg');
  const [toUnit, setToUnit] = useState('g');

  const reportTable = useMemo((): {
    title: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  } => {
    const inRange = (d: string) => d >= fromDate && d <= toDate;
    switch (reportKind) {
      case 'sales': {
        const list = snapshot.sales.filter((s) => inRange(s.date));
        return {
          title: 'Sales Report',
          headers: ['Invoice #', 'Date', 'Customer', 'Mode', 'Tax', 'Grand Total', 'Status'],
          rows: list.map((s) => [
            s.invoiceNumber,
            s.date,
            s.customerName,
            s.paymentMethod.toUpperCase(),
            round2(s.taxTotal),
            round2(s.grandTotal),
            s.status,
          ]),
        };
      }
      case 'purchase':
        return {
          title: 'Purchase Report',
          headers: ['Number', 'Date', 'Supplier', 'Tax', 'Grand Total', 'Balance Due', 'Status'],
          rows: snapshot.purchases
            .filter((p) => inRange(p.date))
            .map((p) => [
              p.purchaseNumber,
              p.date,
              p.supplierName,
              p.taxTotal,
              p.grandTotal,
              p.balanceDue,
              p.status,
            ]),
        };
      case 'income':
        return {
          title: 'Other Income Report',
          headers: ['Date', 'Category', 'Title', 'Mode', 'Amount'],
          rows: snapshot.incomes
            .filter((i) => inRange(i.date))
            .map((i) => [i.date, i.category, i.title, i.paymentMethod.toUpperCase(), i.amount]),
        };
      case 'expense':
        return {
          title: 'Expense Report',
          headers: ['Date', 'Category', 'Description', 'Mode', 'Amount'],
          rows: snapshot.expenses
            .filter((e) => inRange(e.date))
            .map((e) => [e.date, e.category, e.description, e.paymentMethod.toUpperCase(), e.amount]),
        };
      case 'inventory':
        return {
          title: 'Inventory Valuation Report',
          headers: ['Item', 'Category', 'Stock', 'Unit', 'Cost', 'Selling Price', 'Valuation'],
          rows: snapshot.catalog
            .filter((c) => c.trackInventory)
            .map((c) => [
              c.name,
              c.category,
              c.stock,
              c.unit,
              c.purchaseCost ?? 0,
              c.sellingPrice,
              round2(c.stock * (c.purchaseCost ?? c.sellingPrice * 0.75)),
            ]),
        };
      case 'customer':
        return {
          title: 'Customer Outstanding Report',
          headers: ['Customer', 'Phone', 'Address', 'Outstanding'],
          rows: snapshot.customers.map((c) => [c.name, c.phone, c.address ?? '', c.outstanding]),
        };
      case 'supplier':
        return {
          title: 'Supplier Payables Report',
          headers: ['Supplier', 'Phone', 'GSTIN', 'Payable'],
          rows: snapshot.suppliers.map((s) => [s.name, s.phone, s.gstin ?? '', s.outstanding]),
        };
      case 'payment':
        return {
          title: 'Payment Transactions Report',
          headers: ['Date', 'Direction', 'Party', 'Mode', 'Reference', 'Amount'],
          rows: snapshot.payments
            .filter((p) => inRange(p.date))
            .map((p) => [p.date, p.direction, p.partyName, p.method.toUpperCase(), p.referenceNo, p.amount]),
        };
      case 'pnl': {
        const pnl = calculateProfitAndLoss({
          sales: snapshot.sales,
          incomes: snapshot.incomes,
          expenses: snapshot.expenses,
          catalog: snapshot.catalog,
          fromDate,
          toDate,
        });
        return {
          title: 'Profit & Loss Report',
          headers: ['Metric', 'Amount (INR)'],
          rows: [
            ['Sales Revenue (Net of GST)', pnl.salesRevenue],
            ['Other Income', pnl.otherIncome],
            ['Cost of Goods Sold (COGS)', pnl.cogs],
            ['Gross Profit', pnl.grossProfit],
            ['Operating Expenses', pnl.operatingExpenses],
            ['Net Profit', pnl.netProfit],
            ['Net Margin (%)', `${pnl.netMarginPercent}%`],
          ],
        };
      }
      case 'gst':
        return {
          title: 'GST Tax Summary Report',
          headers: ['Invoice #', 'Date', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total'],
          rows: snapshot.sales
            .filter((s) => s.status !== 'cancelled' && s.status !== 'returned' && inRange(s.date))
            .map((s) => [s.invoiceNumber, s.date, s.subtotal, s.cgstTotal, s.sgstTotal, s.igstTotal, s.grandTotal]),
        };
      case 'staff':
        return {
          title: 'Staff Performance Report',
          headers: ['Staff Name', 'Role', 'Bills Handled', 'Total Sales'],
          rows: snapshot.staff.map((st) => {
            const staffSales = snapshot.sales.filter(
              (s) => s.staffId === st.id && s.status !== 'cancelled' && inRange(s.date),
            );
            const sum = round2(staffSales.reduce((a, b) => a + b.grandTotal, 0));
            return [st.name, st.role, staffSales.length, sum];
          }),
        };
    }
  }, [reportKind, snapshot, fromDate, toDate]);

  const exportCsv = () => {
    const csvLines = [
      reportTable.headers.join(','),
      ...reportTable.rows.map((r) =>
        r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','),
      ),
    ].join('\n');
    downloadTextFile(`${reportKind}_report_${toDate}.csv`, csvLines, 'text/csv;charset=utf-8;');
  };

  const exportExcelXml = () => {
    const htmlTable = `<table><thead><tr>${reportTable.headers
      .map((h) => `<th>${h}</th>`)
      .join('')}</tr></thead><tbody>${reportTable.rows
      .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
      .join('')}</tbody></table>`;
    downloadTextFile(
      `${reportKind}_report_${toDate}.xls`,
      htmlTable,
      'application/vnd.ms-excel',
    );
  };

  const calcResult = useMemo(() => {
    const a = Number(valA) || 0;
    const b = Number(valB) || 0;
    if (calcMode === 'standard') {
      const val = evaluateSafeArithmetic(expr);
      return {
        label: val !== null ? String(val) : 'Invalid expression',
        numeric: val ?? 0,
        detail: expr,
      };
    }
    if (calcMode === 'discount') {
      const disc = round2((a * b) / 100);
      const final = round2(a - disc);
      return {
        label: formatINR(final),
        numeric: final,
        detail: `${b}% off ${formatINR(a)} saves ${formatINR(disc)}`,
      };
    }
    if (calcMode === 'gst') {
      const res = calculateGst({ amount: a, gstRate: b, mode: gstInclusive ? 'reverse' : 'exclusive' });
      const target = gstInclusive ? res.baseAmount : res.totalAmount;
      return {
        label: formatINR(target),
        numeric: target,
        detail: `Base ${formatINR(res.baseAmount)} | GST ${formatINR(res.gstAmount)} | Total ${formatINR(res.totalAmount)}`,
      };
    }
    if (calcMode === 'profit') {
      const profit = round2(b - a);
      const margin = b > 0 ? round2((profit / b) * 100) : 0;
      const markup = a > 0 ? round2((profit / a) * 100) : 0;
      return {
        label: `${formatINR(profit)} (${margin}% margin)`,
        numeric: profit,
        detail: `Markup: ${markup}% | Cost: ${formatINR(a)} -> Sell: ${formatINR(b)}`,
      };
    }
    const conv = convertUnit(a, fromUnit, toUnit);
    return {
      label: conv !== null ? `${conv} ${toUnit}` : 'Unsupported conversion',
      numeric: conv ?? 0,
      detail: `${a} ${fromUnit} to ${toUnit}`,
    };
  }, [calcMode, expr, valA, valB, gstInclusive, fromUnit, toUnit]);

  const saveCalcHistory = () => {
    addCalculatorHistory({
      id: `ch_${Date.now()}`,
      expression: calcResult.detail,
      resultText: calcResult.label,
      numericValue: calcResult.numeric,
      mode: calcMode.toUpperCase(),
      timestamp: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Reports, Analytics & Smart Calculator"
        subtitle="11 business reports with PDF/Excel/CSV export & voice-connected business calculator"
        actions={
          <div className="flex gap-1.5 bg-white/80 p-1 rounded-2xl border border-[#B74732]/15">
            {em.reports && (
              <button
                onClick={() => setTab('reports')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  tab === 'reports' ? 'bg-[#961F35] text-white' : 'text-[#6F554E]'
                }`}
              >
                Reports & Exports
              </button>
            )}
            {em.calculator && (
              <button
                onClick={() => setTab('calculator')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  tab === 'calculator' ? 'bg-[#961F35] text-white' : 'text-[#6F554E]'
                }`}
              >
                Smart Business Calculator
              </button>
            )}
          </div>
        }
      />

      {tab === 'reports' && (
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <SelectField
                label="Report Type"
                value={reportKind}
                onChange={(e) => setReportKind(e.target.value as ReportKind)}
              >
                <option value="sales">Sales Report</option>
                <option value="purchase">Purchase Report</option>
                <option value="income">Income Report</option>
                <option value="expense">Expense Report</option>
                <option value="inventory">Inventory Report</option>
                <option value="customer">Customer Report</option>
                <option value="supplier">Supplier Report</option>
                <option value="payment">Payment Report</option>
                <option value="pnl">Profit & Loss Report</option>
                <option value="gst">GST Report</option>
                <option value="staff">Staff Performance Report</option>
              </SelectField>
              <InputField
                label="From"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
              <InputField
                label="To"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>

            <div className="no-print flex flex-wrap gap-2">
              <PrimaryButton size="sm" variant="outline" onClick={exportCsv}>
                <Download className="w-4 h-4" /> CSV
              </PrimaryButton>
              <PrimaryButton size="sm" variant="soft" onClick={exportExcelXml}>
                <Download className="w-4 h-4" /> Excel (.xls)
              </PrimaryButton>
              <PrimaryButton size="sm" variant="burgundy" onClick={() => window.print()}>
                <Printer className="w-4 h-4" /> Print / PDF
              </PrimaryButton>
            </div>
          </div>

          <h3 className="font-display text-lg font-bold text-[#961F35]">{reportTable.title}</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#6F554E] border-b border-[#B74732]/15">
                  {reportTable.headers.map((h) => (
                    <th key={h} className="py-2 pr-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B74732]/10">
                {reportTable.rows.length === 0 ? (
                  <tr>
                    <td colSpan={reportTable.headers.length} className="py-8 text-center text-[#6F554E]">
                      No matching records for this date range.
                    </td>
                  </tr>
                ) : (
                  reportTable.rows.map((row, idx) => (
                    <tr key={idx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2 pr-3 text-xs sm:text-sm">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {tab === 'calculator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <GlassCard className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'standard', label: 'Arithmetic' },
                { id: 'discount', label: 'Percentage & Discount' },
                { id: 'gst', label: 'GST Add / Remove' },
                { id: 'profit', label: 'Profit, Margin & Markup' },
                { id: 'unit', label: 'Unit Converter' },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => setCalcMode(m.id as typeof calcMode)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    calcMode === m.id ? 'bg-[#961F35] text-white' : 'bg-[#FFF8F2] text-[#6F554E]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {calcMode === 'standard' && (
              <InputField
                label="Arithmetic Expression (e.g. (500 + 250) * 1.18)"
                value={expr}
                onChange={(e) => setExpr(e.target.value)}
              />
            )}

            {calcMode === 'discount' && (
              <div className="grid grid-cols-2 gap-3">
                <InputField label="Original Price (₹)" type="number" value={valA} onChange={(e) => setValA(e.target.value)} />
                <InputField label="Discount (%)" type="number" value={valB} onChange={(e) => setValB(e.target.value)} />
              </div>
            )}

            {calcMode === 'gst' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <InputField label="Amount (₹)" type="number" value={valA} onChange={(e) => setValA(e.target.value)} />
                  <InputField label="GST Rate (%)" type="number" value={valB} onChange={(e) => setValB(e.target.value)} />
                </div>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gstInclusive}
                    onChange={(e) => setGstInclusive(e.target.checked)}
                    className="accent-[#961F35]"
                  />
                  Remove / Extract GST from inclusive amount
                </label>
              </div>
            )}

            {calcMode === 'profit' && (
              <div className="grid grid-cols-2 gap-3">
                <InputField label="Purchase Cost (₹)" type="number" value={valA} onChange={(e) => setValA(e.target.value)} />
                <InputField label="Selling Price (₹)" type="number" value={valB} onChange={(e) => setValB(e.target.value)} />
              </div>
            )}

            {calcMode === 'unit' && (
              <div className="grid grid-cols-3 gap-3">
                <InputField label="Value" type="number" value={valA} onChange={(e) => setValA(e.target.value)} />
                <SelectField label="From" value={fromUnit} onChange={(e) => setFromUnit(e.target.value)}>
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="litre">litre</option>
                  <option value="ml">ml</option>
                  <option value="dozen">dozen</option>
                  <option value="pcs">pcs</option>
                </SelectField>
                <SelectField label="To" value={toUnit} onChange={(e) => setToUnit(e.target.value)}>
                  <option value="g">g</option>
                  <option value="kg">kg</option>
                  <option value="ml">ml</option>
                  <option value="litre">litre</option>
                  <option value="pcs">pcs</option>
                  <option value="dozen">dozen</option>
                </SelectField>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-gradient-to-r from-[#961F35] to-[#B74732] text-white space-y-1">
              <div className="flex items-center gap-2 text-xs opacity-85">
                <CalcIcon className="w-4 h-4" />
                <span>{calcResult.detail}</span>
              </div>
              <p className="font-display text-3xl font-extrabold">{calcResult.label}</p>
            </div>

            <div className="flex flex-wrap gap-2">
              <PrimaryButton size="sm" variant="soft" onClick={saveCalcHistory}>
                Save to History
              </PrimaryButton>
              <PrimaryButton
                size="sm"
                variant="burgundy"
                onClick={() => {
                  saveCalcHistory();
                  transferCalcToBilling(calcResult.numeric);
                }}
              >
                Transfer to Billing <ArrowRight className="w-4 h-4" />
              </PrimaryButton>
            </div>
          </GlassCard>

          <GlassCard className="lg:col-span-5">
            <h3 className="font-display text-lg font-bold mb-3">Calculation History</h3>
            <div className="space-y-2 max-h-80 overflow-y-auto km-scrollbar">
              {calculatorHistory.length === 0 ? (
                <p className="text-xs text-[#6F554E] py-8 text-center">
                  Save calculations or calculate via voice (e.g. "500 plus 250 calculate pannu").
                </p>
              ) : (
                calculatorHistory.map((item) => (
                  <div key={item.id} className="p-3 rounded-2xl bg-[#FFF8F2] text-xs space-y-1">
                    <div className="flex justify-between font-bold text-[#961F35]">
                      <span>{item.mode}</span>
                      <span>{item.resultText}</span>
                    </div>
                    <p className="text-[#6F554E]">{item.expression}</p>
                  </div>
                ))
              )}
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
