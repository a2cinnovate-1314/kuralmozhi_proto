import type { LanguageCode } from '../types/business';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onaudiostart: (() => void) | null;
  onsoundstart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export type MicPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';

export interface RecognitionCallbacks {
  language: LanguageCode;
  inputLangMode?: 'auto' | 'en-IN' | 'ta-IN';
  micSensitivity?: 'low' | 'balanced' | 'high';
  inactivityTimeoutSec?: number;
  continuous: boolean;
  smartShopStandby?: boolean;
  wakePhrase?: string;
  onInterim: (text: string) => void;
  onFinal: (text: string, isWakeTrigger: boolean, alternatives: string[]) => void;
  onAudioLevel?: (level: number) => void;
  onStateChange: (listening: boolean) => void;
  onError: (code: string, friendlyMessage: string) => void;
}

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function getRecognitionLangTag(
  language: LanguageCode,
  override?: 'auto' | 'en-IN' | 'ta-IN',
): string {
  if (override && override !== 'auto') return override;
  if (language === 'ta') return 'ta-IN';
  // en-IN captures English and Tanglish cleanly without forcing Tamil-script-only decoding
  return 'en-IN';
}

export function matchesWakePhrase(transcript: string, wakePhrase = 'hey kuralmozhi'): boolean {
  const norm = transcript.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const variants = [
    wakePhrase.toLowerCase(),
    'hey kuralmozhi',
    'hey kural mozhi',
    'hi kuralmozhi',
    'kuralmozhi',
    'kural mozhi',
    'ok kuralmozhi',
    'coral modi',
    'coral mozhi',
    'kural mori',
    'குரல்மொழி',
  ];
  return variants.some((v) => norm.includes(v) || transcript.includes('குரல்மொழி'));
}

class SpeechRecognitionService {
  private recognition: SpeechRecognitionLike | null = null;
  private isListening = false;
  private suppressedForTts = false;
  private resumeAfterTtsTimer: number | null = null;
  private silenceTimer: number | null = null;
  private activeCallbacks: RecognitionCallbacks | null = null;
  private shouldRestart = false;
  private lastFinalSignature = '';
  private lastFinalAt = 0;

  private detachAndStop(rec: SpeechRecognitionLike | null, mode: 'abort' | 'stop'): void {
    if (!rec) return;
    rec.onstart = null;
    rec.onaudiostart = null;
    rec.onsoundstart = null;
    rec.onspeechstart = null;
    rec.onspeechend = null;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try {
      if (mode === 'abort') rec.abort();
      else rec.stop();
    } catch {
      // ignore already stopped instances
    }
  }

