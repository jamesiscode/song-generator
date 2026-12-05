import type { ClassroomSettings } from './classroomSettings';

type Listener = (activeKey: string | null) => void;

export interface NaturalVoiceOption {
  id: string;
  apiName: 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';
  label: string;
}

export const GEMINI_TTS_VOICES: NaturalVoiceOption[] = [
  { id: 'gemini:Kore', apiName: 'Kore', label: 'Kore — Warm & Clear Female (Natural AI)' },
  { id: 'gemini:Zephyr', apiName: 'Zephyr', label: 'Zephyr — Bright & Friendly (Natural AI)' },
  { id: 'gemini:Puck', apiName: 'Puck', label: 'Puck — Lively & Expressive (Natural AI)' },
  { id: 'gemini:Charon', apiName: 'Charon', label: 'Charon — Steady & Calm Male (Natural AI)' },
  { id: 'gemini:Fenrir', apiName: 'Fenrir', label: 'Fenrir — Bold Storyteller Male (Natural AI)' },
];

const listeners = new Set<Listener>();
let currentActiveKey: string | null = null;
let requestSerial = 0;
let activeAudio: HTMLAudioElement | null = null;
let activeAbortController: AbortController | null = null;

const MAX_CACHE_ENTRIES = 80;
const ttsCache = new Map<string, string>();

function rememberCachedAudio(cacheKey: string, dataUrl: string) {
  if (ttsCache.has(cacheKey)) {
    ttsCache.delete(cacheKey);
  }
  ttsCache.set(cacheKey, dataUrl);
  if (ttsCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
}

function notifyListeners(nextKey: string | null) {
  currentActiveKey = nextKey;
  listeners.forEach((fn) => fn(nextKey));
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function isReadAloudSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    (typeof Audio !== 'undefined' || 'speechSynthesis' in window)
  );
}

export function subscribeSpeechState(listener: Listener): () => void {
  listeners.add(listener);
  listener(currentActiveKey);
  return () => {
    listeners.delete(listener);
  };
}

export function getEnglishVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  const all = window.speechSynthesis.getVoices();
  const english = all.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = english.length > 0 ? english : all;

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    const lang = v.lang.toLowerCase();
    let score = 0;

    if (
      name.includes('online (natural)') ||
      name.includes('natural') ||
      name.includes('neural') ||
      name.includes('siri') ||
      name.includes('enhanced') ||
      name.includes('premium')
    ) {
      score += 60;
    } else if (name.includes('google')) {
      score += 40;
    }

    if (
      name.includes('espeak') ||
      name.includes('microsoft david') ||
      name.includes('microsoft zira') ||
      name.includes('microsoft mark') ||
      name.includes('microsoft hazel') ||
      name.includes('microsoft george') ||
      name.includes('compact')
    ) {
      score -= 25;
    }

    if (lang === 'en-gb' || lang === 'en-us') score += 20;
    else if (lang === 'en-hk' || lang === 'en-au') score += 15;
    if (v.default) score += 8;
    if (
      name.includes('libby') ||
      name.includes('aria') ||
      name.includes('jenny') ||
      name.includes('ryan') ||
      name.includes('daniel') ||
      name.includes('samantha') ||
      name.includes('karen')
    ) {
      score += 12;
    }
    return score;
  };

  return [...pool].sort((a, b) => scoreVoice(b) - scoreVoice(a));
}

export function pickPreferredVoice(preferredVoiceURI: string): SpeechSynthesisVoice | null {
  if (!isSpeechSynthesisSupported()) return null;
  const allVoices = window.speechSynthesis.getVoices();
  if (
    preferredVoiceURI &&
    preferredVoiceURI !== 'browser:auto' &&
    !preferredVoiceURI.startsWith('gemini:')
  ) {
    const exact = allVoices.find((v) => v.voiceURI === preferredVoiceURI);
    if (exact) return exact;
  }
  const english = getEnglishVoices();
  return english[0] ?? null;
}

