import { useMemo, useState } from 'react';
import { AlertCircle, Calculator, FileSpreadsheet, ShieldAlert } from 'lucide-react';
import { calculateGst, formatINR, round2 } from '../engine/calculations';
import { useActiveSnapshot, useAppStore } from '../store/useAppStore';
import {
  GlassCard,
  InputField,
  PastelBadge,
  PrimaryButton,
  SectionHeader,
  SelectField,
} from '../components/ui/Primitives';

export function GstTaxModule() {
  const snapshot = useActiveSnapshot();
  const { pushToast, liveForm, setSubTab } = useAppStore();

  const tab = liveForm.subTabs.gst;
  const setTab = (next: 'calculator' | 'gstr1' | 'gstr3b' | 'einvoice') =>
    setSubTab('gst', next);
  const [amount, setAmount] = useState('1000');
  const [gstRate, setGstRate] = useState('18');
  const [cessRate, setCessRate] = useState('0');
  const [mode, setMode] = useState<'exclusive' | 'inclusive' | 'reverse'>('exclusive');
  const [isInterstate, setIsInterstate] = useState(false);

  const gstCalc = useMemo(
    () =>
      calculateGst({
        amount: Number(amount) || 0,
        gstRate: Number(gstRate) || 0,
        cessRate: Number(cessRate) || 0,
        mode,
        isInterstate,
      }),
    [amount, gstRate, cessRate, mode, isInterstate],
  );

  const activeSales = useMemo(
    () => snapshot.sales.filter((s) => s.status !== 'cancelled' && s.status !== 'returned'),
    [snapshot.sales],
  );

  const gstSummary = useMemo(() => {
    const outwardTaxable = round2(activeSales.reduce((s, x) => s + x.subtotal, 0));
    const outwardCgst = round2(activeSales.reduce((s, x) => s + x.cgstTotal, 0));
    const outwardSgst = round2(activeSales.reduce((s, x) => s + x.sgstTotal, 0));
    const outwardIgst = round2(activeSales.reduce((s, x) => s + x.igstTotal, 0));
    const outwardTax = round2(outwardCgst + outwardSgst + outwardIgst);
    const inputItc = round2(snapshot.purchases.reduce((s, p) => s + p.taxTotal, 0));
    const netPayable = round2(Math.max(0, outwardTax - inputItc));
    return { outwardTaxable, outwardCgst, outwardSgst, outwardIgst, outwardTax, inputItc, netPayable };
  }, [activeSales, snapshot.purchases]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="GST & Tax Management"
        subtitle="Inclusive/Exclusive/Reverse GST calculator, ITC review, GSTR-1 & GSTR-3B preparation"
        actions={
          <PastelBadge tone={snapshot.profile.gstRegistered ? 'mint' : 'amber'}>
            {snapshot.profile.gstRegistered
              ? `GSTIN: ${snapshot.profile.gstin || 'Configured'}`
              : 'Unregistered (Bill of Supply Mode)'}
          </PastelBadge>
        }
      />

      <div className="p-3.5 rounded-2xl bg-[#FFF2D6]/70 border border-amber-400/30 flex items-start gap-2.5 text-xs text-[#9C6200]">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          <strong>Compliance Notice:</strong> GSTR-1, GSTR-3B, E-Invoice, and E-Way Bill views
          below are <strong>preparation & simulation drafts</strong>. Actual government filing and
          IRN generation require authorized GSTN/NIC GSP credentials and explicit approval.
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'calculator', label: 'GST Calculator' },
          { id: 'gstr1', label: 'GSTR-1 Preparation' },
          { id: 'gstr3b', label: 'GSTR-3B & ITC Review' },
          { id: 'einvoice', label: 'E-Invoice / E-Way Draft' },
        ].map((t) => (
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

      {tab === 'calculator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <GlassCard className="lg:col-span-6 space-y-4">
            <div className="flex items-center gap-2 font-display text-lg font-bold">
              <Calculator className="w-5 h-5 text-[#961F35]" />
              <span>Inclusive, Exclusive & Reverse GST</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField
                label="Amount (₹)"
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <SelectField
                label="GST Rate (%)"
                value={gstRate}
                onChange={(e) => setGstRate(e.target.value)}
              >
                {['0', '5', '12', '18', '28'].map((r) => (
                  <option key={r} value={r}>
                    {r}%
                  </option>
                ))}
              </SelectField>
              <SelectField
                label="Calculation Mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as typeof mode)}
              >
                <option value="exclusive">Exclusive (Add GST)</option>
                <option value="inclusive">Inclusive (GST Inside)</option>
                <option value="reverse">Reverse GST Extraction</option>
              </SelectField>
              <InputField
                label="Cess Rate (%)"
                type="number"
                min="0"
                value={cessRate}
                onChange={(e) => setCessRate(e.target.value)}
              />
            </div>

            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={isInterstate}
                onChange={(e) => setIsInterstate(e.target.checked)}
                className="accent-[#961F35]"
              />
              Interstate Supply (Apply IGST instead of CGST + SGST)
            </label>
          </GlassCard>

          <GlassCard className="lg:col-span-6 space-y-3 bg-gradient-to-br from-[#FFFBF7] to-[#E5DDFB]/45">
            <h3 className="font-display text-lg font-bold">GST Breakdown</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between p-2.5 rounded-xl bg-white/80">
                <span className="text-[#6F554E]">Base Taxable Amount</span>
                <span className="font-bold">{formatINR(gstCalc.baseAmount)}</span>
              </div>
              {isInterstate ? (
                <div className="flex justify-between p-2.5 rounded-xl bg-white/80">
                  <span className="text-[#6F554E]">IGST ({gstCalc.gstRate}%)</span>
                  <span className="font-bold">{formatINR(gstCalc.igst)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between p-2.5 rounded-xl bg-white/80">
                    <span className="text-[#6F554E]">CGST ({gstCalc.gstRate / 2}%)</span>
                    <span className="font-bold">{formatINR(gstCalc.cgst)}</span>
                  </div>
                  <div className="flex justify-between p-2.5 rounded-xl bg-white/80">
                    <span className="text-[#6F554E]">SGST ({gstCalc.gstRate / 2}%)</span>
                    <span className="font-bold">{formatINR(gstCalc.sgst)}</span>
                  </div>
                </>
              )}
              {gstCalc.cessAmount > 0 && (
                <div className="flex justify-between p-2.5 rounded-xl bg-white/80">
                  <span className="text-[#6F554E]">Cess</span>
                  <span className="font-bold">{formatINR(gstCalc.cessAmount)}</span>
                </div>
              )}
              <div className="flex justify-between p-3.5 rounded-2xl bg-[#961F35] text-white font-display font-bold text-lg">
                <span>Total Amount</span>
                <span>{formatINR(gstCalc.totalAmount)}</span>
              </div>
            </div>
          </GlassCard>
        </div>
      )}

      {tab === 'gstr1' && (
        <GlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold">GSTR-1 Outward Supplies Draft</h3>
            <PrimaryButton
              size="sm"
              variant="soft"
              onClick={() =>
                pushToast({
                  title: 'GSTR-1 JSON Prepared (Local Draft)',
                  description: 'No live portal submission performed in Demo Mode.',
                  tone: 'info',
                })
              }
            >
              <FileSpreadsheet className="w-4 h-4" /> Prepare Draft Summary
            </PrimaryButton>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#6F554E] border-b border-[#B74732]/15">
                  <th className="py-2">Invoice #</th>
                  <th className="py-2">Place of Supply</th>
                  <th className="py-2 text-right">Taxable Value</th>
                  <th className="py-2 text-right">CGST</th>
                  <th className="py-2 text-right">SGST</th>
                  <th className="py-2 text-right">IGST</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B74732]/10">
                {activeSales.slice(0, 15).map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 font-semibold text-[#961F35]">{s.invoiceNumber}</td>
                    <td className="py-2 text-xs">{s.placeOfSupply}</td>
                    <td className="py-2 text-right">{formatINR(s.subtotal)}</td>
                    <td className="py-2 text-right">{formatINR(s.cgstTotal)}</td>
                    <td className="py-2 text-right">{formatINR(s.sgstTotal)}</td>
                    <td className="py-2 text-right">{formatINR(s.igstTotal)}</td>
                    <td className="py-2 text-right font-semibold">{formatINR(s.grandTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {tab === 'gstr3b' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <GlassCard>
            <p className="text-xs text-[#6F554E]">Output GST Liability</p>
            <p className="font-display text-2xl font-extrabold text-[#961F35] mt-1">
              {formatINR(gstSummary.outwardTax)}
            </p>
            <p className="text-xs text-[#6F554E] mt-1">
              On {formatINR(gstSummary.outwardTaxable)} taxable sales
            </p>
          </GlassCard>
          <GlassCard>
            <p className="text-xs text-[#6F554E]">Eligible Purchase ITC</p>
            <p className="font-display text-2xl font-extrabold text-[#1D6B42] mt-1">
              {formatINR(gstSummary.inputItc)}
            </p>
            <p className="text-xs text-[#6F554E] mt-1">
              From {snapshot.purchases.length} purchase record(s)
            </p>
          </GlassCard>
          <GlassCard>
            <p className="text-xs text-[#6F554E]">Estimated Net GST Payable</p>
            <p className="font-display text-2xl font-extrabold text-[#1E5A96] mt-1">
              {formatINR(gstSummary.netPayable)}
            </p>
            <p className="text-xs text-[#6F554E] mt-1">After ITC offset</p>
          </GlassCard>
        </div>
      )}

      {tab === 'einvoice' && (
        <GlassCard className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#961F35]">
            <AlertCircle className="w-4 h-4" />
            <span>E-Invoice & E-Way Bill Preparation Preview (Simulation Only)</span>
          </div>
          <p className="text-xs text-[#6F554E]">
            In Demo Mode, KuralMozhi prepares invoice JSON payloads with HSN/SAC codes and
            place-of-supply validation. Real IRN and E-Way Bill numbers are never fabricated and
            require NIC/IRP integration.
          </p>
          <div className="p-4 rounded-2xl bg-[#FFF8F2] border border-[#B74732]/15 text-xs font-mono overflow-x-auto">
            {JSON.stringify(
              {
                Version: '1.1',
                TranDtls: { TaxSch: 'GST', SupTyp: 'B2B' },
                SellerDtls: {
                  Gstin: snapshot.profile.gstin || 'UNREGISTERED',
                  LglNm: snapshot.profile.name,
                  Loc: snapshot.profile.state,
                },
                SampleInvoice: activeSales[0]?.invoiceNumber ?? 'NONE',
                TotInvVal: activeSales[0]?.grandTotal ?? 0,
                IRN_STATUS: 'NOT_GENERATED_DEMO_MODE',
              },
              null,
              2,
            )}
          </div>
        </GlassCard>
      )}
    </div>
  );
}
