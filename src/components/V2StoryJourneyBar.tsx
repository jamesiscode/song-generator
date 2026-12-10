import React from 'react';
import {
  Award,
  BookmarkCheck,
  Check,
  Compass,
  FileText,
  Headphones,
  Lock,
  Monitor,
  Music,
  Sparkles,
  Users,
} from 'lucide-react';
import { type WizardStep } from '../types/song';
import { type QueueStatus } from '../services/submissionsService';
import { resolveUiTheme, type ClassroomUiTheme } from '../utils/uiThemes';
import { STORY_ROAD_IMAGE } from './CharacterAvatar';

interface V2StoryJourneyBarProps {
  currentStep: WizardStep;
  unlockedStep: WizardStep;
  onSelectStep: (step: WizardStep) => void;
  character: string;
  queueStatus: QueueStatus;
  padletConfirmed: boolean;
  currentStudentLabel: string;
  onBrandTap: () => void;
  teacherButtonRevealed: boolean;
  onOpenTeacherView: () => void;
  allowContinueSavedSong: boolean;
  resumeCode: string;
  draftSaveStatus: 'idle' | 'saving' | 'saved' | 'error';
  draftSaveMessage: string;
  onSaveForLater: () => void;
  uiTheme?: ClassroomUiTheme;
}

const JOURNEY_STOPS: Array<{
  step: WizardStep;
  label: string;
  shortLabel: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { step: 1, label: 'Meet Your Band', shortLabel: 'Team', Icon: Users },
  { step: 2, label: 'Pick Your Story', shortLabel: 'Story', Icon: Compass },
  { step: 3, label: 'Choose Instruments', shortLabel: 'Band', Icon: Music },
  { step: 4, label: 'Voice & Words', shortLabel: 'Words', Icon: Sparkles },
  { step: 5, label: 'Name Your Song', shortLabel: 'Title', Icon: Award },
  { step: 6, label: 'Check & Send Lyrics', shortLabel: 'Lyrics', Icon: FileText },
  { step: 7, label: 'Post to Padlet', shortLabel: 'Padlet', Icon: Sparkles },
  { step: 8, label: 'Listen to Your Song', shortLabel: 'Song!', Icon: Headphones },
];

