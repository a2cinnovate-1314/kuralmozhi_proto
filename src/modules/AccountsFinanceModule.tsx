import { useMemo, useState } from 'react';
import { Plus, AlertTriangle, CheckCircle2, Landmark, Wallet } from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import {
  calculateProfitAndLoss,
  computeTrialBalance,
  formatINR,
  getDateOffsetISO,
  round2,
} from '../engine/calculations';
import { useActiveSnapshot, useAppStore } from '../store/useAppStore';
import type { ExpenseCategory, IncomeRecord, PaymentMethod } from '../types/business';
import {
  GlassCard,
  InputField,
  Modal,
  PastelBadge,
  PrimaryButton,
  SectionHeader,
  SelectField,
} from '../components/ui/Primitives';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Rent',
  'Salary',
  'Electricity',
  'Transport',
  'Fuel',
  'Maintenance',
  'Office',
  'Packaging',
  'Marketing',
  'Other',
];

const PIE_COLORS = ['#961F35', '#B74732', '#F47750', '#F59E0B', '#1D6B42', '#4F359B', '#1E5A96'];

export function AccountsFinanceModule() {
  const snapshot = useActiveSnapshot();
  const {
    recordExpense,
    recordIncome,
    recordPartyPayment,
    dayOpenCloseCash,
    liveForm,
    setSubTab,
    setOpenForm,
    updateExpenseDraft,
  } = useAppStore();
  const em = snapshot.profile.enabledModules;

  const tab = liveForm.subTabs.finance;
  const setTab = (next: 'expenses' | 'income' | 'payments' | 'cash_bank' | 'ledger' | 'pnl') =>
    setSubTab('finance', next);

  // Expense modal (shared with voice)
  const [localExpModal, setLocalExpModal] = useState(false);
  const expModal = localExpModal || liveForm.activeForm === 'new_expense';
  const setExpModal = (open: boolean) => {
    setLocalExpModal(open);
    if (!open) setOpenForm(null);
  };
  const expCat = liveForm.expenseDraft.category;
  const setExpCat = (c: string) => updateExpenseDraft({ category: c });
  const [expCustomCat, setExpCustomCat] = useState('');
  const expDesc = liveForm.expenseDraft.description;
  const setExpDesc = (d: string) => updateExpenseDraft({ description: d });
  const expAmt = liveForm.expenseDraft.amount;
  const setExpAmt = (a: string) => updateExpenseDraft({ amount: a });
  const expMethod = liveForm.expenseDraft.paymentMethod;
  const setExpMethod = (m: Exclude<PaymentMethod, 'credit'>) =>
    updateExpenseDraft({ paymentMethod: m });
  const [expReceipt, setExpReceipt] = useState('');

  // Income modal
  const [localIncModal, setLocalIncModal] = useState(false);
  const incModal = localIncModal || liveForm.activeForm === 'new_income';
  const setIncModal = (open: boolean) => {
    setLocalIncModal(open);
    if (!open) setOpenForm(null);
  };

  // Party Payment modal
  const [localPayModal, setLocalPayModal] = useState(false);
  const payModalOpen = localPayModal || liveForm.activeForm === 'record_payment';
  const setPayModalOpen = (open: boolean) => {
    setLocalPayModal(open);
    if (!open) setOpenForm(null);
  };
  const [payType, setPayType] = useState<'customer' | 'supplier'>('customer');
  const [payPartyId, setPayPartyId] = useState(snapshot.customers[0]?.id ?? '');
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<Exclude<PaymentMethod, 'credit'>>('upi');
  const [incCat, setIncCat] = useState<IncomeRecord['category']>('other');
  const [incTitle, setIncTitle] = useState('');
  const [incAmt, setIncAmt] = useState('');
  const [incMethod, setIncMethod] = useState<Exclude<PaymentMethod, 'credit'>>('upi');

  // P&L Date Filter
  const [fromDate, setFromDate] = useState(getDateOffsetISO(-30));
  const [toDate, setToDate] = useState(getDateOffsetISO(0));

  const pnl = useMemo(
    () =>
      calculateProfitAndLoss({
        sales: snapshot.sales,
        incomes: snapshot.incomes,
        expenses: snapshot.expenses,
        catalog: snapshot.catalog,
        fromDate,
        toDate,
      }),
    [snapshot, fromDate, toDate],
  );

  const trialBalance = useMemo(
    () => computeTrialBalance(snapshot.journalEntries),
    [snapshot.journalEntries],
  );

  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of snapshot.expenses) {
      map.set(e.category, round2((map.get(e.category) ?? 0) + e.amount));
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [snapshot.expenses]);

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const category = expCat === 'Custom' ? expCustomCat.trim() || 'Other' : expCat;
    await recordExpense({
      category,
      description: expDesc.trim() || `${category} expense`,
      amount: Number(expAmt) || 0,
      paymentMethod: expMethod,
      receiptName: expReceipt.trim() || undefined,
    });
    setExpModal(false);
    setExpDesc('');
    setExpAmt('');
    setExpReceipt('');
  };

  const handleSaveIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    await recordIncome({
      category: incCat,
      title: incTitle.trim() || 'Other Business Income',
      amount: Number(incAmt) || 0,
      paymentMethod: incMethod,
    });
    setIncModal(false);
    setIncTitle('');
    setIncAmt('');
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Accounts, Expenses & Profit/Loss"
        subtitle="Unified payments, income, expenses, double-entry ledger, cashbook & P&L"
        actions={
          <div className="flex flex-wrap gap-2">
            {em.expenses && (
              <PrimaryButton size="sm" variant="burgundy" onClick={() => setExpModal(true)}>
                <Plus className="w-4 h-4" /> Add Expense
              </PrimaryButton>
            )}
            {em.income && (
              <PrimaryButton size="sm" variant="soft" onClick={() => setIncModal(true)}>
                <Plus className="w-4 h-4" /> Add Other Income
              </PrimaryButton>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'expenses', label: 'Expenses', show: em.expenses },
          { id: 'income', label: 'Income', show: em.income },
          { id: 'payments', label: 'Payments', show: em.payments },
          { id: 'cash_bank', label: 'Cash & Bank', show: em.cash_bank },
          { id: 'ledger', label: 'Ledger & Trial Balance', show: em.ledger },
          { id: 'pnl', label: 'Profit & Loss', show: em.profit_loss },
        ]
          .filter((t) => t.show)
          .map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-2 rounded-2xl text-xs font-semibold cursor-pointer ${
                tab === t.id ? 'bg-[#961F35] text-white' : 'bg-white/80 text-[#6F554E]'
              }`}
            >
              {t.label}
            </button>
          ))}
      </div>

      {tab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <GlassCard className="lg:col-span-7">
            <h3 className="font-display text-lg font-bold mb-3">Expense History</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#6F554E] border-b border-[#B74732]/15">
                    <th className="py-2">Date</th>
                    <th className="py-2">Category</th>
                    <th className="py-2">Description</th>
                    <th className="py-2">Mode</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#B74732]/10">
                  {snapshot.expenses.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2.5 text-xs">{e.date}</td>
                      <td className="py-2.5">
                        <PastelBadge tone="peach">{e.category}</PastelBadge>
                      </td>
                      <td className="py-2.5 text-xs">
                        {e.description}
                        {e.receiptName && (
                          <span className="block text-[10px] text-[#6F554E]">
                            Receipt: {e.receiptName}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 uppercase text-xs">{e.paymentMethod}</td>
                      <td className="py-2.5 text-right font-bold text-[#961F35]">
                        {formatINR(e.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>

          <GlassCard className="lg:col-span-5">
            <h3 className="font-display text-lg font-bold mb-2">Category Breakdown</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={expenseByCategory}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label={({ name }) => name}
                  >
                    {expenseByCategory.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: unknown) => formatINR(Number(val))} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5 mt-2">
              {expenseByCategory.map((c) => (
                <div key={c.name} className="flex justify-between text-xs">
                  <span className="text-[#6F554E]">{c.name}</span>
                  <span className="font-semibold">{formatINR(c.value)}</span>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      )}

      {tab === 'income' && (
        <GlassCard className="space-y-4">
          <div className="p-3 rounded-2xl bg-[#E4F5E9]/70 text-xs text-[#1D6B42]">
            Sales invoice revenue is automatically computed from Sales & Billing. This register
            tracks non-invoice other income (commissions, interest, scrap) to prevent double
            counting.
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-[#FFF8F2] border border-[#B74732]/15">
              <p className="text-xs text-[#6F554E]">Sales / Service Invoice Revenue</p>
              <p className="font-display text-2xl font-extrabold text-[#1D6B42]">
                {formatINR(pnl.salesRevenue)}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#FFF8F2] border border-[#B74732]/15">
              <p className="text-xs text-[#6F554E]">Other Non-Invoice Income</p>
              <p className="font-display text-2xl font-extrabold text-[#961F35]">
                {formatINR(pnl.otherIncome)}
              </p>
            </div>
          </div>

          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[#6F554E] border-b border-[#B74732]/15">
                <th className="py-2">Date</th>
                <th className="py-2">Category</th>
                <th className="py-2">Title</th>
                <th className="py-2">Mode</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#B74732]/10">
              {snapshot.incomes.map((inc) => (
                <tr key={inc.id}>
                  <td className="py-2 text-xs">{inc.date}</td>
                  <td className="py-2 text-xs uppercase">{inc.category}</td>
                  <td className="py-2 font-medium">{inc.title}</td>
                  <td className="py-2 text-xs uppercase">{inc.paymentMethod}</td>
                  <td className="py-2 text-right font-bold text-[#1D6B42]">
                    {formatINR(inc.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassCard>
      )}

      {tab === 'payments' && (
        <GlassCard className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#6F554E] bg-[#DCEEFF]/70 p-3 rounded-xl flex-1">
              Payment records reflect receipts and payouts logged in KuralMozhi books and are not
              real-time bank transfer instructions.
            </p>
            <PrimaryButton size="sm" variant="burgundy" onClick={() => setPayModalOpen(true)}>
              <Plus className="w-4 h-4" /> Record Payment
            </PrimaryButton>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#6F554E] border-b border-[#B74732]/15">
                  <th className="py-2">Date</th>
                  <th className="py-2">Direction</th>
                  <th className="py-2">Party</th>
                  <th className="py-2">Mode</th>
                  <th className="py-2">Reference #</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B74732]/10">
                {snapshot.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 text-xs">{p.date}</td>
                    <td className="py-2">
                      <PastelBadge tone={p.direction === 'incoming' ? 'mint' : 'peach'}>
                        {p.direction}
                      </PastelBadge>
                    </td>
                    <td className="py-2 font-medium">{p.partyName}</td>
                    <td className="py-2 text-xs uppercase">{p.method}</td>
                    <td className="py-2 text-xs font-mono">{p.referenceNo}</td>
                    <td className="py-2 text-right font-bold">{formatINR(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {tab === 'cash_bank' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {snapshot.cashBankAccounts.map((acc) => (
              <GlassCard key={acc.id} className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2.5 rounded-xl bg-[#FFD6C2] text-[#961F35]">
                      {acc.kind === 'cash' ? (
                        <Wallet className="w-5 h-5" />
                      ) : (
                        <Landmark className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <h4 className="font-bold text-sm">{acc.name}</h4>
                      <p className="text-xs text-[#6F554E]">
                        {acc.accountNumberMasked ?? `Opening: ${formatINR(acc.openingBalance)}`}
                      </p>
                    </div>
                  </div>
                  <p className="font-display text-2xl font-extrabold text-[#961F35]">
                    {formatINR(acc.currentBalance)}
                  </p>
                </div>
                {acc.kind === 'cash' && (
                  <div className="flex gap-2 pt-2 border-t border-[#B74732]/10">
                    <PrimaryButton
                      size="sm"
                      variant="soft"
                      onClick={() => void dayOpenCloseCash('open', acc.id)}
                    >
                      Day Opening ({acc.dayOpenedDate === getDateOffsetISO(0) ? 'Opened' : 'Open'})
                    </PrimaryButton>
                    <PrimaryButton
                      size="sm"
                      variant="outline"
                      onClick={() => void dayOpenCloseCash('close', acc.id)}
                    >
                      Day Closing Reconciliation
                    </PrimaryButton>
                  </div>
                )}
              </GlassCard>
            ))}
          </div>

          <GlassCard>
            <h3 className="font-display text-lg font-bold mb-3">Cashbook & Bank Transactions</h3>
            <div className="space-y-2">
              {snapshot.cashBankTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#FFF8F2] text-xs"
                >
                  <div>
                    <span className="font-semibold">{tx.description}</span>
                    <span className="text-[#6F554E] ml-2">{tx.date}</span>
                  </div>
                  <span
                    className={`font-bold ${
                      tx.type === 'in' ? 'text-[#1D6B42]' : 'text-[#9E1D2F]'
                    }`}
                  >
                    {tx.type === 'in' ? '+' : '-'}
                    {formatINR(tx.amount)}
                  </span>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      )}

      {tab === 'ledger' && (
        <div className="space-y-4">
          <GlassCard className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Trial Balance</h3>
              <PastelBadge tone={trialBalance.isBalanced ? 'mint' : 'danger'}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                {trialBalance.isBalanced ? 'Balanced (Dr = Cr)' : 'Unbalanced'}
              </PastelBadge>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#6F554E] border-b border-[#B74732]/15">
                  <th className="py-2">Code</th>
                  <th className="py-2">Account</th>
                  <th className="py-2">Type</th>
                  <th className="py-2 text-right">Debit</th>
                  <th className="py-2 text-right">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B74732]/10">
                {trialBalance.rows.map((r) => (
                  <tr key={r.accountCode}>
                    <td className="py-2 font-mono text-xs">{r.accountCode}</td>
                    <td className="py-2 font-medium">{r.accountName}</td>
                    <td className="py-2 text-xs text-[#6F554E]">{r.accountType}</td>
                    <td className="py-2 text-right">{formatINR(r.debitTotal)}</td>
                    <td className="py-2 text-right">{formatINR(r.creditTotal)}</td>
                  </tr>
                ))}
                <tr className="font-bold border-t-2 border-[#961F35]/30">
                  <td colSpan={3} className="py-2">
                    Totals
                  </td>
                  <td className="py-2 text-right">{formatINR(trialBalance.totalDebit)}</td>
                  <td className="py-2 text-right">{formatINR(trialBalance.totalCredit)}</td>
                </tr>
              </tbody>
            </table>
          </GlassCard>

          <GlassCard>
            <h3 className="font-display text-lg font-bold mb-3">General Journal Entries</h3>
            <div className="space-y-2.5 max-h-80 overflow-y-auto km-scrollbar">
              {snapshot.journalEntries.map((je) => (
                <div key={je.id} className="p-3 rounded-2xl bg-[#FFF8F2] text-xs space-y-1">
                  <div className="flex justify-between font-bold text-[#961F35]">
                    <span>{je.narration}</span>
                    <span>{je.date}</span>
                  </div>
                  {je.lines.map((l, idx) => (
                    <div key={idx} className="flex justify-between text-[#6F554E] pl-2">
                      <span>{l.accountName}</span>
                      <span>
                        {l.debit > 0 ? `Dr ${formatINR(l.debit)}` : `Cr ${formatINR(l.credit)}`}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      )}

      {tab === 'pnl' && (
        <div className="space-y-4">
          <GlassCard className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span className="text-xs font-bold uppercase text-[#6F554E]">P&L Period Filter</span>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-xl border border-[#B74732]/20 bg-white px-3 py-1.5 text-xs"
              />
              <span className="text-xs">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-xl border border-[#B74732]/20 bg-white px-3 py-1.5 text-xs"
              />
            </div>
          </GlassCard>

          {pnl.hasInsufficientCostData && (
            <div className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-[#FFF2D6] text-[#9C6200] text-xs font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Insufficient cost data warning: {pnl.missingCostItemCount} sold item line(s) are
                missing purchase cost. Update purchase cost in Products & Services for accurate COGS
                and profit margins.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <GlassCard>
              <p className="text-xs text-[#6F554E]">Total Revenue (Net of GST)</p>
              <p className="font-display text-2xl font-extrabold text-[#2C1814] mt-1">
                {formatINR(pnl.totalRevenue)}
              </p>
            </GlassCard>
            <GlassCard>
              <p className="text-xs text-[#6F554E]">Cost of Goods Sold (COGS)</p>
              <p className="font-display text-2xl font-extrabold text-[#B74732] mt-1">
                {formatINR(pnl.cogs)}
              </p>
            </GlassCard>
            <GlassCard>
              <p className="text-xs text-[#6F554E]">Gross Profit ({pnl.grossMarginPercent}%)</p>
              <p className="font-display text-2xl font-extrabold text-[#1E5A96] mt-1">
                {formatINR(pnl.grossProfit)}
              </p>
            </GlassCard>
            <GlassCard>
              <p className="text-xs text-[#6F554E]">Net Profit ({pnl.netMarginPercent}%)</p>
              <p
                className={`font-display text-2xl font-extrabold mt-1 ${
                  pnl.netProfit >= 0 ? 'text-[#1D6B42]' : 'text-[#9E1D2F]'
                }`}
              >
                {formatINR(pnl.netProfit)}
              </p>
            </GlassCard>
          </div>

          <GlassCard>
            <h3 className="font-display text-lg font-bold mb-3">
              Product & Service Profitability
            </h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#6F554E] border-b border-[#B74732]/15">
                  <th className="py-2">Item / Service</th>
                  <th className="py-2 text-right">Qty Sold</th>
                  <th className="py-2 text-right">Revenue</th>
                  <th className="py-2 text-right">Cost</th>
                  <th className="py-2 text-right">Profit</th>
                  <th className="py-2 text-right">Margin %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B74732]/10">
                {pnl.itemProfitability.map((row) => (
                  <tr key={row.itemId}>
                    <td className="py-2 font-medium">
                      {row.name}{' '}
                      {row.costMissing && <PastelBadge tone="amber">Cost missing</PastelBadge>}
                    </td>
                    <td className="py-2 text-right">{row.qtySold}</td>
                    <td className="py-2 text-right">{formatINR(row.revenue)}</td>
                    <td className="py-2 text-right">{formatINR(row.cost)}</td>
                    <td className="py-2 text-right font-bold text-[#1D6B42]">
                      {formatINR(row.profit)}
                    </td>
                    <td className="py-2 text-right">{row.marginPercent}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </GlassCard>
        </div>
      )}

      {/* Add Expense Modal */}
      <Modal open={expModal} onClose={() => setExpModal(false)} title="Record Business Expense">
        <form onSubmit={(e) => void handleSaveExpense(e)} className="space-y-3.5">
          <SelectField label="Category" value={expCat} onChange={(e) => setExpCat(e.target.value)}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            <option value="Custom">Custom Category...</option>
          </SelectField>
          {expCat === 'Custom' && (
            <InputField
              label="Custom Category Name"
              value={expCustomCat}
              onChange={(e) => setExpCustomCat(e.target.value)}
            />
          )}
          <InputField
            label="Description *"
            required
            value={expDesc}
            onChange={(e) => setExpDesc(e.target.value)}
          />
          <InputField
            label="Amount (₹) *"
            type="number"
            min="1"
            step="0.01"
            required
            value={expAmt}
            onChange={(e) => setExpAmt(e.target.value)}
          />
          <SelectField
            label="Paid From"
            value={expMethod}
            onChange={(e) => setExpMethod(e.target.value as Exclude<PaymentMethod, 'credit'>)}
          >
            <option value="cash">Cash Drawer</option>
            <option value="upi">UPI / Bank</option>
            <option value="card">Card</option>
            <option value="bank">Bank Transfer</option>
          </SelectField>
          <InputField
            label="Receipt Reference / File Name (Optional)"
            value={expReceipt}
            onChange={(e) => setExpReceipt(e.target.value)}
            placeholder="e.g. TNEB-bill-nov.pdf"
          />
          <div className="flex justify-end gap-2 pt-2">
            <PrimaryButton type="button" variant="outline" onClick={() => setExpModal(false)}>
              Cancel
            </PrimaryButton>
            <PrimaryButton type="submit" variant="burgundy">
              Save Expense
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Add Income Modal */}
      <Modal open={incModal} onClose={() => setIncModal(false)} title="Record Other Business Income">
        <form onSubmit={(e) => void handleSaveIncome(e)} className="space-y-3.5">
          <SelectField
            label="Income Category"
            value={incCat}
            onChange={(e) => setIncCat(e.target.value as IncomeRecord['category'])}
          >
            <option value="commission">Commission / Display Incentive</option>
            <option value="interest">Bank Interest</option>
            <option value="service_income">Miscellaneous Service Fee</option>
            <option value="other">Other Income</option>
          </SelectField>
          <InputField
            label="Title *"
            required
            value={incTitle}
            onChange={(e) => setIncTitle(e.target.value)}
          />
          <InputField
            label="Amount (₹) *"
            type="number"
            min="1"
            step="0.01"
            required
            value={incAmt}
            onChange={(e) => setIncAmt(e.target.value)}
          />
          <SelectField
            label="Received Into"
            value={incMethod}
            onChange={(e) => setIncMethod(e.target.value as Exclude<PaymentMethod, 'credit'>)}
          >
            <option value="upi">UPI / Bank</option>
            <option value="cash">Cash</option>
            <option value="bank">Bank Transfer</option>
          </SelectField>
          <div className="flex justify-end gap-2 pt-2">
            <PrimaryButton type="button" variant="outline" onClick={() => setIncModal(false)}>
              Cancel
            </PrimaryButton>
            <PrimaryButton type="submit" variant="burgundy">
              Save Income
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title="Record Receipt / Supplier Payment"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const targetId =
              payPartyId ||
              (payType === 'customer' ? snapshot.customers[0]?.id : snapshot.suppliers[0]?.id) ||
              '';
            if (!targetId) return;
            void recordPartyPayment({
              partyType: payType,
              partyId: targetId,
              amount: Number(payAmount) || 0,
              method: payMode,
            }).then(() => {
              setPayAmount('');
              setPayModalOpen(false);
            });
          }}
          className="space-y-3.5"
        >
          <SelectField
            label="Party Type"
            value={payType}
            onChange={(e) => {
              const t = e.target.value as 'customer' | 'supplier';
              setPayType(t);
              setPayPartyId(
                t === 'customer' ? snapshot.customers[0]?.id ?? '' : snapshot.suppliers[0]?.id ?? '',
              );
            }}
          >
            <option value="customer">Customer Receipt (Incoming)</option>
            <option value="supplier">Supplier Payout (Outgoing)</option>
          </SelectField>
          <SelectField
            label={payType === 'customer' ? 'Customer' : 'Supplier'}
            value={payPartyId}
            onChange={(e) => setPayPartyId(e.target.value)}
          >
            {(payType === 'customer' ? snapshot.customers : snapshot.suppliers).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (Due: {formatINR(p.outstanding)})
              </option>
            ))}
          </SelectField>
          <InputField
            label="Amount (₹) *"
            type="number"
            min="1"
            step="0.01"
            required
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
          />
          <SelectField
            label="Payment Mode"
            value={payMode}
            onChange={(e) => setPayMode(e.target.value as Exclude<PaymentMethod, 'credit'>)}
          >
            <option value="upi">UPI</option>
            <option value="cash">Cash</option>
            <option value="bank">Bank Transfer</option>
            <option value="card">Card</option>
          </SelectField>
          <div className="flex justify-end gap-2 pt-2">
            <PrimaryButton type="button" variant="outline" onClick={() => setPayModalOpen(false)}>
              Cancel
            </PrimaryButton>
            <PrimaryButton type="submit" variant="burgundy">
              Save Payment
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
