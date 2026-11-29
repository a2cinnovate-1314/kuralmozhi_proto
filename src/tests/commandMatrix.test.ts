import { describe, expect, it } from 'vitest';
import { createAllDemoSnapshots } from '../data/demoSeed';
import type { ConversationContext, NavSectionId } from '../types/business';
import { processVoiceCommand } from '../voice/intentEngine';

interface MatrixEntry {
  moduleName: string;
  expectedSection?: NavSectionId;
  expectedStatus?: Array<'ok' | 'clarify' | 'confirm'>;
  commands: string[];
}

/**
 * 22-module × 5 natural variations command coverage matrix (110 commands)
 * covering Tamil, Tanglish, and Indian English phrasing.
 */
const COMMAND_COVERAGE_MATRIX: MatrixEntry[] = [
  {
    moduleName: 'Dashboard',
    expectedSection: 'dashboard',
    commands: [
      'Dashboard open pannu',
      'Open dashboard',
      'Home page kaattu',
      'Inniku summary sollu',
      'Show dashboard',
    ],
  },
  {
    moduleName: 'AI Assistant',
    expectedSection: 'assistant',
    commands: [
      'KuralMozhi help pannu',
      'Assistant open pannu',
      'Voice page kaattu',
      'Open assistant',
      'Vanakkam',
    ],
  },
  {
    moduleName: 'Sales & Billing',
    expectedSection: 'billing',
    commands: [
      'Bill create pannu',
      'Bill podu',
      'Oru bill ready pannu',
      'New invoice open pannu',
      'பில் போடு',
      'Create a bill',
    ],
  },
  {
    moduleName: 'Products & Services',
    expectedSection: 'catalog',
    commands: [
      'Product add pannu',
      'New product create pannu',
      'Service add pannu',
      'Products page kaattu',
      'Open catalog',
    ],
  },
  {
    moduleName: 'Purchases',
    expectedSection: 'inventory',
    commands: [
      'Purchase entry podu',
      'Purchase entry pannu',
      'Add purchase',
      'Purchases list kaattu',
      'Open purchases',
    ],
  },
  {
    moduleName: 'Inventory',
    expectedSection: 'inventory',
    commands: [
      'Rice stock kaattu',
      'Inventory page kaattu',
      'Low stock items sollu',
      'Stock check pannu',
      'Open inventory',
    ],
  },
  {
    moduleName: 'Customers',
    expectedSection: 'parties',
    commands: [
      'Ravi details kaattu',
      'Customer add pannu',
      'Customers page open pannu',
      'Open customers',
      'Ravi balance sollu',
    ],
  },
  {
    moduleName: 'Suppliers',
    expectedSection: 'parties',
    commands: [
      'Supplier add pannu',
      'Add supplier',
      'Suppliers page kaattu',
      'Open suppliers',
      'Murugan Agro balance evlo',
    ],
  },
  {
    moduleName: 'Payments',
    commands: [
      'Payment record pannu',
      'Record payment',
      'Payments page kaattu',
      'Open payments',
      'Pending customer payments sollu',
    ],
  },
  {
    moduleName: 'Income',
    commands: [
      'Income add pannu',
      'Income entry podu',
      'Income page kaattu',
      'Open income',
      'Total income evlo',
    ],
  },
  {
    moduleName: 'Expenses',
    commands: [
      'Petrol expense 300 add pannu',
      'Transport expense 250 add pannu',
      'Expenses page kaattu',
      'Open expenses',
      'Inniku expenses evlo',
    ],
  },
  {
    moduleName: 'Accounts & Ledger',
    expectedSection: 'finance',
    commands: [
      'Ledger kaattu',
      'Accounts page open pannu',
      'Trial balance kaattu',
      'Open ledger',
      'Show accounts',
    ],
  },
  {
    moduleName: 'Cash & Bank',
    expectedSection: 'finance',
    commands: [
      'Cash balance sollu',
      'Bank balance sollu',
      'Cash and bank open pannu',
      'Cashbook kaattu',
      'Show bank',
    ],
  },
  {
    moduleName: 'GST & Tax',
    expectedSection: 'gst',
    commands: [
      'GST calculate pannu',
      'GST 1000-ku 18 percent evlo?',
      '1180 rupees reverse GST remove pannu',
      'GSTR-1 kaattu',
      'Open GST calculator',
    ],
  },
  {
    moduleName: 'Profit & Loss',
    commands: [
      'Inniku profit evlo',
      'Profit report kaattu',
      'Profit and loss sollu',
      'Net profit evlo?',
      'Monthly profit and loss report kaattu',
    ],
  },
  {
    moduleName: 'Quotations',
    expectedSection: 'billing',
    commands: [
      'Quotation create pannu',
      'New quotation open pannu',
      'Quotations page kaattu',
      'Open quotations',
      'Estimate create pannu',
    ],
  },
  {
    moduleName: 'Reports',
    expectedSection: 'reports',
    commands: [
      'Monthly report kaattu',
      'Sales report kaattu',
      'Inventory report generate pannu',
      'Reports page open pannu',
      'Open monthly reports',
    ],
  },
  {
    moduleName: 'Calculator',
    commands: [
      'Calculator open pannu',
      'Open calculator',
      'Calculate 500 plus 250',
      '1000 rupees 15 percent discount calculate pannu',
      'Purchase price 400 selling price 500 margin evlo',
    ],
  },
  {
    moduleName: 'Staff',
    expectedSection: 'settings',
    commands: [
      'Staff details kaattu',
      'Staff page open pannu',
      'Staff list sollu',
      'Staff add pannu',
      'Open staff',
    ],
  },
  {
    moduleName: 'Reminders',
    expectedSection: 'settings',
    commands: [
      'Reminder set pannu',
      'Add reminder',
      'Reminders page kaattu',
      'Alerts open pannu',
      'Open reminders',
    ],
  },
  {
    moduleName: 'Settings',
    expectedSection: 'settings',
    commands: [
      'Settings open pannu',
      'Settings page kaattu',
      'Open settings',
      'Tamil-la pesu',
      'English-la pesu',
    ],
  },
  {
    moduleName: 'Security & Backup',
    expectedSection: 'settings',
    commands: [
      'Backup prepare pannu',
      'Prepare backup',
      'Backup page open pannu',
      'Open security',
      'Security settings open pannu',
    ],
  },
];

