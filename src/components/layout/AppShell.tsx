import { useMemo, useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Mic,
  Receipt,
  Package,
  Boxes,
  Users,
  Wallet,
  Percent,
  BarChart3,
  Settings,
  Plus,
  Building2,
  Sparkles,
  Search,
  Database,
} from 'lucide-react';
import { formatINR } from '../../engine/calculations';
import { useActiveSnapshot, useAppStore } from '../../store/useAppStore';
import type { NavSectionId } from '../../types/business';
import { GlobalVoiceBar } from '../voice/GlobalVoiceBar';
import { OnboardingModal } from '../onboarding/OnboardingModal';
import { PastelBadge } from '../ui/Primitives';

interface NavItem {
  id: NavSectionId;
  label: string;
  icon: ReactNode;
  visible: boolean;
}

export function AppShell({ children }: { children: ReactNode }) {
  const snapshot = useActiveSnapshot();
  const {
    businesses,
    activeBusinessId,
    activeSection,
    backendOnline,
    setActiveSection,
    switchBusiness,
    setOnboardingOpen,
    isListening,
    startMic,
    stopMic,
  } = useAppStore();

  const [globalSearch, setGlobalSearch] = useState('');

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: Array<{ label: string; sub: string; target: NavSectionId }> = [];
    for (const item of snapshot.catalog) {
      if (item.name.toLowerCase().includes(q) || item.aliases.some((a) => a.toLowerCase().includes(q))) {
        hits.push({ label: item.name, sub: `${item.kind} · ${formatINR(item.sellingPrice)}/${item.unit}`, target: 'catalog' });
      }
    }
    for (const c of snapshot.customers) {
      if (c.name.toLowerCase().includes(q) || c.phone.includes(q)) {
        hits.push({ label: c.name, sub: `Customer · Due ${formatINR(c.outstanding)}`, target: 'parties' });
      }
    }
    for (const s of snapshot.suppliers) {
      if (s.name.toLowerCase().includes(q)) {
        hits.push({ label: s.name, sub: `Supplier · Payable ${formatINR(s.outstanding)}`, target: 'parties' });
      }
    }
    for (const inv of snapshot.sales) {
      if (inv.invoiceNumber.toLowerCase().includes(q)) {
        hits.push({ label: inv.invoiceNumber, sub: `Invoice · ${inv.customerName} · ${formatINR(inv.grandTotal)}`, target: 'billing' });
      }
    }
    return hits.slice(0, 6);
  }, [globalSearch, snapshot]);

  const em = snapshot.profile.enabledModules;

  const allNavItems: NavItem[] = [
    { id: 'dashboard', label: 'Home', icon: <LayoutDashboard className="w-4 h-4" />, visible: true },
    { id: 'assistant', label: 'AI Assistant', icon: <Mic className="w-4 h-4" />, visible: true },
    { id: 'billing', label: 'Sales & Billing', icon: <Receipt className="w-4 h-4" />, visible: em.sales_billing || em.quotations },
    { id: 'catalog', label: 'Products & Services', icon: <Package className="w-4 h-4" />, visible: em.products_services },
    { id: 'inventory', label: 'Purchases & Inventory', icon: <Boxes className="w-4 h-4" />, visible: em.inventory || em.purchases },
    { id: 'parties', label: 'Customers & Suppliers', icon: <Users className="w-4 h-4" />, visible: em.customers || em.suppliers },
    { id: 'finance', label: 'Accounts & Expenses', icon: <Wallet className="w-4 h-4" />, visible: em.payments || em.expenses || em.income || em.ledger || em.cash_bank || em.profit_loss },
    { id: 'gst', label: 'GST & Tax', icon: <Percent className="w-4 h-4" />, visible: em.gst_tax },
    { id: 'reports', label: 'Reports & Calc', icon: <BarChart3 className="w-4 h-4" />, visible: em.reports || em.calculator },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" />, visible: true },
  ];
  const navItems = allNavItems.filter((n) => n.visible);

  return (
    <div className="min-h-screen km-abstract-bg text-[#2C1814] flex flex-col lg:flex-row">
      {/* Floating Cream Sidebar (Desktop) */}
      <aside className="no-print hidden lg:flex flex-col w-68 shrink-0 p-4 pr-2 sticky top-0 h-screen">
        <div className="km-sidebar-glass rounded-[28px] h-full flex flex-col p-4 overflow-hidden">
          {/* Brand Header */}
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#F47750] to-[#961F35] flex items-center justify-center text-white shadow-md">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display font-extrabold text-lg tracking-tight text-[#961F35] leading-none">
                KURALMOZHI
              </div>
              <div className="text-[11px] font-medium text-[#6F554E] mt-0.5">
                Your Smart Business Partner
              </div>
            </div>
          </div>

          {/* Demo Business Switcher */}
          <div className="mt-3 p-2.5 rounded-2xl bg-[#FFF8F2] border border-[#B74732]/15 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#B74732] flex items-center gap-1">
                <Building2 className="w-3 h-3" /> Active Workspace
              </span>
              {snapshot.profile.isDemo && <PastelBadge tone="amber">DEMO MODE</PastelBadge>}
            </div>
            <select
              value={activeBusinessId}
              onChange={(e) => switchBusiness(e.target.value)}
              className="w-full rounded-xl border border-[#B74732]/20 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#2C1814] outline-none focus:border-[#961F35] cursor-pointer"
            >
              {businesses.map((b) => (
                <option key={b.profile.id} value={b.profile.id}>
                  {b.profile.name} ({b.profile.businessType})
                </option>
              ))}
            </select>
            <button
              onClick={() => setOnboardingOpen(true)}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-[#FFD6C2]/65 hover:bg-[#FFD6C2] text-[#961F35] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New Business Setup
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="mt-4 flex-1 overflow-y-auto km-scrollbar space-y-1 pr-1">
            {navItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveSection(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[15px] text-sm font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#961F35] text-white shadow-[0_8px_18px_-6px_rgba(150,31,53,0.45)]'
                      : 'text-[#6F554E] hover:bg-[#FFD6C2]/45 hover:text-[#2C1814]'
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Vision Footer */}
          <div className="mt-3 pt-3 border-t border-[#B74732]/12 px-2 text-[11px] text-[#9A7E77] flex items-center justify-between">
            <span className="flex items-center gap-1">
              <Database className="w-3 h-3 text-[#1D6B42]" />
              {backendOnline ? 'SQL DB Synced' : 'Local Fallback'}
            </span>
            <span className="font-semibold text-[#B74732]">v2.0</span>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="no-print lg:hidden px-4 pt-3 pb-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#F47750] to-[#961F35] flex items-center justify-center text-white">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <p className="font-display font-bold text-sm text-[#961F35] leading-none">KURALMOZHI</p>
            <p className="text-[10px] text-[#6F554E] truncate max-w-[160px]">
              {snapshot.profile.name}
            </p>
          </div>
          {snapshot.profile.isDemo && <PastelBadge tone="amber">DEMO</PastelBadge>}
        </div>
        <div className="flex items-center gap-1.5">
          <select
            value={activeBusinessId}
            onChange={(e) => switchBusiness(e.target.value)}
            className="rounded-xl border border-[#B74732]/20 bg-white/85 px-2 py-1 text-xs font-semibold max-w-[140px]"
          >
            {businesses.map((b) => (
              <option key={b.profile.id} value={b.profile.id}>
                {b.profile.businessType.toUpperCase()}
              </option>
            ))}
          </select>
          <button
            onClick={() => setOnboardingOpen(true)}
            className="p-1.5 rounded-xl bg-[#FFD6C2] text-[#961F35]"
            aria-label="New business"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto">
        <div className="no-print relative mb-3">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-[#9A7E77] absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setGlobalSearch('');
              }}
              placeholder="Global search across products, customers, suppliers & invoices..."
              className="w-full rounded-full border border-[#B74732]/15 bg-white/80 pl-9 pr-4 py-1.5 text-xs sm:text-sm text-[#2C1814] outline-none focus:border-[#961F35]"
            />
          </div>
          {searchResults.length > 0 && (
            <div className="absolute z-30 mt-1.5 w-full max-w-md km-glass bg-[#FFFBF7]/98 rounded-2xl p-2 shadow-xl border border-[#B74732]/20 space-y-1">
              {searchResults.map((hit, idx) => (
                <button
                  key={`${hit.label}_${idx}`}
                  onClick={() => {
                    setActiveSection(hit.target);
                    setGlobalSearch('');
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#FFD6C2]/55 flex items-center justify-between text-xs cursor-pointer"
                >
                  <span className="font-semibold text-[#2C1814]">{hit.label}</span>
                  <span className="text-[#6F554E]">{hit.sub}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="no-print">
          <GlobalVoiceBar />
        </div>
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-40 km-sidebar-glass border-t border-white/80 px-2 py-1.5 flex items-center justify-around">
        <button
          onClick={() => setActiveSection('dashboard')}
          className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-semibold ${
            activeSection === 'dashboard' ? 'text-[#961F35]' : 'text-[#6F554E]'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          Home
        </button>
        <button
          onClick={() => setActiveSection('billing')}
          className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-semibold ${
            activeSection === 'billing' ? 'text-[#961F35]' : 'text-[#6F554E]'
          }`}
        >
          <Receipt className="w-4 h-4" />
          Billing
        </button>
        <button
          onClick={() => (isListening ? stopMic() : void startMic(false))}
          className={`-mt-6 w-14 h-14 rounded-full flex items-center justify-center text-white shadow-lg transition-all ${
            isListening
              ? 'bg-[#F47750] ring-4 ring-[#F47750]/30'
              : 'bg-[#961F35]'
          }`}
          aria-label="Speak to KuralMozhi"
        >
          <Mic className="w-6 h-6" />
        </button>
        <button
          onClick={() => setActiveSection(em.inventory ? 'inventory' : 'parties')}
          className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-semibold ${
            activeSection === 'inventory' || activeSection === 'parties'
              ? 'text-[#961F35]'
              : 'text-[#6F554E]'
          }`}
        >
          <Boxes className="w-4 h-4" />
          {em.inventory ? 'Stock' : 'Parties'}
        </button>
        <button
          onClick={() => setActiveSection('settings')}
          className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-semibold ${
            activeSection === 'settings' ? 'text-[#961F35]' : 'text-[#6F554E]'
          }`}
        >
          <Settings className="w-4 h-4" />
          More
        </button>
      </nav>

      <OnboardingModal />
    </div>
  );
}
