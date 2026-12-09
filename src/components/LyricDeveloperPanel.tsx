import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  RotateCcw,
  Send,
  Shuffle,
  Square,
  Volume2,
} from 'lucide-react';
import type { ClassroomSettings } from '../utils/classroomSettings';
import {
  assembleLyricsText,
  countLineWords,
  parseLyricsSections,
} from '../utils/lyricsBuilder';
import {
  isReadAloudSupported,
  speakText,
  stopSpeaking,
  subscribeSpeechState,
} from '../utils/speechReader';
import { resolveUiTheme, type ClassroomUiTheme } from '../utils/uiThemes';
import { SpeakButton } from './SpeakButton';

interface LyricDeveloperPanelProps {
  lyricsText: string;
  promptText: string;
  isSubmitting: boolean;
  hasSubmitted: boolean;
  submitError: string;
  currentStudentLabel: string;
  classroomSettings: ClassroomSettings;
  isV2?: boolean;
  uiTheme?: ClassroomUiTheme;
  onChangeLyrics: (next: string) => void;
  onChangePrompt: (next: string) => void;
  onResetPrompt: () => void;
  onShuffleLyrics: () => void;
  onBackToStep5: () => void;
  onSubmitToTeacher: () => void;
  onGoToPadletStep: () => void;
  onRegisterFocus: (el: HTMLTextAreaElement | null, label: string) => void;
}

