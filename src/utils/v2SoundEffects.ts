// Synthesized Web Audio API sound effects for Version 2 (zero external assets or API cost)

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'triangle',
  peakGain = 0.08
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Subtle marimba tap for interactive card selections in V2 */
export function playTapPop(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  scheduleTone(ctx, 660, 0, 0.06, 'sine', 0.035);
}

/** Gentle 2-note turn baton cue when passing tablet to next teammate */
export function playTurnHandoffCue(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  scheduleTone(ctx, 523.25, 0, 0.14, 'triangle', 0.06); // C5
  scheduleTone(ctx, 659.25, 0.09, 0.18, 'triangle', 0.065); // E5
}

/** Celebratory ascending Bremen Band fanfare — reserved strictly for major milestones */
export function playMilestoneFanfare(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  // C5 -> E5 -> G5 -> C6 sparkle chord
  scheduleTone(ctx, 523.25, 0, 0.16, 'triangle', 0.075);
  scheduleTone(ctx, 659.25, 0.09, 0.16, 'triangle', 0.08);
  scheduleTone(ctx, 783.99, 0.18, 0.18, 'triangle', 0.085);
  scheduleTone(ctx, 1046.5, 0.28, 0.42, 'sine', 0.09);
  scheduleTone(ctx, 783.99, 0.28, 0.36, 'triangle', 0.045);
}
