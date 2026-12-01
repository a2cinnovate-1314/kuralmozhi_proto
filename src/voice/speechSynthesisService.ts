import { resolveApiUrl } from '../config/api';
import type { LanguageCode } from '../types/business';
import { normalizeForNeuralTTS } from './tamilSpeechNormalizer';

export interface BackendVoiceDescriptor {
  id: string;
  name: string;
  locale: string;
  gender: string;
  provider: string;
  description: string;
}

export interface BackendVoiceHealth {
  reachable: boolean;
  provider: string;
  azureConfigured: boolean;
  edgeTtsAvailable: boolean;
  defaultTamilVoice: string;
  defaultEnglishVoice: string;
}

export interface VoiceAvailability {
  supported: boolean;
  voicesLoaded: boolean;
  hasTamilVoice: boolean;
  hasIndianEnglishVoice: boolean;
  hasNaturalVoice: boolean;
  activeVoiceLabel?: string;
  availableVoices: SpeechSynthesisVoice[];
  rankedVoices: SpeechSynthesisVoice[];
  tamilVoice?: SpeechSynthesisVoice;
  indianEnglishVoice?: SpeechSynthesisVoice;
  fallbackVoice?: SpeechSynthesisVoice;
}

export interface SpeakOptions {
  text: string;
  language: LanguageCode;
  rate?: number;
  pitch?: number;
  volume?: number;
  femaleVoiceId?: 'auto' | 'ta-IN-PallaviNeural' | 'en-IN-NeerjaNeural' | 'en-IN-NeerjaExpressiveNeural';
  preferredVoiceName?: string;
  neuralTtsEndpoint?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (err: string) => void;
}

export interface ITTSProvider {
  readonly id: 'neural-backend' | 'browser-speech';
  speak(options: SpeakOptions): Promise<{ voiceUsed: string; isNeural: boolean; fallbackNotice?: string }>;
  stop(): void;
}

export function isNaturalVoice(v: SpeechSynthesisVoice): boolean {
  const n = v.name.toLowerCase();
  return (
    n.includes('natural') ||
    n.includes('neural') ||
    n.includes('online') ||
    n.includes('google') ||
    n.includes('wavenet')
  );
}

function scoreVoice(v: SpeechSynthesisVoice): number {
  const n = v.name.toLowerCase();
  const l = v.lang.toLowerCase();
  let score = 0;

  if (n.includes('natural') || n.includes('neural')) score += 100;
  if (n.includes('online')) score += 60;
  if (n.includes('google')) score += 55;

  if (l === 'ta-in' || l.startsWith('ta')) score += 45;
  else if (l === 'en-in') score += 40;
  else if (l.startsWith('en-gb') || l.startsWith('en-us')) score += 20;
  else if (l.startsWith('en')) score += 10;

  if (n.includes('pallavi') || n.includes('neerja')) score += 40;
  if (n.includes('aria') || n.includes('jenny') || n.includes('sonia')) score += 15;
  if (n.includes('david') || n.includes('mark') || n.includes('ravi')) score -= 12;
  return score;
}