export const LyricDeveloperPanel: React.FC<LyricDeveloperPanelProps> = ({
  lyricsText,
  promptText,
  isSubmitting,
  hasSubmitted,
  submitError,
  currentStudentLabel,
  classroomSettings,
  isV2 = false,
  uiTheme = 'storybook',
  onChangeLyrics,
  onChangePrompt,
  onResetPrompt,
  onShuffleLyrics,
  onBackToStep5,
  onSubmitToTeacher,
  onGoToPadletStep,
  onRegisterFocus,
}) => {
  const activeTheme = resolveUiTheme(uiTheme);
  const [editorMode, setEditorMode] = useState<'full' | 'guided'>('full');
  const [lyricsConfirmed, setLyricsConfirmed] = useState<boolean>(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [activeSpeechKey, setActiveSpeechKey] = useState<string | null>(null);
  const lyricsSpeechKey = useId();
  const prevSubmittingRef = useRef<boolean>(isSubmitting);

  const sections = useMemo(() => parseLyricsSections(lyricsText), [lyricsText]);
  const speechSupported = isReadAloudSupported();

  useEffect(() => {
    if (prevSubmittingRef.current && !isSubmitting && !submitError) {
      setHasUnsavedChanges(false);
    }
    prevSubmittingRef.current = isSubmitting;
  }, [isSubmitting, submitError]);

  useEffect(() => {
    if (!hasSubmitted) {
      setHasUnsavedChanges(false);
    }
  }, [hasSubmitted]);

  useEffect(() => {
    if (!speechSupported) return;
    return subscribeSpeechState(setActiveSpeechKey);
  }, [speechSupported]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const enterActionRef = useRef<() => void>(() => {});
  enterActionRef.current = () => {
    if (hasSubmitted) {
      if (hasUnsavedChanges && !isSubmitting) {
        onSubmitToTeacher();
      } else {
        onGoToPadletStep();
      }
      return;
    }
    if (!lyricsConfirmed) {
      stopSpeaking();
      setLyricsConfirmed(true);
      return;
    }
    if (!isSubmitting) {
      onSubmitToTeacher();
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      const tag = active?.tagName;
      if (
        tag === 'TEXTAREA' ||
        tag === 'INPUT' ||
        tag === 'SELECT' ||
        tag === 'A' ||
        active?.closest('header, nav, [role="dialog"], [data-no-enter-advance="true"], [data-speak-button="true"]')
      ) {
        return;
      }
      e.preventDefault();
      enterActionRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const isReadingLyrics = activeSpeechKey === lyricsSpeechKey;

  const handleToggleReadAloud = () => {
    if (!speechSupported) return;
    const singable = [sections.verse, sections.chorus, sections.outro]
      .filter(Boolean)
      .join('. ');
    const toSpeak = singable.trim() || lyricsText.trim();
    if (!toSpeak) return;
    speakText(lyricsSpeechKey, toSpeak, classroomSettings);
  };

  const handleEditLyrics = (next: string) => {
    if (hasSubmitted) setHasUnsavedChanges(true);
    onChangeLyrics(next);
  };

  const handleEditPrompt = (next: string) => {
    if (hasSubmitted) setHasUnsavedChanges(true);
    onChangePrompt(next);
  };

  const handleResetPromptEdited = () => {
    if (hasSubmitted) setHasUnsavedChanges(true);
    onResetPrompt();
  };

  const handleShuffleEdited = () => {
    if (hasSubmitted) setHasUnsavedChanges(true);
    onShuffleLyrics();
  };

  const updateSection = (field: 'verse' | 'chorus', nextVal: string) => {
    const updated = {
      ...sections,
      [field]: nextVal,
    };
    handleEditLyrics(assembleLyricsText(updated));
  };

  const renderLineMeter = (text: string) => {
    const lines = text.split('\n').filter((l) => l.trim().length > 0);
    if (lines.length === 0) return null;
    const avgWords = Math.round(
      lines.reduce((acc, l) => acc + countLineWords(l), 0) / lines.length
    );
    const maxWords = Math.max(...lines.map((l) => countLineWords(l)));
    const isLong = maxWords > 10;
    return (
      <span
        className={`text-xs font-mono tabular-nums ${
          isLong ? 'text-amber-700' : 'text-stone-500'
        }`}
      >
        {lines.length} lines · ~{avgWords} words/line {isLong ? '(try shorter lines!)' : '(great sing-along length)'}
      </span>
    );
  };

  const turnSubtitle = hasSubmitted
    ? hasUnsavedChanges
      ? 'You edited your song! Press "Update Teacher Copy" below so your teacher receives your latest changes.'
      : 'Your song has been submitted to your teacher! Continue to Part 7 to post on Padlet.'
    : lyricsConfirmed
    ? `${currentStudentLabel}: Great editing! Press "Submit Song to Your Teacher" below so your teacher can create the music.`
    : `${currentStudentLabel}: Read and edit your group’s song lyrics together, then click Done Editing.`;

  return (
    <div className="mt-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-stone-900 text-balance">
              Lyric Developer Studio
            </h1>
            <SpeakButton
              text={`Lyric Developer Studio. ${turnSubtitle}`}
              settings={classroomSettings}
              label="Read Instructions"
            />
          </div>
          <p className="text-sm text-stone-600 mt-1">{turnSubtitle}</p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-xl shrink-0">
          <button
            type="button"
            data-no-enter-advance="true"
            onClick={() => setEditorMode('full')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              editorMode === 'full'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Full Song View
          </button>
          <button
            type="button"
            data-no-enter-advance="true"
            onClick={() => setEditorMode('guided')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              editorMode === 'guided'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Verse &amp; Chorus Boxes
          </button>
        </div>
      </div>

      {/* Action Toolbar (No direct AI buttons for students) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-stone-200">
        <div className="flex flex-wrap items-center gap-2">
          {classroomSettings.allowNewStoryDraft && (
            <button
              type="button"
              data-no-enter-advance="true"
              onClick={handleShuffleEdited}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
            >
              <Shuffle className="w-3.5 h-3.5" />
              New Story Draft
            </button>
          )}
          <span className="text-xs text-stone-500">
            Check rhyming words, rhythm, and your group’s names at the top before submitting.
          </span>
        </div>

        {speechSupported && (
          <button
            type="button"
            data-no-enter-advance="true"
            onClick={handleToggleReadAloud}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-medium whitespace-nowrap ${
              isReadingLyrics
                ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-50'
            }`}
          >
            {isReadingLyrics ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            {isReadingLyrics ? 'Stop Reading' : 'Read Lyrics Aloud'}
          </button>
        )}
      </div>

      {/* Lyric Editing Area */}
      {editorMode === 'full' ? (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label htmlFor="edit-lyrics" className="text-sm font-semibold text-emerald-900">
              Full Song Lyrics
            </label>
            <div className="flex items-center gap-2">
              {renderLineMeter(`${sections.verse}\n${sections.chorus}`)}
              <SpeakButton
                text={lyricsText}
                settings={classroomSettings}
                compact
                ariaLabel="Read full song lyrics aloud"
              />
            </div>
          </div>
          <textarea
            id="edit-lyrics"
            autoComplete="off"
            value={lyricsText}
            onChange={(e) => handleEditLyrics(e.target.value)}
            onFocus={(e) => onRegisterFocus(e.currentTarget, 'Full Song Lyrics')}
            rows={12}
            className={`w-full rounded-xl p-3.5 text-base leading-relaxed text-stone-900 focus:outline-none ${activeTheme.inputFocus} ${
              isV2
                ? `border-2 bg-white shadow-inner ${activeTheme.companionStripV2}`
                : 'border border-stone-300 bg-white'
            }`}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-300 bg-emerald-50/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2">
                <label htmlFor="verse-box" className="text-sm font-bold text-emerald-900">
                  1. Verse (Tell the story &amp; setting)
                </label>
                <SpeakButton
                  text={sections.verse || 'Verse box is empty'}
                  settings={classroomSettings}
                  compact
                  ariaLabel="Read verse aloud"
                />
              </div>
              {renderLineMeter(sections.verse)}
            </div>
            <textarea
              id="verse-box"
              autoComplete="off"
              value={sections.verse}
              onChange={(e) => updateSection('verse', e.target.value)}
              onFocus={(e) => onRegisterFocus(e.currentTarget, 'Verse Lyrics')}
              rows={4}
              placeholder="Write 4 short rhyming lines for your verse..."
              className="w-full rounded-xl border border-stone-300 bg-white p-3.5 text-base leading-relaxed text-stone-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="rounded-xl border border-emerald-300 bg-emerald-50/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2">
                <label htmlFor="chorus-box" className="text-sm font-bold text-emerald-900">
                  2. Chorus (Catchy main hook everyone sings!)
                </label>
                <SpeakButton
                  text={sections.chorus || 'Chorus box is empty'}
                  settings={classroomSettings}
                  compact
                  ariaLabel="Read chorus aloud"
                />
              </div>
              {renderLineMeter(sections.chorus)}
            </div>
            <textarea
              id="chorus-box"
              autoComplete="off"
              value={sections.chorus}
              onChange={(e) => updateSection('chorus', e.target.value)}
              onFocus={(e) => onRegisterFocus(e.currentTarget, 'Chorus Lyrics')}
              rows={4}
              placeholder="Write 4 catchy rhyming lines for your chorus..."
              className="w-full rounded-xl border border-stone-300 bg-white p-3.5 text-base leading-relaxed text-stone-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>
        </div>
      )}

      {/* Music Style & Instrument Prompt */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2">
            <label htmlFor="edit-prompt" className="text-sm font-semibold text-sky-900">
              Music Style &amp; Instrument Plan
            </label>
            <SpeakButton
              text={promptText}
              settings={classroomSettings}
              compact
              ariaLabel="Read music prompt aloud"
            />
          </div>
          <button
            type="button"
            onClick={handleResetPromptEdited}
            className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-900"
          >
            <RotateCcw className="w-3 h-3" />
            Rebuild from Choices
          </button>
        </div>
        <textarea
          id="edit-prompt"
          autoComplete="off"
          value={promptText}
          onChange={(e) => handleEditPrompt(e.target.value)}
          onFocus={(e) => onRegisterFocus(e.currentTarget, 'Music Style Plan')}
          rows={3}
          className="w-full rounded-xl border border-sky-300 bg-sky-50/40 p-3.5 text-sm sm:text-base leading-relaxed text-stone-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20"
        />
      </div>

      {submitError && (
        <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {submitError}
        </div>
      )}

      <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          data-no-enter-advance="true"
          onClick={onBackToStep5}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Part 5
        </button>

        {hasSubmitted ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              data-no-enter-advance="true"
              onClick={onSubmitToTeacher}
              className={`inline-flex items-center gap-1.5 px-4 py-3 rounded-xl text-sm font-semibold transition-colors ${
                hasUnsavedChanges
                  ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-xs'
                  : 'border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900'
              }`}
            >
              <Send className="w-4 h-4" />
              {isSubmitting
                ? 'Updating...'
                : hasUnsavedChanges
                ? 'Save & Update Teacher Copy'
                : 'Update Teacher Copy'}
            </button>
            <button
              type="button"
              onClick={onGoToPadletStep}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold"
            >
              <span>Submitted · Go to Part 7 (Padlet)</span>
              <ArrowRight className="w-4 h-4" />
              {!hasUnsavedChanges && (
                <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-black/15 text-[11px] font-semibold">
                  Enter ↵
                </span>
              )}
            </button>
          </div>
        ) : !lyricsConfirmed ? (
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              setLyricsConfirmed(true);
            }}
            className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl text-white text-base font-bold shadow-xs transition-colors ${activeTheme.primaryBtn}`}
          >
            <Check className="w-4 h-4" />
            <span>Done Editing</span>
            <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-black/15 text-[11px] font-semibold">
              Enter ↵
            </span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onSubmitToTeacher}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-base font-bold shadow-xs transition-colors"
          >
            <Send className="w-4 h-4" />
            <span>{isSubmitting ? 'Sending to Your Teacher...' : 'Submit Song to Your Teacher'}</span>
            <ArrowRight className="w-4 h-4" />
            {!isSubmitting && (
              <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-black/15 text-[11px] font-semibold">
                Enter ↵
              </span>
            )}
          </button>
        )}
      </div>
    </div>
  );
};
