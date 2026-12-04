import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Lock,
  Music,
  RotateCcw,
  Shuffle,
  Sparkles,
  Square,
  Volume2,
  Wand2,
} from 'lucide-react';
import { RHYME_FAMILIES, type SongFormData } from '../types/song';
import {
  assembleLyricsText,
  countLineWords,
  parseLyricsSections,
} from '../utils/lyricsBuilder';

export type LyricTurnSubTask = 'lyric_verse' | 'lyric_chorus' | 'lyric_outro_create' | 'review';

interface LyricDeveloperPanelProps {
  formData: SongFormData;
  lyricsText: string;
  promptText: string;
  testMode: boolean;
  isPolishingLyrics: boolean;
  isGeneratingAudio: boolean;
  hasGeneratedAudio: boolean;
  audioError: string;
  activeInput: HTMLInputElement | HTMLTextAreaElement | null;
  activeTurnSubTask: LyricTurnSubTask;
  currentStudentLabel: string;
  nextStudentLabel: string;
  onChangeLyrics: (next: string) => void;
  onChangePrompt: (next: string) => void;
  onResetPrompt: () => void;
  onShuffleLyrics: () => void;
  onAiDraftLyrics: () => void;
  onAiPolishLyrics: () => void;
  onBackToStep5: () => void;
  onCompleteLyricSection: () => void;
  onGenerateFinalAudio: () => void;
  onViewFinalSong: () => void;
  onRegisterFocus: (el: HTMLTextAreaElement | null, label: string) => void;
}

function insertTextAtCursor(el: HTMLTextAreaElement | HTMLInputElement, snippet: string) {
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const before = el.value.slice(0, start);
  const needsLeadingSpace = before.length > 0 && !/[\s\n]$/.test(before);
  const inserted = (needsLeadingSpace ? ' ' : '') + snippet;
  const nextVal = before + inserted + el.value.slice(end);

  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(el, nextVal);
  } else {
    el.value = nextVal;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.focus();
  const nextPos = start + inserted.length;
  requestAnimationFrame(() => {
    try {
      el.setSelectionRange(nextPos, nextPos);
    } catch {
      // Ignore selection error
    }
  });
}

