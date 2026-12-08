import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, CheckCircle2, Sparkles, TabletSmartphone } from 'lucide-react';
import { STUDENT_LETTERS, TURN_TASKS } from '../types/song';
import type { ClassroomSettings } from '../utils/classroomSettings';
import { stopSpeaking } from '../utils/speechReader';
import { SpeakButton } from './SpeakButton';

interface TurnHandoffModalProps {
  isOpen: boolean;
  turnIndex: number;
  groupSize: number;
  studentNames: string[];
  previousStudentLabel?: string | null;
  classroomSettings: ClassroomSettings;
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
  previousStudentLabel,
  classroomSettings,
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
  const theme = LETTER_STYLES[activeLetter] ?? LETTER_STYLES.A;

  const statusAnnouncement =
    safeSize === 1
      ? previousStudentLabel
        ? `Awesome job, ${previousStudentLabel}! Ready for your next mission.`
        : 'Band setup unlocked! Ready to kick off your song.'
      : previousStudentLabel
      ? `Awesome job, ${previousStudentLabel}! Now hand the device to the next teammate.`
      : 'Band setup unlocked! Hand the device to Student A to kick off your song.';

  const fullSpeakText = `${statusAnnouncement} It is ${displayName}'s turn. Mission: ${task.title}. ${task.instruction}`;

  const handleConfirm = () => {
    stopSpeaking();
    onConfirmRef.current();
  };

  useEffect(() => {
    if (!isOpen) return;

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
  }, [isOpen]);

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
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="bg-white border border-stone-200 rounded-2xl max-w-xl w-full max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Top Pass-The-Device Banner */}
            <div className={`px-4 py-2.5 sm:px-6 sm:py-3.5 border-b border-stone-200 ${theme.ring} flex items-center justify-between gap-2 shrink-0`}>
              <div className="flex items-center gap-2 min-w-0">
                <TabletSmartphone className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${theme.softBg}`} />
                <span className={`text-xs sm:text-sm font-bold uppercase tracking-wider truncate ${theme.softBg}`}>
                  {safeSize === 1 ? 'Next Mission Ready' : 'Pass The Device Now'}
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

            {/* Scrollable Body (fits without scrolling on tablets/smartboards; safely scrolls on tiny viewports) */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 sm:px-6 sm:py-5 space-y-3 sm:space-y-4">
              {/* Previous turn completion message */}
              <div className="flex items-center gap-2 text-xs sm:text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 sm:px-3.5 sm:py-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{statusAnnouncement}</span>
              </div>

              {/* Active Student Identity */}
              <div className="flex items-center gap-3.5 sm:gap-4">
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl ${theme.badge} flex flex-col items-center justify-center shrink-0 shadow-sm`}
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
              <div className="rounded-xl border border-stone-200 bg-stone-50/90 p-3 sm:p-4 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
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

              {/* Group Rotation Strip */}
              <div>
                <div className="text-xs font-semibold text-stone-500 mb-1.5">
                  {safeSize === 1
                    ? 'Solo Songwriter (Student A)'
                    : `Turn Seats (${safeSize} students)`}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {STUDENT_LETTERS.slice(0, safeSize).map((letter, idx) => {
                    const memberName = (studentNames[idx] ?? '').trim();
                    const isCurrent = idx === activeSlot;
                    const itemTheme = LETTER_STYLES[letter] ?? LETTER_STYLES.A;
                    return (
                      <div
                        key={letter}
                        className={`rounded-lg border px-1.5 py-1 sm:px-2 sm:py-1.5 text-center transition-all ${
                          isCurrent
                            ? `${itemTheme.ring} border-2 shadow-xs`
                            : 'border-stone-200 bg-white text-stone-500'
                        }`}
                      >
                        <div
                          className={`text-xs font-extrabold ${
                            isCurrent ? itemTheme.softBg : 'text-stone-700'
                          }`}
                        >
                          {letter}
                        </div>
                        <div className="text-[11px] truncate text-stone-600">
                          {memberName || `Student ${letter}`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Pinned Bottom Action Footer (Always visible without scrolling) */}
            <div className="px-4 py-3 sm:px-6 sm:py-4 border-t border-stone-200 bg-white shrink-0">
              <button
                ref={confirmButtonRef}
                type="button"
                onClick={handleConfirm}
                className={`w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-white text-sm sm:text-base font-bold transition-colors shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 ${theme.button}`}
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
