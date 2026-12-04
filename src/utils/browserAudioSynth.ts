import { Mp3Encoder } from '@breezystack/lamejs';
import { TEMPO_OPTIONS, type SongFormData, type SongTempo } from '../types/song';

interface GenreProfile {
  bpm: number;
  bassStyle: 'driving' | 'boom-chick' | 'four-on-floor' | 'ballad' | 'waltz-march' | 'reggae' | 'hip-hop' | 'jazz';
  syncopated: boolean;
  swing: number; // 0 to 0.25 delay fraction on odd 8th notes
  arpeggiate: boolean;
}

interface MoodProfile {
  rootMidi: number;
  scale: number[];
  chords: number[][];
  staccato: boolean;
}

const GENRE_PROFILES: Record<string, GenreProfile> = {
  pop: { bpm: 116, bassStyle: 'driving', syncopated: true, swing: 0, arpeggiate: false },
  'K-Pop': { bpm: 124, bassStyle: 'four-on-floor', syncopated: true, swing: 0, arpeggiate: true },
  'Canto Pop': { bpm: 94, bassStyle: 'ballad', syncopated: false, swing: 0, arpeggiate: true },
  'Disney style': { bpm: 108, bassStyle: 'waltz-march', syncopated: false, swing: 0, arpeggiate: true },
  rock: { bpm: 128, bassStyle: 'driving', syncopated: false, swing: 0, arpeggiate: false },
  'hip-hop': { bpm: 96, bassStyle: 'hip-hop', syncopated: true, swing: 0.08, arpeggiate: false },
  country: { bpm: 112, bassStyle: 'boom-chick', syncopated: false, swing: 0, arpeggiate: false },
  'electronic dance': { bpm: 126, bassStyle: 'four-on-floor', syncopated: true, swing: 0, arpeggiate: true },
  reggae: { bpm: 92, bassStyle: 'reggae', syncopated: true, swing: 0.06, arpeggiate: false },
  'marching band': { bpm: 118, bassStyle: 'waltz-march', syncopated: false, swing: 0, arpeggiate: false },
  jazz: { bpm: 114, bassStyle: 'jazz', syncopated: true, swing: 0.22, arpeggiate: false },
  'nursery rhyme': { bpm: 98, bassStyle: 'waltz-march', syncopated: false, swing: 0, arpeggiate: true },
};

const MOOD_PROFILES: Record<string, MoodProfile> = {
  Happy: {
    rootMidi: 60, // C4
    scale: [0, 2, 4, 5, 7, 9, 11, 12],
    chords: [
      [0, 4, 7],
      [7, 11, 14],
      [9, 12, 16],
      [5, 9, 12],
    ],
    staccato: false,
  },
  Joyful: {
    rootMidi: 62, // D4
    scale: [0, 2, 4, 7, 9, 12, 14, 16],
    chords: [
      [0, 4, 7],
      [5, 9, 12],
      [7, 11, 14],
      [0, 4, 7],
    ],
    staccato: false,
  },
  Brave: {
    rootMidi: 65, // F4
    scale: [0, 2, 4, 7, 9, 12, 14, 16],
    chords: [
      [0, 4, 7],
      [5, 9, 12],
      [7, 11, 14],
      [0, 7, 12],
    ],
    staccato: false,
  },
  Funny: {
    rootMidi: 60, // C4
    scale: [0, 2, 4, 5, 7, 9, 10, 12],
    chords: [
      [0, 4, 7],
      [5, 9, 12],
      [2, 5, 9],
      [7, 11, 14],
    ],
    staccato: true,
  },
  Magical: {
    rootMidi: 64, // E4
    scale: [0, 2, 4, 6, 7, 9, 11, 12],
    chords: [
      [0, 4, 7, 11],
      [5, 9, 12],
      [4, 7, 11],
      [7, 11, 14],
    ],
    staccato: false,
  },
  Scared: {
    rootMidi: 57, // A3
    scale: [0, 2, 3, 6, 7, 8, 11, 12],
    chords: [
      [0, 3, 7],
      [1, 4, 7],
      [6, 9, 12],
      [7, 11, 14],
    ],
    staccato: true,
  },
  Angry: {
    rootMidi: 52, // E3
    scale: [0, 1, 3, 5, 7, 8, 10, 12],
    chords: [
      [0, 7, 12],
      [3, 10, 15],
      [5, 12, 17],
      [7, 14, 19],
    ],
    staccato: true,
  },
  Sad: {
    rootMidi: 57, // A3
    scale: [0, 2, 3, 5, 7, 8, 10, 12],
    chords: [
      [0, 3, 7],
      [5, 8, 12],
      [8, 12, 15],
      [7, 10, 14],
    ],
    staccato: false,
  },
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createNoiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function playPianoNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  start: number,
  duration: number,
  gainAmount: number
) {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, start);
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, start);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(freq * 6, 4800), start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.5, 420), start + duration);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainAmount, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  const harmGain = ctx.createGain();
  harmGain.gain.value = 0.25;

  osc1.connect(filter);
  osc2.connect(harmGain);
  harmGain.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  osc1.start(start);
  osc2.start(start);
  osc1.stop(start + duration + 0.02);
  osc2.stop(start + duration + 0.02);
}

function playPluckNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  start: number,
  duration: number,
  gainAmount: number,
  bright = false
) {
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = bright ? 'triangle' : 'sawtooth';
  osc.frequency.setValueAtTime(freq, start);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(bright ? 3800 : 2300, start);
  filter.frequency.exponentialRampToValueAtTime(420, start + duration);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainAmount, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function playXylophoneNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  start: number,
  duration: number,
  gainAmount: number
) {
  const fundamental = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const gain = ctx.createGain();
  const overtoneGain = ctx.createGain();

  fundamental.type = 'sine';
  fundamental.frequency.setValueAtTime(freq, start);

  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(freq * 4, start);

  const strikeDur = Math.min(duration, 0.35);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainAmount, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + strikeDur);

  overtoneGain.gain.setValueAtTime(0.35, start);
  overtoneGain.gain.exponentialRampToValueAtTime(0.001, start + 0.05);

  fundamental.connect(gain);
  overtone.connect(overtoneGain);
  overtoneGain.connect(gain);
  gain.connect(dest);

  fundamental.start(start);
  overtone.start(start);
  fundamental.stop(start + strikeDur + 0.02);
  overtone.stop(start + 0.07);
}

function playTrumpetNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  start: number,
  duration: number,
  gainAmount: number
) {
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq * 0.985, start);
  osc.frequency.linearRampToValueAtTime(freq, start + 0.035);

  filter.type = 'lowpass';
  filter.Q.value = 1.8;
  filter.frequency.setValueAtTime(650, start);
  filter.frequency.linearRampToValueAtTime(Math.min(freq * 5, 3400), start + 0.05);
  filter.frequency.exponentialRampToValueAtTime(1200, start + duration);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainAmount, start + 0.03);
  gain.gain.setValueAtTime(gainAmount * 0.85, start + Math.max(0.04, duration * 0.72));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function playBassGuitarNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  start: number,
  duration: number,
  gainAmount: number
) {
  const osc = ctx.createOscillator();
  const sub = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, start);
  sub.type = 'sine';
  sub.frequency.setValueAtTime(freq, start);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(680, start);
  filter.frequency.exponentialRampToValueAtTime(220, start + duration);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainAmount, start + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(filter);
  sub.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  osc.start(start);
  sub.start(start);
  osc.stop(start + duration + 0.02);
  sub.stop(start + duration + 0.02);
}

