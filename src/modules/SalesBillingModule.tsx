import { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Printer,
  Share2,
  FileText,
  ArrowRightCircle,
  RotateCcw,
  Ban,
  Eye,
} from 'lucide-react';
import {
  computeInvoiceTotals,
  computeLineItem,
  formatINR,
  getDateOffsetISO,
} from '../engine/calculations';
import { useActiveSnapshot, useAppStore } from '../store/useAppStore';
import type { PaymentMethod, Quotation, SalesInvoice } from '../types/business';
import {
  GlassCard,
  Modal,
  PastelBadge,
  PrimaryButton,
  SectionHeader,
  SelectField,
} from '../components/ui/Primitives';
import { voiceHighlightClass } from '../voice/uiActionEngine';

interface DraftLine {
  itemId: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
}

export function SalesBillingModule() {
  const snapshot = useActiveSnapshot();
  const {
    confirmSale,
    cancelOrReturnSale,
    createQuotation,
    convertQuotationToSale,
    pendingBillingTransferAmount,
    clearBillingTransfer,
    printInvoiceId,
    setPrintInvoiceId,
    pushToast,
    liveForm,
    setSubTab,
    updateInvoiceDraft,
    resetInvoiceDraft,
    setLiveFilters,
  } = useAppStore();

  const tab = liveForm.subTabs.billing;
  const setTab = (nextTab: 'new_bill' | 'history' | 'quotations') =>
    setSubTab('billing', nextTab);

  const billMode = liveForm.invoiceDraft.billMode;
  const setBillMode = (mode: 'invoice' | 'quotation') =>
    updateInvoiceDraft({ billMode: mode });

  const lines = liveForm.invoiceDraft.items;
  const setLines = (updater: DraftLine[] | ((prev: DraftLine[]) => DraftLine[])) => {
    const current = useAppStore.getState().liveForm.invoiceDraft.items;
    const next = typeof updater === 'function' ? updater(current) : updater;
    updateInvoiceDraft({ items: next });
  };

  const [selectedItemId, setSelectedItemId] = useState<string>(snapshot.catalog[0]?.id ?? '');
  const customerId = liveForm.invoiceDraft.customerId;
  const setCustomerId = (id: string) => {
    const found = snapshot.customers.find((c) => c.id === id);
    updateInvoiceDraft({
      customerId: id,
      customerName: found?.name ?? 'Walk-in Customer',
    });
  };

  const [placeOfSupply, setPlaceOfSupply] = useState<string>(snapshot.profile.state);
  const extraDiscount = liveForm.invoiceDraft.extraDiscount;
  const setExtraDiscount = (val: number) => updateInvoiceDraft({ extraDiscount: val });

  const paymentMethod = liveForm.invoiceDraft.paymentMethod;
  const setPaymentMethod = (method: PaymentMethod) =>
    updateInvoiceDraft({ paymentMethod: method });

  const partialPaid = liveForm.invoiceDraft.partialPaid;
  const setPartialPaid = (val: string) => updateInvoiceDraft({ partialPaid: val });

  const [validUntil, setValidUntil] = useState<string>(getDateOffsetISO(7));
  const notes = liveForm.invoiceDraft.notes;
  const setNotes = (val: string) => updateInvoiceDraft({ notes: val });

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<SalesInvoice | null>(null);
  const [previewQuotation, setPreviewQuotation] = useState<Quotation | null>(null);
  const searchHistory = liveForm.filters.salesSearch;
  const setSearchHistory = (val: string) => setLiveFilters({ salesSearch: val });

  const effectiveSelectedItemId = snapshot.catalog.some((c) => c.id === selectedItemId)
    ? selectedItemId
    : (snapshot.catalog[0]?.id ?? '');

  const activePreviewInvoice =
    previewInvoice ??
    (printInvoiceId ? (snapshot.sales.find((s) => s.id === printInvoiceId) ?? null) : null);

  const catalogMap = useMemo(
    () => new Map(snapshot.catalog.map((c) => [c.id, c])),
    [snapshot.catalog],
  );

  const isInterstate =
    placeOfSupply.trim().toLowerCase() !== snapshot.profile.state.trim().toLowerCase();

  const computedLines = useMemo(() => {
    return lines
      .map((l, idx) => {
        const item = catalogMap.get(l.itemId);
        if (!item) return null;
        return computeLineItem({
          id: `preview_${idx}`,
          item,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discountPercent: l.discountPercent,
          gstEnabled: snapshot.profile.gstRegistered,
          isInterstate,
        });
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [lines, catalogMap, snapshot.profile.gstRegistered, isInterstate]);

  const totals = useMemo(
    () => computeInvoiceTotals(computedLines, extraDiscount),
    [computedLines, extraDiscount],
  );

  const addSelectedItem = () => {
    const item = catalogMap.get(effectiveSelectedItemId);
    if (!item) return;
    setErrorMsg(null);
    setLines((prev) => {
      const idx = prev.findIndex((p) => p.itemId === item.id);
      if (idx >= 0) {
        return prev.map((p, i) => (i === idx ? { ...p, quantity: p.quantity + 1 } : p));
      }
      return [
        ...prev,
        { itemId: item.id, quantity: 1, unitPrice: item.sellingPrice, discountPercent: 0 },
      ];
    });
  };

  const handleConfirm = async () => {
    setErrorMsg(null);
    try {
      if (billMode === 'quotation') {
        const cust = snapshot.customers.find((c) => c.id === customerId);
        await createQuotation({
          customerId: cust?.id,
          customerName: cust?.name,
          validUntil,
          items: lines,
          extraDiscountPercent: extraDiscount,
          notes,
        });
        setLines([]);
        setNotes('');
        setTab('quotations');
        resetInvoiceDraft();
        return;
      }

      const paidAmount =
        paymentMethod === 'credit'
          ? 0
          : partialPaid.trim() !== ''
            ? Number(partialPaid)
            : totals.grandTotal;

      const cust = snapshot.customers.find((c) => c.id === customerId);
      const invId = await confirmSale({
        items: lines,
        customerId: cust?.id,
        customerName: cust?.name,
        placeOfSupply,
        extraDiscountPercent: extraDiscount,
        paymentMethod,
        paidAmount,
        notes,
      });
      resetInvoiceDraft();
      const created = useAppStore
        .getState()
        .businesses.find((b) => b.profile.id === snapshot.profile.id)
        ?.sales.find((s) => s.id === invId);
      if (created) setPreviewInvoice(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save bill.');
    }
  };

  const filteredSales = useMemo(() => {
    const q = searchHistory.toLowerCase();
    return snapshot.sales.filter(
      (s) =>
        s.invoiceNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.date.includes(q),
    );
  }, [snapshot.sales, searchHistory]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Sales, Billing & Quotations"
        subtitle="Create GST/Non-GST product & service invoices, partial payments & convertible quotations"
        actions={
          <div className="flex gap-1.5 bg-white/75 p-1 rounded-2xl border border-[#B74732]/15">
            {[
              { id: 'new_bill', label: 'Create Bill / Quote' },
              { id: 'history', label: `Sales History (${snapshot.sales.length})` },
              { id: 'quotations', label: `Quotations (${snapshot.quotations.length})` },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                  tab === t.id ? 'bg-[#961F35] text-white' : 'text-[#6F554E] hover:text-[#2C1814]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
      />

      {pendingBillingTransferAmount !== null && (
        <GlassCard className="bg-[#E4F5E9]/85 flex flex-wrap items-center justify-between gap-2 py-3">
          <span className="text-sm font-semibold text-[#1D6B42]">
            Calculator Result Transferred: {formatINR(pendingBillingTransferAmount)} — Ready to
            apply as a line item price or partial payment.
          </span>
          <div className="flex gap-2">
            <PrimaryButton
              size="sm"
              variant="soft"
              onClick={() => {
                setPartialPaid(String(pendingBillingTransferAmount));
                clearBillingTransfer();
              }}
            >
              Use as Paid Amount
            </PrimaryButton>
            <PrimaryButton size="sm" variant="outline" onClick={clearBillingTransfer}>
              Dismiss
            </PrimaryButton>
          </div>
        </GlassCard>
      )}

      {tab === 'new_bill' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Line Items Builder */}
          <GlassCard className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setBillMode('invoice')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    billMode === 'invoice'
                      ? 'bg-[#961F35] text-white'
                      : 'bg-[#FFF8F2] text-[#6F554E]'
                  }`}
                >
                  Sales Invoice
                </button>
                {snapshot.profile.enabledModules.quotations && (
                  <button
                    onClick={() => setBillMode('quotation')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      billMode === 'quotation'
                        ? 'bg-[#B74732] text-white'
                        : 'bg-[#FFF8F2] text-[#6F554E]'
                    }`}
                  >
                    Quotation / Estimate
                  </button>
                )}
              </div>
              <PastelBadge tone="peach">
                {snapshot.profile.gstRegistered ? 'GST Enabled' : 'Non-GST Bill of Supply'}
              </PastelBadge>
            </div>

            {/* Quick Add Bar */}
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={effectiveSelectedItemId}
                onChange={(e) => setSelectedItemId(e.target.value)}
                className="flex-1 rounded-[13px] border border-[#B74732]/20 bg-white/90 px-3.5 py-2 text-sm outline-none focus:border-[#961F35]"
              >
                {snapshot.catalog
                  .filter((c) => c.active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.kind === 'service' ? 'Service' : `Stock: ${c.stock} ${c.unit}`}) —{' '}
                      {formatINR(c.sellingPrice)}/{c.unit}
                    </option>
                  ))}
              </select>
              <PrimaryButton variant="terracotta" onClick={addSelectedItem}>
                <Plus className="w-4 h-4" /> Add Item
              </PrimaryButton>
            </div>

            {/* Line Items Table */}
            <div className={`overflow-x-auto rounded-2xl ${voiceHighlightClass(liveForm.focusedField === 'items')}`}>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#6F554E] border-b border-[#B74732]/15">
                    <th className="py-2 pr-2">Item / Service</th>
                    <th className="py-2 px-2 w-24">Qty</th>
                    <th className="py-2 px-2 w-28">Rate (₹)</th>
                    <th className="py-2 px-2 w-20">Disc %</th>
                    <th className="py-2 px-2 text-right">Tax</th>
                    <th className="py-2 px-2 text-right">Total</th>
                    <th className="py-2 pl-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#B74732]/10">
                  {lines.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-[#6F554E]">
                        Add products or services above, or speak to KuralMozhi (e.g. "2 kilo rice add
                        pannu").
                      </td>
                    </tr>
                  ) : (
                    lines.map((row, idx) => {
                      const calc = computedLines[idx];
                      const cat = catalogMap.get(row.itemId);
                      return (
                        <tr key={`${row.itemId}_${idx}`}>
                          <td className="py-2.5 pr-2">
                            <p className="font-semibold text-[#2C1814]">{cat?.name}</p>
                            <p className="text-[11px] text-[#6F554E]">
                              {cat?.unit} · HSN/SAC: {cat?.hsnOrSac} · GST {cat?.gstRate}%
                            </p>
                          </td>
                          <td className="py-2.5 px-2">
                            <input
                              type="number"
                              min="0.1"
                              step="0.5"
                              value={row.quantity}
                              onChange={(e) => {
                                const v = Number(e.target.value) || 0;
                                setLines((prev) =>
                                  prev.map((p, i) => (i === idx ? { ...p, quantity: v } : p)),
                                );
                              }}
                              className="w-20 rounded-lg border border-[#B74732]/20 bg-white px-2 py-1 text-sm"
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <input
                              type="number"
                              min="0"
                              value={row.unitPrice}
                              onChange={(e) => {
                                const v = Number(e.target.value) || 0;
                                setLines((prev) =>
                                  prev.map((p, i) => (i === idx ? { ...p, unitPrice: v } : p)),
                                );
                              }}
                              className="w-24 rounded-lg border border-[#B74732]/20 bg-white px-2 py-1 text-sm"
                            />
                          </td>
                          <td className="py-2.5 px-2">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={row.discountPercent}
                              onChange={(e) => {
                                const v = Number(e.target.value) || 0;
                                setLines((prev) =>
                                  prev.map((p, i) =>
                                    i === idx ? { ...p, discountPercent: v } : p,
                                  ),
                                );
                              }}
                              className="w-16 rounded-lg border border-[#B74732]/20 bg-white px-2 py-1 text-sm"
                            />
                          </td>
                          <td className="py-2.5 px-2 text-right text-xs text-[#6F554E]">
                            {formatINR(
                              (calc?.cgstAmount ?? 0) +
                                (calc?.sgstAmount ?? 0) +
                                (calc?.igstAmount ?? 0),
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right font-semibold">
                            {formatINR(calc?.totalAmount ?? 0)}
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <button
                              onClick={() =>
                                setLines((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-[#9E1D2F] hover:bg-[#FDE8EA] p-1.5 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </GlassCard>

          {/* Right: Customer, Payment & Totals */}
          <GlassCard className="lg:col-span-4 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#2C1814]">
              {billMode === 'invoice' ? 'Checkout & Payment' : 'Quotation Details'}
            </h3>

            <div className={`rounded-2xl ${voiceHighlightClass(liveForm.focusedField === 'customerId')}`}>
              <SelectField
                label="Customer"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              >
                <option value="">Walk-in Customer</option>
                {snapshot.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Due: {formatINR(c.outstanding)})
                  </option>
                ))}
              </SelectField>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#6F554E]">Place of Supply</span>
                <input
                  type="text"
                  value={placeOfSupply}
                  onChange={(e) => setPlaceOfSupply(e.target.value)}
                  className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#6F554E]">Extra Discount %</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={extraDiscount}
                  onChange={(e) => setExtraDiscount(Number(e.target.value) || 0)}
                  className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3 py-2 text-sm"
                />
              </label>
            </div>

            {billMode === 'invoice' ? (
              <div className="grid grid-cols-2 gap-2.5">
                <div className={`rounded-2xl ${voiceHighlightClass(liveForm.focusedField === 'paymentMethod')}`}>
                  <SelectField
                    label="Payment Method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="credit">Credit (Khata)</option>
                  </SelectField>
                </div>

                {paymentMethod !== 'credit' && (
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[#6F554E]">
                      Paid Amount (Optional partial)
                    </span>
                    <input
                      type="number"
                      min="0"
                      placeholder={String(totals.grandTotal)}
                      value={partialPaid}
                      onChange={(e) => setPartialPaid(e.target.value)}
                      className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3 py-2 text-sm"
                    />
                  </label>
                )}
              </div>
            ) : (
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#6F554E]">Valid Until</span>
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3 py-2 text-sm"
                />
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#6F554E]">Notes</span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional invoice notes..."
                className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/85 px-3 py-2 text-sm"
              />
            </label>

            <div className="p-4 rounded-2xl bg-[#FFF8F2] border border-[#B74732]/15 space-y-1.5 text-sm">
              <div className="flex justify-between text-[#6F554E]">
                <span>Taxable Subtotal</span>
                <span>{formatINR(totals.subtotal)}</span>
              </div>
              {totals.discountTotal > 0 && (
                <div className="flex justify-between text-[#1D6B42]">
                  <span>Discount</span>
                  <span>-{formatINR(totals.discountTotal)}</span>
                </div>
              )}
              {isInterstate ? (
                <div className="flex justify-between text-[#6F554E]">
                  <span>IGST</span>
                  <span>{formatINR(totals.igstTotal)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between text-[#6F554E]">
                    <span>CGST + SGST</span>
                    <span>{formatINR(totals.taxTotal)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between font-display text-xl font-extrabold text-[#961F35] pt-2 border-t border-[#B74732]/15">
                <span>Grand Total</span>
                <span>{formatINR(totals.grandTotal)}</span>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-[#FDE8EA] text-[#9E1D2F] text-xs font-medium">
                {errorMsg}
              </div>
            )}

            <PrimaryButton
              variant="burgundy"
              className="w-full"
              disabled={lines.length === 0}
              onClick={() => void handleConfirm()}
            >
              {billMode === 'invoice' ? 'Confirm & Save Invoice' : 'Save Quotation'}
            </PrimaryButton>
          </GlassCard>
        </div>
      )}

      {tab === 'history' && (
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={searchHistory}
              onChange={(e) => setSearchHistory(e.target.value)}
              placeholder="Search invoice number, customer, or date..."
              className="w-full sm:w-80 rounded-[13px] border border-[#B74732]/20 bg-white/90 px-3.5 py-2 text-sm outline-none focus:border-[#961F35]"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#6F554E] border-b border-[#B74732]/15">
                  <th className="py-2">Invoice #</th>
                  <th className="py-2">Date</th>
                  <th className="py-2">Customer</th>
                  <th className="py-2">Payment</th>
                  <th className="py-2 text-right">Total</th>
                  <th className="py-2 text-right">Balance</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B74732]/10">
                {filteredSales.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#FFF8F2]/70">
                    <td className="py-2.5 font-semibold text-[#961F35]">{inv.invoiceNumber}</td>
                    <td className="py-2.5 text-xs text-[#6F554E]">{inv.date}</td>
                    <td className="py-2.5">{inv.customerName}</td>
                    <td className="py-2.5 uppercase text-xs">{inv.paymentMethod}</td>
                    <td className="py-2.5 text-right font-semibold">{formatINR(inv.grandTotal)}</td>
                    <td className="py-2.5 text-right text-xs">{formatINR(inv.balanceDue)}</td>
                    <td className="py-2.5">
                      <PastelBadge
                        tone={
                          inv.status === 'paid'
                            ? 'mint'
                            : inv.status === 'partial'
                              ? 'amber'
                              : inv.status === 'cancelled' || inv.status === 'returned'
                                ? 'danger'
                                : 'peach'
                        }
                      >
                        {inv.status}
                      </PastelBadge>
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setPreviewInvoice(inv)}
                          className="p-1.5 rounded-lg hover:bg-[#FFD6C2]/50 text-[#6F554E] cursor-pointer"
                          title="Preview / Print / PDF"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {inv.status !== 'cancelled' && inv.status !== 'returned' && (
                          <>
                            <button
                              onClick={() => void cancelOrReturnSale(inv.id, 'returned')}
                              className="p-1.5 rounded-lg hover:bg-[#FFF2D6] text-[#9C6200] cursor-pointer"
                              title="Sales Return"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => void cancelOrReturnSale(inv.id, 'cancelled')}
                              className="p-1.5 rounded-lg hover:bg-[#FDE8EA] text-[#9E1D2F] cursor-pointer"
                              title="Cancel Invoice"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {tab === 'quotations' && (
        <GlassCard className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#6F554E] border-b border-[#B74732]/15">
                  <th className="py-2">Quote #</th>
                  <th className="py-2">Date</th>
                  <th className="py-2">Valid Until</th>
                  <th className="py-2">Customer</th>
                  <th className="py-2 text-right">Total</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B74732]/10">
                {snapshot.quotations.map((q) => (
                  <tr key={q.id}>
                    <td className="py-2.5 font-semibold text-[#B74732]">{q.quotationNumber}</td>
                    <td className="py-2.5 text-xs">{q.date}</td>
                    <td className="py-2.5 text-xs">{q.validUntil}</td>
                    <td className="py-2.5">{q.customerName}</td>
                    <td className="py-2.5 text-right font-semibold">{formatINR(q.grandTotal)}</td>
                    <td className="py-2.5">
                      <PastelBadge tone={q.status === 'converted' ? 'mint' : 'lavender'}>
                        {q.status}
                      </PastelBadge>
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <PrimaryButton
                          size="sm"
                          variant="outline"
                          onClick={() => setPreviewQuotation(q)}
                        >
                          <FileText className="w-3.5 h-3.5" /> View
                        </PrimaryButton>
                        {q.status !== 'converted' && (
                          <PrimaryButton
                            size="sm"
                            variant="burgundy"
                            onClick={() => void convertQuotationToSale(q.id, 'cash')}
                          >
                            <ArrowRightCircle className="w-3.5 h-3.5" /> Convert to Invoice
                          </PrimaryButton>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {/* Printable Invoice Preview Modal */}
      <Modal
        open={Boolean(activePreviewInvoice)}
        onClose={() => {
          setPreviewInvoice(null);
          if (printInvoiceId) setPrintInvoiceId(null);
        }}
        title={`Invoice Preview — ${activePreviewInvoice?.invoiceNumber ?? ''}`}
        maxWidth="max-w-2xl"
      >
        {activePreviewInvoice && (
          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-white border border-[#B74732]/20 space-y-4">
              <div className="flex justify-between items-start border-b pb-3">
                <div>
                  <h4 className="font-display text-lg font-bold text-[#961F35]">
                    {snapshot.profile.name}
                  </h4>
                  <p className="text-xs text-[#6F554E]">{snapshot.profile.address}</p>
                  {snapshot.profile.gstin && (
                    <p className="text-xs font-semibold">GSTIN: {snapshot.profile.gstin}</p>
                  )}
                </div>
                <div className="text-right text-xs">
                  <p className="font-bold text-sm">{activePreviewInvoice.invoiceNumber}</p>
                  <p>Date: {activePreviewInvoice.date}</p>
                  <p>Customer: {activePreviewInvoice.customerName}</p>
                </div>
              </div>

              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-[#6F554E]">
                    <th className="py-1.5 text-left">Item</th>
                    <th className="py-1.5 text-right">Qty</th>
                    <th className="py-1.5 text-right">Rate</th>
                    <th className="py-1.5 text-right">GST</th>
                    <th className="py-1.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {activePreviewInvoice.items.map((li) => (
                    <tr key={li.id}>
                      <td className="py-1.5">{li.name}</td>
                      <td className="py-1.5 text-right">
                        {li.quantity} {li.unit}
                      </td>
                      <td className="py-1.5 text-right">{formatINR(li.unitPrice)}</td>
                      <td className="py-1.5 text-right">
                        {formatINR(li.cgstAmount + li.sgstAmount + li.igstAmount)}
                      </td>
                      <td className="py-1.5 text-right font-semibold">
                        {formatINR(li.totalAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-56 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>Taxable Value</span>
                    <span>{formatINR(activePreviewInvoice.subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tax</span>
                    <span>{formatINR(activePreviewInvoice.taxTotal)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm text-[#961F35] border-t pt-1">
                    <span>Grand Total</span>
                    <span>{formatINR(activePreviewInvoice.grandTotal)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="no-print flex flex-wrap justify-end gap-2">
              <PrimaryButton
                size="sm"
                variant="outline"
                onClick={() =>
                  pushToast({
                    title: 'Demo Share Preview',
                    description: `Simulated WhatsApp/PDF share link prepared for ${activePreviewInvoice.invoiceNumber}. Real messaging requires gateway setup.`,
                    tone: 'info',
                  })
                }
              >
                <Share2 className="w-4 h-4" /> Share (Preview)
              </PrimaryButton>
              <PrimaryButton size="sm" variant="burgundy" onClick={() => window.print()}>
                <Printer className="w-4 h-4" /> Print / Save PDF
              </PrimaryButton>
            </div>
          </div>
        )}
      </Modal>

      {/* Quotation Preview Modal */}
      <Modal
        open={Boolean(previewQuotation)}
        onClose={() => setPreviewQuotation(null)}
        title={`Quotation — ${previewQuotation?.quotationNumber ?? ''}`}
        maxWidth="max-w-xl"
      >
        {previewQuotation && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-white border border-[#B74732]/20 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="font-bold text-[#961F35]">{previewQuotation.customerName}</span>
                <span className="text-xs text-[#6F554E]">
                  Valid until {previewQuotation.validUntil}
                </span>
              </div>
              <div className="divide-y text-xs">
                {previewQuotation.items.map((li) => (
                  <div key={li.id} className="py-1.5 flex justify-between">
                    <span>
                      {li.name} × {li.quantity} {li.unit}
                    </span>
                    <span className="font-semibold">{formatINR(li.totalAmount)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between font-bold text-[#961F35] pt-2 border-t">
                <span>Estimated Total</span>
                <span>{formatINR(previewQuotation.grandTotal)}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <PrimaryButton size="sm" variant="burgundy" onClick={() => window.print()}>
                <Printer className="w-4 h-4" /> Print / PDF
              </PrimaryButton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