export function stopSpeaking(): void {
  requestSerial += 1;
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.src = '';
    } catch {
      // Ignore cleanup issues
    }
    activeAudio = null;
  }
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
  notifyListeners(null);
}

function speakWithBrowserVoice(
  key: string,
  cleanedText: string,
  settings: ClassroomSettings,
  expectedSerial: number
): void {
  if (expectedSerial !== requestSerial) return;
  if (!isSpeechSynthesisSupported()) {
    notifyListeners(null);
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleanedText);
  const voice = pickPreferredVoice(settings.ttsVoiceURI);
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  } else {
    utterance.lang = 'en-GB';
  }
  utterance.rate = settings.ttsRate || 0.92;
  utterance.pitch = 1.02;

  utterance.onend = () => {
    if (requestSerial === expectedSerial && currentActiveKey === key) {
      notifyListeners(null);
    }
  };
  utterance.onerror = () => {
    if (requestSerial === expectedSerial && currentActiveKey === key) {
      notifyListeners(null);
    }
  };

  notifyListeners(key);
  window.speechSynthesis.speak(utterance);
}

async function speakWithGeminiTts(
  key: string,
  cleanedText: string,
  voiceName: string,
  settings: ClassroomSettings,
  expectedSerial: number
): Promise<void> {
  const cacheKey = `${voiceName}::${cleanedText}`;
  let dataUrl = ttsCache.get(cacheKey);

  if (!dataUrl) {
    const controller = new AbortController();
    activeAbortController = controller;
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanedText,
          voiceName,
        }),
        signal: controller.signal,
      });
      if (expectedSerial !== requestSerial) return;
      if (!res.ok) {
        speakWithBrowserVoice(key, cleanedText, settings, expectedSerial);
        return;
      }
      const json = (await res.json()) as { audioDataUrl?: string };
      if (expectedSerial !== requestSerial) return;
      if (!json.audioDataUrl) {
        speakWithBrowserVoice(key, cleanedText, settings, expectedSerial);
        return;
      }
      dataUrl = json.audioDataUrl;
      rememberCachedAudio(cacheKey, dataUrl);
    } catch (err) {
      if (expectedSerial !== requestSerial) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      speakWithBrowserVoice(key, cleanedText, settings, expectedSerial);
      return;
    } finally {
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
    }
  }

  if (expectedSerial !== requestSerial) return;

  try {
    const audio = new Audio(dataUrl);
    audio.preservesPitch = true;
    audio.playbackRate = Math.min(1.4, Math.max(0.65, settings.ttsRate || 0.92));
    activeAudio = audio;

    audio.onended = () => {
      if (requestSerial === expectedSerial) {
        activeAudio = null;
        notifyListeners(null);
      }
    };
    audio.onerror = () => {
      if (requestSerial === expectedSerial) {
        activeAudio = null;
        speakWithBrowserVoice(key, cleanedText, settings, expectedSerial);
      }
    };

    await audio.play();
  } catch {
    if (expectedSerial === requestSerial) {
      activeAudio = null;
      speakWithBrowserVoice(key, cleanedText, settings, expectedSerial);
    }
  }
}

export function speakText(
  key: string,
  text: string,
  settings: ClassroomSettings
): void {
  if (!isReadAloudSupported()) return;
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return;

  if (currentActiveKey === key) {
    stopSpeaking();
    return;
  }

  stopSpeaking();
  const mySerial = ++requestSerial;
  const chosenVoice = settings.ttsVoiceURI || '';

  if (chosenVoice === '' || chosenVoice.startsWith('gemini:')) {
    const apiVoiceName = chosenVoice.startsWith('gemini:')
      ? chosenVoice.slice('gemini:'.length)
      : 'Kore';
    notifyListeners(key);
    void speakWithGeminiTts(key, cleaned, apiVoiceName, settings, mySerial);
    return;
  }

  speakWithBrowserVoice(key, cleaned, settings, mySerial);
}