function playElectricGuitar(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  start: number,
  duration: number,
  gainAmount: number
) {
  const osc = ctx.createOscillator();
  const shaper = ctx.createWaveShaper();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, start);

  const curve = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = (i * 2) / 256 - 1;
    curve[i] = Math.tanh(x * 3.5);
  }
  shaper.curve = curve;

  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1150, start);
  filter.Q.value = 0.85;

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainAmount, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(shaper);
  shaper.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function playSustainedLead(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  start: number,
  duration: number,
  gainAmount: number,
  mode: 'violin' | 'flute' | 'synthesizer'
) {
  const osc = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  if (mode === 'violin') {
    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc2.detune.value = 6;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2500, start);
    lfo.frequency.value = 5.4;
    lfoGain.gain.value = 4.5;
  } else if (mode === 'flute') {
    osc.type = 'sine';
    osc2.type = 'triangle';
    osc2.detune.value = 0;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3200, start);
    lfo.frequency.value = 4.8;
    lfoGain.gain.value = 3.0;
  } else {
    osc.type = 'sawtooth';
    osc2.type = 'square';
    osc2.detune.value = -8;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3100, start);
    filter.frequency.exponentialRampToValueAtTime(1100, start + duration);
    lfo.frequency.value = 0.1;
    lfoGain.gain.value = 0;
  }

  osc.frequency.setValueAtTime(freq, start);
  osc2.frequency.setValueAtTime(freq, start);
  lfo.connect(lfoGain);
  lfoGain.connect(osc.frequency);

  const osc2Gain = ctx.createGain();
  osc2Gain.gain.value = mode === 'flute' ? 0.15 : 0.35;

  const attack = mode === 'synthesizer' ? 0.02 : 0.07;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainAmount, start + Math.min(attack, duration * 0.4));
  gain.gain.setValueAtTime(gainAmount * 0.85, start + Math.max(attack, duration * 0.7));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(filter);
  osc2.connect(osc2Gain);
  osc2Gain.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  osc.start(start);
  osc2.start(start);
  lfo.start(start);
  osc.stop(start + duration + 0.02);
  osc2.stop(start + duration + 0.02);
  lfo.stop(start + duration + 0.02);
}

function playDrumHit(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  type: 'kick' | 'snare' | 'hat' | 'tambourine',
  start: number,
  gainAmount: number
) {
  if (type === 'kick') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, start);
    osc.frequency.exponentialRampToValueAtTime(45, start + 0.14);
    gain.gain.setValueAtTime(gainAmount, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + 0.24);
    return;
  }

  if (type === 'snare') {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainAmount * 0.8, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.start(start);
    noise.stop(start + 0.16);

    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(195, start);
    body.frequency.exponentialRampToValueAtTime(95, start + 0.08);
    bodyGain.gain.setValueAtTime(gainAmount * 0.5, start);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.1);
    body.connect(bodyGain);
    bodyGain.connect(dest);
    body.start(start);
    body.stop(start + 0.12);
    return;
  }

  if (type === 'tambourine') {
    const jingle = ctx.createBufferSource();
    jingle.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 8200;
    bp.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainAmount * 0.65, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
    jingle.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    jingle.start(start);
    jingle.stop(start + 0.12);
    return;
  }

  const hat = ctx.createBufferSource();
  hat.buffer = noiseBuffer;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 6500;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainAmount * 0.45, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.055);
  hat.connect(hp);
  hp.connect(gain);
  gain.connect(dest);
  hat.start(start);
  hat.stop(start + 0.065);
}