function splitIntoNaturalClauses(text: string): string[] {
  const parts = text
    .split(/(?<=[.!?])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [text];
}

function resolveNeuralVoiceId(
  language: LanguageCode,
  femaleVoiceId?: SpeakOptions['femaleVoiceId'],
): string {
  if (femaleVoiceId && femaleVoiceId !== 'auto') {
    return femaleVoiceId;
  }
  return language === 'en' ? 'en-IN-NeerjaNeural' : 'ta-IN-PallaviNeural';
}

class NeuralBackendTTSProvider implements ITTSProvider {
  readonly id = 'neural-backend' as const;
  private activeAudio: HTMLAudioElement | null = null;
  private abortController: AbortController | null = null;
  private blobCache = new Map<string, string>();

  stop(): void {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    if (this.activeAudio) {
      this.activeAudio.onended = null;
      this.activeAudio.onerror = null;
      this.activeAudio.pause();
      this.activeAudio.currentTime = 0;
      this.activeAudio = null;
    }
  }

  private resolveBaseUrl(customEndpoint?: string): string {
    const trimmed = customEndpoint?.trim();
    if (!trimmed) return resolveApiUrl('/api/voice');
    return trimmed.replace(/\/synthesize\/?$/, '').replace(/\/$/, '');
  }

  async speak(
    options: SpeakOptions,
  ): Promise<{ voiceUsed: string; isNeural: boolean; fallbackNotice?: string }> {
    this.stop();

    const voiceId = resolveNeuralVoiceId(options.language, options.femaleVoiceId);
    const speakLang: LanguageCode = voiceId.startsWith('ta-') ? 'ta' : options.language;
    const preparedText = normalizeForNeuralTTS(options.text, speakLang);
    const speed = options.rate ?? 0.96;
    const volume = options.volume ?? 1.0;
    const baseUrl = this.resolveBaseUrl(options.neuralTtsEndpoint);
    const cacheKey = `${voiceId}|${speed.toFixed(2)}|${preparedText}`;

    let audioUrl = this.blobCache.get(cacheKey);
    if (!audioUrl) {
      const controller = new AbortController();
      this.abortController = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 12000);

      try {
        const response = await fetch(`${baseUrl}/synthesize`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: preparedText,
            language: options.language,
            voice_id: voiceId,
            speed,
            volume,
            cacheable: true,
          }),
          signal: controller.signal,
        });

        window.clearTimeout(timeoutId);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const blob = await response.blob();
        if (blob.size < 100) {
          throw new Error('Empty audio payload');
        }
        audioUrl = URL.createObjectURL(blob);
        if (this.blobCache.size >= 40) {
          const oldestKey = this.blobCache.keys().next().value;
          if (oldestKey) {
            const oldUrl = this.blobCache.get(oldestKey);
            if (oldUrl) URL.revokeObjectURL(oldUrl);
            this.blobCache.delete(oldestKey);
          }
        }
        this.blobCache.set(cacheKey, audioUrl);
      } finally {
        window.clearTimeout(timeoutId);
        if (this.abortController === controller) {
          this.abortController = null;
        }
      }
    }

    await new Promise<void>((resolve, reject) => {
      const audio = new Audio(audioUrl);
      audio.volume = Math.max(0.1, Math.min(1.0, volume));
      this.activeAudio = audio;

      audio.onplay = () => {
        options.onStart?.();
      };
      audio.onended = () => {
        if (this.activeAudio === audio) this.activeAudio = null;
        options.onEnd?.();
        resolve();
      };
      audio.onerror = () => {
        if (this.activeAudio === audio) this.activeAudio = null;
        reject(new Error('Audio element playback error'));
      };
      audio.play().catch((err) => {
        if (this.activeAudio === audio) this.activeAudio = null;
        reject(err);
      });
    });

    return { voiceUsed: voiceId, isNeural: true };
  }
}

class BrowserSpeechTTSProvider implements ITTSProvider {
  readonly id = 'browser-speech' as const;