export const LyricDeveloperPanel: React.FC<LyricDeveloperPanelProps> = ({
  formData,
  lyricsText,
  promptText,
  testMode,
  isPolishingLyrics,
  isGeneratingAudio,
  hasGeneratedAudio,
  audioError,
  activeInput,
  activeTurnSubTask,
  currentStudentLabel,
  nextStudentLabel,
  onChangeLyrics,
  onChangePrompt,
  onResetPrompt,
  onShuffleLyrics,
  onAiDraftLyrics,
  onAiPolishLyrics,
  onBackToStep5,
  onCompleteLyricSection,
  onGenerateFinalAudio,
  onViewFinalSong,
  onRegisterFocus,
}) => {
  const [editorMode, setEditorMode] = useState<'guided' | 'full'>('guided');
  const [activeRhymeIndex, setActiveRhymeIndex] = useState<number>(0);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const isSolo = (formData.groupSize || 4) <= 1;

  const sections = useMemo(() => parseLyricsSections(lyricsText), [lyricsText]);

  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    return () => {
      if (speechSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [speechSupported]);

  // Keep Guided mode active during turn-by-turn lyric rounds so each student sees their section clearly
  useEffect(() => {
    if (activeTurnSubTask !== 'review') {
      setEditorMode('guided');
    }
  }, [activeTurnSubTask]);

  const handleToggleReadAloud = () => {
    if (!speechSupported) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    const singable = [sections.verse, sections.chorus, sections.outro]
      .filter(Boolean)
      .join('. ');
    if (!singable.trim()) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(singable);
    utterance.rate = 0.92;
    utterance.pitch = 1.05;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const updateSection = (field: 'verse' | 'chorus' | 'outro', nextVal: string) => {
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

  const activeRhymeFamily = RHYME_FAMILIES[activeRhymeIndex] ?? RHYME_FAMILIES[0];

  const handleInsertRhymeWord = (word: string) => {
    if (activeInput) {
      insertTextAtCursor(activeInput, word);
      return;
    }
    const targetField =
      activeTurnSubTask === 'lyric_chorus'
        ? 'chorus'
        : activeTurnSubTask === 'lyric_outro_create'
        ? 'outro'
        : 'verse';
    const nextVal = sections[targetField] ? `${sections[targetField]} ${word}` : word;
    updateSection(targetField, nextVal);
  };

  const isVerseActive = activeTurnSubTask === 'lyric_verse' || activeTurnSubTask === 'review';
  const isChorusActive = activeTurnSubTask === 'lyric_chorus' || activeTurnSubTask === 'review';
  const isOutroActive = activeTurnSubTask === 'lyric_outro_create' || activeTurnSubTask === 'review';

  return (
    <div className="mt-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 text-balance">
            Lyric Developer Studio
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            {activeTurnSubTask === 'lyric_verse' &&
              (isSolo
                ? `${currentStudentLabel}: Shape Section 1 (Verse), then move to Section 2 (Chorus).`
                : `${currentStudentLabel}: Shape Section 1 (Verse), then pass the device to ${nextStudentLabel}.`)}
            {activeTurnSubTask === 'lyric_chorus' &&
              (isSolo
                ? `${currentStudentLabel}: Shape Section 2 (Chorus), then move to Section 3 (Outro).`
                : `${currentStudentLabel}: Shape Section 2 (Chorus), then pass the device to ${nextStudentLabel}.`)}
            {activeTurnSubTask === 'lyric_outro_create' &&
              `${currentStudentLabel}: Finish Section 3 (Outro), review the prompt, and create your 1 final 30s track!`}
            {activeTurnSubTask === 'review' &&
              'Review or fine-tune your Verse, Chorus, and Outro lyrics.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setEditorMode('guided')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              editorMode === 'guided'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Guided Sections
          </button>
          <button
            type="button"
            onClick={() => setEditorMode('full')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              editorMode === 'full'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Full Song View
          </button>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-stone-200">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onShuffleLyrics}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            New Story Draft
          </button>

          {!testMode && (
            <>
              <button
                type="button"
                disabled={isPolishingLyrics}
                onClick={onAiDraftLyrics}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5" />
                {isPolishingLyrics ? 'Writing...' : 'AI Write Lyrics'}
              </button>
              <button
                type="button"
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
            onClick={handleToggleReadAloud}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-medium whitespace-nowrap ${
              isSpeaking
                ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-50'
            }`}
          >
            {isSpeaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            {isSpeaking ? 'Stop Reading' : 'Read Lyrics Aloud'}
          </button>
        )}
      </div>

      {/* P3 Rhyme Helper Drawer */}
      <section aria-label="Rhyme helper" className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
            <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
            <span>P3 Rhyme Helper — Tap your active lyric box, then tap a rhyming word</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-1">
          {RHYME_FAMILIES.map((fam, idx) => (
            <button
              key={fam.ending}
              type="button"
              onClick={() => setActiveRhymeIndex(idx)}
              className={`px-2.5 py-1 rounded-lg text-xs font-mono font-medium transition-colors ${
                activeRhymeIndex === idx
                  ? 'bg-stone-900 text-white'
                  : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-100'
              }`}
            >
              {fam.ending}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {activeRhymeFamily.words.map((word) => (
            <button
              key={word}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleInsertRhymeWord(word)}
              className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-50 text-emerald-900 text-xs sm:text-sm font-medium transition-colors"
            >
              + {word}
            </button>
          ))}
        </div>
      </section>

      {/* Lyric Editing Area */}
      {editorMode === 'guided' ? (
        <div className="space-y-4">
          {/* 1. VERSE */}
          <div
            className={`rounded-xl border p-4 transition-colors ${
              activeTurnSubTask === 'lyric_verse'
                ? 'border-emerald-400 bg-emerald-50/40'
                : 'border-stone-200 bg-white'
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
              <label htmlFor="verse-box" className="text-sm font-bold text-emerald-900 flex items-center gap-2">
                <span>1. Verse (Tell the story &amp; setting)</span>
                {activeTurnSubTask === 'lyric_verse' && (
                  <span className="text-xs font-semibold text-emerald-700">· Active Turn</span>
                )}
                {(activeTurnSubTask === 'lyric_chorus' || activeTurnSubTask === 'lyric_outro_create') && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Done
                  </span>
                )}
              </label>
              {renderLineMeter(sections.verse)}
            </div>
            <textarea
              id="verse-box"
              value={sections.verse}
              readOnly={!isVerseActive}
              onChange={(e) => updateSection('verse', e.target.value)}
              onFocus={(e) => {
                if (isVerseActive) onRegisterFocus(e.currentTarget, 'Verse Lyrics');
              }}
              rows={4}
              placeholder="Write 4 short rhyming lines for your verse..."
              className={`w-full rounded-xl border p-3.5 text-base leading-relaxed focus:outline-none ${
                isVerseActive
                  ? 'border-stone-300 bg-white text-stone-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20'
                  : 'border-stone-200 bg-stone-50 text-stone-600 cursor-default'
              }`}
            />
          </div>

          {/* 2. CHORUS */}
          <div
            className={`rounded-xl border p-4 transition-colors ${
              activeTurnSubTask === 'lyric_chorus'
                ? 'border-emerald-400 bg-emerald-50/40'
                : 'border-stone-200 bg-white'
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
              <label htmlFor="chorus-box" className="text-sm font-bold text-emerald-900 flex items-center gap-2">
                <span>2. Chorus (Catchy main hook everyone sings!)</span>
                {activeTurnSubTask === 'lyric_chorus' && (
                  <span className="text-xs font-semibold text-emerald-700">· Active Turn</span>
                )}
                {activeTurnSubTask === 'lyric_outro_create' && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Done
                  </span>
                )}
                {activeTurnSubTask === 'lyric_verse' && (
                  <span className="text-xs font-medium text-stone-500">· Next student&apos;s turn</span>
                )}
              </label>
              {renderLineMeter(sections.chorus)}
            </div>
            <textarea
              id="chorus-box"
              value={sections.chorus}
              readOnly={!isChorusActive}
              onChange={(e) => updateSection('chorus', e.target.value)}
              onFocus={(e) => {
                if (isChorusActive) onRegisterFocus(e.currentTarget, 'Chorus Lyrics');
              }}
              rows={4}
              placeholder="Write 4 catchy rhyming lines for your chorus..."
              className={`w-full rounded-xl border p-3.5 text-base leading-relaxed focus:outline-none ${
                isChorusActive
                  ? 'border-stone-300 bg-white text-stone-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20'
                  : 'border-stone-200 bg-stone-50 text-stone-600 cursor-default'
              }`}
            />
          </div>

          {/* 3. OUTRO */}
          <div
            className={`rounded-xl border p-4 transition-colors ${
              activeTurnSubTask === 'lyric_outro_create'
                ? 'border-emerald-400 bg-emerald-50/40'
                : 'border-stone-200 bg-white'
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
              <label htmlFor="outro-box" className="text-sm font-bold text-emerald-900 flex items-center gap-2">
                <span>3. Outro (Short joyful ending)</span>
                {activeTurnSubTask === 'lyric_outro_create' && (
                  <span className="text-xs font-semibold text-emerald-700">· Active Turn</span>
                )}
                {(activeTurnSubTask === 'lyric_verse' || activeTurnSubTask === 'lyric_chorus') && (
                  <span className="text-xs font-medium text-stone-500">· Upcoming student turn</span>
                )}
              </label>
              {renderLineMeter(sections.outro)}
            </div>
            <textarea
              id="outro-box"
              value={sections.outro}
              readOnly={!isOutroActive}
              onChange={(e) => updateSection('outro', e.target.value)}
              onFocus={(e) => {
                if (isOutroActive) onRegisterFocus(e.currentTarget, 'Outro Lyrics');
              }}
              rows={2}
              placeholder="Write 1 or 2 punchy ending lines..."
              className={`w-full rounded-xl border p-3.5 text-base leading-relaxed focus:outline-none ${
                isOutroActive
                  ? 'border-stone-300 bg-white text-stone-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20'
                  : 'border-stone-200 bg-stone-50 text-stone-600 cursor-default'
              }`}
            />
          </div>
        </div>
      ) : (
        <div>
          <label htmlFor="edit-lyrics" className="block text-sm font-semibold text-emerald-900 mb-1.5">
            Full Song Lyrics
          </label>
          <textarea
            id="edit-lyrics"
            value={lyricsText}
            onChange={(e) => onChangeLyrics(e.target.value)}
            onFocus={(e) => onRegisterFocus(e.currentTarget, 'Full Song Lyrics')}
            rows={12}
            className="w-full rounded-xl border border-stone-300 bg-white p-3.5 text-base leading-relaxed text-stone-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>
      )}

      {/* AI Music Generator Prompt (Editable during Outro/Final Review) */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <label htmlFor="edit-prompt" className="text-sm font-semibold text-sky-900">
            AI Music Style &amp; Instrument Prompt
          </label>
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

      {!hasGeneratedAudio && activeTurnSubTask === 'lyric_outro_create' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs sm:text-sm text-amber-900">
          Check your full lyrics carefully! Each group creates <strong>1 final 30-second audio track</strong> (regeneration is disabled so everyone finishes on time).
        </div>
      )}

      <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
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
        ) : activeTurnSubTask === 'lyric_verse' || activeTurnSubTask === 'lyric_chorus' ? (
          <button
            type="button"
            onClick={onCompleteLyricSection}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold shadow-xs"
          >
            <span>
              {activeTurnSubTask === 'lyric_verse'
                ? isSolo
                  ? 'Finish Verse & Move to Chorus'
                  : `Finish Verse & Pass to ${nextStudentLabel}`
                : isSolo
                ? 'Finish Chorus & Move to Outro'
                : `Finish Chorus & Pass to ${nextStudentLabel}`}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={isGeneratingAudio}
            onClick={onGenerateFinalAudio}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-base font-bold shadow-xs"
          >
            <Music className="w-4 h-4" />
            {isGeneratingAudio
              ? 'Creating Your 30s Track...'
              : testMode
              ? 'Create Final 30s Browser Song'
              : 'Create Final 30s AI Song'}
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