  private resetSilenceTimer(callbacks: RecognitionCallbacks): void {
    if (this.silenceTimer !== null) {
      window.clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (!callbacks.continuous) {
      this.silenceTimer = window.setTimeout(() => {
        if (this.isListening && this.recognition) {
          this.detachAndStop(this.recognition, 'stop');
          this.recognition = null;
          this.isListening = false;
          callbacks.onInterim('');
          callbacks.onAudioLevel?.(0);
          callbacks.onStateChange(false);
          callbacks.onError('no-speech', 'No speech detected. Tap the mic and try again.');
        }
      }, (callbacks.inactivityTimeoutSec ?? 15) * 1000);
    }
  }

  isSupported(): boolean {
    return getRecognitionCtor() !== null;
  }

  getListening(): boolean {
    return this.isListening;
  }

  async checkMicPermission(): Promise<MicPermissionState> {
    if (!this.isSupported()) return 'unsupported';
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const res = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        if (res.state === 'granted' || res.state === 'denied' || res.state === 'prompt') {
          return res.state;
        }
      }
    } catch {
      // Safari/some browsers don't support permissions.query('microphone')
    }
    return 'prompt';
  }

  async start(callbacks: RecognitionCallbacks): Promise<boolean> {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      callbacks.onError(
        'unsupported',
        'Web Speech Recognition is not supported in this browser. Please use Chrome/Edge or type your command below.',
      );
      return false;
    }

    const perm = await this.checkMicPermission();
    if (perm === 'denied') {
      callbacks.onError(
        'not-allowed',
        'Microphone permission was denied. Allow microphone access in your browser address bar to talk to KuralMozhi.',
      );
      return false;
    }

    this.activeCallbacks = callbacks;
    this.shouldRestart = callbacks.continuous;

    // Start SpeechRecognition directly without holding a competing getUserMedia stream
    // so Windows/Bluetooth microphones retain full recognition clarity.
    this.spawnRecognitionInstance(Ctor, callbacks);
    return true;
  }

  private spawnRecognitionInstance(Ctor: SpeechRecognitionCtor, callbacks: RecognitionCallbacks): void {
    if (this.suppressedForTts) return;

    this.detachAndStop(this.recognition, 'abort');
    this.recognition = null;

    const rec = new Ctor();
    rec.continuous = callbacks.continuous;
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    rec.lang = getRecognitionLangTag(callbacks.language, callbacks.inputLangMode);

    rec.onstart = () => {
      if (this.recognition !== rec) return;
      this.isListening = true;
      this.resetSilenceTimer(callbacks);
      callbacks.onAudioLevel?.(0.18);
      callbacks.onStateChange(true);
    };

    rec.onaudiostart = () => {
      if (this.recognition !== rec) return;
      callbacks.onAudioLevel?.(0.28);
    };

    rec.onsoundstart = () => {
      if (this.recognition !== rec) return;
      this.resetSilenceTimer(callbacks);
      callbacks.onAudioLevel?.(0.45);
    };

    rec.onspeechstart = () => {
      if (this.recognition !== rec) return;
      this.resetSilenceTimer(callbacks);
      callbacks.onAudioLevel?.(0.75);
    };

    rec.onspeechend = () => {
      if (this.recognition !== rec) return;
      callbacks.onAudioLevel?.(0.15);
    };

    rec.onresult = (ev) => {
      if (this.recognition !== rec || this.suppressedForTts) return;
      this.resetSilenceTimer(callbacks);

      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const alternatives: string[] = [];
        for (let a = 0; a < res.length; a++) {
          const altText = res[a]?.transcript?.trim();
          if (altText && !alternatives.includes(altText)) {
            alternatives.push(altText);
          }
        }
        const transcript = alternatives[0] ?? '';
        if (!transcript) continue;

        if (res.isFinal) {
          const confidence = res[0]?.confidence ?? 1;
          const minConf =
            callbacks.micSensitivity === 'low'
              ? 0.45
              : callbacks.micSensitivity === 'balanced'
                ? 0.22
                : 0;
          if (confidence > 0 && confidence < minConf && transcript.split(' ').length <= 2) {
            continue;
          }
          const now = Date.now();
          const sig = transcript.toLowerCase();
          if (sig === this.lastFinalSignature && now - this.lastFinalAt < 1200) {
            continue;
          }
          this.lastFinalSignature = sig;
          this.lastFinalAt = now;

          const isWake = alternatives.some((alt) => matchesWakePhrase(alt, callbacks.wakePhrase));
          callbacks.onInterim('');
          callbacks.onAudioLevel?.(0.12);
          callbacks.onFinal(transcript, isWake, alternatives);
        } else {
          interim += (interim ? ' ' : '') + transcript;
          callbacks.onAudioLevel?.(0.65);
        }
      }
      if (interim) {
        callbacks.onInterim(interim);
      }
    };

    rec.onerror = (ev) => {
      if (this.recognition !== rec) return;
      if (ev.error === 'aborted' || ev.error === 'no-speech') {
        return;
      }
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        this.shouldRestart = false;
        this.stop();
        callbacks.onError(
          ev.error,
          'Microphone access is blocked. Please enable microphone permission and try again.',
        );
        return;
      }
      if (ev.error === 'network') {
        callbacks.onError(
          'network',
          'Browser speech recognition requires an active internet connection. Use manual text input anytime.',
        );
        return;
      }
      if (ev.error === 'audio-capture') {
        callbacks.onError(
          'audio-capture',
          'No active microphone was found or another app is using it. Check your mic or type below.',
        );
        return;
      }
      callbacks.onError(ev.error, `Speech recognition issue: ${ev.error}`);
    };

    rec.onend = () => {
      if (this.recognition !== rec) return;
      if (this.silenceTimer !== null) {
        window.clearTimeout(this.silenceTimer);
        this.silenceTimer = null;
      }
      this.isListening = false;
      callbacks.onAudioLevel?.(0);
      callbacks.onStateChange(false);
      if (this.shouldRestart && !this.suppressedForTts && this.activeCallbacks) {
        window.setTimeout(() => {
          if (this.shouldRestart && !this.suppressedForTts && this.activeCallbacks) {
            const NextCtor = getRecognitionCtor();
            if (NextCtor) this.spawnRecognitionInstance(NextCtor, this.activeCallbacks);
          }
        }, 200);
      }
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      // already started
    }
  }

  pauseForTts(): void {
    this.suppressedForTts = true;
    if (this.resumeAfterTtsTimer !== null) {
      window.clearTimeout(this.resumeAfterTtsTimer);
      this.resumeAfterTtsTimer = null;
    }
    if (this.silenceTimer !== null) {
      window.clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    this.detachAndStop(this.recognition, 'abort');
    this.recognition = null;
    this.isListening = false;
    this.activeCallbacks?.onAudioLevel?.(0);
    this.activeCallbacks?.onStateChange(false);
  }

  resumeAfterTts(): void {
    if (this.resumeAfterTtsTimer !== null) {
      window.clearTimeout(this.resumeAfterTtsTimer);
    }
    this.resumeAfterTtsTimer = window.setTimeout(() => {
      this.suppressedForTts = false;
      if (this.shouldRestart && this.activeCallbacks) {
        const Ctor = getRecognitionCtor();
        if (Ctor) this.spawnRecognitionInstance(Ctor, this.activeCallbacks);
      }
    }, 350);
  }

  stop(): void {
    this.shouldRestart = false;
    this.suppressedForTts = false;
    this.activeCallbacks = null;
    if (this.resumeAfterTtsTimer !== null) {
      window.clearTimeout(this.resumeAfterTtsTimer);
      this.resumeAfterTtsTimer = null;
    }
    if (this.silenceTimer !== null) {
      window.clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    this.detachAndStop(this.recognition, 'stop');
    this.recognition = null;
    this.isListening = false;
  }
}

export const speechRecognitionService = new SpeechRecognitionService();
