import { useMemo, useState } from 'react';
import { Plus, Search, Phone, IndianRupee, Bell, Edit3 } from 'lucide-react';
import { formatINR } from '../engine/calculations';
import { useActiveSnapshot, useAppStore } from '../store/useAppStore';
import type { PaymentMethod } from '../types/business';
import {
  GlassCard,
  InputField,
  Modal,
  PastelBadge,
  PrimaryButton,
  SectionHeader,
  SelectField,
} from '../components/ui/Primitives';

export function CustomersSuppliersModule() {
  const snapshot = useActiveSnapshot();
  const {
    addOrUpdateCustomer,
    addOrUpdateSupplier,
    recordPartyPayment,
    pushToast,
    liveForm,
    setSubTab,
    setLiveFilters,
    setSelectedPartyId,
    setOpenForm,
  } = useAppStore();
  const em = snapshot.profile.enabledModules;

  const tab = liveForm.subTabs.parties;
  const setTab = (next: 'customers' | 'suppliers') => setSubTab('parties', next);
  const search = liveForm.filters.partiesSearch;
  const setSearch = (q: string) => setLiveFilters({ partiesSearch: q });
  const selectedPartyId = liveForm.selectedPartyId;

  // Add/Edit Party Modal
  const [localPartyModal, setLocalPartyModal] = useState(false);
  const partyModal =
    localPartyModal ||
    liveForm.activeForm === 'new_customer' ||
    liveForm.activeForm === 'new_supplier';
  const setPartyModal = (open: boolean) => {
    setLocalPartyModal(open);
    if (!open) setOpenForm(null);
  };
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [pName, setPName] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pAddress, setPAddress] = useState('');
  const [pGstin, setPGstin] = useState('');
  const [pOpening, setPOpening] = useState('0');

  // Payment Modal
  const [payModal, setPayModal] = useState<{
    partyType: 'customer' | 'supplier';
    partyId: string;
    partyName: string;
    maxDue: number;
  } | null>(null);
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<Exclude<PaymentMethod, 'credit'>>('upi');

  const filteredCustomers = useMemo(() => {
    const q = search.toLowerCase();
    return snapshot.customers.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.includes(q),
    );
  }, [snapshot.customers, search]);

  const filteredSuppliers = useMemo(() => {
    const q = search.toLowerCase();
    return snapshot.suppliers.filter(
      (s) => s.name.toLowerCase().includes(q) || s.phone.includes(q),
    );
  }, [snapshot.suppliers, search]);

  const openPartyModal = (existing?: {
    id: string;
    name: string;
    phone: string;
    address?: string;
    gstin?: string;
    outstanding: number;
  }) => {
    setEditingId(existing?.id);
    setPName(existing?.name ?? '');
    setPPhone(existing?.phone ?? '');
    setPAddress(existing?.address ?? '');
    setPGstin(existing?.gstin ?? '');
    setPOpening(String(existing?.outstanding ?? 0));
    setPartyModal(true);
  };

  const handleSaveParty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    const bal = Number(pOpening) || 0;
    if (tab === 'customers') {
      await addOrUpdateCustomer({
        id: editingId,
        name: pName.trim(),
        phone: pPhone.trim(),
        address: pAddress.trim(),
        gstin: pGstin.trim() || undefined,
        openingBalance: bal,
        outstanding: bal,
      });
    } else {
      await addOrUpdateSupplier({
        id: editingId,
        name: pName.trim(),
        phone: pPhone.trim(),
        address: pAddress.trim(),
        gstin: pGstin.trim() || undefined,
        openingBalance: bal,
        outstanding: bal,
      });
    }
    setPartyModal(false);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    await recordPartyPayment({
      partyType: payModal.partyType,
      partyId: payModal.partyId,
      amount: Number(payAmt) || 0,
      method: payMethod,
    });
    setPayModal(null);
  };

  const selectedCustomer =
    tab === 'customers'
      ? snapshot.customers.find((c) => c.id === selectedPartyId) ?? filteredCustomers[0]
      : undefined;
  const selectedSupplier =
    tab === 'suppliers'
      ? snapshot.suppliers.find((s) => s.id === selectedPartyId) ?? filteredSuppliers[0]
      : undefined;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Customers & Suppliers"
        subtitle="Manage customer Khata/receivables, supplier payables, payment collections & ledgers"
        actions={
          <PrimaryButton size="sm" variant="burgundy" onClick={() => openPartyModal()}>
            <Plus className="w-4 h-4" /> Add {tab === 'customers' ? 'Customer' : 'Supplier'}
          </PrimaryButton>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            onClick={() => {
              setTab('customers');
              setSelectedPartyId(null);
            }}
            className={`px-4 py-2 rounded-2xl text-xs font-semibold cursor-pointer ${
              tab === 'customers' ? 'bg-[#961F35] text-white' : 'bg-white/80 text-[#6F554E]'
            }`}
          >
            Customers ({snapshot.customers.length})
          </button>
          {em.suppliers && (
            <button
              onClick={() => {
                setTab('suppliers');
                setSelectedPartyId(null);
              }}
              className={`px-4 py-2 rounded-2xl text-xs font-semibold cursor-pointer ${
                tab === 'suppliers' ? 'bg-[#961F35] text-white' : 'bg-white/80 text-[#6F554E]'
              }`}
            >
              Suppliers ({snapshot.suppliers.length})
            </button>
          )}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#9A7E77] absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or phone..."
            className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/90 pl-9 pr-3 py-2 text-sm outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left List */}
        <GlassCard className="lg:col-span-5 space-y-2.5 max-h-[560px] overflow-y-auto km-scrollbar">
          {tab === 'customers'
            ? filteredCustomers.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setSelectedPartyId(c.id)}
                  className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                    selectedCustomer?.id === c.id
                      ? 'bg-[#FFD6C2]/55 border-[#961F35]/40'
                      : 'bg-[#FFF8F2]/80 border-[#B74732]/10 hover:bg-[#FFF8F2]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-[#2C1814]">{c.name}</span>
                    <PastelBadge tone={c.outstanding > 0 ? 'amber' : 'mint'}>
                      {c.outstanding > 0 ? `Due ${formatINR(c.outstanding)}` : 'Settled'}
                    </PastelBadge>
                  </div>
                  <p className="text-xs text-[#6F554E] mt-1 flex items-center gap-1">
                    <Phone className="w-3 h-3" /> {c.phone}
                  </p>
                </div>
              ))
            : filteredSuppliers.map((s) => (
                <div
                  key={s.id}
                  onClick={() => setSelectedPartyId(s.id)}
                  className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                    selectedSupplier?.id === s.id
                      ? 'bg-[#FFD6C2]/55 border-[#961F35]/40'
                      : 'bg-[#FFF8F2]/80 border-[#B74732]/10 hover:bg-[#FFF8F2]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-[#2C1814]">{s.name}</span>
                    <PastelBadge tone={s.outstanding > 0 ? 'danger' : 'mint'}>
                      {s.outstanding > 0 ? `Payable ${formatINR(s.outstanding)}` : 'Settled'}
                    </PastelBadge>
                  </div>
                  <p className="text-xs text-[#6F554E] mt-1 flex items-center gap-1">
                    <Phone className="w-3 h-3" /> {s.phone}
                  </p>
                </div>
              ))}
        </GlassCard>

        {/* Right Detail + Ledger */}
        <GlassCard className="lg:col-span-7 space-y-4">
          {tab === 'customers' && selectedCustomer ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#B74732]/15">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#2C1814]">
                    {selectedCustomer.name}
                  </h3>
                  <p className="text-xs text-[#6F554E]">
                    {selectedCustomer.phone} · {selectedCustomer.address || 'No address'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <PrimaryButton
                    size="sm"
                    variant="outline"
                    onClick={() => openPartyModal(selectedCustomer)}
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </PrimaryButton>
                  <PrimaryButton
                    size="sm"
                    variant="soft"
                    onClick={() =>
                      pushToast({
                        title: 'Reminder Preview Sent',
                        description: `Simulated payment reminder prepared for ${selectedCustomer.name} (${formatINR(selectedCustomer.outstanding)}).`,
                        tone: 'info',
                      })
                    }
                  >
                    <Bell className="w-3.5 h-3.5" /> Remind
                  </PrimaryButton>
                  <PrimaryButton
                    size="sm"
                    variant="burgundy"
                    onClick={() => {
                      setPayModal({
                        partyType: 'customer',
                        partyId: selectedCustomer.id,
                        partyName: selectedCustomer.name,
                        maxDue: selectedCustomer.outstanding,
                      });
                      setPayAmt(String(selectedCustomer.outstanding || 500));
                    }}
                  >
                    <IndianRupee className="w-3.5 h-3.5" /> Collect Payment
                  </PrimaryButton>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#FFF2D6]/60">
                  <span className="text-xs text-[#6F554E]">Outstanding Receivable</span>
                  <p className="font-display text-2xl font-extrabold text-[#961F35]">
                    {formatINR(selectedCustomer.outstanding)}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#E4F5E9]/70">
                  <span className="text-xs text-[#6F554E]">Total Invoices</span>
                  <p className="font-display text-2xl font-extrabold text-[#1D6B42]">
                    {snapshot.sales.filter((s) => s.customerId === selectedCustomer.id).length}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#6F554E] mb-2">
                  Customer Ledger & Invoice History
                </h4>
                <div className="space-y-2 max-h-72 overflow-y-auto km-scrollbar">
                  {snapshot.sales
                    .filter((s) => s.customerId === selectedCustomer.id)
                    .map((inv) => (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-[#FFF8F2] text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[#961F35]">{inv.invoiceNumber}</span>
                          <span className="text-[#6F554E] ml-2">{inv.date}</span>
                        </div>
                        <div className="text-right">
                          <span className="font-bold">{formatINR(inv.grandTotal)}</span>
                          <span className="block text-[11px] text-[#6F554E]">
                            Due: {formatINR(inv.balanceDue)}
                          </span>
                        </div>
                      </div>
                    ))}
                  {snapshot.payments
                    .filter((p) => p.partyId === selectedCustomer.id)
                    .map((pay) => (
                      <div
                        key={pay.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-[#E4F5E9]/60 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[#1D6B42]">
                            Payment Received ({pay.method.toUpperCase()})
                          </span>
                          <span className="text-[#6F554E] ml-2">{pay.date}</span>
                        </div>
                        <span className="font-bold text-[#1D6B42]">-{formatINR(pay.amount)}</span>
                      </div>
                    ))}
                </div>
              </div>
            </>
          ) : tab === 'suppliers' && selectedSupplier ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#B74732]/15">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#2C1814]">
                    {selectedSupplier.name}
                  </h3>
                  <p className="text-xs text-[#6F554E]">
                    {selectedSupplier.phone} · GSTIN: {selectedSupplier.gstin || 'N/A'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <PrimaryButton
                    size="sm"
                    variant="outline"
                    onClick={() => openPartyModal(selectedSupplier)}
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </PrimaryButton>
                  <PrimaryButton
                    size="sm"
                    variant="burgundy"
                    onClick={() => {
                      setPayModal({
                        partyType: 'supplier',
                        partyId: selectedSupplier.id,
                        partyName: selectedSupplier.name,
                        maxDue: selectedSupplier.outstanding,
                      });
                      setPayAmt(String(selectedSupplier.outstanding || 500));
                    }}
                  >
                    <IndianRupee className="w-3.5 h-3.5" /> Record Supplier Payment
                  </PrimaryButton>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#FDE8EA]/70">
                <span className="text-xs text-[#6F554E]">Pending Payable</span>
                <p className="font-display text-2xl font-extrabold text-[#9E1D2F]">
                  {formatINR(selectedSupplier.outstanding)}
                </p>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#6F554E] mb-2">
                  Supplier Purchase & Payment Ledger
                </h4>
                <div className="space-y-2 max-h-72 overflow-y-auto km-scrollbar">
                  {snapshot.purchases
                    .filter((p) => p.supplierId === selectedSupplier.id)
                    .map((pur) => (
                      <div
                        key={pur.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-[#FFF8F2] text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[#961F35]">
                            {pur.purchaseNumber}
                          </span>
                          <span className="text-[#6F554E] ml-2">{pur.date}</span>
                        </div>
                        <div className="text-right">
                          <span className="font-bold">{formatINR(pur.grandTotal)}</span>
                          <span className="block text-[11px] text-[#6F554E]">
                            Due: {formatINR(pur.balanceDue)}
                          </span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-[#6F554E] py-12 text-center">
              Select a {tab === 'customers' ? 'customer' : 'supplier'} to view details and ledger.
            </p>
          )}
        </GlassCard>
      </div>

      {/* Add/Edit Party Modal */}
      <Modal
        open={partyModal}
        onClose={() => setPartyModal(false)}
        title={`${editingId ? 'Edit' : 'Add'} ${tab === 'customers' ? 'Customer' : 'Supplier'}`}
      >
        <form onSubmit={(e) => void handleSaveParty(e)} className="space-y-3.5">
          <InputField label="Name *" required value={pName} onChange={(e) => setPName(e.target.value)} />
          <InputField label="Phone" value={pPhone} onChange={(e) => setPPhone(e.target.value)} />
          <InputField label="Address" value={pAddress} onChange={(e) => setPAddress(e.target.value)} />
          <InputField label="GSTIN (Optional)" value={pGstin} onChange={(e) => setPGstin(e.target.value)} />
          {!editingId && (
            <InputField
              label="Opening Balance (₹)"
              type="number"
              value={pOpening}
              onChange={(e) => setPOpening(e.target.value)}
            />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <PrimaryButton type="button" variant="outline" onClick={() => setPartyModal(false)}>
              Cancel
            </PrimaryButton>
            <PrimaryButton type="submit" variant="burgundy">
              Save
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Collect / Record Payment Modal */}
      <Modal
        open={Boolean(payModal)}
        onClose={() => setPayModal(null)}
        title={`Record Payment — ${payModal?.partyName ?? ''}`}
      >
        <form onSubmit={(e) => void handleRecordPayment(e)} className="space-y-3.5">
          <p className="text-xs text-[#6F554E] bg-[#FFF8F2] p-3 rounded-xl">
            Note: Recording a payment updates your books and cash/bank ledger. It does not initiate a
            real bank transfer.
          </p>
          <InputField
            label="Amount (₹)"
            type="number"
            min="1"
            step="0.01"
            required
            value={payAmt}
            onChange={(e) => setPayAmt(e.target.value)}
          />
          <SelectField
            label="Payment Mode"
            value={payMethod}
            onChange={(e) => setPayMethod(e.target.value as Exclude<PaymentMethod, 'credit'>)}
          >
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="card">Card</option>
            <option value="bank">Bank Transfer</option>
          </SelectField>
          <div className="flex justify-end gap-2 pt-2">
            <PrimaryButton type="button" variant="outline" onClick={() => setPayModal(null)}>
              Cancel
            </PrimaryButton>
            <PrimaryButton type="submit" variant="burgundy">
              Confirm Payment
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
