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

export type UnlockCelebrationStage = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/**
 * Stage-matched celebration sounds for V2 unlock confetti bursts so every stage
 * feels fresh and reflects what the students just built.
 */
export function playUnlockCelebration(
  enabled: boolean,
  stage: UnlockCelebrationStage,
  feeling?: string
): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (stage === 1) {
    // Team Stars: crisp friendly triad chime (C5 -> E5 -> G5)
    scheduleTone(ctx, 523.25, 0, 0.12, 'triangle', 0.06);
    scheduleTone(ctx, 659.25, 0.08, 0.14, 'triangle', 0.065);
    scheduleTone(ctx, 783.99, 0.16, 0.24, 'sine', 0.075);
    return;
  }

  if (stage === 2) {
    // Story & Mood: mood-colored storybook harp arpeggio
    const f = (feeling || '').toLowerCase();
    const notes =
      f === 'scared' || f === 'angry'
        ? [440, 523.25, 659.25, 783.99] // Mysterious Am7
        : f === 'sad'
        ? [440, 554.37, 659.25, 880] // Gentle warm A major shimmer
        : [587.33, 739.99, 880, 1174.66]; // Bright D major sparkle
    notes.forEach((freq, i) => {
      scheduleTone(ctx, freq, i * 0.07, i === notes.length - 1 ? 0.28 : 0.14, 'sine', 0.06);
    });
    return;
  }

  if (stage === 3) {
    // Band & Instruments: groovy drum-bass bounce into major brass triad
    scheduleTone(ctx, 261.63, 0, 0.11, 'triangle', 0.075);
    scheduleTone(ctx, 392.0, 0.08, 0.11, 'triangle', 0.07);
    scheduleTone(ctx, 523.25, 0.16, 0.13, 'sawtooth', 0.032);
    scheduleTone(ctx, 659.25, 0.23, 0.16, 'triangle', 0.07);
    scheduleTone(ctx, 783.99, 0.23, 0.26, 'sine', 0.07);
    return;
  }

  if (stage === 4) {
    // Words & Singing Voice: bright ascending bell phrase (D5 -> E5 -> F#5 -> A5)
    scheduleTone(ctx, 587.33, 0, 0.11, 'sine', 0.065);
    scheduleTone(ctx, 659.25, 0.07, 0.11, 'sine', 0.065);
    scheduleTone(ctx, 739.99, 0.14, 0.13, 'triangle', 0.07);
    scheduleTone(ctx, 880.0, 0.22, 0.3, 'sine', 0.08);
    return;
  }

  if (stage === 5) {
    // Title & Hook: royal golden fanfare cadence (G4 -> C5 -> E5 -> G5 -> C6)
    scheduleTone(ctx, 392.0, 0, 0.1, 'triangle', 0.065);
    scheduleTone(ctx, 523.25, 0.08, 0.11, 'triangle', 0.07);
    scheduleTone(ctx, 659.25, 0.16, 0.12, 'triangle', 0.075);
    scheduleTone(ctx, 783.99, 0.24, 0.14, 'triangle', 0.08);
    scheduleTone(ctx, 1046.5, 0.33, 0.34, 'sine', 0.085);
    return;
  }

  if (stage === 6) {
    // Lyrics Submitted to Teacher: uplifting studio send-off
    scheduleTone(ctx, 523.25, 0, 0.12, 'triangle', 0.07);
    scheduleTone(ctx, 659.25, 0.08, 0.12, 'triangle', 0.075);
    scheduleTone(ctx, 783.99, 0.16, 0.14, 'triangle', 0.08);
    scheduleTone(ctx, 987.77, 0.25, 0.14, 'sine', 0.075);
    scheduleTone(ctx, 1046.5, 0.34, 0.36, 'sine', 0.085);
    return;
  }

  // Stages 7 & 8: Grand Bremen Band celebration chord with high shimmer
  scheduleTone(ctx, 523.25, 0, 0.16, 'triangle', 0.075);
  scheduleTone(ctx, 659.25, 0.09, 0.16, 'triangle', 0.08);
  scheduleTone(ctx, 783.99, 0.18, 0.18, 'triangle', 0.085);
  scheduleTone(ctx, 1046.5, 0.28, 0.44, 'sine', 0.09);
  scheduleTone(ctx, 783.99, 0.28, 0.38, 'triangle', 0.045);
  scheduleTone(ctx, 1318.51, 0.36, 0.34, 'sine', 0.04);
}

/** Celebratory ascending Bremen Band fanfare — reserved strictly for major milestones */
export function playMilestoneFanfare(enabled: boolean): void {
  playUnlockCelebration(enabled, 8);
}
