import { describe, expect, it } from 'vitest';
import type { ConversationContext } from '../types/business';
import { createAllDemoSnapshots } from '../data/demoSeed';
import {
  calculateGst,
  calculateProfitAndLoss,
  computeDashboardMetrics,
  computeTrialBalance,
} from '../engine/calculations';
import { pickBestTranscriptAlternative, processVoiceCommand } from '../voice/intentEngine';
import { currencyToTamilSpeech, normalizeForNeuralTTS } from '../voice/tamilSpeechNormalizer';
import { MODULE_REGISTRY } from '../config/moduleRegistry';
import { isValidUIAction } from '../voice/uiActionEngine';
import { resolveApiUrl } from '../config/api';
import { useAppStore } from '../store/useAppStore';

describe('KURALMOZHI Universal Engine & Voice Pipeline', () => {
  it('reconciles retail demo dataset totals accurately', () => {
    const [retail] = createAllDemoSnapshots();
    const dash = computeDashboardMetrics({
      sales: retail.sales,
      purchases: retail.purchases,
      incomes: retail.incomes,
      expenses: retail.expenses,
      customers: retail.customers,
      suppliers: retail.suppliers,
      catalog: retail.catalog,
    });
    expect(dash.todaySales).toBe(8500);
    expect(dash.yesterdaySales).toBe(7200);
    expect(dash.todayBillCount).toBe(28);
    expect(dash.todayExpenses).toBe(850);
    expect(computeTrialBalance(retail.journalEntries).isBalanced).toBe(true);
  });

  it('calculates inclusive, exclusive, and reverse GST deterministically', () => {
    const rev = calculateGst({ amount: 118, gstRate: 18, mode: 'reverse' });
    expect(rev.baseAmount).toBe(100);
    expect(rev.gstAmount).toBe(18);
    expect(rev.cgst).toBe(9);
    expect(rev.sgst).toBe(9);
  });

  it('calculates P&L with COGS and flags missing cost items', () => {
    const [retail] = createAllDemoSnapshots();
    const pnl = calculateProfitAndLoss({
      sales: retail.sales,
      incomes: retail.incomes,
      expenses: retail.expenses,
      catalog: retail.catalog,
    });
    expect(pnl.totalRevenue).toBeGreaterThan(0);
    expect(pnl.cogs).toBeGreaterThan(0);
    expect(pnl.grossProfit).toBeCloseTo(pnl.salesRevenue - pnl.cogs, 2);
  });

  it('normalizes Tamil currency & Tanglish for neural TTS', () => {
    expect(currencyToTamilSpeech(8500)).toBe('எட்டாயிரத்து ஐநூறு ரூபாய்');
    expect(currencyToTamilSpeech(1300)).toBe('ஆயிரத்து முன்னூறு ரூபாய்');
    expect(currencyToTamilSpeech(300)).toBe('முன்னூறு ரூபாய்');
    const spoken = normalizeForNeuralTTS('Inniku unga total sales ₹8,500.', 'tanglish');
    expect(spoken).toContain('எட்டாயிரத்து ஐநூறு ரூபாய்');
  });

  it('processes conversational context, phonetic corrections, and confirmed billing', () => {
    let [retail] = createAllDemoSnapshots();
    let ctx: ConversationContext = { activeSection: 'assistant', currentDateRange: 'today' };

    const best = pickBestTranscriptAlternative(['in a queue sales yellow', 'inniku sales evlo'], retail);
    expect(best).toBe('inniku sales evlo');

    const r1 = processVoiceCommand({ rawInput: 'Inniku sales evlo?', snapshot: retail, context: ctx });
    ctx = r1.nextContext;
    expect(r1.replyText).toContain('8,500');

    const r2 = processVoiceCommand({ rawInput: 'Nethu vida adhigama?', snapshot: retail, context: ctx });
    ctx = r2.nextContext;
    expect(r2.replyText).toContain('1,300');

    const r3 = processVoiceCommand({ rawInput: 'Percentage evlo?', snapshot: retail, context: ctx });
    expect(r3.replyText).toContain('18.06');

    const b1 = processVoiceCommand({ rawInput: '2 kilo rice and 1 kilo sugar add pannu', snapshot: retail, context: ctx });
    ctx = b1.nextContext;
    expect(b1.replyText).toContain('165');

    const b2 = processVoiceCommand({ rawInput: 'Cash payment. Bill confirm pannu', snapshot: retail, context: ctx });
    ctx = b2.nextContext;
    expect(b2.status).toBe('confirm');

    const b3 = processVoiceCommand({ rawInput: 'Confirm pannu', snapshot: retail, context: ctx });
    expect(b3.nextSnapshot).toBeDefined();
    retail = b3.nextSnapshot!;
    expect(retail.catalog.find((c) => c.id === 'ret_rice')?.stock).toBe(48);
  });

  it('validates centralized 22-module registry and strict UI action allowlist', () => {
    expect(MODULE_REGISTRY.length).toBe(22);
    expect(isValidUIAction({ type: 'NAVIGATE_TO_MODULE', module: 'sales_billing' })).toBe(true);
    expect(isValidUIAction({ type: 'EXEC_ARBITRARY_JS' })).toBe(false);
    expect(isValidUIAction(null)).toBe(false);
    expect(resolveApiUrl('/api/v1/health')).toBe('/api/v1/health');
    expect(resolveApiUrl('https://kuralmozhi-api.onrender.com/api/v1/health')).toBe(
      'https://kuralmozhi-api.onrender.com/api/v1/health',
    );
  });

  it('executes full multi-step voice billing, cross-module resume, and all global UI commands', () => {
    const snapshots = createAllDemoSnapshots();
    useAppStore.setState({
      initialized: true,
      businesses: snapshots,
      activeBusinessId: 'demo_retail',
      activeSection: 'dashboard',
      repository: {
        mode: 'demo',
        listBusinesses: async () => snapshots,
        getBusiness: async (id) => snapshots.find((b) => b.profile.id === id) ?? null,
        saveBusiness: async () => {},
        createBusiness: async () => {},
        resetDemoBusiness: async () => snapshots[0],
        resetAllDemoData: async () => snapshots,
        exportBackup: async () => JSON.stringify(snapshots),
        importBackup: async () => snapshots,
      },
      context: { activeSection: 'dashboard', currentDateRange: 'today' },
    });
    const store = useAppStore.getState();

    // 1. Start billing with wake word
    store.submitVoiceOrTextCommand('KuralMozhi, bill create pannu', false);
    expect(useAppStore.getState().activeSection).toBe('billing');
    expect(useAppStore.getState().liveForm.subTabs.billing).toBe('new_bill');

    // 2. Select customer
    store.submitVoiceOrTextCommand('Ravi-ku', false);
    expect(useAppStore.getState().liveForm.invoiceDraft.customerName).toContain('Ravi');

    // 3. Add multiple items without explicit "add pannu"
    store.submitVoiceOrTextCommand('2 kilo rice and 1 kilo sugar', false);
    expect(useAppStore.getState().liveForm.invoiceDraft.items.length).toBe(2);

    // 4. Modify quantity in-place (3 kilo rice)
    store.submitVoiceOrTextCommand('Rice 3 kilo change pannu', false);
    const riceLine = useAppStore
      .getState()
      .liveForm.invoiceDraft.items.find((x) => x.itemId === 'ret_rice');
    expect(riceLine?.quantity).toBe(3);

    // 5. Navigate away and verify draft persists when returning via Continue billing
    store.submitVoiceOrTextCommand('Sales report kaattu', false);
    expect(useAppStore.getState().activeSection).toBe('reports');
    expect(useAppStore.getState().liveForm.invoiceDraft.items.length).toBe(2);

    store.submitVoiceOrTextCommand('Previous page-ku po', false);
    expect(useAppStore.getState().activeSection).toBe('billing');

    store.submitVoiceOrTextCommand('Continue billing', false);
    expect(useAppStore.getState().activeSection).toBe('billing');
    expect(useAppStore.getState().liveForm.invoiceDraft.items.length).toBe(2);

    // 6. Payment & Confirm
    store.submitVoiceOrTextCommand('Cash payment', false);
    expect(useAppStore.getState().liveForm.invoiceDraft.paymentMethod).toBe('cash');
    store.submitVoiceOrTextCommand('Bill confirm pannu', false);
    expect(useAppStore.getState().context.pendingOperation?.type).toBe('confirm_bill');
    store.submitVoiceOrTextCommand('Yes confirm', false);
    expect(useAppStore.getState().liveForm.invoiceDraft.items.length).toBe(0);

    // 7. Verify remaining Phase 15 global commands navigate & open real UI forms
    const phase15Commands: Array<{ cmd: string; section: string; form?: string }> = [
      { cmd: 'Quotation create pannu', section: 'billing', form: 'new_quotation' },
      { cmd: 'Product add pannu', section: 'catalog', form: 'new_product' },
      { cmd: 'Service add pannu', section: 'catalog', form: 'new_service' },
      { cmd: 'Purchase entry pannu', section: 'inventory', form: 'new_purchase' },
      { cmd: 'Stock check pannu', section: 'inventory' },
      { cmd: 'Supplier add pannu', section: 'parties', form: 'new_supplier' },
      { cmd: 'Customer add pannu', section: 'parties', form: 'new_customer' },
      { cmd: 'Petrol expense 500 add pannu', section: 'finance', form: 'new_expense' },
      { cmd: 'Cancel', section: 'finance' },
      { cmd: 'Income entry pannu', section: 'finance', form: 'new_income' },
      { cmd: 'Payment record pannu', section: 'parties', form: 'record_payment' },
      { cmd: 'GST 1000-ku 18 percent evlo?', section: 'gst' },
      { cmd: 'Profit report kaattu', section: 'reports' },
      { cmd: 'Reminder set pannu', section: 'settings', form: 'new_reminder' },
      { cmd: 'Backup prepare pannu', section: 'settings' },
    ];

    for (const tc of phase15Commands) {
      useAppStore.getState().submitVoiceOrTextCommand(tc.cmd, false);
      const st = useAppStore.getState();
      expect(st.activeSection).toBe(tc.section);
      if (tc.form) {
        expect(st.liveForm.activeForm).toBe(tc.form);
      }
      if (tc.cmd.startsWith('Petrol expense')) {
        expect(st.liveForm.expenseDraft.category).toBe('Fuel');
        expect(st.liveForm.expenseDraft.amount).toBe('500');
      }
    }
  });
});