function playByInstrument(
  ctx: BaseAudioContext,
  dest: AudioNode,
  instrument: string,
  freq: number,
  start: number,
  duration: number,
  gainAmount: number
) {
  switch (instrument) {
    case 'flute':
      playSustainedLead(ctx, dest, freq, start, duration, gainAmount, 'flute');
      break;
    case 'violin':
      playSustainedLead(ctx, dest, freq, start, duration, gainAmount, 'violin');
      break;
    case 'synthesizer':
      playSustainedLead(ctx, dest, freq, start, duration, gainAmount, 'synthesizer');
      break;
    case 'trumpet':
      playTrumpetNote(ctx, dest, freq, start, duration, gainAmount);
      break;
    case 'xylophone':
      playXylophoneNote(ctx, dest, freq, start, duration, gainAmount * 1.15);
      break;
    case 'ukulele':
      playPluckNote(ctx, dest, freq, start, duration, gainAmount, true);
      break;
    case 'acoustic guitar':
      playPluckNote(ctx, dest, freq, start, duration, gainAmount, false);
      break;
    case 'electric guitar':
      playElectricGuitar(ctx, dest, freq, start, duration, gainAmount * 0.85);
      break;
    case 'bass guitar':
      playBassGuitarNote(ctx, dest, freq * 0.5, start, duration, gainAmount * 1.1);
      break;
    default:
      playPianoNote(ctx, dest, freq, start, duration, gainAmount);
      break;
  }
}

let sharedPreviewCtx: AudioContext | null = null;
function getPreviewAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedPreviewCtx || sharedPreviewCtx.state === 'closed') {
    sharedPreviewCtx = new AudioCtx();
  }
  if (sharedPreviewCtx.state === 'suspended') {
    void sharedPreviewCtx.resume();
  }
  return sharedPreviewCtx;
}

/**
 * Plays a short 0.9s interactive preview of a single instrument so P3 students
 * can hear what it sounds like before selecting it.
 */
export function previewInstrumentSound(instrumentValue: string): void {
  const ctx = getPreviewAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + 0.02;
  const master = ctx.createGain();
  master.gain.value = 0.65;
  master.connect(ctx.destination);

  const normalized = instrumentValue.toLowerCase();
  if (normalized === 'drums') {
    const noise = createNoiseBuffer(ctx, 0.2);
    playDrumHit(ctx, master, noise, 'kick', now, 0.7);
    playDrumHit(ctx, master, noise, 'hat', now + 0.16, 0.35);
    playDrumHit(ctx, master, noise, 'snare', now + 0.32, 0.55);
    playDrumHit(ctx, master, noise, 'kick', now + 0.48, 0.7);
    playDrumHit(ctx, master, noise, 'snare', now + 0.64, 0.6);
    return;
  }

  if (normalized === 'tambourine') {
    const noise = createNoiseBuffer(ctx, 0.2);
    [0, 0.15, 0.3, 0.45, 0.6].forEach((offset, idx) => {
      playDrumHit(ctx, master, noise, 'tambourine', now + offset, idx % 2 === 0 ? 0.65 : 0.4);
    });
    return;
  }

  const notes = [60, 64, 67, 72];
  notes.forEach((midi, idx) => {
    const freq = midiToFreq(normalized === 'bass guitar' ? midi - 12 : midi);
    playByInstrument(ctx, master, normalized, freq, now + idx * 0.18, 0.32, 0.36);
  });
}

/**
 * Plays a 2.5s groove snippet demonstrating the selected genre + tempo.
 */
export function previewGenreGroove(genre: string, tempo: SongTempo): void {
  const ctx = getPreviewAudioContext();
  if (!ctx) return;
  const profile = GENRE_PROFILES[genre] ?? GENRE_PROFILES.pop;
  const tempoMul = TEMPO_OPTIONS.find((t) => t.value === tempo)?.multiplier ?? 1;
  const bpm = Math.round(Math.min(156, Math.max(68, profile.bpm * tempoMul)));
  const eighthSec = 60 / bpm / 2;

  const now = ctx.currentTime + 0.03;
  const master = ctx.createGain();
  master.gain.value = 0.6;
  master.connect(ctx.destination);
  const noise = createNoiseBuffer(ctx, 0.2);

  const chord = [0, 4, 7];
  const root = 60;
  for (let step = 0; step < 8; step++) {
    const swingDelay = step % 2 === 1 ? profile.swing * eighthSec : 0;
    const t = now + step * eighthSec + swingDelay;

    if (step === 0 || (profile.bassStyle === 'four-on-floor' && step % 2 === 0) || (profile.syncopated && step === 5)) {
      playDrumHit(ctx, master, noise, 'kick', t, 0.55);
    }
    if (step === 2 || step === 6) {
      playDrumHit(ctx, master, noise, 'snare', t, 0.38);
    }
    playDrumHit(ctx, master, noise, 'hat', t, 0.2);

    if (
      (profile.bassStyle === 'reggae' && (step === 2 || step === 6)) ||
      (profile.bassStyle !== 'reggae' && (step === 0 || step === 4))
    ) {
      chord.forEach((interval) => {
        playPianoNote(ctx, master, midiToFreq(root + interval), t, eighthSec * 1.3, 0.18);
      });
    }

    if (step % 2 === 0) {
      const note = root + 12 + chord[(step / 2) % chord.length];
      playXylophoneNote(ctx, master, midiToFreq(note), t, eighthSec * 1.2, 0.22);
    }
  }
}

