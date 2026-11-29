import { useMemo } from 'react';
import {
  TrendingUp,
  Wallet,
  Receipt,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  Mic,
  Calculator,
  Package,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  calculateProfitAndLoss,
  computeDashboardMetrics,
  formatINR,
  getDateOffsetISO,
  round2,
} from '../engine/calculations';
import { useActiveSnapshot, useAppStore } from '../store/useAppStore';
import { GlassCard, PastelBadge, PrimaryButton, SectionHeader } from '../components/ui/Primitives';
import { RobotMascot } from '../components/ui/RobotMascot';

export function DashboardModule() {
  const snapshot = useActiveSnapshot();
  const { setActiveSection, robotState, audioLevel, startMic } = useAppStore();
  const em = snapshot.profile.enabledModules;

  const metrics = useMemo(
    () =>
      computeDashboardMetrics({
        sales: snapshot.sales,
        purchases: snapshot.purchases,
        incomes: snapshot.incomes,
        expenses: snapshot.expenses,
        customers: snapshot.customers,
        suppliers: snapshot.suppliers,
        catalog: snapshot.catalog,
      }),
    [snapshot],
  );

  const pnl = useMemo(
    () =>
      calculateProfitAndLoss({
        sales: snapshot.sales,
        incomes: snapshot.incomes,
        expenses: snapshot.expenses,
        catalog: snapshot.catalog,
      }),
    [snapshot],
  );

  const chartData = useMemo(() => {
    const days = [-4, -3, -2, -1, 0].map((offset) => {
      const iso = getDateOffsetISO(offset);
      const label = offset === 0 ? 'Today' : offset === -1 ? 'Yesterday' : iso.slice(5);
      const salesSum = round2(
        snapshot.sales
          .filter((s) => s.date === iso && s.status !== 'cancelled' && s.status !== 'returned')
          .reduce((a, b) => a + b.grandTotal, 0),
      );
      const expSum = round2(
        snapshot.expenses.filter((e) => e.date === iso).reduce((a, b) => a + b.amount, 0),
      );
      return { name: label, Sales: salesSum, Expenses: expSum };
    });
    return days;
  }, [snapshot.sales, snapshot.expenses]);

  const diffYesterday = round2(metrics.todaySales - metrics.yesterdaySales);
  const diffPct =
    metrics.yesterdaySales > 0 ? round2((diffYesterday / metrics.yesterdaySales) * 100) : 0;

  const recentTransactions = useMemo(() => {
    const list: Array<{
      id: string;
      date: string;
      title: string;
      subtitle: string;
      amount: number;
      tone: 'in' | 'out';
    }> = [];
    for (const s of snapshot.sales.slice(0, 4)) {
      list.push({
        id: s.id,
        date: s.date,
        title: `${s.invoiceNumber} · ${s.customerName}`,
        subtitle: `${s.items.length} item(s) · ${s.paymentMethod.toUpperCase()}`,
        amount: s.grandTotal,
        tone: 'in',
      });
    }
    for (const e of snapshot.expenses.slice(0, 3)) {
      list.push({
        id: e.id,
        date: e.date,
        title: `Expense · ${e.category}`,
        subtitle: e.description,
        amount: e.amount,
        tone: 'out',
      });
    }
    return list.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  }, [snapshot.sales, snapshot.expenses]);

  const isServiceBiz =
    snapshot.profile.businessType === 'service' || snapshot.profile.businessType === 'freelancer';

  return (
    <div className="space-y-5">
      <SectionHeader
        title={`Vanakkam, ${snapshot.profile.ownerName}`}
        subtitle={`${snapshot.profile.name} · ${snapshot.profile.businessType.toUpperCase()} · Live Financial Overview`}
        actions={
          <>
            <PrimaryButton size="sm" variant="burgundy" onClick={() => setActiveSection('billing')}>
              <Plus className="w-4 h-4" /> {isServiceBiz ? 'New Service Invoice' : 'New Bill'}
            </PrimaryButton>
            <PrimaryButton size="sm" variant="soft" onClick={() => setActiveSection('finance')}>
              <Wallet className="w-4 h-4" /> Add Expense
            </PrimaryButton>
            <PrimaryButton size="sm" variant="outline" onClick={() => setActiveSection('reports')}>
              <Calculator className="w-4 h-4" /> Calculator
            </PrimaryButton>
          </>
        }
      />

      {/* Bento KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <GlassCard className="bg-gradient-to-br from-[#FFFBF7]/95 to-[#FFE8DC]/85">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-[#6F554E]">
                {isServiceBiz ? "Today's Service Billing" : "Today's Sales"}
              </p>
              <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#961F35] mt-1">
                {formatINR(metrics.todaySales, snapshot.profile.currencySymbol)}
              </p>
            </div>
            <div className="p-2.5 rounded-2xl bg-[#FFD6C2] text-[#961F35]">
              <Receipt className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="font-semibold text-[#2C1814]">{metrics.todayBillCount} Bills Today</span>
            <PastelBadge tone={diffYesterday >= 0 ? 'mint' : 'amber'}>
              {diffYesterday >= 0 ? '+' : ''}
              {diffPct}% vs yesterday
            </PastelBadge>
          </div>
        </GlassCard>

        <GlassCard className="bg-gradient-to-br from-[#FFFBF7]/95 to-[#E4F5E9]/70">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-[#6F554E]">Total Income (Active)</p>
              <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#1D6B42] mt-1">
                {formatINR(metrics.totalIncome, snapshot.profile.currencySymbol)}
              </p>
            </div>
            <div className="p-2.5 rounded-2xl bg-[#E4F5E9] text-[#1D6B42]">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-[#6F554E]">
            <span>Net Profit: {formatINR(pnl.netProfit)}</span>
            <PastelBadge tone="mint">{pnl.netMarginPercent}% margin</PastelBadge>
          </div>
        </GlassCard>

        <GlassCard className="bg-gradient-to-br from-[#FFFBF7]/95 to-[#E5DDFB]/70">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-[#6F554E]">Expenses (Today / Total)</p>
              <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#4F359B] mt-1">
                {formatINR(metrics.todayExpenses, snapshot.profile.currencySymbol)}
              </p>
            </div>
            <div className="p-2.5 rounded-2xl bg-[#E5DDFB] text-[#4F359B]">
              <Wallet className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-[#6F554E]">
            <span>All Recorded: {formatINR(metrics.totalExpenses)}</span>
            <button
              onClick={() => setActiveSection('finance')}
              className="font-semibold text-[#961F35] hover:underline cursor-pointer"
            >
              View
            </button>
          </div>
        </GlassCard>

        <GlassCard className="bg-gradient-to-br from-[#FFFBF7]/95 to-[#DCEEFF]/75">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-[#6F554E]">Pending Receivables</p>
              <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#1E5A96] mt-1">
                {formatINR(metrics.pendingReceivables, snapshot.profile.currencySymbol)}
              </p>
            </div>
            <div className="p-2.5 rounded-2xl bg-[#DCEEFF] text-[#1E5A96]">
              <ArrowDownLeft className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-[#6F554E]">
            <span>
              {em.suppliers ? `Payables: ${formatINR(metrics.pendingPayables)}` : 'Customer dues'}
            </span>
            <button
              onClick={() => setActiveSection('parties')}
              className="font-semibold text-[#961F35] hover:underline cursor-pointer"
            >
              Collect
            </button>
          </div>
        </GlassCard>
      </div>

      {/* Middle Bento: Performance Chart + Friendly Voice Partner Widget */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <GlassCard className="lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#2C1814]">
                Business Performance (Last 5 Days)
              </h2>
              <p className="text-xs text-[#6F554E]">
                Live sales vs operating expenses from your persistent store
              </p>
            </div>
            <PastelBadge tone="peach">Yesterday: {formatINR(metrics.yesterdaySales)}</PastelBadge>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(183,71,50,0.12)" />
                <XAxis dataKey="name" tick={{ fill: '#6F554E', fontSize: 12 }} />
                <YAxis tick={{ fill: '#6F554E', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid rgba(183,71,50,0.2)',
                    backgroundColor: '#FFFBF7',
                  }}
                />
                <Bar dataKey="Sales" fill="#961F35" radius={[8, 8, 0, 0]} />
                <Bar dataKey="Expenses" fill="#F47750" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* Friendly Voice Assistant Spotlight */}
        <GlassCard className="flex flex-col items-center justify-between text-center bg-gradient-to-b from-[#FFFBF7] to-[#FFD6C2]/45">
          <div className="w-full flex items-center justify-between">
            <PastelBadge tone="burgundy">Voice Partner</PastelBadge>
            <button
              onClick={() => setActiveSection('assistant')}
              className="text-xs font-semibold text-[#961F35] hover:underline cursor-pointer"
            >
              Full Console →
            </button>
          </div>

          <div className="my-2">
            <RobotMascot state={robotState} audioLevel={audioLevel} size="md" />
          </div>

          <div className="space-y-2 w-full">
            <p className="text-xs text-[#6F554E]">
              Try saying: <em>"Inniku sales evlo?"</em> or <em>"2 kilo rice add pannu"</em>
            </p>
            <PrimaryButton
              variant="burgundy"
              className="w-full"
              onClick={() => void startMic(false)}
            >
              <Mic className="w-4 h-4" /> Tap & Speak to KuralMozhi
            </PrimaryButton>
          </div>
        </GlassCard>
      </div>

      {/* Bottom Bento: Recent Transactions + Alerts & Business Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <GlassCard>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-lg font-bold text-[#2C1814]">Recent Transactions</h2>
            <button
              onClick={() => setActiveSection('billing')}
              className="text-xs font-semibold text-[#961F35] hover:underline cursor-pointer"
            >
              All Invoices →
            </button>
          </div>
          <div className="space-y-2.5">
            {recentTransactions.length === 0 ? (
              <p className="text-sm text-[#6F554E] py-6 text-center">No transactions recorded yet.</p>
            ) : (
              recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between p-3 rounded-2xl bg-[#FFF8F2]/90 border border-[#B74732]/10"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-xl ${
                        tx.tone === 'in'
                          ? 'bg-[#E4F5E9] text-[#1D6B42]'
                          : 'bg-[#FFD6C2] text-[#961F35]'
                      }`}
                    >
                      {tx.tone === 'in' ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#2C1814] truncate">{tx.title}</p>
                      <p className="text-xs text-[#6F554E] truncate">
                        {tx.date} · {tx.subtitle}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-display font-bold text-sm shrink-0 ${
                      tx.tone === 'in' ? 'text-[#1D6B42]' : 'text-[#961F35]'
                    }`}
                  >
                    {tx.tone === 'in' ? '+' : '-'}
                    {formatINR(tx.amount)}
                  </span>
                </div>
              ))
            )}
          </div>
        </GlassCard>

        <GlassCard>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-lg font-bold text-[#2C1814]">
              Important Alerts & Daily Summary
            </h2>
            <button
              onClick={() => setActiveSection('settings')}
              className="text-xs font-semibold text-[#961F35] hover:underline cursor-pointer"
            >
              Manage Alerts →
            </button>
          </div>

          <div className="space-y-2.5">
            {em.inventory && metrics.outOfStockItems.length > 0 && (
              <div className="flex items-start gap-3 p-3 rounded-2xl bg-[#FDE8EA] text-[#9E1D2F]">
                <Package className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-bold">
                    Out of Stock ({metrics.outOfStockItems.length})
                  </p>
                  <p>{metrics.outOfStockItems.map((i) => i.name).join(', ')}</p>
                </div>
              </div>
            )}

            {em.inventory && metrics.lowStockItems.length > 0 && (
              <div className="flex items-start gap-3 p-3 rounded-2xl bg-[#FFF2D6] text-[#9C6200]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-bold">Low Stock Alert ({metrics.lowStockItems.length})</p>
                  <p>
                    {metrics.lowStockItems
                      .map((i) => `${i.name} (${i.stock} ${i.unit})`)
                      .join(', ')}
                  </p>
                </div>
              </div>
            )}

            {snapshot.reminders
              .filter((r) => r.status === 'active')
              .slice(0, 3)
              .map((r) => (
                <div
                  key={r.id}
                  className="flex items-start justify-between gap-3 p-3 rounded-2xl bg-[#FFF8F2] border border-[#B74732]/12"
                >
                  <div className="text-xs">
                    <p className="font-semibold text-[#2C1814]">{r.title}</p>
                    <p className="text-[#6F554E] mt-0.5">{r.description}</p>
                  </div>
                  <PastelBadge tone="peach">{r.dueDate}</PastelBadge>
                </div>
              ))}

            {em.inventory && (
              <div className="p-3.5 rounded-2xl bg-[#DCEEFF]/60 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#1E5A96]">Estimated Inventory Valuation</span>
                <span className="font-display font-bold text-sm text-[#1E5A96]">
                  {formatINR(metrics.inventoryValuation)}
                </span>
              </div>
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