  stop(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  async speak(
    options: SpeakOptions,
  ): Promise<{ voiceUsed: string; isNeural: boolean; fallbackNotice?: string }> {
    this.stop();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      throw new Error('Browser SpeechSynthesis API is not supported.');
    }

    const avail = speechSynthesisService.getAvailability(options.preferredVoiceName);
    const preferredExact = options.preferredVoiceName
      ? avail.rankedVoices.find((v) => v.name === options.preferredVoiceName)
      : undefined;

    let chosenVoice: SpeechSynthesisVoice | undefined;
    let fallbackNotice: string | undefined;

    if (preferredExact) {
      chosenVoice = preferredExact;
    } else if (options.language === 'ta' || options.language === 'tanglish') {
      chosenVoice = avail.tamilVoice ?? avail.indianEnglishVoice ?? avail.fallbackVoice;
      if (!avail.tamilVoice) {
        fallbackNotice =
          'FastAPI Neural TTS is offline and no local Tamil voice is installed; using fallback browser voice.';
      }
    } else {
      chosenVoice = avail.indianEnglishVoice ?? avail.fallbackVoice;
    }

    const useTamilScript = Boolean(chosenVoice?.lang.toLowerCase().startsWith('ta'));
    const spokenPayload = normalizeForNeuralTTS(
      options.text,
      useTamilScript ? 'ta' : options.language === 'en' ? 'en' : 'en',
    );
    const clauses = splitIntoNaturalClauses(spokenPayload);
    const rate = options.rate ?? 0.96;
    const pitch = options.pitch ?? 1.04;
    const volume = options.volume ?? 1.0;

    await new Promise<void>((resolve) => {
      options.onStart?.();
      clauses.forEach((clause, idx) => {
        const utterance = new SpeechSynthesisUtterance(clause);
        if (chosenVoice) {
          utterance.voice = chosenVoice;
          utterance.lang = chosenVoice.lang;
        } else {
          utterance.lang = options.language === 'ta' ? 'ta-IN' : 'en-IN';
        }
        utterance.rate = rate;
        utterance.pitch = pitch;
        utterance.volume = volume;

        if (idx === clauses.length - 1) {
          utterance.onend = () => {
            options.onEnd?.();
            resolve();
          };
        }
        utterance.onerror = () => {
          options.onEnd?.();
          resolve();
        };
        window.speechSynthesis.speak(utterance);
      });
    });

    return {
      voiceUsed: chosenVoice?.name ?? 'System Default',
      isNeural: chosenVoice ? isNaturalVoice(chosenVoice) : false,
      fallbackNotice,
    };
  }
}

class SpeechSynthesisCoordinator {
  private readonly neuralProvider = new NeuralBackendTTSProvider();
  private readonly browserProvider = new BrowserSpeechTTSProvider();
  private isSpeakingFlag = false;
  private lastSpokenText = '';
  private lastLanguage: LanguageCode = 'tanglish';
  private activeBackendHealth: BackendVoiceHealth | null = null;
  private listeners = new Set<() => void>();

  isSupported(): boolean {
    return typeof window !== 'undefined' && ('Audio' in window || 'speechSynthesis' in window);
  }

  isSpeaking(): boolean {
    return this.isSpeakingFlag;
  }

  getLastSpokenText(): string {
    return this.lastSpokenText;
  }

  getLastBackendHealth(): BackendVoiceHealth | null {
    return this.activeBackendHealth;
  }

  async checkBackendHealth(endpointBase?: string): Promise<BackendVoiceHealth> {
    const base = (endpointBase?.trim() || resolveApiUrl('/api/voice')).replace(/\/synthesize\/?$/, '').replace(/\/$/, '');
    try {
      const res = await fetch(`${base}/health`, { method: 'GET' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        status: string;
        provider: string;
        azure_configured: boolean;
        edge_tts_available: boolean;
        default_tamil_voice: string;
        default_english_voice: string;
      };
      const health: BackendVoiceHealth = {
        reachable: true,
        provider: data.provider,
        azureConfigured: data.azure_configured,
        edgeTtsAvailable: data.edge_tts_available,
        defaultTamilVoice: data.default_tamil_voice,
        defaultEnglishVoice: data.default_english_voice,
      };
      this.activeBackendHealth = health;
      return health;
    } catch {
      const offline: BackendVoiceHealth = {
        reachable: false,
        provider: 'browser-fallback',
        azureConfigured: false,
        edgeTtsAvailable: false,
        defaultTamilVoice: 'ta-IN-PallaviNeural',
        defaultEnglishVoice: 'en-IN-NeerjaNeural',
      };
      this.activeBackendHealth = offline;
      return offline;
    }
  }

  async fetchBackendVoices(endpointBase?: string): Promise<BackendVoiceDescriptor[]> {
    const base = (endpointBase?.trim() || resolveApiUrl('/api/voice')).replace(/\/synthesize\/?$/, '').replace(/\/$/, '');
    try {
      const res = await fetch(`${base}/available`);
      if (!res.ok) return [];
      const data = (await res.json()) as { voices?: BackendVoiceDescriptor[] };
      return data.voices ?? [];
    } catch {
      return [];
    }
  }

  subscribeVoicesChanged(cb: () => void): () => void {
    this.listeners.add(cb);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = () => {
        this.listeners.forEach((fn) => fn());
      };
    }
    return () => {
      this.listeners.delete(cb);
    };
  }

