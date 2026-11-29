import { useMemo, useState } from 'react';
import { Plus, Edit3, Search, Package, Wrench } from 'lucide-react';
import { formatINR } from '../engine/calculations';
import { useActiveSnapshot, useAppStore } from '../store/useAppStore';
import type { CatalogItemKind, ProductOrService } from '../types/business';
import {
  GlassCard,
  InputField,
  Modal,
  PastelBadge,
  PrimaryButton,
  SectionHeader,
  SelectField,
} from '../components/ui/Primitives';

export function ProductsServicesModule() {
  const snapshot = useActiveSnapshot();
  const { addOrUpdateCatalogItem, liveForm, setLiveFilters, setOpenForm } = useAppStore();

  const search = liveForm.filters.catalogSearch;
  const setSearch = (q: string) => setLiveFilters({ catalogSearch: q });
  const kindFilter = liveForm.filters.catalogKind;
  const setKindFilter = (k: 'all' | CatalogItemKind) => setLiveFilters({ catalogKind: k });

  const [localModalOpen, setLocalModalOpen] = useState(false);
  const voiceModalKind =
    liveForm.activeForm === 'new_service'
      ? 'service'
      : liveForm.activeForm === 'new_product'
        ? 'product'
        : null;
  const modalOpen = localModalOpen || voiceModalKind !== null;
  const setModalOpen = (open: boolean) => {
    setLocalModalOpen(open);
    if (!open) setOpenForm(null);
  };
  const [editingId, setEditingId] = useState<string | undefined>(undefined);

  const [kind, setKind] = useState<CatalogItemKind>('product');
  const effectiveKind: CatalogItemKind =
    editingId || localModalOpen ? kind : (voiceModalKind ?? kind);
  const [name, setName] = useState('');
  const effectiveName = editingId || localModalOpen ? name : name || liveForm.productDraft.name;
  const [category, setCategory] = useState('General');
  const [aliasesText, setAliasesText] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [hsnOrSac, setHsnOrSac] = useState('');
  const [unit, setUnit] = useState(snapshot.profile.units[0] ?? 'pcs');
  const [purchaseCost, setPurchaseCost] = useState('0');
  const [sellingPrice, setSellingPrice] = useState('0');
  const effectiveSellingPrice =
    editingId || localModalOpen ? sellingPrice : liveForm.productDraft.sellingPrice || sellingPrice;
  const [gstRate, setGstRate] = useState('5');
  const [taxInclusive, setTaxInclusive] = useState(true);
  const [trackInventory, setTrackInventory] = useState(true);
  const [stock, setStock] = useState('0');
  const [minStock, setMinStock] = useState('5');
  const [active, setActive] = useState(true);

  const openNew = (defaultKind: CatalogItemKind) => {
    setEditingId(undefined);
    setKind(defaultKind);
    setName('');
    setCategory(defaultKind === 'service' ? 'Services' : 'General');
    setAliasesText('');
    setSku('');
    setBarcode('');
    setHsnOrSac(defaultKind === 'service' ? '998719' : '1006');
    setUnit(defaultKind === 'service' ? 'service' : snapshot.profile.units[0] ?? 'kg');
    setPurchaseCost('0');
    setSellingPrice('0');
    setGstRate(defaultKind === 'service' ? '18' : '5');
    setTaxInclusive(defaultKind === 'product');
    setTrackInventory(defaultKind === 'product');
    setStock('0');
    setMinStock('5');
    setActive(true);
    setModalOpen(true);
  };

  const openEdit = (item: ProductOrService) => {
    setEditingId(item.id);
    setKind(item.kind);
    setName(item.name);
    setCategory(item.category);
    setAliasesText(item.aliases.join(', '));
    setSku(item.sku ?? '');
    setBarcode(item.barcode ?? '');
    setHsnOrSac(item.hsnOrSac);
    setUnit(item.unit);
    setPurchaseCost(String(item.purchaseCost ?? 0));
    setSellingPrice(String(item.sellingPrice));
    setGstRate(String(item.gstRate));
    setTaxInclusive(item.taxInclusive);
    setTrackInventory(item.trackInventory);
    setStock(String(item.stock));
    setMinStock(String(item.minStock));
    setActive(item.active);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveName.trim()) return;
    await addOrUpdateCatalogItem({
      id: editingId,
      kind: effectiveKind,
      name: effectiveName.trim(),
      aliases: aliasesText
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
      category: category.trim() || (effectiveKind === 'service' ? 'Services' : 'General'),
      sku: sku.trim() || undefined,
      barcode: barcode.trim() || undefined,
      hsnOrSac: hsnOrSac.trim() || (effectiveKind === 'service' ? '998719' : '1006'),
      unit: effectiveKind === 'service' && !localModalOpen ? 'service' : unit,
      purchaseCost: Number(purchaseCost) || 0,
      sellingPrice: Number(effectiveSellingPrice) || 0,
      gstRate: Number(gstRate) || 0,
      taxInclusive,
      trackInventory: effectiveKind === 'service' ? false : trackInventory,
      stock: effectiveKind === 'service' ? 0 : Number(stock) || 0,
      minStock: effectiveKind === 'service' ? 0 : Number(minStock) || 0,
      active,
    });
    setName('');
    setSellingPrice('0');
    setModalOpen(false);
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return snapshot.catalog.filter((c) => {
      if (kindFilter !== 'all' && c.kind !== kindFilter) return false;
      return (
        c.name.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.aliases.some((a) => a.toLowerCase().includes(q)) ||
        (c.sku ?? '').toLowerCase().includes(q)
      );
    });
  }, [snapshot.catalog, search, kindFilter]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Products & Services"
        subtitle="Universal catalog supporting physical goods, raw materials, and non-stock services with voice aliases"
        actions={
          <>
            <PrimaryButton size="sm" variant="burgundy" onClick={() => openNew('product')}>
              <Plus className="w-4 h-4" /> Add Product
            </PrimaryButton>
            <PrimaryButton size="sm" variant="soft" onClick={() => openNew('service')}>
              <Plus className="w-4 h-4" /> Add Service
            </PrimaryButton>
          </>
        }
      />

      <GlassCard className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#9A7E77] absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, Tamil/Tanglish alias, SKU, or category..."
              className="w-full rounded-[13px] border border-[#B74732]/20 bg-white/90 pl-9 pr-3.5 py-2 text-sm outline-none focus:border-[#961F35]"
            />
          </div>

          <div className="flex gap-1.5">
            {(['all', 'product', 'service'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setKindFilter(k)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer ${
                  kindFilter === k
                    ? 'bg-[#961F35] text-white'
                    : 'bg-[#FFF8F2] text-[#6F554E] border border-[#B74732]/15'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-2xl bg-[#FFF8F2]/90 border border-[#B74732]/15 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <div
                    className={`p-2 rounded-xl ${
                      item.kind === 'service'
                        ? 'bg-[#E5DDFB] text-[#4F359B]'
                        : 'bg-[#FFD6C2] text-[#961F35]'
                    }`}
                  >
                    {item.kind === 'service' ? (
                      <Wrench className="w-4 h-4" />
                    ) : (
                      <Package className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm text-[#2C1814]">{item.name}</h3>
                    <p className="text-xs text-[#6F554E]">
                      {item.category} · HSN/SAC {item.hsnOrSac}
                    </p>
                  </div>
                </div>
                <PastelBadge tone={item.active ? 'mint' : 'danger'}>
                  {item.active ? 'Active' : 'Inactive'}
                </PastelBadge>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs bg-white/80 rounded-xl p-2.5">
                <div>
                  <span className="text-[#9A7E77] block">Price</span>
                  <span className="font-bold text-[#961F35]">
                    {formatINR(item.sellingPrice)}/{item.unit}
                  </span>
                </div>
                <div>
                  <span className="text-[#9A7E77] block">Cost</span>
                  <span className="font-semibold">{formatINR(item.purchaseCost ?? 0)}</span>
                </div>
                <div>
                  <span className="text-[#9A7E77] block">GST</span>
                  <span className="font-semibold">
                    {item.gstRate}% ({item.taxInclusive ? 'Incl' : 'Excl'})
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-[#6F554E] truncate max-w-[180px]">
                  {item.trackInventory
                    ? `Stock: ${item.stock} ${item.unit}`
                    : 'Non-stock Service'}
                </span>
                <PrimaryButton size="sm" variant="outline" onClick={() => openEdit(item)}>
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </PrimaryButton>
              </div>
            </div>
          ))}
        </div>
      </GlassCard>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Product / Service' : `Add New ${effectiveKind === 'service' ? 'Service' : 'Product'}`}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Item Type"
              value={effectiveKind}
              onChange={(e) => {
                const next = e.target.value as CatalogItemKind;
                setKind(next);
                setTrackInventory(next === 'product');
              }}
            >
              <option value="product">Physical Product</option>
              <option value="service">Service / Charge</option>
            </SelectField>
            <InputField
              label="Name *"
              required
              value={effectiveName}
              onChange={(e) => setName(e.target.value)}
            />
            <InputField
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
            <InputField
              label="Voice Aliases (comma-separated)"
              value={aliasesText}
              onChange={(e) => setAliasesText(e.target.value)}
              placeholder="e.g. rice, arisi, அரிசி"
            />
            <InputField
              label={effectiveKind === 'service' ? 'Service Charge / Selling Price (₹)' : 'Selling Price (₹)'}
              type="number"
              step="0.01"
              value={effectiveSellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
            />
            <InputField
              label="Purchase / Direct Cost (₹)"
              type="number"
              step="0.01"
              value={purchaseCost}
              onChange={(e) => setPurchaseCost(e.target.value)}
            />
            <SelectField label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)}>
              {snapshot.profile.units.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </SelectField>
            <InputField
              label={kind === 'service' ? 'SAC Code' : 'HSN Code'}
              value={hsnOrSac}
              onChange={(e) => setHsnOrSac(e.target.value)}
            />
            <SelectField label="GST Rate %" value={gstRate} onChange={(e) => setGstRate(e.target.value)}>
              {['0', '5', '12', '18', '28'].map((r) => (
                <option key={r} value={r}>
                  {r}%
                </option>
              ))}
            </SelectField>
            <InputField label="SKU / Code" value={sku} onChange={(e) => setSku(e.target.value)} />
            {kind === 'product' && (
              <>
                <InputField
                  label="Current Stock"
                  type="number"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                />
                <InputField
                  label="Low Stock Alert Threshold"
                  type="number"
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                />
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={taxInclusive}
                onChange={(e) => setTaxInclusive(e.target.checked)}
                className="accent-[#961F35]"
              />
              Tax Inclusive Selling Price
            </label>
            {kind === 'product' && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={trackInventory}
                  onChange={(e) => setTrackInventory(e.target.checked)}
                  className="accent-[#961F35]"
                />
                Track Inventory Stock
              </label>
            )}
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="accent-[#961F35]"
              />
              Active Item
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <PrimaryButton type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </PrimaryButton>
            <PrimaryButton type="submit" variant="burgundy">
              Save Item
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
