import { useState } from 'react';
import {
  Mic,
  MicOff,
  Radio,
  Send,
  Volume2,
  VolumeX,
  RotateCcw,
  Check,
  X,
  Sparkles,
} from 'lucide-react';
import { useActiveSnapshot, useAppStore } from '../../store/useAppStore';
import { RobotMascot } from '../ui/RobotMascot';
import { PastelBadge, PrimaryButton } from '../ui/Primitives';

export function GlobalVoiceBar() {
  const snapshot = useActiveSnapshot();
  const {
    robotState,
    isListening,
    isSpeaking,
    liveTranscript,
    audioLevel,
    smartShopMode,
    smartShopAwake,
    voiceNotice,
    context,
    conversation,
    activeSection,
    liveForm,
    startMic,
    stopMic,
    toggleSmartShopMode,
    stopSpeaking,
    replayLastSpeech,
    submitVoiceOrTextCommand,
    confirmPendingVoiceOperation,
    cancelPendingVoiceOperation,
    setActiveSection,
  } = useAppStore();

  const [textInput, setTextInput] = useState('');
  const lastAssistant = [...conversation].reverse().find((c) => c.role === 'assistant');

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    submitVoiceOrTextCommand(textInput.trim(), true);
    setTextInput('');
  };

  return (
    <div className="km-glass rounded-[22px] px-4 py-3 mb-5 border border-white/80">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Mini Robot + Live State + Spoken Reply */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            onClick={() => setActiveSection('assistant')}
            title="Open Full AI Voice Assistant"
            className="shrink-0 cursor-pointer hover:scale-105 transition-transform"
          >
            <RobotMascot state={robotState} audioLevel={audioLevel} size="sm" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-sm font-bold text-[#961F35]">
                KURALMOZHI
              </span>
              <PastelBadge tone="peach">
                {snapshot.profile.preferredLanguage === 'ta'
                  ? 'தமிழ்'
                  : snapshot.profile.preferredLanguage === 'tanglish'
                    ? 'Tanglish'
                    : 'English'}
              </PastelBadge>
              {smartShopMode && (
                <PastelBadge tone={smartShopAwake ? 'mint' : 'lavender'}>
                  <Radio className="w-3 h-3" />
                  {smartShopAwake ? 'Awake' : 'Smart Shop Standby ("Hey KuralMozhi")'}
                </PastelBadge>
              )}
              {isListening && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B74732]">
                  <span className="w-2 h-2 rounded-full bg-[#F47750] animate-ping" />
                  Mic Active
                </span>
              )}
              {liveForm.invoiceDraft.items.length > 0 && activeSection !== 'billing' && (
                <button
                  type="button"
                  onClick={() => setActiveSection('billing')}
                  className="inline-flex items-center gap-1 rounded-full bg-[#DCEEFF] text-[#1E5A96] px-2.5 py-0.5 text-[11px] font-semibold hover:bg-[#CBE3FF] cursor-pointer"
                >
                  Draft Bill ({liveForm.invoiceDraft.items.length}) · Resume
                </button>
              )}
            </div>

            <p className="text-xs sm:text-sm text-[#2C1814] truncate mt-0.5">
              {liveTranscript
                ? `Hearing: "${liveTranscript}"`
                : lastAssistant?.text || 'Tap the mic or type a command...'}
            </p>
            {voiceNotice && (
              <p className="text-[11px] text-[#9E1D2F] mt-0.5">{voiceNotice}</p>
            )}
          </div>
        </div>

        {/* Right: Mic, Smart Shop, TTS Controls, Manual Input */}
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSend} className="flex items-center gap-1.5 flex-1 sm:flex-initial">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder='Ask or command (e.g. "Inniku sales evlo?")'
              className="w-full sm:w-64 rounded-full border border-[#B74732]/20 bg-white/85 px-3.5 py-1.5 text-xs sm:text-sm text-[#2C1814] outline-none focus:border-[#961F35]"
            />
            <button
              type="submit"
              className="p-2 rounded-full bg-[#FFD6C2] text-[#961F35] hover:bg-[#F47750] hover:text-white transition-colors cursor-pointer"
              title="Send command"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          {isSpeaking ? (
            <PrimaryButton size="sm" variant="soft" onClick={stopSpeaking}>
              <VolumeX className="w-4 h-4" /> Stop
            </PrimaryButton>
          ) : (
            <button
              onClick={replayLastSpeech}
              className="p-2 rounded-full bg-white/80 border border-[#B74732]/15 text-[#6F554E] hover:text-[#961F35] cursor-pointer"
              title="Replay last spoken response"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={() => void toggleSmartShopMode()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              smartShopMode
                ? 'bg-[#E5DDFB] text-[#4F359B] ring-2 ring-[#4F359B]/25'
                : 'bg-white/80 text-[#6F554E] border border-[#B74732]/15 hover:bg-[#FFF8F2]'
            }`}
            title="Active-session wake word mode (Hey KuralMozhi)"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Smart Shop</span>
          </button>

          <button
            onClick={() => (isListening ? stopMic() : void startMic(false))}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              isListening
                ? 'bg-[#F47750] text-white shadow-[0_0_0_6px_rgba(244,119,80,0.22)]'
                : 'bg-[#961F35] text-white hover:bg-[#7D182B] shadow-md'
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{isListening ? 'Stop Mic' : 'Speak'}</span>
          </button>
        </div>
      </div>

      {/* Inline Pending Confirmation Strip (non-blocking) */}
      {context.pendingOperation && (
        <div className="mt-3 pt-3 border-t border-[#B74732]/15 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-[#FFF2D6]/60 rounded-2xl px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#2C1814]">
            <Volume2 className="w-4 h-4 text-[#B74732] shrink-0" />
            <span>
              <strong>Confirm:</strong> {context.pendingOperation.summary}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <PrimaryButton size="sm" variant="burgundy" onClick={confirmPendingVoiceOperation}>
              <Check className="w-3.5 h-3.5" /> Yes, Confirm
            </PrimaryButton>
            <PrimaryButton size="sm" variant="outline" onClick={cancelPendingVoiceOperation}>
              <X className="w-3.5 h-3.5" /> Cancel
            </PrimaryButton>
          </div>
        </div>
      )}
    </div>
  );
}