  getAvailability(preferredVoiceName?: string): VoiceAvailability {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return {
        supported: false,
        voicesLoaded: false,
        hasTamilVoice: false,
        hasIndianEnglishVoice: false,
        hasNaturalVoice: false,
        availableVoices: [],
        rankedVoices: [],
      };
    }
    const voices = window.speechSynthesis.getVoices();
    const rankedVoices = [...voices].sort((a, b) => scoreVoice(b) - scoreVoice(a));
    const preferred = preferredVoiceName
      ? rankedVoices.find((v) => v.name === preferredVoiceName)
      : undefined;

    const tamilVoice =
      (preferred && preferred.lang.toLowerCase().startsWith('ta') ? preferred : undefined) ??
      rankedVoices.find((v) => v.lang.toLowerCase().startsWith('ta'));

    const indianEnglishVoice =
      preferred ??
      rankedVoices.find((v) => v.lang.toLowerCase() === 'en-in') ??
      rankedVoices.find((v) => v.name.toLowerCase().includes('india'));

    const fallbackVoice =
      preferred ??
      indianEnglishVoice ??
      rankedVoices.find((v) => v.lang.toLowerCase().startsWith('en')) ??
      rankedVoices[0];

    return {
      supported: true,
      voicesLoaded: voices.length > 0,
      hasTamilVoice: Boolean(tamilVoice),
      hasIndianEnglishVoice: Boolean(indianEnglishVoice),
      hasNaturalVoice: rankedVoices.some(isNaturalVoice),
      activeVoiceLabel: fallbackVoice?.name,
      availableVoices: voices,
      rankedVoices,
      tamilVoice,
      indianEnglishVoice,
      fallbackVoice,
    };
  }

  stop(): void {
    this.neuralProvider.stop();
    this.browserProvider.stop();
    this.isSpeakingFlag = false;
  }

  speak(options: SpeakOptions): { activeVoiceName: string } {
    this.lastSpokenText = options.text;
    this.lastLanguage = options.language;
    this.stop();

    const targetNeuralVoice = resolveNeuralVoiceId(options.language, options.femaleVoiceId);
    this.isSpeakingFlag = true;

    void this.neuralProvider
      .speak({
        ...options,
        onStart: () => {
          this.isSpeakingFlag = true;
          options.onStart?.();
        },
        onEnd: () => {
          this.isSpeakingFlag = false;
          options.onEnd?.();
        },
      })
      .catch(async () => {
        // Neural TTS backend unavailable or failed -> fall back cleanly to Browser SpeechSynthesis
        try {
          const fb = await this.browserProvider.speak({
            ...options,
            onStart: () => {
              this.isSpeakingFlag = true;
              options.onStart?.();
            },
            onEnd: () => {
              this.isSpeakingFlag = false;
              options.onEnd?.();
            },
          });
          if (fb.fallbackNotice) {
            options.onError?.(fb.fallbackNotice);
          }
        } catch (err) {
          this.isSpeakingFlag = false;
          options.onError?.(
            err instanceof Error ? err.message : 'Unable to play speech output.',
          );
          options.onEnd?.();
        }
      });

    return { activeVoiceName: targetNeuralVoice };
  }

  replay(options?: Omit<SpeakOptions, 'text' | 'language'>): boolean {
    if (!this.lastSpokenText) return false;
    this.speak({
      text: this.lastSpokenText,
      language: this.lastLanguage,
      ...options,
    });
    return true;
  }
}

export const speechSynthesisService = new SpeechSynthesisCoordinator();