function encodeMp3FromAudioBuffer(buffer: AudioBuffer): Blob {
  const sampleRate = buffer.sampleRate;
  const channelData = buffer.getChannelData(0);
  const length = channelData.length;

  let peak = 0;
  for (let i = 0; i < length; i++) {
    const abs = Math.abs(channelData[i]);
    if (abs > peak) peak = abs;
  }
  const norm = peak > 0.01 ? Math.min(0.92 / peak, 2.3) : 1;

  const samples = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    const clamped = Math.max(-1, Math.min(1, channelData[i] * norm));
    samples[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  const encoder = new Mp3Encoder(1, sampleRate, 128);
  const mp3Chunks: BlobPart[] = [];
  const blockSize = 1152;

  for (let i = 0; i < samples.length; i += blockSize) {
    const chunk = samples.subarray(i, i + blockSize);
    const mp3buf = encoder.encodeBuffer(chunk);
    if (mp3buf.length > 0) {
      mp3Chunks.push(new Uint8Array(mp3buf));
    }
  }

  const endBuf = encoder.flush();
  if (endBuf.length > 0) {
    mp3Chunks.push(new Uint8Array(endBuf));
  }

  return new Blob(mp3Chunks, { type: 'audio/mpeg' });
}

/**
 * Composes a structured 4-bar call-and-answer musical motif (32 eighth-note slots)
 * anchored to the chord progression so the melody sounds catchy and singable.
 */
function buildCatchyMotif(
  scale: number[],
  chords: number[][],
  nextRand: () => number,
  syncopated: boolean
): Array<number | null> {
  const motif: Array<number | null> = new Array(32).fill(null);

  for (let bar = 0; bar < 4; bar++) {
    const chord = chords[bar % chords.length];
    const isEndingBar = bar === 3;
    // Reuse bar 0 rhythm in bar 2 for strong musical call-and-response
    for (let stepInBar = 0; stepInBar < 8; stepInBar++) {
      const idx = bar * 8 + stepInBar;
      if (isEndingBar && stepInBar >= 5) {
        if (stepInBar === 6) {
          motif[idx] = scale[0]; // Resolve cleanly to tonic!
        }
        continue;
      }

      const activeSlot =
        stepInBar === 0 ||
        stepInBar === 2 ||
        stepInBar === 4 ||
        stepInBar === 6 ||
        (syncopated && (stepInBar === 3 || stepInBar === 7) && nextRand() > 0.55);

      if (!activeSlot) continue;
      if (stepInBar > 0 && nextRand() < 0.18) continue;

      if (stepInBar === 0 || stepInBar === 4) {
        // Strong beats favor chord tones so melody locks tightly with harmony
        motif[idx] = chord[Math.floor(nextRand() * Math.min(3, chord.length))] % 12;
      } else {
        motif[idx] = scale[Math.floor(nextRand() * Math.min(6, scale.length))];
      }
    }
  }
  return motif;
}

export async function renderBrowserBackingTrack(
  data: SongFormData,
  seedOffset = 0
): Promise<{ blob: Blob; audioUrl: string; summary: string }> {
  const durationSeconds = 30;
  const sampleRate = 44100;
  const ctx = new OfflineAudioContext(1, sampleRate * durationSeconds, sampleRate);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.01, 0);
  master.gain.linearRampToValueAtTime(0.86, 0.25);
  master.gain.setValueAtTime(0.86, durationSeconds - 1.6);
  master.gain.linearRampToValueAtTime(0.001, durationSeconds);

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -13;
  compressor.ratio.value = 3.5;

  // Warm ambient echo bus for leads and plucks
  const echoDelay = ctx.createDelay(1.0);
  echoDelay.delayTime.value = 0.22;
  const echoFilter = ctx.createBiquadFilter();
  echoFilter.type = 'lowpass';
  echoFilter.frequency.value = 1800;
  const echoFeedback = ctx.createGain();
  echoFeedback.gain.value = 0.2;
  const echoSend = ctx.createGain();
  echoSend.gain.value = 0.22;

  echoSend.connect(echoDelay);
  echoDelay.connect(echoFilter);
  echoFilter.connect(echoFeedback);
  echoFeedback.connect(echoDelay);
  echoFilter.connect(master);

  master.connect(compressor);
  compressor.connect(ctx.destination);

  const genreProfile = GENRE_PROFILES[data.genre] ?? GENRE_PROFILES.pop;
  const moodProfile = MOOD_PROFILES[data.feeling] ?? MOOD_PROFILES.Happy;
  const tempoMul = TEMPO_OPTIONS.find((t) => t.value === data.tempo)?.multiplier ?? 1;
  const effectiveBpm = Math.round(Math.min(156, Math.max(68, genreProfile.bpm * tempoMul)));

  const instruments =
    data.instruments.length > 0 ? data.instruments.map((i) => i.toLowerCase()) : ['piano', 'drums'];

  const hasDrums = instruments.includes('drums');
  const hasTambourine = instruments.includes('tambourine');
  const hasBassGuitar = instruments.includes('bass guitar');
  const hasPiano = instruments.includes('piano');
  const hasAcoustic = instruments.includes('acoustic guitar');
  const hasElectric = instruments.includes('electric guitar');
  const hasUkulele = instruments.includes('ukulele');
  const hasXylophone = instruments.includes('xylophone');
  const hasViolin = instruments.includes('violin');
  const hasFlute = instruments.includes('flute');
  const hasTrumpet = instruments.includes('trumpet');
  const hasSynth = instruments.includes('synthesizer');

  const beatSec = 60 / effectiveBpm;
  const eighthSec = beatSec / 2;
  const totalEighths = Math.floor(durationSeconds / eighthSec);
  const noiseBuffer = createNoiseBuffer(ctx, 0.25);

  const seedStr = `${data.character}-${data.setting}-${data.feeling}-${data.genre}-${data.tempo}-${data.songTitle}-${seedOffset}`;
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const verseMotif = buildCatchyMotif(moodProfile.scale, moodProfile.chords, nextRand, genreProfile.syncopated);
  const chorusMotif = buildCatchyMotif(moodProfile.scale, moodProfile.chords, nextRand, true);

  const melodicPriority = [
    'trumpet',
    'xylophone',
    'flute',
    'violin',
    'synthesizer',
    'piano',
    'ukulele',
    'acoustic guitar',
    'electric guitar',
  ];
  const leadInstrument = melodicPriority.find((inst) => instruments.includes(inst)) ?? 'piano';

  for (let step = 0; step < totalEighths; step++) {
    const stepInBar = step % 8;
    const swingOffset = stepInBar % 2 === 1 ? genreProfile.swing * eighthSec : 0;
    const t = step * eighthSec + swingOffset;
    if (t >= durationSeconds - 0.25) break;

    const bar = Math.floor(step / 8);
    const chord = moodProfile.chords[bar % moodProfile.chords.length];
    const isChorus = t >= 13 && t < 26;
    const isOutro = t >= 26;
    const energy = isChorus ? 1.18 : isOutro ? 1.05 : 0.9;

    // 1. Cohesive Bass Foundation
    const playBassBeat =
      stepInBar === 0 ||
      (genreProfile.bassStyle === 'boom-chick' && stepInBar === 4) ||
      (genreProfile.bassStyle === 'driving' && (stepInBar === 2 || stepInBar === 4 || stepInBar === 6)) ||
      (genreProfile.bassStyle === 'four-on-floor' && stepInBar % 2 === 0) ||
      (genreProfile.bassStyle === 'hip-hop' && (stepInBar === 0 || stepInBar === 3 || stepInBar === 6)) ||
      (genreProfile.bassStyle === 'reggae' && (stepInBar === 0 || stepInBar === 3 || stepInBar === 4)) ||
      (genreProfile.bassStyle === 'jazz' && stepInBar % 2 === 0);

    if (playBassBeat) {
      const bassInterval =
        genreProfile.bassStyle === 'jazz'
          ? chord[Math.floor(stepInBar / 2) % chord.length]
          : stepInBar === 4
          ? chord[1] - 12
          : chord[0];
      const bassMidi = moodProfile.rootMidi - 12 + bassInterval;
      if (hasBassGuitar) {
        playBassGuitarNote(ctx, master, midiToFreq(bassMidi), t, eighthSec * 1.45, 0.24 * energy);
      } else {
        playPianoNote(ctx, master, midiToFreq(bassMidi), t, eighthSec * 1.35, 0.16 * energy);
      }
    }

    // 2. Drums & Tambourine Groove
    if (t < durationSeconds - 0.8) {
      if (hasDrums) {
        if (genreProfile.bassStyle === 'four-on-floor') {
          if (stepInBar % 2 === 0) playDrumHit(ctx, master, noiseBuffer, 'kick', t, 0.42 * energy);
          if (stepInBar === 2 || stepInBar === 6) playDrumHit(ctx, master, noiseBuffer, 'snare', t, 0.28 * energy);
          if (stepInBar % 2 === 1) playDrumHit(ctx, master, noiseBuffer, 'hat', t, 0.22);
        } else if (genreProfile.bassStyle === 'reggae') {
          if (stepInBar === 4) playDrumHit(ctx, master, noiseBuffer, 'kick', t, 0.4 * energy);
          if (stepInBar === 4) playDrumHit(ctx, master, noiseBuffer, 'snare', t, 0.22 * energy);
          playDrumHit(ctx, master, noiseBuffer, 'hat', t, stepInBar % 2 === 0 ? 0.16 : 0.1);
        } else if (genreProfile.bassStyle === 'hip-hop') {
          if (stepInBar === 0 || stepInBar === 3 || stepInBar === 5) {
            playDrumHit(ctx, master, noiseBuffer, 'kick', t, 0.44 * energy);
          }
          if (stepInBar === 2 || stepInBar === 6) playDrumHit(ctx, master, noiseBuffer, 'snare', t, 0.32 * energy);
          playDrumHit(ctx, master, noiseBuffer, 'hat', t, stepInBar % 2 === 0 ? 0.18 : 0.12);
        } else {
          if (stepInBar === 0 || (genreProfile.syncopated && stepInBar === 5)) {
            playDrumHit(ctx, master, noiseBuffer, 'kick', t, 0.38 * energy);
          }
          if (stepInBar === 2 || stepInBar === 6 || (data.genre === 'marching band' && stepInBar === 7)) {
            playDrumHit(ctx, master, noiseBuffer, 'snare', t, 0.26 * energy);
          }
          playDrumHit(ctx, master, noiseBuffer, 'hat', t, stepInBar % 2 === 0 ? 0.15 : 0.09);
        }
      }

      if (hasTambourine && (stepInBar === 2 || stepInBar === 6 || (isChorus && stepInBar % 2 === 1))) {
        playDrumHit(ctx, master, noiseBuffer, 'tambourine', t, isChorus ? 0.26 : 0.18);
      }
    }

    // 3. Harmonic Chords / Strums / Arpeggios
    const chordHits =
      genreProfile.bassStyle === 'reggae'
        ? stepInBar === 2 || stepInBar === 6
        : stepInBar === 0 || stepInBar === 4 || (isChorus && (stepInBar === 2 || stepInBar === 6));

    if (chordHits) {
      const dur = genreProfile.bassStyle === 'reggae' ? eighthSec * 0.55 : beatSec * 1.05;
      chord.forEach((interval, idx) => {
        const arpDelay = genreProfile.arpeggiate ? idx * 0.05 : idx * 0.014;
        const noteFreq = midiToFreq(moodProfile.rootMidi + interval);
        if (hasPiano) {
          playPianoNote(ctx, master, noteFreq, t + arpDelay, dur, 0.12 * energy);
        }
        if (hasAcoustic) {
          playPluckNote(ctx, echoSend, noteFreq, t + idx * 0.018, dur * 0.9, 0.1 * energy, false);
          playPluckNote(ctx, master, noteFreq, t + idx * 0.018, dur * 0.9, 0.1 * energy, false);
        }
        if (hasUkulele) {
          playPluckNote(ctx, master, midiToFreq(moodProfile.rootMidi + 12 + interval), t + idx * 0.014, dur * 0.7, 0.09 * energy, true);
        }
        if (hasElectric) {
          playElectricGuitar(ctx, master, midiToFreq(moodProfile.rootMidi - 12 + interval), t, dur * 0.85, 0.09 * energy);
        }
        if (hasSynth && !isChorus && idx < 2) {
          playSustainedLead(ctx, master, noteFreq, t, dur * 1.1, 0.06 * energy, 'synthesizer');
        }
      });
    }

    // 4. Catchy Motif-Based Lead Melody
    const motif = isChorus ? chorusMotif : verseMotif;
    const motifInterval = motif[step % 32];
    if (motifInterval !== null) {
      const octaveLift = isChorus ? 24 : 12;
      const melodyMidi = moodProfile.rootMidi + octaveLift + motifInterval;
      const melodyFreq = midiToFreq(melodyMidi);
      const noteLen = moodProfile.staccato ? eighthSec * 0.72 : eighthSec * 1.5;

      playByInstrument(ctx, master, leadInstrument, melodyFreq, t, noteLen, 0.18 * energy);
      playByInstrument(ctx, echoSend, leadInstrument, melodyFreq, t, noteLen, 0.09 * energy);

      // Add subtle harmony voice on Chorus if student selected multiple melody instruments
      if (isChorus && stepInBar % 4 === 0) {
        const secondary = instruments.find(
          (i) => i !== leadInstrument && ['xylophone', 'flute', 'violin', 'piano', 'trumpet'].includes(i)
        );
        if (secondary) {
          playByInstrument(ctx, master, secondary, midiToFreq(melodyMidi - 5), t, noteLen, 0.1 * energy);
        }
      }
    }
  }

  // Final warm tonic chord ring at 28.2s
  const finalChord = moodProfile.chords[0];
  finalChord.forEach((interval, idx) => {
    const freq = midiToFreq(moodProfile.rootMidi + interval);
    playByInstrument(ctx, master, leadInstrument, freq, 28.0 + idx * 0.02, 1.8, 0.15);
  });

  const renderedBuffer = await ctx.startRendering();
  const blob = encodeMp3FromAudioBuffer(renderedBuffer);
  const audioUrl = URL.createObjectURL(blob);

  const summary = `30s ${data.feeling} ${data.genre} track (${effectiveBpm} BPM · ${data.tempo}) featuring ${instruments.join(', ')}`;
  return { blob, audioUrl, summary };
}
