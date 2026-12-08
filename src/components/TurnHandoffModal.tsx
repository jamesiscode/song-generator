import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Sparkles, TabletSmartphone } from 'lucide-react';
import { STUDENT_LETTERS, TURN_TASKS } from '../types/song';
import type { ClassroomSettings } from '../utils/classroomSettings';
import { stopSpeaking } from '../utils/speechReader';
import { resolveUiTheme, type ClassroomUiTheme } from '../utils/uiThemes';
import { playTurnHandoffCue } from '../utils/v2SoundEffects';
import { CharacterAvatar } from './CharacterAvatar';
import { SpeakButton } from './SpeakButton';

interface TurnHandoffModalProps {
  isOpen: boolean;
  turnIndex: number;
  groupSize: number;
  studentNames: string[];
  previousStudentLabel?: string | null;
  classroomSettings: ClassroomSettings;
  isV2?: boolean;
  uiTheme?: ClassroomUiTheme;
  soundEffectsEnabled?: boolean;
  onConfirmTurn: () => void;
}

const LETTER_STYLES: Record<string, { badge: string; ring: string; button: string; softBg: string }> = {
  A: {
    badge: 'bg-emerald-600 text-white',
    ring: 'border-emerald-300 bg-emerald-50/70',
    button: 'bg-emerald-600 hover:bg-emerald-700',
    softBg: 'text-emerald-800',
  },
  B: {
    badge: 'bg-sky-600 text-white',
    ring: 'border-sky-300 bg-sky-50/70',
    button: 'bg-sky-600 hover:bg-sky-700',
    softBg: 'text-sky-800',
  },
  C: {
    badge: 'bg-amber-600 text-white',
    ring: 'border-amber-300 bg-amber-50/70',
    button: 'bg-amber-600 hover:bg-amber-700',
    softBg: 'text-amber-900',
  },
  D: {
    badge: 'bg-rose-600 text-white',
    ring: 'border-rose-300 bg-rose-50/70',
    button: 'bg-rose-600 hover:bg-rose-700',
    softBg: 'text-rose-900',
  },
  E: {
    badge: 'bg-indigo-600 text-white',
    ring: 'border-indigo-300 bg-indigo-50/70',
    button: 'bg-indigo-600 hover:bg-indigo-700',
    softBg: 'text-indigo-900',
  },
  F: {
    badge: 'bg-teal-600 text-white',
    ring: 'border-teal-300 bg-teal-50/70',
    button: 'bg-teal-600 hover:bg-teal-700',
    softBg: 'text-teal-900',
  },
};

