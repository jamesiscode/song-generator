import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Lock,
  Music,
  RotateCcw,
  Shuffle,
  Sparkles,
  Square,
  Volume2,
  Wand2,
} from 'lucide-react';
import type { SongFormData } from '../types/song';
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
import { SpeakButton } from './SpeakButton';

interface LyricDeveloperPanelProps {
  formData: SongFormData;
  lyricsText: string;
  promptText: string;
  testMode: boolean;
  isPolishingLyrics: boolean;
  isGeneratingAudio: boolean;
  hasGeneratedAudio: boolean;
  audioError: string;
  currentStudentLabel: string;
  classroomSettings: ClassroomSettings;
  onChangeLyrics: (next: string) => void;
  onChangePrompt: (next: string) => void;
  onResetPrompt: () => void;
  onShuffleLyrics: () => void;
  onAiDraftLyrics: () => void;
  onAiPolishLyrics: () => void;
  onBackToStep5: () => void;
  onGenerateFinalAudio: () => void;
  onViewFinalSong: () => void;
  onRegisterFocus: (el: HTMLTextAreaElement | null, label: string) => void;
}

export const LyricDeveloperPanel: React.FC<LyricDeveloperPanelProps> = ({
  lyricsText,
  promptText,
  testMode,
  isPolishingLyrics,
  isGeneratingAudio,
  hasGeneratedAudio,
  audioError,
  currentStudentLabel,
  classroomSettings,
  onChangeLyrics,
  onChangePrompt,
  onResetPrompt,
  onShuffleLyrics,
  onAiDraftLyrics,
  onAiPolishLyrics,
  onBackToStep5,
  onGenerateFinalAudio,
  onViewFinalSong,
  onRegisterFocus,
}) => {
  const [editorMode, setEditorMode] = useState<'full' | 'guided'>('full');
  const [lyricsConfirmed, setLyricsConfirmed] = useState<boolean>(false);
  const [activeSpeechKey, setActiveSpeechKey] = useState<string | null>(null);
  const lyricsSpeechKey = useId();

  const sections = useMemo(() => parseLyricsSections(lyricsText), [lyricsText]);
  const speechSupported = isReadAloudSupported();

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
    if (hasGeneratedAudio) {
      onViewFinalSong();
      return;
    }
    if (!lyricsConfirmed) {
      stopSpeaking();
      setLyricsConfirmed(true);
      return;
    }
    if (!isGeneratingAudio) {
      onGenerateFinalAudio();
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
        active?.closest('header, nav, [role="dialog"], [data-no-enter-advance="true"]')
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

  const updateSection = (field: 'verse' | 'chorus', nextVal: string) => {
    const updated = {
      ...sections,
      [field]: nextVal,
    };
    onChangeLyrics(assembleLyricsText(updated));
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

  const turnSubtitle = hasGeneratedAudio
    ? 'Review your full song lyrics or open your final track.'
    : lyricsConfirmed
    ? `${currentStudentLabel}: Great editing! Press the green button below to create your final 30s song.`
    : `${currentStudentLabel}: Read and edit your full song lyrics together, then click Done Editing.`;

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

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-stone-200">
        <div className="flex flex-wrap items-center gap-2">
          {classroomSettings.allowNewStoryDraft && (
            <button
              type="button"
              data-no-enter-advance="true"
              onClick={onShuffleLyrics}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
            >
              <Shuffle className="w-3.5 h-3.5" />
              New Story Draft
            </button>
          )}

          {!testMode && (
            <>
              <button
                type="button"
                data-no-enter-advance="true"
                disabled={isPolishingLyrics}
                onClick={onAiDraftLyrics}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5" />
                {isPolishingLyrics ? 'Writing...' : 'AI Write Lyrics'}
              </button>
              <button
                type="button"
                data-no-enter-advance="true"
                disabled={isPolishingLyrics}
                onClick={onAiPolishLyrics}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 disabled:opacity-60 text-sky-900 text-xs sm:text-sm font-semibold whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                AI Polish Rhymes
              </button>
            </>
          )}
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

      {/* Lyric Editing Area (Starts in Full Song View) */}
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
            onChange={(e) => onChangeLyrics(e.target.value)}
            onFocus={(e) => onRegisterFocus(e.currentTarget, 'Full Song Lyrics')}
            rows={12}
            className="w-full rounded-xl border border-stone-300 bg-white p-3.5 text-base leading-relaxed text-stone-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>
      ) : (
        <div className="space-y-4">
          {/* 1. VERSE */}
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

          {/* 2. CHORUS */}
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

      {/* AI Music Generator Prompt */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2">
            <label htmlFor="edit-prompt" className="text-sm font-semibold text-sky-900">
              AI Music Style &amp; Instrument Prompt
            </label>
            <SpeakButton
              text={promptText}
              settings={classroomSettings}
              compact
              ariaLabel="Read AI music prompt aloud"
            />
          </div>
          <button
            type="button"
            onClick={onResetPrompt}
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
          onChange={(e) => onChangePrompt(e.target.value)}
          onFocus={(e) => onRegisterFocus(e.currentTarget, 'AI Music Prompt')}
          rows={3}
          className="w-full rounded-xl border border-sky-300 bg-sky-50/40 p-3.5 text-sm sm:text-base leading-relaxed text-stone-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20"
        />
      </div>

      {audioError && (
        <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {audioError}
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

          {hasGeneratedAudio ? (
            <button
              type="button"
              onClick={onViewFinalSong}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-semibold"
            >
              <Lock className="w-4 h-4" />
              Track Created · View Final Song
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : !lyricsConfirmed ? (
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setLyricsConfirmed(true);
              }}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-base font-bold shadow-xs transition-colors"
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
              disabled={isGeneratingAudio}
              onClick={onGenerateFinalAudio}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-base font-bold shadow-xs transition-colors"
            >
              <Music className="w-4 h-4" />
              {isGeneratingAudio
                ? 'Creating Your 30s Track...'
                : testMode
                ? 'Create Final 30s Browser Song'
                : 'Create Final 30s AI Song'}
              <ArrowRight className="w-4 h-4" />
              {!isGeneratingAudio && (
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