export const V2StoryJourneyBar: React.FC<V2StoryJourneyBarProps> = ({
  currentStep,
  unlockedStep,
  onSelectStep,
  character,
  queueStatus,
  padletConfirmed,
  currentStudentLabel,
  onBrandTap,
  teacherButtonRevealed,
  onOpenTeacherView,
  allowContinueSavedSong,
  resumeCode,
  draftSaveStatus,
  draftSaveMessage,
  onSaveForLater,
  uiTheme = 'storybook',
}) => {
  const theme = resolveUiTheme(uiTheme);
  const completedCount =
    queueStatus === 'ready' && unlockedStep === 8
      ? 8
      : Math.max(0, unlockedStep - 1);
  const percent = Math.round(((queueStatus === 'ready' ? 8 : currentStep) / 8) * 100);
  const activeStop = JOURNEY_STOPS.find((s) => s.step === currentStep) || JOURNEY_STOPS[0];

  return (
    <div className={`mb-5 rounded-3xl overflow-hidden bg-white ${theme.journeyShell}`}>
      {/* Top illustrated road header */}
      <div className="relative h-20 sm:h-24 overflow-hidden bg-slate-900">
        <img
          src={STORY_ROAD_IMAGE}
          alt="Bremen Adventure Song Journey"
          loading="eager"
          decoding="sync"
          fetchPriority="high"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-900/55 to-slate-950/75" />
        <div className="absolute inset-0 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <span
                onClick={onBrandTap}
                className="select-none cursor-default"
              >
                Song Creation Journey
              </span>
              {' • '}Stop {currentStep} of 8
            </p>
            <h2 className="text-base sm:text-lg font-extrabold text-white leading-tight">
              {activeStop.label}
              {character && (
                <span className="ml-2 text-xs font-semibold text-amber-200/90">
                  ({character})
                </span>
              )}
            </h2>
          </div>

          <div className="text-right shrink-0 flex items-center gap-2">
            {teacherButtonRevealed && (
              <button
                type="button"
                data-no-enter-advance="true"
                onClick={onOpenTeacherView}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 hover:bg-white text-slate-900 text-xs font-bold shadow-sm whitespace-nowrap"
              >
                <Monitor className="w-3.5 h-3.5" />
                Teacher View
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 text-slate-900 text-xs font-extrabold shadow-sm">
              {queueStatus === 'ready'
                ? '100% Song Ready!'
                : currentStep === 8
                ? 'Waiting for Song!'
                : padletConfirmed
                ? 'Unlock Song!'
                : `${completedCount}/7 Steps Done`}
            </span>
          </div>
        </div>
      </div>

      {/* Progress Meter + Adventure Trail */}
      <div className={`p-3 sm:p-4 bg-white ${theme.journeyHeaderBg}`}>
        {/* Cohesive Progress Rail */}
        <div className="h-2.5 w-full rounded-full bg-white/80 overflow-hidden mb-3.5 border border-stone-200/80">
          <div
            className={`h-full rounded-full transition-all duration-500 ${theme.journeyProgressFill}`}
            style={{ width: `${Math.max(12, percent)}%` }}
          />
        </div>

        {/* 8 Interactive Visual Stops */}
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5 sm:gap-2">
          {JOURNEY_STOPS.map((stop) => {
            const isUnlocked = stop.step <= unlockedStep;
            const isCurrent = stop.step === currentStep;
            const isDone =
              stop.step < unlockedStep ||
              (stop.step === 8 && queueStatus === 'ready');
            const Icon = stop.Icon;

            return (
              <button
                key={stop.step}
                type="button"
                disabled={!isUnlocked}
                onClick={() => isUnlocked && onSelectStep(stop.step)}
                className={`group relative flex flex-col items-center justify-center py-2 px-1 rounded-2xl border text-center transition-all min-h-[56px] ${
                  isCurrent
                    ? `${theme.journeyStopActive} scale-[1.03]`
                    : isDone
                    ? `${theme.journeyStopDone} hover:scale-[1.02]`
                    : isUnlocked
                    ? 'bg-white border-stone-300 text-slate-800 hover:bg-stone-50'
                    : 'bg-white/60 border-stone-200/80 text-slate-400 cursor-not-allowed'
                }`}
              >
                <div className="relative mb-1">
                  {isDone && !isCurrent ? (
                    <span className={`w-6 h-6 rounded-full bg-white/95 ${theme.journeyTitleAccent} flex items-center justify-center shadow-xs`}>
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  ) : !isUnlocked ? (
                    <span className="w-6 h-6 rounded-full bg-slate-200/70 text-slate-400 flex items-center justify-center">
                      <Lock className="w-3 h-3" />
                    </span>
                  ) : (
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center ${
                        isCurrent ? 'bg-white/20 text-current' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-bold leading-none whitespace-nowrap">
                  {stop.step}. {stop.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Clean Subtitle Strip directly below 1. Team, 2. Story, 3. Band... */}
        <div className="mt-3 pt-2.5 border-t border-stone-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Primary 3 · Town Musicians of Bremen</span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${theme.journeyBatonText}`}>
              Baton: {currentStudentLabel}
            </span>
            {allowContinueSavedSong && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-stone-700">
                  Resume Code: <strong>{resumeCode}</strong>
                </span>
              </>
            )}
          </div>

          {allowContinueSavedSong && (
            <button
              type="button"
              data-no-enter-advance="true"
              disabled={draftSaveStatus === 'saving'}
              onClick={onSaveForLater}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              {draftSaveStatus === 'saving'
                ? 'Saving...'
                : draftSaveStatus === 'saved'
                ? 'Saved for Later ✓'
                : 'Save for Later'}
            </button>
          )}
        </div>

        {allowContinueSavedSong && draftSaveMessage && (
          <div
            className={`mt-2 text-xs font-medium px-3 py-1.5 rounded-lg border ${
              draftSaveStatus === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-sky-50 border-sky-200 text-sky-900'
            }`}
          >
            {draftSaveMessage}
          </div>
        )}
      </div>
    </div>
  );
};