export const TurnHandoffModal: React.FC<TurnHandoffModalProps> = ({
  isOpen,
  turnIndex,
  groupSize,
  studentNames,
  classroomSettings,
  isV2 = false,
  uiTheme = 'storybook',
  soundEffectsEnabled = true,
  onConfirmTurn,
}) => {
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null);
  const onConfirmRef = useRef(onConfirmTurn);
  onConfirmRef.current = onConfirmTurn;

  const safeSize = Math.min(6, Math.max(1, groupSize));
  const clampedTurnIndex = Math.min(TURN_TASKS.length - 1, Math.max(0, turnIndex));
  const task = TURN_TASKS[clampedTurnIndex];
  const activeSlot = clampedTurnIndex % safeSize;
  const activeLetter = STUDENT_LETTERS[activeSlot] ?? 'A';
  const activeName = (studentNames[activeSlot] ?? '').trim();
  const displayName = activeName ? `Student ${activeLetter} (${activeName})` : `Student ${activeLetter}`;
  const letterStyle = LETTER_STYLES[activeLetter] ?? LETTER_STYLES.A;
  const activeTheme = resolveUiTheme(uiTheme);

  const fullSpeakText = `It is ${displayName}'s turn. Mission: ${task.title}. ${task.instruction}`;

  const handleConfirm = () => {
    stopSpeaking();
    onConfirmRef.current();
  };

  useEffect(() => {
    if (!isOpen) return;

    if (isV2 && soundEffectsEnabled) {
      playTurnHandoffCue(true);
    }

    const rafId = requestAnimationFrame(() => {
      confirmButtonRef.current?.focus({ preventScroll: true });
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      stopSpeaking();
      onConfirmRef.current();
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, isV2, soundEffectsEnabled]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="handoff-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, scale: isV2 ? 0.88 : 0.94, y: isV2 ? 20 : 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={
              isV2
                ? { type: 'spring', stiffness: 320, damping: 24 }
                : { duration: 0.22, ease: 'easeOut' }
            }
            className={`bg-white rounded-2xl max-w-xl w-full max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl ${
              isV2 ? activeTheme.introCardV2 : 'border border-stone-200'
            }`}
          >
            {/* Top Pass-The-Device Banner */}
            <div className={`px-4 py-2.5 sm:px-6 sm:py-3.5 border-b border-stone-200 ${letterStyle.ring} flex items-center justify-between gap-2 shrink-0`}>
              <div className="flex items-center gap-2 min-w-0">
                {isV2 && (
                  <CharacterAvatar character="Bremen Band" className="w-7 h-7 rounded-lg" />
                )}
                <TabletSmartphone className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${letterStyle.softBg}`} />
                <span className={`text-xs sm:text-sm font-bold uppercase tracking-wider truncate ${letterStyle.softBg}`}>
                  {safeSize === 1
                    ? 'Next Mission Ready'
                    : isV2
                    ? 'Pass the Musical Baton!'
                    : 'Pass The Device Now'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <SpeakButton
                  text={fullSpeakText}
                  settings={classroomSettings}
                  label="Read Aloud"
                />
                <span className="text-xs font-mono tabular-nums text-stone-600">
                  Task {clampedTurnIndex + 1} / {TURN_TASKS.length}
                </span>
              </div>
            </div>

            {/* Compact Body */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 space-y-4">
              {/* Active Student Identity */}
              <div className="flex items-center gap-3.5 sm:gap-4">
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl ${letterStyle.badge} flex flex-col items-center justify-center shrink-0 shadow-sm`}
                >
                  <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider opacity-90">
                    Student
                  </span>
                  <span className="text-2xl sm:text-3xl font-extrabold leading-none">{activeLetter}</span>
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                    It&apos;s Your Turn
                  </div>
                  <h2
                    id="handoff-title"
                    className="text-lg sm:text-2xl font-bold text-stone-900 text-balance leading-tight mt-0.5"
                  >
                    {displayName}
                  </h2>
                </div>
              </div>

              {/* Mission Card */}
              <div
                className={`rounded-xl border p-3.5 sm:p-4 space-y-1 ${
                  isV2 ? activeTheme.companionStripV2 : 'border-stone-200 bg-stone-50/90'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                    <Sparkles className={`w-3.5 h-3.5 ${activeTheme.iconAccent}`} />
                    <span>Your Single Mission</span>
                  </div>
                  <SpeakButton
                    text={`${task.title}. ${task.instruction}`}
                    settings={classroomSettings}
                    compact
                    ariaLabel="Read mission aloud"
                  />
                </div>
                <div className="text-sm sm:text-lg font-bold text-stone-900">
                  {task.title}
                </div>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                  {task.instruction}
                </p>
              </div>
            </div>

            {/* Pinned Bottom Action Footer (Always visible without scrolling) */}
            <div className="px-4 py-3 sm:px-6 sm:py-4 border-t border-stone-200 bg-white shrink-0">
              <button
                ref={confirmButtonRef}
                type="button"
                onClick={handleConfirm}
                className={`w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-white text-sm sm:text-base font-bold transition-colors shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 ${letterStyle.button}`}
              >
                <span>I am {displayName} — Start My Turn</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-black/15 text-[11px] font-semibold">
                  Enter ↵
                </span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
