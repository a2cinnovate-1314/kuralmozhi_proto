import { describe, expect, it } from 'vitest';
import { createAllDemoSnapshots } from '../data/demoSeed';
import type { ConversationContext } from '../types/business';
import { COMMAND_DATASET } from '../voice/commandDataset';
import { processVoiceCommand } from '../voice/intentEngine';

describe('JARVIS-Inspired Conversational Assistant & 250+ Command Dataset', () => {
  it('validates the structured command dataset has at least 250 entries with complete metadata', () => {
    expect(COMMAND_DATASET.length).toBeGreaterThanOrEqual(250);
    for (const entry of COMMAND_DATASET) {
      expect(entry.intentId.length).toBeGreaterThan(0);
      expect(entry.utterance.length).toBeGreaterThan(0);
      expect(['en', 'ta', 'tanglish']).toContain(entry.language);
      expect(Array.isArray(entry.requiredEntities)).toBe(true);
      expect(Array.isArray(entry.contextRequirements)).toBe(true);
      expect(entry.businessFunction.length).toBeGreaterThan(0);
      expect(entry.responseTemplates.length).toBeGreaterThan(0);
      expect(typeof entry.requiresConfirmation).toBe('boolean');
    }
  });

  it('handles casual English personality, non-repetitive responses, status, identity, and proactive briefing', () => {
    const [retail] = createAllDemoSnapshots();
    let ctx: ConversationContext = {
      activeSection: 'dashboard',
      currentIntent: 'GREETING',
      previousQuestion: 'offer_briefing',
      currentDateRange: 'today',
    };

    // Proactive greeting offer accepted via natural "Yes"
    const brief = processVoiceCommand({ rawInput: 'Yes', snapshot: retail, context: ctx });
    ctx = brief.nextContext;
    expect(brief.status).toBe('ok');
    expect(brief.replyText).toContain('8,500');
    expect(brief.replyText).toContain('28');
    expect(brief.replyText.toLowerCase()).toContain('gross profit');
    expect(brief.replyText.toLowerCase()).toContain('net profit');
    expect(brief.nextSnapshot).toBeUndefined(); // Never executes financial write

    // Assistant status & identity with non-repetitive varied phrasing
    const st1 = processVoiceCommand({ rawInput: 'Are you listening?', snapshot: retail, context: ctx });
    ctx = st1.nextContext;
    const st2 = processVoiceCommand({ rawInput: 'Can you hear me?', snapshot: retail, context: ctx });
    ctx = st2.nextContext;
    expect(st1.replyText).not.toBe(st2.replyText);

    const idRes = processVoiceCommand({ rawInput: 'Who are you?', snapshot: retail, context: ctx });
    ctx = idRes.nextContext;
    expect(idRes.replyText).toContain('KuralMozhi');
    expect(idRes.replyText).toContain('Sir');

    // Follow-up: What about yesterday?
    const yest = processVoiceCommand({ rawInput: 'What about yesterday?', snapshot: retail, context: ctx });
    ctx = yest.nextContext;
    expect(yest.replyText).toContain('7,200');

    // Attention & focus + short contextual follow-ups ("Are any products running low?" -> "Show me" -> "The first one")
    const att = processVoiceCommand({
      rawInput: 'Is there anything that needs my attention?',
      snapshot: retail,
      context: ctx,
    });
    ctx = att.nextContext;
    expect(att.replyText).toContain('Refined Sugar');

    const firstOne = processVoiceCommand({
      rawInput: 'The first one',
      snapshot: retail,
      context: ctx,
    });
    ctx = firstOne.nextContext;
    expect(firstOne.replyText).toContain('Refined Sugar');

    const showMe = processVoiceCommand({
      rawInput: 'Show me',
      snapshot: retail,
      context: ctx,
    });
    expect(showMe.navigateTo).toBe('inventory');

    // Conversation control & farewell
    const pause = processVoiceCommand({ rawInput: 'Wait a minute', snapshot: retail, context: ctx });
    expect(pause.pauseMicStandby).toBe(true);

    const stopSpk = processVoiceCommand({ rawInput: 'Stop speaking', snapshot: retail, context: ctx });
    expect(stopSpk.stopSpeakingNow).toBe(true);

    const bye = processVoiceCommand({ rawInput: 'Goodbye', snapshot: retail, context: ctx });
    expect(bye.pauseMicStandby).toBe(true);
  });

  it('handles full English, Tamil, and Tanglish business intelligence & billing conversations with safe confirmations', () => {
    let [retail] = createAllDemoSnapshots();
    let ctx: ConversationContext = { activeSection: 'dashboard', currentDateRange: 'today' };

    // Global application control commands
    for (const navCase of [
      { cmd: 'Open the dashboard', section: 'dashboard' },
      { cmd: 'Create a purchase order', section: 'inventory' },
      { cmd: 'Show the GST report', section: 'gst' },
      { cmd: 'Open the calculator', section: 'reports' },
      { cmd: 'Show monthly reports', section: 'reports' },
      { cmd: 'Open settings', section: 'settings' },
      { cmd: 'Go home', section: 'dashboard' },
    ] as const) {
      const r = processVoiceCommand({ rawInput: navCase.cmd, snapshot: retail, context: ctx });
      expect(r.navigateTo, navCase.cmd).toBe(navCase.section);
      ctx = r.nextContext;
    }

    // Best selling, cash balance, close window
    const best = processVoiceCommand({
      rawInput: 'What are our best-selling products?',
      snapshot: retail,
      context: ctx,
    });
    expect(best.replyText.length).toBeGreaterThan(10);

    const cash = processVoiceCommand({
      rawInput: 'What is our current cash balance?',
      snapshot: retail,
      context: ctx,
    });
    expect(cash.replyText).toContain('₹');

    const closeWin = processVoiceCommand({
      rawInput: 'Close this window',
      snapshot: retail,
      context: ctx,
    });
    expect(closeWin.uiActions?.[0]?.type).toBe('CLOSE_MODAL');

    // Bilingual Tamil & Tanglish language switch while preserving billing context
    const billStart = processVoiceCommand({ rawInput: 'Create a new bill', snapshot: retail, context: ctx });
    ctx = billStart.nextContext;
    expect(billStart.navigateTo).toBe('billing');

    const swTa = processVoiceCommand({ rawInput: 'Speak in Tamil', snapshot: retail, context: ctx });
    expect(swTa.switchLanguageTo).toBe('ta');
    retail = { ...retail, profile: { ...retail.profile, preferredLanguage: 'ta' } };

    // Customer & items in contextual session
    const rCust = processVoiceCommand({ rawInput: 'Ravi', snapshot: retail, context: ctx });
    ctx = rCust.nextContext;
    expect(rCust.nextContext.draftBill?.customerName).toContain('Ravi');

    const rAdd = processVoiceCommand({ rawInput: 'Add 2 kg rice', snapshot: retail, context: ctx });
    ctx = rAdd.nextContext;
    expect(ctx.draftBill?.items[0].quantity).toBe(2);

    const rMore = processVoiceCommand({ rawInput: 'Add two more', snapshot: retail, context: ctx });
    ctx = rMore.nextContext;
    expect(ctx.draftBill?.items[0].quantity).toBe(4);

    const rTot = processVoiceCommand({ rawInput: 'How much is the total?', snapshot: retail, context: ctx });
    expect(rTot.replyText).toContain('₹');

    // Request confirmation, then ask an unrelated question so lastAssistantSpeech changes:
    // generic "Yes" MUST NOT blindly authorize the older pending financial commit!
    const rPay = processVoiceCommand({ rawInput: 'Cash payment', snapshot: retail, context: ctx });
    ctx = rPay.nextContext;
    expect(rPay.status).toBe('confirm');

    const interruption = processVoiceCommand({ rawInput: 'Are you ready?', snapshot: retail, context: ctx });
    ctx = interruption.nextContext;

    const genericYesAfterInterruption = processVoiceCommand({ rawInput: 'Yes', snapshot: retail, context: ctx });
    expect(genericYesAfterInterruption.nextSnapshot).toBeUndefined();
    expect(genericYesAfterInterruption.status).toBe('confirm');

    // Explicit "Confirm" commits cleanly
    const explicitConfirm = processVoiceCommand({ rawInput: 'Confirm', snapshot: retail, context: ctx });
    expect(explicitConfirm.nextSnapshot).toBeDefined();
    expect(explicitConfirm.nextSnapshot!.catalog.find((c) => c.id === 'ret_rice')?.stock).toBe(46);
  });
});
