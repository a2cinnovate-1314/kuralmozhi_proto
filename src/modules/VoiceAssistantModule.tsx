import { useEffect, useState } from 'react';
import {
  Mic,
  MicOff,
  Radio,
  Volume2,
  VolumeX,
  RotateCcw,
  Send,
  Trash2,
  Check,
  X,
  AlertCircle,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { useActiveSnapshot, useAppStore } from '../store/useAppStore';
import type { LanguageCode } from '../types/business';
import { speechRecognitionService } from '../voice/speechRecognitionService';
import {
  isNaturalVoice,
  speechSynthesisService,
  type BackendVoiceDescriptor,
  type BackendVoiceHealth,
} from '../voice/speechSynthesisService';
import { RobotMascot } from '../components/ui/RobotMascot';
import { GlassCard, PastelBadge, PrimaryButton, SectionHeader } from '../components/ui/Primitives';

const QUICK_COMMANDS: Array<{ label: string; cmd: string }> = [
  { label: 'Hey KuralMozhi', cmd: 'Hey KuralMozhi' },
  { label: 'Inniku sales evlo?', cmd: 'Inniku sales evlo?' },
  { label: 'Nethu vida adhigama?', cmd: 'Nethu vida adhigama?' },
  { label: 'Percentage evlo?', cmd: 'Percentage evlo?' },
  { label: '2 kilo rice & 1 kilo sugar', cmd: '2 kilo rice and 1 kilo sugar add pannu' },
  { label: 'Cash payment confirm', cmd: 'Cash payment. Bill confirm pannu' },
  { label: 'Transport 300 expense', cmd: 'Transport expense 300 rupees add pannu' },
  { label: 'Confirm pannu', cmd: 'Confirm pannu' },
  { label: 'Low stock sollu', cmd: 'Low stock products sollu' },
];

export function VoiceAssistantModule() {
  const snapshot = useActiveSnapshot();
  const {
    robotState,
    micPermission,
    isListening,
    isSpeaking,
    liveTranscript,
    audioLevel,
    smartShopMode,
    smartShopAwake,
    voiceNotice,
    conversation,
    context,
    startMic,
    stopMic,
    toggleSmartShopMode,
    stopSpeaking,
    replayLastSpeech,
    testVoice,
    submitVoiceOrTextCommand,
    confirmPendingVoiceOperation,
    cancelPendingVoiceOperation,
    clearConversation,
    updateProfile,
  } = useAppStore();

  const [manualText, setManualText] = useState('');
  const [showVoiceSettings, setShowVoiceSettings] = useState(true);
  const [voiceAvail, setVoiceAvail] = useState(() =>
    speechSynthesisService.getAvailability(snapshot.profile.voiceSettings.preferredVoiceName),
  );
  const [backendHealth, setBackendHealth] = useState<BackendVoiceHealth | null>(null);
  const [backendVoices, setBackendVoices] = useState<BackendVoiceDescriptor[]>([]);

  useEffect(() => {
    const refreshVoices = () =>
      setVoiceAvail(
        speechSynthesisService.getAvailability(snapshot.profile.voiceSettings.preferredVoiceName),
      );
    refreshVoices();
    const unsub = speechSynthesisService.subscribeVoicesChanged(refreshVoices);

    void speechSynthesisService
      .checkBackendHealth(snapshot.profile.voiceSettings.neuralTtsEndpoint)
      .then((h) => setBackendHealth(h));
    void speechSynthesisService
      .fetchBackendVoices(snapshot.profile.voiceSettings.neuralTtsEndpoint)
      .then((list) => setBackendVoices(list));

    return unsub;
  }, [
    snapshot.profile.voiceSettings.preferredVoiceName,
    snapshot.profile.voiceSettings.neuralTtsEndpoint,
  ]);

  const recognitionSupported = speechRecognitionService.isSupported();
  const vs = snapshot.profile.voiceSettings;

  const handleLangChange = async (lang: LanguageCode) => {
    await updateProfile({
      preferredLanguage: lang,
      voiceSettings: {
        ...vs,
        femaleVoiceId: lang === 'en' ? 'en-IN-NeerjaNeural' : 'ta-IN-PallaviNeural',
      },
    });
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualText.trim()) return;
    submitVoiceOrTextCommand(manualText.trim(), true);
    setManualText('');
  };

  const waveformBars = Array.from({ length: 14 }, (_, idx) => {
    const base = isListening ? 0.25 + audioLevel * 0.9 : isSpeaking ? 0.48 : 0.12;
    const mod = ((idx % 4) + 1) * 0.22;
    return Math.min(1, Math.max(0.12, base * mod));
  });

  return (
    <div className="space-y-5">
      <SectionHeader
        title="AI Voice Assistant"
        subtitle="Female Tamil & Indian English Neural Voice (Pallavi / Neerja) with real microphone & context memory"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {(['ta', 'tanglish', 'en'] as LanguageCode[]).map((code) => (
              <button
                key={code}
                onClick={() => void handleLangChange(code)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-all ${
                  snapshot.profile.preferredLanguage === code
                    ? 'bg-[#961F35] text-white'
                    : 'bg-white/80 text-[#6F554E] border border-[#B74732]/20'
                }`}
              >
                {code === 'ta' ? 'தமிழ்' : code === 'tanglish' ? 'Tanglish' : 'English'}
              </button>
            ))}
            <PrimaryButton size="sm" variant="soft" onClick={testVoice}>
              <Volume2 className="w-4 h-4" /> Voice Preview
            </PrimaryButton>
            <PrimaryButton
              size="sm"
              variant="outline"
              onClick={() => setShowVoiceSettings((v) => !v)}
            >
              <Sliders className="w-4 h-4" /> Voice Settings
            </PrimaryButton>
          </div>
        }
      />

      {/* Neural Voice Engine Status Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <GlassCard className="py-3 px-4 flex items-center justify-between">
          <span className="text-xs font-semibold text-[#6F554E]">Neural Voice Engine</span>
          <PastelBadge tone={backendHealth?.reachable ? 'mint' : 'amber'}>
            <Sparkles className="w-3 h-3" />
            {backendHealth?.reachable
              ? `${backendHealth.provider.toUpperCase()} (${vs.femaleVoiceId ?? 'ta-IN-PallaviNeural'})`
              : 'Browser Fallback Active'}
          </PastelBadge>
        </GlassCard>
        <GlassCard className="py-3 px-4 flex items-center justify-between">
          <span className="text-xs font-semibold text-[#6F554E]">Speech Recognition</span>
          <PastelBadge
            tone={
              !recognitionSupported
                ? 'danger'
                : micPermission === 'denied'
                  ? 'danger'
                  : 'mint'
            }
          >
            {recognitionSupported
              ? `Ready · Mic ${micPermission.toUpperCase()}`
              : 'Unsupported Browser'}
          </PastelBadge>
        </GlassCard>
        <GlassCard className="py-3 px-4 flex items-center justify-between">
          <span className="text-xs font-semibold text-[#6F554E]">Audio Controls</span>
          <div className="flex items-center gap-1.5">
            <PrimaryButton
              size="sm"
              variant="outline"
              onClick={stopSpeaking}
              disabled={!isSpeaking}
            >
              <VolumeX className="w-3.5 h-3.5" /> Stop
            </PrimaryButton>
            <PrimaryButton size="sm" variant="outline" onClick={replayLastSpeech}>
              <RotateCcw className="w-3.5 h-3.5" /> Replay
            </PrimaryButton>
          </div>
        </GlassCard>
      </div>

      {/* Collapsible Clean Voice Settings Card */}
      {showVoiceSettings && (
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-[#2C1814]">
                Female Neural Voice & Listening Settings
              </h3>
              <p className="text-xs text-[#6F554E]">
                Default Tamil female voice: Pallavi (`ta-IN-PallaviNeural`) · English: Neerja
                (`en-IN-NeerjaNeural`)
              </p>
            </div>
            <button
              onClick={() => setShowVoiceSettings(false)}
              className="text-xs font-semibold text-[#961F35] hover:underline cursor-pointer"
            >
              Hide Settings
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
            <label className="block space-y-1">
              <span className="font-semibold text-[#6F554E]">Female Neural Voice</span>
              <select
                value={vs.femaleVoiceId ?? 'ta-IN-PallaviNeural'}
                onChange={(e) =>
                  void updateProfile({
                    voiceSettings: {
                      ...vs,
                      femaleVoiceId: e.target.value as typeof vs.femaleVoiceId,
                    },
                  })
                }
                className="w-full rounded-xl border border-[#B74732]/20 bg-white px-2.5 py-2 font-semibold text-[#2C1814] outline-none"
              >
                {backendVoices.length > 0 ? (
                  backendVoices.map((bv) => (
                    <option key={bv.id} value={bv.id}>
                      {bv.name}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="ta-IN-PallaviNeural">Pallavi (Tamil Female Neural)</option>
                    <option value="en-IN-NeerjaNeural">Neerja (Indian English Female)</option>
                    <option value="en-IN-NeerjaExpressiveNeural">
                      Neerja Expressive (Female)
                    </option>
                  </>
                )}
                <option value="auto">Auto by Selected Language</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-[#6F554E]">
                Speaking Speed ({(vs.rate ?? 0.97).toFixed(2)}x)
              </span>
              <input
                type="range"
                min="0.7"
                max="1.35"
                step="0.05"
                value={vs.rate ?? 0.97}
                onChange={(e) =>
                  void updateProfile({
                    voiceSettings: { ...vs, rate: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#961F35] mt-2"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-[#6F554E]">
                Voice Volume ({Math.round((vs.volume ?? 1) * 100)}%)
              </span>
              <input
                type="range"
                min="0.1"
                max="1.0"
                step="0.05"
                value={vs.volume ?? 1.0}
                onChange={(e) =>
                  void updateProfile({
                    voiceSettings: { ...vs, volume: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#961F35] mt-2"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-[#6F554E]">Microphone Sensitivity</span>
              <select
                value={vs.micSensitivity ?? 'balanced'}
                onChange={(e) =>
                  void updateProfile({
                    voiceSettings: {
                      ...vs,
                      micSensitivity: e.target.value as 'low' | 'balanced' | 'high',
                    },
                  })
                }
                className="w-full rounded-xl border border-[#B74732]/20 bg-white px-2.5 py-2 font-semibold text-[#2C1814] outline-none"
              >
                <option value="high">High (Quiet Room / Soft Voice)</option>
                <option value="balanced">Balanced (Recommended)</option>
                <option value="low">Low (Noisy Shop Floor Filter)</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-[#6F554E]">Speech Recognition Dialect</span>
              <select
                value={vs.inputLangMode ?? 'auto'}
                onChange={(e) =>
                  void updateProfile({
                    voiceSettings: {
                      ...vs,
                      inputLangMode: e.target.value as 'auto' | 'en-IN' | 'ta-IN',
                    },
                  })
                }
                className="w-full rounded-xl border border-[#B74732]/20 bg-white px-2.5 py-2 font-semibold text-[#2C1814] outline-none"
              >
                <option value="auto">Auto (en-IN Tanglish / ta-IN Tamil)</option>
                <option value="en-IN">Tanglish & English (en-IN)</option>
                <option value="ta-IN">Tamil Script (ta-IN)</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-[#6F554E]">Browser Fallback Voice</span>
              <select
                value={vs.preferredVoiceName ?? ''}
                onChange={(e) =>
                  void updateProfile({
                    voiceSettings: {
                      ...vs,
                      preferredVoiceName: e.target.value || undefined,
                    },
                  })
                }
                className="w-full rounded-xl border border-[#B74732]/20 bg-white px-2.5 py-2 font-semibold text-[#2C1814] outline-none"
              >
                <option value="">
                  Auto ({voiceAvail.activeVoiceLabel ?? 'System Fallback'})
                </option>
                {voiceAvail.rankedVoices.map((v) => (
                  <option key={v.name} value={v.name}>
                    {isNaturalVoice(v) ? '★ Natural · ' : ''}
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col justify-center gap-2 pt-1">
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#2C1814]">
                <input
                  type="checkbox"
                  checked={vs.autoSpeak ?? true}
                  onChange={(e) =>
                    void updateProfile({
                      voiceSettings: { ...vs, autoSpeak: e.target.checked },
                    })
                  }
                  className="accent-[#961F35] w-4 h-4"
                />
                Auto-Response Voice Playback
              </label>
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#2C1814]">
                <input
                  type="checkbox"
                  checked={vs.continuousConversation ?? false}
                  onChange={(e) =>
                    void updateProfile({
                      voiceSettings: { ...vs, continuousConversation: e.target.checked },
                    })
                  }
                  className="accent-[#961F35] w-4 h-4"
                />
                Continuous Conversation Mode
              </label>
            </div>

            <div className="flex items-end">
              <PrimaryButton size="sm" variant="burgundy" className="w-full" onClick={testVoice}>
                <Volume2 className="w-4 h-4" /> Test Female Voice
              </PrimaryButton>
            </div>
          </div>
        </GlassCard>
      )}

      {/* Main Client-Approved Split Stage: Left Robot + Glowing Mic | Right Conversation Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Robot + Glowing Mic + Waveform + Smart Shop */}
        <GlassCard className="lg:col-span-5 flex flex-col items-center justify-between text-center bg-gradient-to-b from-[#FFFBF7]/95 via-[#FFEFE6]/85 to-[#FFD6C2]/65">
          <div className="w-full flex items-center justify-between">
            <PastelBadge tone={smartShopMode ? 'lavender' : 'peach'}>
              {smartShopMode
                ? smartShopAwake
                  ? 'Smart Shop: Listening'
                  : 'Smart Shop: Standby'
                : vs.continuousConversation
                  ? 'Continuous Mic'
                  : 'Manual Mic Mode'}
            </PastelBadge>
            <button
              onClick={() => void toggleSmartShopMode()}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                smartShopMode
                  ? 'bg-[#4F359B] text-white'
                  : 'bg-white/80 text-[#6F554E] border border-[#B74732]/20'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              {smartShopMode ? 'Stop Smart Shop' : 'Enable Smart Shop'}
            </button>
          </div>

          <div className="my-5">
            <RobotMascot state={robotState} audioLevel={audioLevel} size="lg" />
          </div>

          {/* Synchronized Live Waveform */}
          <div className="flex items-center justify-center gap-1.5 h-10 mb-4">
            {waveformBars.map((h, i) => (
              <div
                key={i}
                style={{ height: `${Math.round(h * 36)}px` }}
                className={`w-1.5 rounded-full transition-all duration-100 ${
                  isListening
                    ? 'bg-[#F47750]'
                    : isSpeaking
                      ? 'bg-[#961F35]'
                      : 'bg-[#B74732]/25'
                }`}
              />
            ))}
          </div>

          {/* Large Glowing Microphone Button */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => (isListening ? stopMic() : void startMic(Boolean(vs.continuousConversation)))}
              className={`w-20 h-20 rounded-full flex items-center justify-center text-white transition-all cursor-pointer ${
                isListening
                  ? 'bg-[#F47750] scale-105 shadow-[0_0_0_12px_rgba(244,119,80,0.24)]'
                  : 'bg-gradient-to-br from-[#B74732] to-[#961F35] shadow-[0_0_0_8px_rgba(244,119,80,0.16),0_16px_32px_-8px_rgba(150,31,53,0.5)] hover:scale-105'
              }`}
              aria-label={isListening ? 'Stop Listening' : 'Start Listening'}
            >
              {isListening ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
            </button>
          </div>

          <p className="text-xs font-semibold text-[#6F554E] mt-3 min-h-[20px]">
            {liveTranscript
              ? `Hearing: "${liveTranscript}"`
              : isSpeaking
                ? 'Speaking (mic paused to prevent echo)...'
                : isListening
                  ? smartShopMode && !smartShopAwake
                    ? `Say "${vs.wakePhrase}" to wake KuralMozhi...`
                    : 'Listening... speak naturally in Tamil, Tanglish, or English'
                  : 'Tap the glowing microphone or type below'}
          </p>

          {voiceNotice && (
            <div className="mt-2 flex items-start gap-2 text-left text-xs bg-[#FDE8EA] text-[#9E1D2F] rounded-xl p-2.5 w-full">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{voiceNotice}</span>
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-[#B74732]/12 w-full flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <PrimaryButton size="sm" variant="outline" onClick={stopSpeaking} disabled={!isSpeaking}>
                <VolumeX className="w-3.5 h-3.5" /> Stop Speaking
              </PrimaryButton>
              <PrimaryButton size="sm" variant="outline" onClick={replayLastSpeech}>
                <RotateCcw className="w-3.5 h-3.5" /> Replay
              </PrimaryButton>
            </div>
            <span className="text-[11px] text-[#9A7E77]">
              Active-session mic control
            </span>
          </div>
        </GlassCard>

        {/* Right: Dedicated Conversation Panel */}
        <GlassCard className="lg:col-span-7 flex flex-col h-[600px]">
          <div className="flex items-center justify-between pb-3 border-b border-[#B74732]/12">
            <div>
              <h2 className="font-display text-lg font-bold text-[#2C1814]">
                Conversation & Context
              </h2>
              <p className="text-xs text-[#6F554E]">
                Topic: {context.lastTopic ?? 'general'} · Draft items:{' '}
                {context.draftBill?.items.length ?? 0}
              </p>
            </div>
            <PrimaryButton size="sm" variant="outline" onClick={clearConversation}>
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </PrimaryButton>
          </div>

          <div className="flex-1 overflow-y-auto km-scrollbar py-4 space-y-3 pr-1">
            {conversation.map((turn) => (
              <div
                key={turn.id}
                className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                    turn.role === 'user'
                      ? 'bg-[#961F35] text-white rounded-br-sm'
                      : 'bg-[#FFF8F2] border border-[#B74732]/15 text-[#2C1814] rounded-bl-sm'
                  }`}
                >
                  <p className="leading-relaxed">{turn.text}</p>
                  {turn.dataCard && (
                    <div className="mt-2 p-2.5 rounded-xl bg-white/90 border border-[#B74732]/15 text-xs space-y-1">
                      <p className="font-bold text-[#961F35]">{turn.dataCard.title}</p>
                      {turn.dataCard.metrics?.map((m, idx) => (
                        <div key={idx} className="flex justify-between gap-4">
                          <span className="text-[#6F554E]">{m.label}</span>
                          <span className="font-semibold text-[#2C1814]">{m.value}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {context.pendingOperation && (
            <div className="mb-3 p-3 rounded-2xl bg-[#FFF2D6] border border-amber-400/40 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#2C1814]">
                Pending Approval: {context.pendingOperation.summary}
              </span>
              <div className="flex gap-2">
                <PrimaryButton size="sm" variant="burgundy" onClick={confirmPendingVoiceOperation}>
                  <Check className="w-3.5 h-3.5" /> Confirm
                </PrimaryButton>
                <PrimaryButton size="sm" variant="outline" onClick={cancelPendingVoiceOperation}>
                  <X className="w-3.5 h-3.5" /> Cancel
                </PrimaryButton>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5 pb-3">
            {QUICK_COMMANDS.map((qc) => (
              <button
                key={qc.label}
                onClick={() => submitVoiceOrTextCommand(qc.cmd, true)}
                className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FFD6C2]/65 text-[#961F35] hover:bg-[#FFD6C2] transition-colors cursor-pointer"
              >
                {qc.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSend} className="flex items-center gap-2 pt-2 border-t border-[#B74732]/12">
            <input
              type="text"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Type a Tamil, Tanglish, or English command..."
              className="flex-1 rounded-[14px] border border-[#B74732]/20 bg-white/90 px-4 py-2.5 text-sm outline-none focus:border-[#961F35]"
            />
            <PrimaryButton type="submit" variant="burgundy">
              <Send className="w-4 h-4" /> Send
            </PrimaryButton>
          </form>
        </GlassCard>
      </div>
    </div>
  );
}
