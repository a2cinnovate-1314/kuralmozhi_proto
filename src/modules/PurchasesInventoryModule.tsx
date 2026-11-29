import { useState } from 'react';
import { Boxes, ShoppingBag, Plus, AlertTriangle, RefreshCw } from 'lucide-react';
import { formatINR } from '../engine/calculations';
import { useActiveSnapshot, useAppStore } from '../store/useAppStore';
import type { PaymentMethod, StockMovementType } from '../types/business';
import {
  GlassCard,
  InputField,
  Modal,
  PastelBadge,
  PrimaryButton,
  SectionHeader,
  SelectField,
} from '../components/ui/Primitives';

export function PurchasesInventoryModule() {
  const snapshot = useActiveSnapshot();
  const { recordPurchase, adjustStock, pushToast, liveForm, setSubTab, setOpenForm } = useAppStore();
  const em = snapshot.profile.enabledModules;

  const tab: 'inventory' | 'purchases' | 'movements' =
    liveForm.subTabs.inventory === 'inventory' && !em.inventory
      ? 'purchases'
      : liveForm.subTabs.inventory;
  const setTab = (next: 'inventory' | 'purchases' | 'movements') => setSubTab('inventory', next);

  const [localPurchaseModal, setLocalPurchaseModal] = useState(false);
  const purchaseModal = localPurchaseModal || liveForm.activeForm === 'new_purchase';
  const setPurchaseModal = (open: boolean) => {
    setLocalPurchaseModal(open);
    if (!open) setOpenForm(null);
  };

  const [localAdjustModal, setLocalAdjustModal] = useState(false);
  const adjustModal = localAdjustModal || liveForm.activeForm === 'stock_adjust';
  const setAdjustModal = (open: boolean) => {
    setLocalAdjustModal(open);
    if (!open) setOpenForm(null);
  };

  // Purchase form state
  const [purKind, setPurKind] = useState<'purchase_invoice' | 'purchase_order'>('purchase_invoice');
  const [supplierId, setSupplierId] = useState(snapshot.suppliers[0]?.id ?? '');
  const [purItemId, setPurItemId] = useState(
    snapshot.catalog.find((c) => c.kind === 'product')?.id ?? snapshot.catalog[0]?.id ?? '',
  );
  const [purQty, setPurQty] = useState('10');
  const [purCost, setPurCost] = useState('45');
  const [purGst, setPurGst] = useState('5');
  const [purPayMethod, setPurPayMethod] = useState<PaymentMethod>('bank');
  const [purPaid, setPurPaid] = useState('');

  // Stock adjustment state
  const [adjItemId, setAdjItemId] = useState(
    snapshot.catalog.find((c) => c.trackInventory)?.id ?? '',
  );
  const [adjType, setAdjType] = useState<
    Extract<StockMovementType, 'stock_in' | 'stock_out' | 'damaged' | 'adjustment'>
  >('stock_in');
  const [adjQty, setAdjQty] = useState('10');
  const [adjReason, setAdjReason] = useState('Physical stock update');

  const trackedItems = snapshot.catalog.filter((c) => c.active && c.trackInventory);
  const valuation = trackedItems.reduce(
    (s, i) => s + i.stock * (i.purchaseCost ?? i.sellingPrice * 0.75),
    0,
  );

  const handleSavePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!purItemId) return;
    await recordPurchase({
      kind: purKind,
      supplierId: supplierId || undefined,
      items: [
        {
          itemId: purItemId,
          quantity: Number(purQty) || 1,
          unitCost: Number(purCost) || 0,
          gstRate: Number(purGst) || 0,
        },
      ],
      paymentMethod: purPayMethod,
      paidAmount: purPaid.trim() !== '' ? Number(purPaid) : undefined,
    });
    setPurchaseModal(false);
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjItemId) return;
    try {
      await adjustStock({
        itemId: adjItemId,
        type: adjType,
        quantity: Number(adjQty) || 0,
        reason: adjReason,
      });
      setAdjustModal(false);
    } catch (err) {
      pushToast({
        title: 'Stock Adjustment Failed',
        description: err instanceof Error ? err.message : 'Invalid quantity',
        tone: 'error',
      });
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Purchases & Inventory"
        subtitle="Stock levels, batches, physical reconciliation, purchase entries & supplier orders"
        actions={
          <div className="flex flex-wrap gap-2">
            {em.inventory && (
              <PrimaryButton size="sm" variant="soft" onClick={() => setAdjustModal(true)}>
                <RefreshCw className="w-4 h-4" /> Stock Adjust / Damaged
              </PrimaryButton>
            )}
            {em.purchases && (
              <PrimaryButton size="sm" variant="burgundy" onClick={() => setPurchaseModal(true)}>
                <Plus className="w-4 h-4" /> New Purchase / PO
              </PrimaryButton>
            )}
          </div>
        }
      />

      <div className="flex gap-2">
        {em.inventory && (
          <button
            onClick={() => setTab('inventory')}
            className={`px-4 py-2 rounded-2xl text-xs font-semibold cursor-pointer ${
              tab === 'inventory' ? 'bg-[#961F35] text-white' : 'bg-white/80 text-[#6F554E]'
            }`}
          >
            <Boxes className="w-3.5 h-3.5 inline mr-1.5" />
            Current Stock ({trackedItems.length})
          </button>
        )}
        {em.purchases && (
          <button
            onClick={() => setTab('purchases')}
            className={`px-4 py-2 rounded-2xl text-xs font-semibold cursor-pointer ${
              tab === 'purchases' ? 'bg-[#961F35] text-white' : 'bg-white/80 text-[#6F554E]'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5 inline mr-1.5" />
            Purchases & POs ({snapshot.purchases.length})
          </button>
        )}
        {em.inventory && (
          <button
            onClick={() => setTab('movements')}
            className={`px-4 py-2 rounded-2xl text-xs font-semibold cursor-pointer ${
              tab === 'movements' ? 'bg-[#961F35] text-white' : 'bg-white/80 text-[#6F554E]'
            }`}
          >
            Stock Movements ({snapshot.stockMovements.length})
          </button>
        )}
      </div>

      {tab === 'inventory' && em.inventory && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <GlassCard className="py-4">
              <p className="text-xs text-[#6F554E]">Inventory Valuation (Cost)</p>
              <p className="font-display text-2xl font-extrabold text-[#961F35] mt-1">
                {formatINR(valuation)}
              </p>
            </GlassCard>
            <GlassCard className="py-4">
              <p className="text-xs text-[#6F554E]">Low Stock Alerts</p>
              <p className="font-display text-2xl font-extrabold text-[#9C6200] mt-1">
                {trackedItems.filter((i) => i.stock > 0 && i.stock <= i.minStock).length}
              </p>
            </GlassCard>
            <GlassCard className="py-4">
              <p className="text-xs text-[#6F554E]">Out of Stock</p>
              <p className="font-display text-2xl font-extrabold text-[#9E1D2F] mt-1">
                {trackedItems.filter((i) => i.stock <= 0).length}
              </p>
            </GlassCard>
          </div>

          <GlassCard>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#6F554E] border-b border-[#B74732]/15">
                    <th className="py-2">Product</th>
                    <th className="py-2">Category</th>
                    <th className="py-2">Batch / Expiry</th>
                    <th className="py-2 text-right">Stock</th>
                    <th className="py-2 text-right">Min Stock</th>
                    <th className="py-2">Status</th>
                    <th className="py-2 text-right">Stock Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#B74732]/10">
                  {trackedItems.map((item) => {
                    const isOos = item.stock <= 0;
                    const isLow = item.stock > 0 && item.stock <= item.minStock;
                    return (
                      <tr key={item.id}>
                        <td className="py-2.5 font-semibold">{item.name}</td>
                        <td className="py-2.5 text-xs text-[#6F554E]">{item.category}</td>
                        <td className="py-2.5 text-xs text-[#6F554E]">
                          {item.batchNumber ? `${item.batchNumber} (${item.expiryDate})` : '—'}
                        </td>
                        <td className="py-2.5 text-right font-bold">
                          {item.stock} {item.unit}
                        </td>
                        <td className="py-2.5 text-right text-xs text-[#6F554E]">
                          {item.minStock} {item.unit}
                        </td>
                        <td className="py-2.5">
                          <PastelBadge tone={isOos ? 'danger' : isLow ? 'amber' : 'mint'}>
                            {isOos ? 'Out of Stock' : isLow ? 'Low Stock' : 'Healthy'}
                          </PastelBadge>
                        </td>
                        <td className="py-2.5 text-right">
                          {formatINR(item.stock * (item.purchaseCost ?? item.sellingPrice * 0.75))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </div>
      )}

      {tab === 'purchases' && (
        <GlassCard>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#6F554E] border-b border-[#B74732]/15">
                  <th className="py-2">Number</th>
                  <th className="py-2">Type</th>
                  <th className="py-2">Date</th>
                  <th className="py-2">Supplier</th>
                  <th className="py-2 text-right">Total</th>
                  <th className="py-2 text-right">Balance Due</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B74732]/10">
                {snapshot.purchases.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#6F554E]">
                      No purchase records yet.
                    </td>
                  </tr>
                ) : (
                  snapshot.purchases.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 font-semibold text-[#961F35]">{p.purchaseNumber}</td>
                      <td className="py-2.5 text-xs uppercase">{p.kind.replace('_', ' ')}</td>
                      <td className="py-2.5 text-xs">{p.date}</td>
                      <td className="py-2.5">{p.supplierName}</td>
                      <td className="py-2.5 text-right font-semibold">{formatINR(p.grandTotal)}</td>
                      <td className="py-2.5 text-right">{formatINR(p.balanceDue)}</td>
                      <td className="py-2.5">
                        <PastelBadge tone={p.status === 'paid' ? 'mint' : 'amber'}>
                          {p.status}
                        </PastelBadge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {tab === 'movements' && (
        <GlassCard>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#6F554E] border-b border-[#B74732]/15">
                  <th className="py-2">Date</th>
                  <th className="py-2">Item</th>
                  <th className="py-2">Type</th>
                  <th className="py-2 text-right">Change</th>
                  <th className="py-2 text-right">Balance After</th>
                  <th className="py-2">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B74732]/10">
                {snapshot.stockMovements.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 text-xs">{m.date}</td>
                    <td className="py-2.5 font-semibold">{m.itemName}</td>
                    <td className="py-2.5 text-xs uppercase">{m.type.replace('_', ' ')}</td>
                    <td
                      className={`py-2.5 text-right font-bold ${
                        m.quantityDelta >= 0 ? 'text-[#1D6B42]' : 'text-[#9E1D2F]'
                      }`}
                    >
                      {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="py-2.5 text-right">{m.balanceAfter}</td>
                    <td className="py-2.5 text-xs text-[#6F554E]">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {/* New Purchase Modal */}
      <Modal
        open={purchaseModal}
        onClose={() => setPurchaseModal(false)}
        title="Record Purchase / Purchase Order"
      >
        <form onSubmit={(e) => void handleSavePurchase(e)} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Entry Type"
              value={purKind}
              onChange={(e) =>
                setPurKind(e.target.value as 'purchase_invoice' | 'purchase_order')
              }
            >
              <option value="purchase_invoice">Purchase Invoice (Adds Stock)</option>
              <option value="purchase_order">Purchase Order (PO)</option>
            </SelectField>
            <SelectField
              label="Supplier"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
            >
              {snapshot.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Product"
              value={purItemId}
              onChange={(e) => setPurItemId(e.target.value)}
            >
              {snapshot.catalog.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.unit})
                </option>
              ))}
            </SelectField>
            <InputField
              label="Quantity"
              type="number"
              min="1"
              value={purQty}
              onChange={(e) => setPurQty(e.target.value)}
            />
            <InputField
              label="Unit Cost (₹)"
              type="number"
              step="0.01"
              value={purCost}
              onChange={(e) => setPurCost(e.target.value)}
            />
            <InputField
              label="GST Rate (%)"
              type="number"
              value={purGst}
              onChange={(e) => setPurGst(e.target.value)}
            />
            <SelectField
              label="Payment Method"
              value={purPayMethod}
              onChange={(e) => setPurPayMethod(e.target.value as PaymentMethod)}
            >
              <option value="bank">Bank Transfer</option>
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="credit">Credit (Payable)</option>
            </SelectField>
            <InputField
              label="Paid Amount (leave blank for full)"
              type="number"
              value={purPaid}
              onChange={(e) => setPurPaid(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <PrimaryButton type="button" variant="outline" onClick={() => setPurchaseModal(false)}>
              Cancel
            </PrimaryButton>
            <PrimaryButton type="submit" variant="burgundy">
              Save Purchase
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Stock Adjustment Modal */}
      <Modal
        open={adjustModal}
        onClose={() => setAdjustModal(false)}
        title="Stock Movement & Reconciliation"
      >
        <form onSubmit={(e) => void handleAdjustStock(e)} className="space-y-3.5">
          <SelectField
            label="Product"
            value={adjItemId}
            onChange={(e) => setAdjItemId(e.target.value)}
          >
            {trackedItems.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} (Current: {i.stock} {i.unit})
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Adjustment Type"
            value={adjType}
            onChange={(e) => setAdjType(e.target.value as typeof adjType)}
          >
            <option value="stock_in">Stock-In (Add Qty)</option>
            <option value="stock_out">Stock-Out (Deduct Qty)</option>
            <option value="damaged">Damaged / Expired Stock (Deduct)</option>
            <option value="adjustment">Physical Count Reconciliation (Set Exact Stock)</option>
          </SelectField>
          <InputField
            label={adjType === 'adjustment' ? 'Counted Physical Stock' : 'Quantity'}
            type="number"
            min="0"
            value={adjQty}
            onChange={(e) => setAdjQty(e.target.value)}
          />
          <InputField
            label="Reason"
            value={adjReason}
            onChange={(e) => setAdjReason(e.target.value)}
          />
          <div className="flex items-center gap-2 text-xs text-[#6F554E] bg-[#FFF8F2] p-2.5 rounded-xl">
            <AlertTriangle className="w-4 h-4 text-[#B74732]" />
            <span>Every adjustment creates an immutable stock movement & audit log entry.</span>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <PrimaryButton type="button" variant="outline" onClick={() => setAdjustModal(false)}>
              Cancel
            </PrimaryButton>
            <PrimaryButton type="submit" variant="burgundy">
              Apply Adjustment
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