describe('22-Module Client Demo Command Coverage Matrix (110+ Commands)', () => {
  it('recognizes at least 5 natural command variations across every single one of the 22 modules', () => {
    const [retail] = createAllDemoSnapshots();
    const baseCtx: ConversationContext = { activeSection: 'dashboard', currentDateRange: 'today' };

    let totalTested = 0;
    for (const entry of COMMAND_COVERAGE_MATRIX) {
      expect(entry.commands.length).toBeGreaterThanOrEqual(5);
      for (const cmd of entry.commands) {
        const res = processVoiceCommand({ rawInput: cmd, snapshot: retail, context: baseCtx });
        expect(res.replyText.length, `Command "${cmd}" returned empty reply`).toBeGreaterThan(3);
        expect(res.replyText, `Command "${cmd}" (${entry.moduleName}) fell through to unrecognized fallback`).not.toContain('did not understand');
        expect(res.replyText, `Command "${cmd}" (${entry.moduleName}) fell through to unrecognized fallback`).not.toContain('adhu puriyala');
        expect(res.status, `Command "${cmd}" (${entry.moduleName}) errored: ${res.replyText}`).not.toBe('error');
        totalTested += 1;
      }
    }
    expect(totalTested).toBeGreaterThanOrEqual(110);
  });

  it('executes complete Section 6 voice-based form filling & follow-up conversation reliably', () => {
    let [retail] = createAllDemoSnapshots();
    let ctx: ConversationContext = { activeSection: 'dashboard', currentDateRange: 'today' };

    // Single-shot simultaneous customer + quantity + item + bill from dashboard
    const r1 = processVoiceCommand({
      rawInput: 'Ravi-ku rendu kilo rice bill podu',
      snapshot: retail,
      context: ctx,
    });
    ctx = r1.nextContext;
    expect(r1.navigateTo).toBe('billing');
    expect(ctx.draftBill?.customerName).toContain('Ravi');
    expect(ctx.draftBill?.items.find((i) => i.itemId === 'ret_rice')?.quantity).toBe(2);

    // Follow-up: Innum rendu add pannu -> adds 2 more kg rice (total 4 kg)
    const r2 = processVoiceCommand({
      rawInput: 'Innum rendu add pannu',
      snapshot: retail,
      context: ctx,
    });
    ctx = r2.nextContext;
    expect(ctx.draftBill?.items.find((i) => i.itemId === 'ret_rice')?.quantity).toBe(4);

    // Follow-up: Sugar oru kilo add pannu
    const r3 = processVoiceCommand({
      rawInput: 'Sugar oru kilo add pannu',
      snapshot: retail,
      context: ctx,
    });
    ctx = r3.nextContext;
    expect(ctx.draftBill?.items.length).toBe(2);

    // Follow-up: Last item remove pannu -> removes sugar
    const r4 = processVoiceCommand({
      rawInput: 'Last item remove pannu',
      snapshot: retail,
      context: ctx,
    });
    ctx = r4.nextContext;
    expect(ctx.draftBill?.items.length).toBe(1);

    // Follow-up: Ambiguous quantity change asks clarification instead of guessing
    const rClarify = processVoiceCommand({
      rawInput: 'Quantity change pannu',
      snapshot: retail,
      context: ctx,
    });
    expect(rClarify.status).toBe('clarify');

    // Follow-up: Explicit quantity change to 2 kg rice
    const r5 = processVoiceCommand({
      rawInput: 'Rice quantity 2 kilo change pannu',
      snapshot: retail,
      context: ctx,
    });
    ctx = r5.nextContext;
    expect(ctx.draftBill?.items[0].quantity).toBe(2);

    // Follow-up: Cash payment + Confirm pannu -> requires explicit confirmation before DB mutation
    const r6 = processVoiceCommand({
      rawInput: 'Cash payment',
      snapshot: retail,
      context: ctx,
    });
    ctx = r6.nextContext;
    expect(r6.status).toBe('confirm');
    expect(r6.nextSnapshot).toBeUndefined();

    // Execute confirmation -> mutates stock & sales
    const r7 = processVoiceCommand({
      rawInput: 'Confirm pannu',
      snapshot: retail,
      context: ctx,
    });
    expect(r7.status).toBe('ok');
    expect(r7.nextSnapshot).toBeDefined();
    retail = r7.nextSnapshot!;
    expect(retail.catalog.find((c) => c.id === 'ret_rice')?.stock).toBe(48);
  });
});
