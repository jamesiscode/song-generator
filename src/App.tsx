import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  Lock,
  Monitor,
  Play,
  RotateCcw,
  Sparkles,
  TabletSmartphone,
  Users,
  Volume2,
} from 'lucide-react';
import {
  ACTION_OPTIONS,
  ADJECTIVE_OPTIONS,
  CHARACTER_OPTIONS,
  CLASS_OPTIONS,
  DETAIL_SUGGESTIONS,
  FEELING_OPTIONS,
  GENRE_OPTIONS,
  GROUP_OPTIONS_3A,
  GROUP_OPTIONS_3B_TO_3E,
  GROUP_SIZE_OPTIONS,
  HOOK_SUGGESTIONS,
  INSTRUMENT_OPTIONS,
  PADLET_URL,
  SETTING_OPTIONS,
  STUDENT_LETTERS,
  TEMPO_OPTIONS,
  TURN_TASKS,
  VOCAL_STYLE_OPTIONS,
  getGroupOptionsForClass,
  type GeneratedAudioResult,
  type SongFormData,
  type StudentClass,
  type WizardStep,
} from './types/song';
import {
  buildAiPrompt,
  buildVariedSongText,
  copySyncWithFallback,
  copyToClipboardWithFallback,
  suggestSongTitles,
} from './utils/lyricsBuilder';
import {
  previewGenreGroove,
  previewInstrumentSound,
  renderBrowserBackingTrack,
} from './utils/browserAudioSynth';
import { CharacterAvatar, STUDIO_HERO_IMAGE } from './components/CharacterAvatar';
import { TurnHandoffModal } from './components/TurnHandoffModal';
import { VirtualKeyboard } from './components/VirtualKeyboard';
import { LyricDeveloperPanel, type LyricTurnSubTask } from './components/LyricDeveloperPanel';
import { TeacherVault } from './components/TeacherVault';
import {
  getOrCreateTabletSessionId,
  rotateTabletSessionId,
  saveSubmissionToCloud,
  syncLiveSessionToCloud,
} from './services/submissionsService';

const STORAGE_KEY = 'ymtcps_song_generator_v5_state';

const DEFAULT_FORM: SongFormData = {
  studentClass: '3A',
  groupName: '',
  groupSize: 4,
  studentNames: ['', '', '', '', '', ''],
  groupMembers: '',
  character: 'Dog',
  setting: 'On the Road to Bremen',
  feeling: 'Happy',
  instruments: [],
  genre: 'pop',
  tempo: 'medium',
  action: 'singing',
  adjective: 'brave',
  vocalStyle: 'Kids Choir',
  detail: '',
  storyHook: 'Together we are stronger!',
  songTitle: '',
};

const LOCAL_FALLBACK_PASSWORDS: Record<number, string> = {
  1: 'Bremen',
  2: 'P3',
  3: 'YMTCPS',
  4: 'MrJames',
  5: 'Create',
};

type IntroStage = 'select_size' | 'confirm_student_a' | 'done';

interface SavedState {
  introStage: IntroStage;
  formData: SongFormData;
  currentStep: WizardStep;
  unlockedStep: WizardStep;
  currentTurnIndex: number;
  unlockedTurnIndex: number;
  lyricsText: string;
  promptText: string;
  testMode: boolean;
}

function buildGroupMembersString(names: string[], size: number): string {
  const safeSize = Math.min(6, Math.max(1, size));
  return STUDENT_LETTERS.slice(0, safeSize)
    .map((letter, idx) => {
      const n = (names[idx] ?? '').trim();
      return n ? `${letter}: ${n}` : '';
    })
    .filter(Boolean)
    .join(', ');
}

function getStudentLabel(turnIndex: number, groupSize: number, studentNames: string[]): string {
  const safeSize = Math.min(6, Math.max(1, groupSize || 4));
  const slot = Math.max(0, turnIndex) % safeSize;
  const letter = STUDENT_LETTERS[slot] ?? 'A';
  const name = (studentNames[slot] ?? '').trim();
  return name ? `Student ${letter} (${name})` : `Student ${letter}`;
}

export default function App() {
  const [introStage, setIntroStage] = useState<IntroStage>('select_size');
  const [formData, setFormData] = useState<SongFormData>(DEFAULT_FORM);
  const [currentStep, setCurrentStep] = useState<WizardStep>(1);
  const [unlockedStep, setUnlockedStep] = useState<WizardStep>(1);
  const [currentTurnIndex, setCurrentTurnIndex] = useState<number>(0);
  const [unlockedTurnIndex, setUnlockedTurnIndex] = useState<number>(0);
  const [testMode, setTestMode] = useState<boolean>(true);

  const [handoffModalOpen, setHandoffModalOpen] = useState<boolean>(false);
  const [handoffPreviousStudent, setHandoffPreviousStudent] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState<boolean>(false);

  const [passwords, setPasswords] = useState<Record<number, string>>({
    1: '',
    2: '',
    3: '',
    4: '',
    5: '',
  });
  const [stepErrors, setStepErrors] = useState<Record<number, string>>({});
  const [turnError, setTurnError] = useState<string>('');
  const [instrumentWarning, setInstrumentWarning] = useState<string>('');
  const [verifyingStep, setVerifyingStep] = useState<number | null>(null);

  const [lyricsText, setLyricsText] = useState<string>('');
  const [promptText, setPromptText] = useState<string>('');
  const [lastIndices, setLastIndices] = useState<{ verse: number; chorus: number }>({
    verse: -1,
    chorus: -1,
  });

  const [isPolishingLyrics, setIsPolishingLyrics] = useState<boolean>(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState<boolean>(false);
  const [audioResult, setAudioResult] = useState<GeneratedAudioResult | null>(null);
  const [audioError, setAudioError] = useState<string>('');
  const [showTitleSuggestions, setShowTitleSuggestions] = useState<boolean>(false);

  const [viewMode, setViewMode] = useState<'wizard' | 'vault'>('wizard');
  const [cloudBackupStatus, setCloudBackupStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [cloudBackupError, setCloudBackupError] = useState<string>('');
  const [savedSongId, setSavedSongId] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [showResetConfirm, setShowResetConfirm] = useState<boolean>(false);

  const [activeInput, setActiveInput] = useState<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [activeFieldLabel, setActiveFieldLabel] = useState<string>('Tap a typing box above');

  const sessionIdRef = useRef<string>(getOrCreateTabletSessionId());
  const objectUrlRef = useRef<string | null>(null);
  const lastFormSignatureRef = useRef<string>('');
  const saveInFlightRef = useRef<boolean>(false);
  const savedAudioKeyRef = useRef<string | null>(null);
  const hydratedRef = useRef<boolean>(false);

  // Restore saved progress on initial load
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedState>;
        if (parsed.formData) {
          const restoredNames = Array.isArray(parsed.formData.studentNames)
            ? [...parsed.formData.studentNames, '', '', '', '', '', ''].slice(0, 6)
            : ['', '', '', '', '', ''];
          const restoredSize = Math.min(6, Math.max(1, parsed.formData.groupSize ?? 4));
          setFormData({
            ...DEFAULT_FORM,
            ...parsed.formData,
            groupSize: restoredSize,
            studentNames: restoredNames,
            groupMembers:
              parsed.formData.groupMembers || buildGroupMembersString(restoredNames, restoredSize),
          });
        }
        if (parsed.introStage) {
          setIntroStage(parsed.introStage);
        } else if ((parsed.unlockedStep ?? 1) > 1 || (parsed.unlockedTurnIndex ?? 0) > 0) {
          setIntroStage('done');
        }
        if (parsed.currentStep) setCurrentStep(parsed.currentStep);
        if (parsed.unlockedStep) setUnlockedStep(parsed.unlockedStep);
        if (typeof parsed.currentTurnIndex === 'number') setCurrentTurnIndex(parsed.currentTurnIndex);
        if (typeof parsed.unlockedTurnIndex === 'number') setUnlockedTurnIndex(parsed.unlockedTurnIndex);
        if (typeof parsed.lyricsText === 'string') setLyricsText(parsed.lyricsText);
        if (typeof parsed.promptText === 'string') setPromptText(parsed.promptText);
        if (typeof parsed.testMode === 'boolean') setTestMode(parsed.testMode);
      }
    } catch {
      // Ignore corrupt localStorage entries
    } finally {
      hydratedRef.current = true;
    }
  }, []);

  // Persist progress locally
  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      const stateToSave: SavedState = {
        introStage,
        formData,
        currentStep,
        unlockedStep,
        currentTurnIndex,
        unlockedTurnIndex,
        lyricsText,
        promptText,
        testMode,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
    } catch {
      // Ignore storage quota issues
    }
  }, [
    introStage,
    formData,
    currentStep,
    unlockedStep,
    currentTurnIndex,
    unlockedTurnIndex,
    lyricsText,
    promptText,
    testMode,
  ]);

  const activeTurnLabel = useMemo(() => {
    if (introStage !== 'done') return 'Group Check-In';
    return getStudentLabel(currentTurnIndex, formData.groupSize, formData.studentNames);
  }, [introStage, currentTurnIndex, formData.groupSize, formData.studentNames]);

  // Live Classroom Monitor sync (debounced ~750ms)
  useEffect(() => {
    if (!hydratedRef.current || viewMode !== 'wizard') return;
    const timer = window.setTimeout(() => {
      void syncLiveSessionToCloud({
        sessionId: sessionIdRef.current,
        formData,
        activeTurn: activeTurnLabel,
        currentStep,
        unlockedStep,
        lyricsText,
        promptText,
        audioGenerated: Boolean(audioResult),
        savedToVault: cloudBackupStatus === 'saved',
      }).then((resolvedId) => {
        sessionIdRef.current = resolvedId;
      });
    }, 750);
    return () => window.clearTimeout(timer);
  }, [
    formData,
    activeTurnLabel,
    currentStep,
    unlockedStep,
    lyricsText,
    promptText,
    audioResult,
    cloudBackupStatus,
    viewMode,
  ]);

  // Clear stale input reference when changing wizard steps or turns
  useEffect(() => {
    setActiveInput(null);
    setActiveFieldLabel('Tap a typing box above');
  }, [currentStep, currentTurnIndex]);

  // Clean up blob URLs on unmount
  useEffect(() => {
    return () => {
      if (objectUrlRef.current && objectUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const titleSuggestions = useMemo(() => suggestSongTitles(formData), [formData]);

  const groupedActions = useMemo(() => {
    const groups: Record<string, Array<(typeof ACTION_OPTIONS)[number]>> = {};
    ACTION_OPTIONS.forEach((act) => {
      if (!groups[act.group]) groups[act.group] = [];
      groups[act.group].push(act);
    });
    return Object.entries(groups);
  }, []);

  const classGroupOptions = useMemo(
    () => getGroupOptionsForClass(formData.studentClass),
    [formData.studentClass]
  );

  const currentTurnDef =
    TURN_TASKS[Math.min(TURN_TASKS.length - 1, Math.max(0, currentTurnIndex))];
  const nextTurnIndex = Math.min(TURN_TASKS.length - 1, currentTurnIndex + 1);
  const nextStudentLabel = getStudentLabel(
    nextTurnIndex,
    formData.groupSize,
    formData.studentNames
  );
  const currentStudentLabel = getStudentLabel(
    currentTurnIndex,
    formData.groupSize,
    formData.studentNames
  );

  const registerFocus = (
    el: HTMLInputElement | HTMLTextAreaElement | null,
    label: string
  ) => {
    if (el) {
      setActiveInput(el);
      setActiveFieldLabel(label);
    }
  };

  const updateField = <K extends keyof SongFormData>(key: K, value: SongFormData[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectClass = (cls: StudentClass) => {
    setFormData((prev) => {
      const validSet =
        cls === '3A'
          ? new Set<string>(GROUP_OPTIONS_3A)
          : new Set<string>(GROUP_OPTIONS_3B_TO_3E);
      const otherSet =
        cls === '3A'
          ? new Set<string>(GROUP_OPTIONS_3B_TO_3E)
          : new Set<string>(GROUP_OPTIONS_3A);
      // Clear mismatched group preset from the other class format
      const shouldClearGroup = otherSet.has(prev.groupName) && !validSet.has(prev.groupName);
      return {
        ...prev,
        studentClass: cls,
        groupName: shouldClearGroup ? '' : prev.groupName,
      };
    });
  };

  const handleSelectGroupSize = (size: number) => {
    setFormData((prev) => {
      const nextMembers = buildGroupMembersString(prev.studentNames, size);
      return {
        ...prev,
        groupSize: size,
        groupMembers: nextMembers,
      };
    });
  };

  const handleUpdateStudentName = (index: number, value: string) => {
    setFormData((prev) => {
      const nextNames = [...prev.studentNames];
      nextNames[index] = value;
      return {
        ...prev,
        studentNames: nextNames,
        groupMembers: buildGroupMembersString(nextNames, prev.groupSize),
      };
    });
  };

  const toggleInstrument = (instrumentValue: string) => {
    setFormData((prev) => {
      const exists = prev.instruments.includes(instrumentValue);
      if (exists) {
        setInstrumentWarning('');
        return {
          ...prev,
          instruments: prev.instruments.filter((item) => item !== instrumentValue),
        };
      }
      if (prev.instruments.length >= 3) {
        setInstrumentWarning('You can only select a maximum of 3 instruments!');
        return prev;
      }
      setInstrumentWarning('');
      return {
        ...prev,
        instruments: [...prev.instruments, instrumentValue],
      };
    });
  };

  const verifyStepPassword = async (step: 1 | 2 | 3 | 4 | 5): Promise<boolean> => {
    const entered = (passwords[step] ?? '').trim();
    try {
      const res = await fetch('/api/verify-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step, password: entered }),
      });
      if (res.ok) return true;
      if (res.status === 401) return false;
    } catch {
      // Fallback for offline preview
    }
    return entered === LOCAL_FALLBACK_PASSWORDS[step];
  };

  const validateStepFields = (step: 1 | 2 | 3 | 4 | 5): string | null => {
    if (step === 1) {
      if (!formData.groupName.trim()) {
        return `Please pick your group (${formData.studentClass === '3A' ? 'Group A–H' : 'Group 1–9'}).`;
      }
      const missingIndices = STUDENT_LETTERS.slice(0, formData.groupSize)
        .map((letter, idx) => ((formData.studentNames[idx] ?? '').trim() ? null : letter))
        .filter(Boolean);
      if (missingIndices.length > 0) {
        return `Please enter names for Student ${missingIndices.join(', ')}.`;
      }
    }
    if (step === 3 && formData.instruments.length === 0) {
      return 'Please pick at least 1 instrument (up to 3) for your song.';
    }
    if (step === 5) {
      if (!formData.detail.trim()) {
        return `Please answer Question 12 about the ${formData.character.toLowerCase()}.`;
      }
      if (!formData.songTitle.trim()) {
        return 'Please enter a Song Title (Question 14).';
      }
    }
    return null;
  };

  const triggerHandoffToTurn = (nextIdx: number, previousLabel: string | null) => {
    const clampedIdx = Math.min(TURN_TASKS.length - 1, Math.max(0, nextIdx));
    const nextTask = TURN_TASKS[clampedIdx];
    setTurnError('');
    setCurrentTurnIndex(clampedIdx);
    setUnlockedTurnIndex((prev) => (clampedIdx > prev ? clampedIdx : prev));
    setUnlockedStep((prev) => (nextTask.wizardStep > prev ? nextTask.wizardStep : prev));
    setCurrentStep(nextTask.wizardStep);
    setHandoffPreviousStudent(previousLabel);
    if (formData.groupSize > 1) {
      setHandoffModalOpen(true);
    } else {
      setHandoffModalOpen(false);
    }
  };

  const handleCompleteInlineTurn = (turnIdx: number) => {
    // Validate turn-specific inputs before passing the device
    if (turnIdx === 3 && formData.instruments.length === 0) {
      setTurnError('Pick at least 1 instrument before passing the device!');
      return;
    }
    if (turnIdx === 7 && !formData.detail.trim()) {
      setTurnError(`Please write or pick what the ${formData.character.toLowerCase()} loves doing!`);
      return;
    }

    const prevStudent = getStudentLabel(turnIdx, formData.groupSize, formData.studentNames);
    triggerHandoffToTurn(turnIdx + 1, prevStudent);
  };

  const handleAdvanceStep = async (step: 1 | 2 | 3 | 4 | 5) => {
    const fieldError = validateStepFields(step);
    if (fieldError) {
      setStepErrors((prev) => ({ ...prev, [step]: fieldError }));
      return;
    }

    const alreadyUnlocked = unlockedStep > step;
    if (!alreadyUnlocked) {
      setVerifyingStep(step);
      const valid = await verifyStepPassword(step);
      setVerifyingStep(null);

      if (!valid) {
        setStepErrors((prev) => ({
          ...prev,
          [step]: 'Incorrect password! Check capital and small letters.',
        }));
        return;
      }
    }

    setStepErrors((prev) => ({ ...prev, [step]: '' }));

    if (step === 5) {
      const currentSignature = JSON.stringify(formData);
      if (!lyricsText.trim() || lastFormSignatureRef.current !== currentSignature) {
        const built = buildVariedSongText(formData, lastIndices);
        setLyricsText(built.text);
        setLastIndices({ verse: built.verseIndex, chorus: built.chorusIndex });
        setPromptText(buildAiPrompt(formData));
        lastFormSignatureRef.current = currentSignature;
      }
    }

    const stepEndTurnIndex = step === 1 ? 0 : step === 2 ? 2 : step === 3 ? 4 : step === 4 ? 6 : 8;
    const prevStudent = getStudentLabel(stepEndTurnIndex, formData.groupSize, formData.studentNames);
    const nextIdx = stepEndTurnIndex + 1;

    if (unlockedTurnIndex > nextIdx) {
      // Already unlocked earlier; jump cleanly without forcing re-pass unless actively advancing
      const targetStep = TURN_TASKS[nextIdx].wizardStep;
      setCurrentTurnIndex(nextIdx);
      setCurrentStep(targetStep);
      return;
    }

    triggerHandoffToTurn(nextIdx, prevStudent);
  };

  const handleShuffleLyrics = () => {
    const built = buildVariedSongText(formData, lastIndices);
    setLyricsText(built.text);
    setLastIndices({ verse: built.verseIndex, chorus: built.chorusIndex });
    setPromptText(buildAiPrompt(formData));
  };

  const handleAiLyricsRequest = async (mode: 'draft' | 'polish') => {
    setIsPolishingLyrics(true);
    setAudioError('');
    try {
      const res = await fetch('/api/generate-lyrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          mode,
          currentLyrics: lyricsText,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAudioError(json.error || 'Could not generate AI lyrics.');
        return;
      }
      if (json.lyrics) {
        setLyricsText(json.lyrics);
      }
    } catch {
      setAudioError('Network error while generating AI lyrics.');
    } finally {
      setIsPolishingLyrics(false);
    }
  };

  const persistFinalSong = async (resultToSave: GeneratedAudioResult) => {
    if (saveInFlightRef.current) return;
    if (savedAudioKeyRef.current === resultToSave.audioUrl) return;

    saveInFlightRef.current = true;
    setCloudBackupStatus('saving');
    setCloudBackupError('');
    try {
      const saved = await saveSubmissionToCloud({
        formData,
        lyrics: lyricsText,
        aiPrompt: promptText,
        audioResult: resultToSave,
        draftCount: 1,
      });
      savedAudioKeyRef.current = resultToSave.audioUrl;
      setSavedSongId(saved.id);
      setCloudBackupStatus('saved');
    } catch (err) {
      setCloudBackupStatus('error');
      setCloudBackupError(
        err instanceof Error ? err.message : 'Could not save final song to Teacher Vault.'
      );
    } finally {
      saveInFlightRef.current = false;
    }
  };

  const generateFinalAudioOnce = async () => {
    // Hard guard: disallow regeneration once an audio track has been created
    if (audioResult) {
      setUnlockedStep(7);
      setCurrentStep(7);
      setCurrentTurnIndex(12);
      setUnlockedTurnIndex(12);
      return;
    }

    const prevStudent = getStudentLabel(11, formData.groupSize, formData.studentNames);
    setIsGeneratingAudio(true);
    setAudioError('');
    saveInFlightRef.current = false;
    savedAudioKeyRef.current = null;
    setCloudBackupStatus('idle');
    setCloudBackupError('');
    setSavedSongId('');

    if (objectUrlRef.current && objectUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    if (testMode) {
      try {
        const rendered = await renderBrowserBackingTrack(formData, 0);
        objectUrlRef.current = rendered.audioUrl;
        const result: GeneratedAudioResult = {
          audioUrl: rendered.audioUrl,
          mimeType: 'audio/mpeg',
          fileExtension: 'mp3',
          source: 'browser-test',
          summary: rendered.summary,
        };
        setAudioResult(result);
        triggerHandoffToTurn(12, prevStudent);
      } catch (err) {
        setAudioError(
          err instanceof Error
            ? `Browser audio error: ${err.message}`
            : 'Could not render 30-second browser audio.'
        );
      } finally {
        setIsGeneratingAudio(false);
      }
      return;
    }

    // Live Lyria AI Mode
    try {
      const res = await fetch('/api/generate-song', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          lyrics: lyricsText,
          vocalStyle: formData.vocalStyle,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAudioError(
          json.error ||
            'Could not generate Lyria AI audio. Switch Test Mode ON in the workspace bar to test free browser audio.'
        );
        return;
      }
      const mime: string = json.mimeType || 'audio/mpeg';
      const ext: 'mp3' | 'wav' = mime.includes('wav') ? 'wav' : 'mp3';
      const result: GeneratedAudioResult = {
        audioUrl: json.audioDataUrl,
        mimeType: mime,
        fileExtension: ext,
        source: 'lyria-ai',
        summary: json.generatedText || '30s AI track generated with Lyria',
      };
      setAudioResult(result);
      triggerHandoffToTurn(12, prevStudent);
    } catch {
      setAudioError(
        'Could not reach server for Lyria AI audio. Switch Test Mode ON in the workspace bar for free browser audio.'
      );
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const handleCopyAll = async () => {
    const combinedText = `--- LYRICS ---\n${lyricsText}\n\n--- AI PROMPT ---\n${promptText}`;
    const ok = await copyToClipboardWithFallback(combinedText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    }
  };

  const handleOpenPadletAutoCopy = () => {
    const combinedText = `--- LYRICS ---\n${lyricsText}\n\n--- AI PROMPT ---\n${promptText}`;
    copySyncWithFallback(combinedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 4000);
    if (
      audioResult &&
      cloudBackupStatus === 'idle' &&
      !saveInFlightRef.current &&
      savedAudioKeyRef.current !== audioResult.audioUrl
    ) {
      void persistFinalSong(audioResult);
    }
  };

  const handleResetSong = () => {
    if (objectUrlRef.current && objectUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    localStorage.removeItem(STORAGE_KEY);
    sessionIdRef.current = rotateTabletSessionId();
    lastFormSignatureRef.current = '';
    setIntroStage('select_size');
    setFormData(DEFAULT_FORM);
    setCurrentStep(1);
    setUnlockedStep(1);
    setCurrentTurnIndex(0);
    setUnlockedTurnIndex(0);
    setHandoffModalOpen(false);
    setHandoffPreviousStudent(null);
    setPasswords({ 1: '', 2: '', 3: '', 4: '', 5: '' });
    setStepErrors({});
    setTurnError('');
    setInstrumentWarning('');
    setLyricsText('');
    setPromptText('');
    setAudioResult(null);
    setAudioError('');
    saveInFlightRef.current = false;
    savedAudioKeyRef.current = null;
    setCloudBackupStatus('idle');
    setCloudBackupError('');
    setSavedSongId('');
    setViewMode('wizard');
    setShowResetConfirm(false);
  };

  const sanitizedFileName = (formData.songTitle.trim() || 'my-bremen-song')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const stepLabel =
    currentStep <= 5
      ? `Part ${currentStep} of 5`
      : currentStep === 6
      ? 'Lyric Developer Studio'
      : 'Final Song & Audio';

  const characterLower =
    formData.character === 'Bremen Band' ? 'Bremen Band' : formData.character.toLowerCase();

  const selectedGenreObj = GENRE_OPTIONS.find((g) => g.value === formData.genre);

  const isViewingEarlierStep =
    introStage === 'done' && currentStep < currentTurnDef.wizardStep;

  const activeLyricSubTask: LyricTurnSubTask =
    audioResult || currentStep > 6
      ? 'review'
      : currentTurnDef.subTask === 'lyric_verse' ||
        currentTurnDef.subTask === 'lyric_chorus' ||
        currentTurnDef.subTask === 'lyric_outro_create'
      ? currentTurnDef.subTask
      : 'lyric_outro_create';

  return (
    <div className="min-h-screen bg-[#f7f7f5] text-stone-900 flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="bg-white border-b border-stone-200 px-4 sm:px-8 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8">
          <span className="text-lg sm:text-xl font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0">
            Bremen Song Studio
          </span>

          <nav aria-label="Wizard progress" className="hidden md:flex items-center gap-6 text-sm text-stone-600">
            {viewMode === 'wizard' ? (
              introStage === 'done' ? (
                ([1, 2, 3, 4, 5, 6, 7] as WizardStep[]).map((s) => {
                  const label = s <= 5 ? `Part ${s}` : s === 6 ? 'Lyrics' : 'Final';
                  const canJump = s <= unlockedStep;
                  const isActive = s === currentStep;
                  return (
                    <button
                      key={s}
                      type="button"
                      disabled={!canJump}
                      onClick={() => canJump && setCurrentStep(s)}
                      className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
                        isActive
                          ? 'text-emerald-700 font-bold border-b-2 border-emerald-600'
                          : canJump
                          ? 'text-stone-700 hover:text-stone-950 font-medium'
                          : 'text-stone-400 cursor-not-allowed'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })
              ) : null
            ) : (
              <span className="text-stone-700 font-medium whitespace-nowrap">
                Teacher Live Monitor &amp; Saved Song Vault
              </span>
            )}
          </nav>

          <button
            type="button"
            onClick={() => setViewMode((prev) => (prev === 'wizard' ? 'vault' : 'wizard'))}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'vault'
                ? 'bg-stone-900 border-stone-900 text-white'
                : 'bg-white border-stone-300 text-stone-800 hover:bg-stone-100'
            }`}
          >
            <Monitor className="w-4 h-4" />
            <span>{viewMode === 'vault' ? 'Back to Student View' : 'Teacher View'}</span>
          </button>
        </div>
      </header>

      {/* Workspace Mode Bar (Student View, shown once check-in is complete) */}
      {viewMode === 'wizard' && introStage === 'done' && (
        <div className="bg-white/90 border-b border-stone-200 px-4 sm:px-8 py-2">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-stone-600">
              Primary 3 · Town Musicians of Bremen Songwriting
              <span aria-hidden="true"> · </span>
              <span className="font-semibold text-emerald-800">
                Baton: {currentStudentLabel}
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={testMode}
                onClick={() => setTestMode((prev) => !prev)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  testMode
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-sky-50 border-sky-300 text-sky-800 hover:bg-sky-100'
                }`}
                title="Toggle between free browser-synthesized 30s audio and live Lyria AI generation"
              >
                <span>{testMode ? 'Test Mode: Free Audio ON' : 'Live AI Mode (Lyria + Gemini)'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 text-xs font-medium whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                New Song
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Automated Pass-The-Device Turn Modal */}
      <TurnHandoffModal
        isOpen={handoffModalOpen}
        turnIndex={currentTurnIndex}
        groupSize={formData.groupSize}
        studentNames={formData.studentNames}
        previousStudentLabel={handoffPreviousStudent}
        onConfirmTurn={() => setHandoffModalOpen(false)}
      />

      {/* Reset Confirmation Modal */}
      {showResetConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-stone-950/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-stone-200 rounded-2xl max-w-sm w-full p-6 shadow-xl">
            <h3 className="text-lg font-bold text-stone-900">Start a new song?</h3>
            <p className="text-sm text-stone-600 mt-2 leading-relaxed">
              This will clear your current group answers, turn order, lyrics, and generated audio, and return to Part 1.
            </p>
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 rounded-xl border border-stone-300 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetSong}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700"
              >
                Clear &amp; Restart
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8">
        {viewMode === 'vault' ? (
          <TeacherVault />
        ) : introStage !== 'done' ? (
          <div className="max-w-2xl mx-auto pt-4 sm:pt-8">
            <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs">
              {/* STEP 0a: Load-up Group Size Selection (1-6) */}
              {introStage === 'select_size' && (
                <div className="space-y-6">
                  <div>
                    <div className="text-xs font-bold text-emerald-700 uppercase tracking-wide">
                      Before You Begin
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 text-balance mt-1">
                      How Many Students Are in Your Group?
                    </h1>
                    <p className="text-sm text-stone-600 mt-1.5 leading-relaxed">
                      Choose 1 to 6 students to start building your Bremen Band song.
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <Users className="w-4 h-4 text-emerald-700" />
                      <span className="text-sm font-semibold text-stone-800">
                        Tap the number of students in your group:
                      </span>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                      {GROUP_SIZE_OPTIONS.map((count) => {
                        const selected = formData.groupSize === count;
                        return (
                          <button
                            key={count}
                            type="button"
                            onClick={() => handleSelectGroupSize(count)}
                            className={`min-h-[60px] rounded-xl border text-lg sm:text-xl font-extrabold transition-all tabular-nums ${
                              selected
                                ? 'bg-emerald-600 border-emerald-700 text-white shadow-sm ring-2 ring-emerald-600/20'
                                : 'bg-stone-50 border-stone-300 text-stone-800 hover:bg-stone-100'
                            }`}
                          >
                            {count}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIntroStage('confirm_student_a')}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold shadow-xs"
                  >
                    <span>
                      Confirm {formData.groupSize} {formData.groupSize === 1 ? 'Student' : 'Students'} &amp; Continue
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* STEP 0b: Hand Device to Student A Confirmation */}
              {introStage === 'confirm_student_a' && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2.5 text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm font-semibold">
                    <TabletSmartphone className="w-5 h-5 shrink-0" />
                    <span>
                      {formData.groupSize === 1
                        ? '1 student ready · Confirm Student A is holding the device before Part 1!'
                        : `Group of ${formData.groupSize} ready · Pass the device before starting Part 1!`}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-emerald-600 text-white flex flex-col items-center justify-center shrink-0 shadow-sm">
                      <span className="text-[10px] font-semibold uppercase tracking-wider opacity-90">
                        Student
                      </span>
                      <span className="text-3xl font-extrabold leading-none">A</span>
                    </div>
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                        First Turn Confirmation
                      </div>
                      <h1 className="text-2xl font-bold text-stone-900 text-balance mt-0.5">
                        Hand the Device to Student A
                      </h1>
                    </div>
                  </div>

                  <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-1.5">
                    <div className="text-sm font-bold text-stone-900">
                      Student A&apos;s First Mission:
                    </div>
                    <p className="text-sm text-stone-600 leading-relaxed">
                      {formData.groupSize === 1
                        ? 'Student A will choose your Class, Group, and enter your name in Part 1 to start your song.'
                        : "Student A will choose your Class, Group, and enter everyone's names in Part 1, then pass the device to Student B."}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setIntroStage('select_size')}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 text-sm font-semibold"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Change Group Size
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setCurrentTurnIndex(0);
                        setCurrentStep(1);
                        setIntroStage('done');
                      }}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold shadow-xs"
                    >
                      <Check className="w-4 h-4" />
                      <span>OK — Student A is Holding the Device</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="max-w-4xl mx-auto space-y-5">
            {/* Primary Interactive Studio Column */}
            <div className="space-y-5">
              {/* Storybook Studio Hero Banner on Part 1 */}
              {currentStep === 1 && !heroImgFailed && (
                <div className="relative rounded-2xl overflow-hidden border border-stone-200 bg-stone-900 shadow-xs">
                  <img
                    src={STUDIO_HERO_IMAGE}
                    alt="The Town Musicians of Bremen performing together in a warm music studio"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-44 sm:h-56 object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-stone-950/85 via-stone-950/35 to-transparent flex items-end p-5 sm:p-6">
                    <div className="max-w-xl">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        Group Songwriting Studio
                      </div>
                      <h2 className="text-xl sm:text-2xl font-bold text-white text-balance leading-snug mt-0.5">
                        Create Your Bremen Band&apos;s Original Song Together
                      </h2>
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-8 shadow-xs">
                {/* Card Header + Active Turn Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-200">
                  <div className="text-xs font-bold text-emerald-700 tracking-wide uppercase">
                    {stepLabel}
                  </div>
                  <div className="text-xs text-stone-500 font-mono tabular-nums">
                    Task {currentTurnIndex + 1} / {TURN_TASKS.length} · Step {currentStep} / 7
                  </div>
                </div>

                {/* Active Turn Baton Banner */}
                <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-emerald-800">
                      Device Holder: <span className="font-bold">{currentStudentLabel}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{currentTurnDef.title}</span>
                    </div>
                    {isViewingEarlierStep && (
                      <div className="text-xs text-stone-600 mt-0.5">
                        Viewing an earlier part for reference. Ready to continue your active turn?
                      </div>
                    )}
                  </div>

                  {isViewingEarlierStep ? (
                    <button
                      type="button"
                      onClick={() => setCurrentStep(currentTurnDef.wizardStep)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
                    >
                      Jump to Task {currentTurnIndex + 1}
                    </button>
                  ) : formData.groupSize > 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setHandoffPreviousStudent(null);
                        setHandoffModalOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-900 text-xs font-semibold whitespace-nowrap"
                    >
                      Show Turn Card
                    </button>
                  ) : null}
                </div>

                {/* STEP 1 (Turn 0, Student A): Class, Group Name (3A A-H / 3B-3E 1-9) & Student A-F Names */}
                {currentStep === 1 && (
                  <div className="mt-5 space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h1 className="text-2xl font-bold text-stone-900 text-balance">
                          Who Is In Your Band?
                        </h1>
                        <p className="text-sm text-stone-600 mt-1">
                          {formData.groupSize === 1
                            ? `${currentStudentLabel}: Choose your class, group, and type your name below.`
                            : `${currentStudentLabel}: Choose your class, group, and type everyone's name below.`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIntroStage('select_size')}
                        className="text-xs font-semibold text-sky-700 hover:text-sky-900 px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 whitespace-nowrap"
                      >
                        Group of {formData.groupSize} · Change
                      </button>
                    </div>

                    {/* 1a. Class */}
                    <div>
                      <span className="block text-sm font-semibold text-stone-800 mb-2">
                        1a. Tap your class:
                      </span>
                      <div className="grid grid-cols-5 gap-2">
                        {CLASS_OPTIONS.map((cls) => {
                          const selected = formData.studentClass === cls;
                          return (
                            <button
                              key={cls}
                              type="button"
                              onClick={() => handleSelectClass(cls as StudentClass)}
                              className={`min-h-[46px] rounded-xl border text-sm sm:text-base font-bold transition-colors ${
                                selected
                                  ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                                  : 'bg-white border-stone-300 text-stone-800 hover:bg-stone-50'
                              }`}
                            >
                              {cls}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 1b. Class-specific Group Selection (3A: A-H, 3B-3E: 1-9) */}
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                        <span className="text-sm font-semibold text-stone-800">
                          1b. Select your group ({formData.studentClass === '3A' ? 'Group A – H' : 'Group 1 – 9'}):
                        </span>
                        <span className="text-xs font-mono text-stone-500">
                          {formData.studentClass === '3A' ? 'Class 3A Groups' : `Class ${formData.studentClass} Groups`}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 mb-2.5">
                        {classGroupOptions.map((preset) => {
                          const selected = formData.groupName === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => updateField('groupName', preset)}
                              className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-bold transition-colors ${
                                selected
                                  ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                                  : 'bg-stone-50 border-stone-200 text-stone-800 hover:bg-stone-100'
                              }`}
                            >
                              {preset}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 2. Individual Student A..F names */}
                    <div>
                      <span className="block text-sm font-semibold text-stone-800 mb-2">
                        {formData.groupSize === 1
                          ? '2. Enter your name:'
                          : `2. Enter each student's name (in A → ${STUDENT_LETTERS[formData.groupSize - 1]} seating order):`}
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {STUDENT_LETTERS.slice(0, formData.groupSize).map((letter, idx) => (
                          <div key={letter} className="space-y-1">
                            <label
                              htmlFor={`student-name-${letter}`}
                              className="block text-xs font-bold text-stone-600"
                            >
                              Student {letter}
                            </label>
                            <input
                              id={`student-name-${letter}`}
                              type="text"
                              value={formData.studentNames[idx] ?? ''}
                              onChange={(e) => handleUpdateStudentName(idx, e.target.value)}
                              onFocus={(e) => registerFocus(e.currentTarget, `Student ${letter} Name`)}
                              placeholder={`Type Student ${letter}'s name...`}
                              className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-base text-stone-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    <PasswordGate
                      step={1}
                      label="Teacher Password (Part 1)"
                      buttonLabel={
                        unlockedStep > 1
                          ? 'Go to Part 2'
                          : formData.groupSize === 1
                          ? 'Unlock Part 2'
                          : `Unlock Part 2 & Pass to ${getStudentLabel(1, formData.groupSize, formData.studentNames)}`
                      }
                      value={passwords[1]}
                      unlocked={unlockedStep > 1}
                      error={stepErrors[1]}
                      verifying={verifyingStep === 1}
                      onChange={(val) => setPasswords((prev) => ({ ...prev, 1: val }))}
                      onFocus={(el) => registerFocus(el, 'Teacher Password (Part 1)')}
                      onSubmit={() => handleAdvanceStep(1)}
                    />
                  </div>
                )}

                {/* STEP 2: Turn 1 (Character & Place) + Turn 2 (Mood & Gate 2) */}
                {currentStep === 2 && (
                  <div className="mt-5 space-y-6">
                    <div>
                      <h1 className="text-2xl font-bold text-stone-900 text-balance">
                        {currentTurnIndex === 1 && !isViewingEarlierStep
                          ? 'Choose Character & Story Place'
                          : currentTurnIndex === 2 && !isViewingEarlierStep
                          ? 'Choose Song Mood & Unlock Part 3'
                          : 'Character, Place & Mood'}
                      </h1>
                      <p className="text-sm text-stone-600 mt-1">
                        {currentTurnIndex === 1 && !isViewingEarlierStep
                          ? `${currentStudentLabel}: Pick your Bremen character and where the scene happens.`
                          : currentTurnIndex === 2 && !isViewingEarlierStep
                          ? `${currentStudentLabel}: Pick how the music should feel, then enter Teacher Password 2.`
                          : 'Review your group choices for Part 2.'}
                      </p>
                    </div>

                    {/* Task 1 Section: Character & Setting */}
                    {(currentTurnIndex === 1 || isViewingEarlierStep || unlockedTurnIndex > 2) && (
                      <div className="space-y-6">
                        <div>
                          <span className="block text-sm font-semibold text-stone-800 mb-2">
                            3. Which Bremen character is your song about?
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {CHARACTER_OPTIONS.map((char) => {
                              const selected = formData.character === char.value;
                              return (
                                <button
                                  key={char.value}
                                  type="button"
                                  onClick={() => updateField('character', char.value)}
                                  className={`text-left rounded-xl border p-3 transition-all flex items-center gap-3 ${
                                    selected
                                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/20'
                                      : 'bg-white border-stone-200 text-stone-800 hover:border-stone-300'
                                  }`}
                                >
                                  <CharacterAvatar character={char.value} className="w-12 h-12" />
                                  <div className="min-w-0">
                                    <div className="text-sm font-bold leading-tight">{char.label}</div>
                                    <div className="text-xs text-stone-600 mt-0.5 leading-snug">{char.hint}</div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <span className="block text-sm font-semibold text-stone-800 mb-2">
                            4. Where does your song happen in the story?
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {SETTING_OPTIONS.map((place) => {
                              const selected = formData.setting === place.value;
                              return (
                                <button
                                  key={place.value}
                                  type="button"
                                  onClick={() => updateField('setting', place.value)}
                                  className={`text-left rounded-xl border p-3.5 transition-all ${
                                    selected
                                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/20'
                                      : 'bg-white border-stone-200 text-stone-800 hover:border-stone-300'
                                  }`}
                                >
                                  <div className="text-sm font-bold">{place.label}</div>
                                  <div className="text-xs text-stone-600 mt-0.5 leading-snug">{place.hint}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {currentTurnIndex === 1 && !isViewingEarlierStep && (
                          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200">
                            <button
                              type="button"
                              onClick={() => setCurrentStep(1)}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 text-sm font-semibold"
                            >
                              <ArrowLeft className="w-4 h-4" />
                              Back to Part 1
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCompleteInlineTurn(1)}
                              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold shadow-xs"
                            >
                              <span>
                                {formData.groupSize === 1
                                  ? 'Done! Continue to Next Task'
                                  : `Done! Pass to ${nextStudentLabel}`}
                              </span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Task 2 Section: Mood + Teacher Password 2 */}
                    {(currentTurnIndex === 2 || isViewingEarlierStep || unlockedTurnIndex > 2) && (
                      <div className="space-y-6">
                        <div>
                          <span className="block text-sm font-semibold text-stone-800 mb-2">
                            5. How should listeners feel?
                          </span>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {FEELING_OPTIONS.map((item) => {
                              const selected = formData.feeling === item.value;
                              return (
                                <button
                                  key={item.value}
                                  type="button"
                                  onClick={() => updateField('feeling', item.value)}
                                  className={`text-left rounded-xl border p-3 transition-all ${
                                    selected
                                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/20'
                                      : 'bg-white border-stone-200 text-stone-800 hover:border-stone-300'
                                  }`}
                                >
                                  <div className="text-sm font-bold">{item.label}</div>
                                  <div className="text-xs text-stone-600 mt-0.5 leading-snug">{item.hint}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <PasswordGate
                          step={2}
                          label="Teacher Password (Part 2)"
                          buttonLabel={
                            unlockedStep > 2
                              ? 'Go to Part 3'
                              : formData.groupSize === 1
                              ? 'Unlock Part 3'
                              : `Unlock Part 3 & Pass to ${getStudentLabel(3, formData.groupSize, formData.studentNames)}`
                          }
                          value={passwords[2]}
                          unlocked={unlockedStep > 2}
                          error={stepErrors[2]}
                          verifying={verifyingStep === 2}
                          onBack={() => {
                            if (currentTurnIndex === 2) {
                              setCurrentTurnIndex(1);
                            } else {
                              setCurrentStep(1);
                            }
                          }}
                          onChange={(val) => setPasswords((prev) => ({ ...prev, 2: val }))}
                          onFocus={(el) => registerFocus(el, 'Teacher Password (Part 2)')}
                          onSubmit={() => handleAdvanceStep(2)}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* STEP 3: Turn 3 (Instruments) + Turn 4 (Genre, Speed & Gate 3) */}
                {currentStep === 3 && (
                  <div className="mt-5 space-y-6">
                    <div>
                      <h1 className="text-2xl font-bold text-stone-900 text-balance">
                        {currentTurnIndex === 3 && !isViewingEarlierStep
                          ? 'Pick Up to 3 Instruments'
                          : currentTurnIndex === 4 && !isViewingEarlierStep
                          ? 'Pick Genre, Speed & Unlock Part 4'
                          : 'Instruments, Genre & Speed'}
                      </h1>
                      <p className="text-sm text-stone-600 mt-1">
                        {currentTurnIndex === 3 && !isViewingEarlierStep
                          ? `${currentStudentLabel}: Tap speaker icons to test sounds, then pick up to 3 instruments.`
                          : currentTurnIndex === 4 && !isViewingEarlierStep
                          ? `${currentStudentLabel}: Hear the groove, choose speed, and enter Teacher Password 3.`
                          : 'Review your band instruments and style choices.'}
                      </p>
                    </div>

                    {/* Task 3: Instruments */}
                    {(currentTurnIndex === 3 || isViewingEarlierStep || unlockedTurnIndex > 4) && (
                      <div className="space-y-4">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-semibold text-stone-800">
                            6. Select up to 3 instruments:
                          </span>
                          <span className="text-xs font-mono tabular-nums text-stone-600">
                            {formData.instruments.length} / 3 selected
                          </span>
                        </div>

                        {instrumentWarning && (
                          <p role="alert" className="text-sm font-medium text-rose-700">
                            {instrumentWarning}
                          </p>
                        )}

                        {turnError && currentTurnIndex === 3 && (
                          <p role="alert" className="text-sm font-semibold text-rose-700">
                            {turnError}
                          </p>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {INSTRUMENT_OPTIONS.map((inst) => {
                            const checked = formData.instruments.includes(inst.value);
                            return (
                              <div
                                key={inst.value}
                                className={`flex items-center justify-between gap-2 rounded-xl border p-3 transition-colors ${
                                  checked
                                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                                    : 'bg-white border-stone-200 text-stone-800 hover:border-stone-300'
                                }`}
                              >
                                <label className="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      setTurnError('');
                                      toggleInstrument(inst.value);
                                    }}
                                    className="w-4 h-4 mt-0.5 accent-emerald-600 cursor-pointer shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-sm font-bold leading-tight">{inst.label}</div>
                                    <div className="text-xs text-stone-500 leading-snug mt-0.5">
                                      {inst.role} · {inst.desc}
                                    </div>
                                  </div>
                                </label>
                                <button
                                  type="button"
                                  onClick={() => previewInstrumentSound(inst.value)}
                                  aria-label={`Hear ${inst.label}`}
                                  title={`Hear ${inst.label}`}
                                  className="p-2 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 shrink-0"
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>

                        {currentTurnIndex === 3 && !isViewingEarlierStep && (
                          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200">
                            <button
                              type="button"
                              onClick={() => setCurrentStep(2)}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 text-sm font-semibold"
                            >
                              <ArrowLeft className="w-4 h-4" />
                              Back to Part 2
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCompleteInlineTurn(3)}
                              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold shadow-xs"
                            >
                              <span>
                                {formData.groupSize === 1
                                  ? 'Done! Continue to Next Task'
                                  : `Done! Pass to ${nextStudentLabel}`}
                              </span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Task 4: Genre & Speed + Teacher Password 3 */}
                    {(currentTurnIndex === 4 || isViewingEarlierStep || unlockedTurnIndex > 4) && (
                      <div className="space-y-6">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                            <span className="text-sm font-semibold text-stone-800">
                              7. Choose your Musical Genre:
                            </span>
                            <button
                              type="button"
                              onClick={() => previewGenreGroove(formData.genre, formData.tempo)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-semibold whitespace-nowrap"
                            >
                              <Play className="w-3.5 h-3.5" />
                              Hear Genre Groove
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {GENRE_OPTIONS.map((g) => {
                              const selected = formData.genre === g.value;
                              return (
                                <button
                                  key={g.value}
                                  type="button"
                                  onClick={() => updateField('genre', g.value)}
                                  className={`text-left rounded-xl border p-3 transition-all ${
                                    selected
                                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/20'
                                      : 'bg-white border-stone-200 text-stone-800 hover:border-stone-300'
                                  }`}
                                >
                                  <div className="flex items-baseline justify-between gap-2">
                                    <span className="text-sm font-bold">{g.label}</span>
                                    <span className="text-[11px] font-mono text-stone-500">{g.bpm}</span>
                                  </div>
                                  <div className="text-xs text-stone-600 mt-0.5 leading-snug">{g.desc}</div>
                                </button>
                              );
                            })}
                          </div>
                          {selectedGenreObj && (
                            <p className="text-xs text-stone-600 mt-2">
                              Selected: <span className="font-semibold text-stone-900">{selectedGenreObj.label}</span> · {selectedGenreObj.desc}.
                            </p>
                          )}
                        </div>

                        <div>
                          <span className="block text-sm font-semibold text-stone-800 mb-2">
                            8. How fast should your song be?
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {TEMPO_OPTIONS.map((t) => {
                              const selected = formData.tempo === t.value;
                              return (
                                <button
                                  key={t.value}
                                  type="button"
                                  onClick={() => updateField('tempo', t.value)}
                                  className={`text-left rounded-xl border p-3 transition-all ${
                                    selected
                                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/20'
                                      : 'bg-white border-stone-200 text-stone-800 hover:border-stone-300'
                                  }`}
                                >
                                  <div className="text-sm font-bold">{t.label}</div>
                                  <div className="text-xs text-stone-600 mt-0.5">{t.hint}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <PasswordGate
                          step={3}
                          label="Teacher Password (Part 3)"
                          buttonLabel={
                            unlockedStep > 3
                              ? 'Go to Part 4'
                              : formData.groupSize === 1
                              ? 'Unlock Part 4'
                              : `Unlock Part 4 & Pass to ${getStudentLabel(5, formData.groupSize, formData.studentNames)}`
                          }
                          value={passwords[3]}
                          unlocked={unlockedStep > 3}
                          error={stepErrors[3]}
                          verifying={verifyingStep === 3}
                          onBack={() => {
                            if (currentTurnIndex === 4) {
                              setCurrentTurnIndex(3);
                            } else {
                              setCurrentStep(2);
                            }
                          }}
                          onChange={(val) => setPasswords((prev) => ({ ...prev, 3: val }))}
                          onFocus={(el) => registerFocus(el, 'Teacher Password (Part 3)')}
                          onSubmit={() => handleAdvanceStep(3)}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* STEP 4: Turn 5 (Action & Adjective) + Turn 6 (Voice & Gate 4) */}
                {currentStep === 4 && (
                  <div className="mt-5 space-y-6">
                    <div>
                      <h1 className="text-2xl font-bold text-stone-900 text-balance">
                        {currentTurnIndex === 5 && !isViewingEarlierStep
                          ? 'Choose Action & Describing Word'
                          : currentTurnIndex === 6 && !isViewingEarlierStep
                          ? 'Pick Singing Voice & Unlock Part 5'
                          : 'Actions, Describing Words & Voice'}
                      </h1>
                      <p className="text-sm text-stone-600 mt-1">
                        {currentTurnIndex === 5 && !isViewingEarlierStep
                          ? `${currentStudentLabel}: Choose a strong action verb and colourful adjective for your lyrics.`
                          : currentTurnIndex === 6 && !isViewingEarlierStep
                          ? `${currentStudentLabel}: Pick who sings your song, then enter Teacher Password 4.`
                          : 'Review your action, adjective, and singing voice.'}
                      </p>
                    </div>

                    {/* Task 5: Action + Adjective */}
                    {(currentTurnIndex === 5 || isViewingEarlierStep || unlockedTurnIndex > 6) && (
                      <div className="space-y-6">
                        <div>
                          <label htmlFor="action" className="block text-sm font-semibold text-stone-800 mb-1.5">
                            9. Choose an action word (verb):
                          </label>
                          <select
                            id="action"
                            value={formData.action}
                            onChange={(e) => updateField('action', e.target.value)}
                            className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-base text-stone-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                          >
                            {groupedActions.map(([groupName, items]) => (
                              <optgroup key={groupName} label={groupName}>
                                {items.map((act) => (
                                  <option key={act.value} value={act.value}>
                                    {act.label}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </div>

                        <div>
                          <span className="block text-sm font-semibold text-stone-800 mb-2">
                            10. Tap a describing word (adjective):
                          </span>
                          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-1.5">
                            {ADJECTIVE_OPTIONS.map((adj) => {
                              const lower = adj.toLowerCase();
                              const selected = formData.adjective === lower;
                              return (
                                <button
                                  key={adj}
                                  type="button"
                                  onClick={() => updateField('adjective', lower)}
                                  className={`px-2.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition-colors ${
                                    selected
                                      ? 'bg-emerald-600 border-emerald-700 text-white'
                                      : 'bg-white border-stone-200 text-stone-800 hover:bg-stone-50'
                                  }`}
                                >
                                  {adj}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {currentTurnIndex === 5 && !isViewingEarlierStep && (
                          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200">
                            <button
                              type="button"
                              onClick={() => setCurrentStep(3)}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 text-sm font-semibold"
                            >
                              <ArrowLeft className="w-4 h-4" />
                              Back to Part 3
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCompleteInlineTurn(5)}
                              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold shadow-xs"
                            >
                              <span>
                                {formData.groupSize === 1
                                  ? 'Done! Continue to Next Task'
                                  : `Done! Pass to ${nextStudentLabel}`}
                              </span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Task 6: Singing Voice + Teacher Password 4 */}
                    {(currentTurnIndex === 6 || isViewingEarlierStep || unlockedTurnIndex > 6) && (
                      <div className="space-y-6">
                        <div>
                          <span className="block text-sm font-semibold text-stone-800 mb-2">
                            11. Who should sing your song?
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {VOCAL_STYLE_OPTIONS.map((v) => {
                              const selected = formData.vocalStyle === v.value;
                              return (
                                <button
                                  key={v.value}
                                  type="button"
                                  onClick={() => updateField('vocalStyle', v.value)}
                                  className={`text-left rounded-xl border p-3.5 transition-all ${
                                    selected
                                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/20'
                                      : 'bg-white border-stone-200 text-stone-800 hover:border-stone-300'
                                  }`}
                                >
                                  <div className="text-sm font-bold">{v.label}</div>
                                  <div className="text-xs text-stone-600 mt-0.5">{v.hint}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <PasswordGate
                          step={4}
                          label="Teacher Password (Part 4)"
                          buttonLabel={
                            unlockedStep > 4
                              ? 'Go to Part 5'
                              : formData.groupSize === 1
                              ? 'Unlock Part 5'
                              : `Unlock Part 5 & Pass to ${getStudentLabel(7, formData.groupSize, formData.studentNames)}`
                          }
                          value={passwords[4]}
                          unlocked={unlockedStep > 4}
                          error={stepErrors[4]}
                          verifying={verifyingStep === 4}
                          onBack={() => {
                            if (currentTurnIndex === 6) {
                              setCurrentTurnIndex(5);
                            } else {
                              setCurrentStep(3);
                            }
                          }}
                          onChange={(val) => setPasswords((prev) => ({ ...prev, 4: val }))}
                          onFocus={(el) => registerFocus(el, 'Teacher Password (Part 4)')}
                          onSubmit={() => handleAdvanceStep(4)}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* STEP 5: Turn 7 (Favourite Activity & Hook) + Turn 8 (Title & Gate 5) */}
                {currentStep === 5 && (
                  <div className="mt-5 space-y-6">
                    <div>
                      <h1 className="text-2xl font-bold text-stone-900 text-balance">
                        {currentTurnIndex === 7 && !isViewingEarlierStep
                          ? 'Add Favourite Activity & Chorus Hook'
                          : currentTurnIndex === 8 && !isViewingEarlierStep
                          ? 'Name Your Song & Open Lyric Studio'
                          : 'Final Story Details & Title'}
                      </h1>
                      <p className="text-sm text-stone-600 mt-1">
                        {currentTurnIndex === 7 && !isViewingEarlierStep
                          ? `${currentStudentLabel}: Add your character's favourite thing and pick a chorus message.`
                          : currentTurnIndex === 8 && !isViewingEarlierStep
                          ? `${currentStudentLabel}: Give your song a great title, then enter Teacher Password 5.`
                          : 'Review your story details and song title.'}
                      </p>
                    </div>

                    {/* Task 7: Favourite Activity & Story Hook */}
                    {(currentTurnIndex === 7 || isViewingEarlierStep || unlockedTurnIndex > 8) && (
                      <div className="space-y-6">
                        <div>
                          <label htmlFor="detail" className="block text-sm font-semibold text-stone-800 mb-1.5">
                            12. What is the {characterLower}&apos;s favourite thing to do?
                          </label>
                          <div className="flex flex-wrap gap-1.5 mb-2">
                            {DETAIL_SUGGESTIONS.map((idea) => (
                              <button
                                key={idea}
                                type="button"
                                onClick={() => {
                                  setTurnError('');
                                  updateField('detail', idea);
                                }}
                                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                                  formData.detail === idea
                                    ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                                    : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                                }`}
                              >
                                {idea}
                              </button>
                            ))}
                          </div>
                          <input
                            id="detail"
                            type="text"
                            value={formData.detail}
                            onChange={(e) => {
                              setTurnError('');
                              updateField('detail', e.target.value);
                            }}
                            onFocus={(e) => registerFocus(e.currentTarget, `12. ${formData.character}'s Favourite Thing`)}
                            placeholder="e.g. eating crunchy apples, playing music with friends"
                            className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-base text-stone-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                          />
                        </div>

                        <div>
                          <label htmlFor="story-hook" className="block text-sm font-semibold text-stone-800 mb-1.5">
                            13. Pick or type a special message for your Chorus:
                          </label>
                          <div className="flex flex-wrap gap-1.5 mb-2">
                            {HOOK_SUGGESTIONS.map((hook) => (
                              <button
                                key={hook}
                                type="button"
                                onClick={() => updateField('storyHook', hook)}
                                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                                  formData.storyHook === hook
                                    ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                                    : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                                }`}
                              >
                                {hook}
                              </button>
                            ))}
                          </div>
                          <input
                            id="story-hook"
                            type="text"
                            value={formData.storyHook}
                            onChange={(e) => updateField('storyHook', e.target.value)}
                            onFocus={(e) => registerFocus(e.currentTarget, '13. Special Chorus Message')}
                            placeholder="e.g. Together we are stronger!"
                            className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-base text-stone-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                          />
                        </div>

                        {turnError && currentTurnIndex === 7 && (
                          <p role="alert" className="text-sm font-semibold text-rose-700">
                            {turnError}
                          </p>
                        )}

                        {currentTurnIndex === 7 && !isViewingEarlierStep && (
                          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200">
                            <button
                              type="button"
                              onClick={() => setCurrentStep(4)}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 text-sm font-semibold"
                            >
                              <ArrowLeft className="w-4 h-4" />
                              Back to Part 4
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCompleteInlineTurn(7)}
                              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold shadow-xs"
                            >
                              <span>
                                {formData.groupSize === 1
                                  ? 'Done! Continue to Next Task'
                                  : `Done! Pass to ${nextStudentLabel}`}
                              </span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Task 8: Song Title + Teacher Password 5 */}
                    {(currentTurnIndex === 8 || isViewingEarlierStep || unlockedTurnIndex > 8) && (
                      <div className="space-y-6">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                            <label htmlFor="song-title" className="text-sm font-semibold text-stone-800">
                              14. What is the Title of your song?
                            </label>
                            <button
                              type="button"
                              onClick={() => setShowTitleSuggestions((prev) => !prev)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              {showTitleSuggestions ? 'Hide Ideas' : 'Suggest Title Ideas'}
                            </button>
                          </div>

                          {showTitleSuggestions && (
                            <div className="flex flex-wrap gap-1.5 mb-2">
                              {titleSuggestions.map((title) => (
                                <button
                                  key={title}
                                  type="button"
                                  onClick={() => updateField('songTitle', title)}
                                  className="px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-medium"
                                >
                                  {title}
                                </button>
                              ))}
                            </div>
                          )}

                          <input
                            id="song-title"
                            type="text"
                            value={formData.songTitle}
                            onChange={(e) => updateField('songTitle', e.target.value)}
                            onFocus={(e) => registerFocus(e.currentTarget, '14. Song Title')}
                            placeholder="e.g. The Brave Little Dog"
                            className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-base text-stone-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                          />
                        </div>

                        <PasswordGate
                          step={5}
                          label="Teacher Password (Final Step)"
                          buttonLabel={
                            unlockedStep > 5 || formData.groupSize === 1
                              ? 'Open Lyric Studio'
                              : `Open Lyric Studio & Pass to ${getStudentLabel(9, formData.groupSize, formData.studentNames)}`
                          }
                          value={passwords[5]}
                          unlocked={unlockedStep > 5}
                          error={stepErrors[5]}
                          verifying={verifyingStep === 5}
                          onBack={() => {
                            if (currentTurnIndex === 8) {
                              setCurrentTurnIndex(7);
                            } else {
                              setCurrentStep(4);
                            }
                          }}
                          onChange={(val) => setPasswords((prev) => ({ ...prev, 5: val }))}
                          onFocus={(el) => registerFocus(el, 'Teacher Password (Final Step)')}
                          onSubmit={() => handleAdvanceStep(5)}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* STEP 6: Upgraded Lyric Developer Studio (Turns 8, 9, 10) */}
                {currentStep === 6 && (
                  <LyricDeveloperPanel
                    formData={formData}
                    lyricsText={lyricsText}
                    promptText={promptText}
                    testMode={testMode}
                    isPolishingLyrics={isPolishingLyrics}
                    isGeneratingAudio={isGeneratingAudio}
                    hasGeneratedAudio={Boolean(audioResult)}
                    audioError={audioError}
                    activeInput={activeInput}
                    activeTurnSubTask={activeLyricSubTask}
                    currentStudentLabel={currentStudentLabel}
                    nextStudentLabel={nextStudentLabel}
                    onChangeLyrics={setLyricsText}
                    onChangePrompt={setPromptText}
                    onResetPrompt={() => setPromptText(buildAiPrompt(formData))}
                    onShuffleLyrics={handleShuffleLyrics}
                    onAiDraftLyrics={() => void handleAiLyricsRequest('draft')}
                    onAiPolishLyrics={() => void handleAiLyricsRequest('polish')}
                    onBackToStep5={() => setCurrentStep(5)}
                    onCompleteLyricSection={() => {
                      const prevStudent = getStudentLabel(
                        currentTurnIndex,
                        formData.groupSize,
                        formData.studentNames
                      );
                      triggerHandoffToTurn(currentTurnIndex + 1, prevStudent);
                    }}
                    onGenerateFinalAudio={() => void generateFinalAudioOnce()}
                    onViewFinalSong={() => {
                      setUnlockedStep(7);
                      setCurrentStep(7);
                    }}
                    onRegisterFocus={(el, label) => registerFocus(el, label)}
                  />
                )}

                {/* STEP 7: Final Song, 30s Audio Player (NO Regenerate), Save, Copy & Padlet */}
                {currentStep === 7 && (
                  <div className="mt-5 space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h1 className="text-2xl font-bold text-stone-900 text-balance">
                        Your Final Song
                      </h1>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(6)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-300 text-sm font-medium text-stone-700 hover:bg-stone-50"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        Back to Lyrics
                      </button>
                    </div>

                    {/* 30-Second Audio Studio Section */}
                    <section aria-label="30-second song audio" className="rounded-xl border border-stone-200 bg-stone-50 p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <div className="flex items-center gap-2.5">
                          <Volume2 className="w-5 h-5 text-emerald-700" />
                          <h2 className="text-base font-semibold text-stone-900">
                            Final 30-Second Song Track
                          </h2>
                        </div>
                        {!isGeneratingAudio && audioResult && (
                          <a
                            href={audioResult.audioUrl}
                            download={`${sanitizedFileName}.${audioResult.fileExtension}`}
                            onClick={() => {
                              if (
                                cloudBackupStatus === 'idle' &&
                                !saveInFlightRef.current &&
                                savedAudioKeyRef.current !== audioResult.audioUrl
                              ) {
                                void persistFinalSong(audioResult);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download (.{audioResult.fileExtension})
                          </a>
                        )}
                      </div>

                      {isGeneratingAudio && (
                        <p className="text-sm text-stone-700 py-3">
                          {testMode
                            ? 'Rendering your 30-second backing track in the browser...'
                            : 'Composing your 30-second AI track with Lyria...'}
                        </p>
                      )}

                      {audioError && (
                        <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 space-y-2">
                          <p>{audioError}</p>
                          <div className="flex flex-wrap items-center gap-2">
                            {!testMode && (
                              <button
                                type="button"
                                onClick={() => {
                                  setTestMode(true);
                                  setAudioError('');
                                }}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                              >
                                Switch to Free Test Mode
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void generateFinalAudioOnce()}
                              className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white text-rose-800 text-xs font-semibold hover:bg-rose-100"
                            >
                              Try Again
                            </button>
                          </div>
                        </div>
                      )}

                      {!isGeneratingAudio && audioResult && (
                        <div className="space-y-3">
                          <p className="text-xs text-stone-600">
                            {audioResult.source === 'browser-test' ? 'Test Mode (Free Browser Audio)' : 'Lyria AI Audio'}
                            {' · '}
                            {audioResult.summary}
                          </p>
                          <audio controls src={audioResult.audioUrl} className="w-full" />
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              disabled={cloudBackupStatus === 'saving' || cloudBackupStatus === 'saved'}
                              onClick={() => void persistFinalSong(audioResult)}
                              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-colors ${
                                cloudBackupStatus === 'saved'
                                  ? 'bg-emerald-700 cursor-default'
                                  : 'bg-sky-600 hover:bg-sky-700 disabled:opacity-60'
                              }`}
                            >
                              <Cloud className="w-4 h-4" />
                              {cloudBackupStatus === 'saving'
                                ? 'Saving Final Song...'
                                : cloudBackupStatus === 'saved'
                                ? 'Final Song Saved!'
                                : 'Save Final Song to Cloud'}
                            </button>

                            <a
                              href={audioResult.audioUrl}
                              download={`${sanitizedFileName}.${audioResult.fileExtension}`}
                              onClick={() => {
                                if (
                                  cloudBackupStatus === 'idle' &&
                                  !saveInFlightRef.current &&
                                  savedAudioKeyRef.current !== audioResult.audioUrl
                                ) {
                                  void persistFinalSong(audioResult);
                                }
                              }}
                              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                            >
                              <Download className="w-4 h-4" />
                              Download 30s Song (.{audioResult.fileExtension})
                            </a>
                          </div>

                          <div className="pt-2 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                            {cloudBackupStatus === 'idle' && (
                              <span className="text-stone-600">
                                Listen together, then click <strong>Save Final Song to Cloud</strong> so Mr. James can play it for the class!
                              </span>
                            )}
                            {cloudBackupStatus === 'saving' && (
                              <span className="inline-flex items-center gap-1.5 text-stone-600">
                                <Cloud className="w-4 h-4 text-sky-600" />
                                Saving MP3 audio and song details to Teacher Vault...
                              </span>
                            )}
                            {cloudBackupStatus === 'saved' && (
                              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                                <Cloud className="w-4 h-4 text-emerald-600" />
                                Final song saved to Teacher Vault ({formData.studentClass} · {formData.groupName || 'Our Group'})
                                {savedSongId ? ' · Ready for teacher playback' : ''}
                              </span>
                            )}
                            {cloudBackupStatus === 'error' && (
                              <div className="flex flex-wrap items-center gap-2 text-amber-800">
                                <CloudOff className="w-4 h-4 text-amber-700 shrink-0" />
                                <span>Cloud save failed: {cloudBackupError}</span>
                                <button
                                  type="button"
                                  onClick={() => void persistFinalSong(audioResult)}
                                  className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700"
                                >
                                  Retry Save
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </section>

                    {/* Lyrics & AI Prompt Display */}
                    <div className="space-y-4">
                      <div>
                        <h3 className="text-sm font-semibold text-emerald-900 mb-1.5">Lyrics</h3>
                        <pre className="rounded-xl border border-stone-200 bg-stone-50 p-4 whitespace-pre-wrap font-sans text-base leading-relaxed text-stone-900">
                          {lyricsText}
                        </pre>
                      </div>

                      <div>
                        <h3 className="text-sm font-semibold text-sky-900 mb-1.5">AI Prompt</h3>
                        <pre className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 whitespace-pre-wrap font-sans text-base leading-relaxed text-stone-900">
                          {promptText}
                        </pre>
                      </div>

                      <button
                        type="button"
                        onClick={handleCopyAll}
                        className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-base font-semibold text-white transition-colors ${
                          copied ? 'bg-emerald-600' : 'bg-sky-600 hover:bg-sky-700'
                        }`}
                      >
                        {copied ? (
                          <>
                            <Check className="w-5 h-5" />
                            Copied Lyrics &amp; Prompt to Clipboard
                          </>
                        ) : (
                          <>
                            <Copy className="w-5 h-5" />
                            Copy BOTH Lyrics &amp; Prompt
                          </>
                        )}
                      </button>
                    </div>

                    {/* Padlet Manual Upload Instructions + Auto-Copy Link */}
                    <section
                      aria-label="Share on Padlet"
                      className="rounded-xl border border-rose-200 bg-rose-50/60 p-5 space-y-3"
                    >
                      <h3 className="text-base font-bold text-rose-900">Share Your Work on Padlet</h3>
                      <ol className="text-sm text-stone-700 space-y-1 list-decimal list-inside leading-relaxed">
                        <li>
                          Click <strong>Download</strong> above to save your 30s audio file (if you haven&apos;t already).
                        </li>
                        <li>
                          Click <strong>Open Padlet</strong> below — it automatically copies both your Lyrics &amp; AI Prompt!
                        </li>
                        <li>
                          On Padlet, press <strong>+</strong>, <strong>Paste</strong> your lyrics &amp; prompt, and upload your downloaded audio file.
                        </li>
                      </ol>
                      <a
                        href={PADLET_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={handleOpenPadletAutoCopy}
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-base font-semibold transition-colors"
                      >
                        Open Padlet (Auto-Copies Lyrics &amp; Prompt)
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </section>
                  </div>
                )}
              </div>

              {/* Shared Virtual Keyboard (Steps 1 to 6, after intro check-in) */}
              <VirtualKeyboard
                visible={introStage === 'done' && currentStep <= 6}
                activeInput={activeInput}
                activeFieldLabel={activeFieldLabel}
                onEnterInInput={() => {
                  if (currentStep === 1) {
                    void handleAdvanceStep(1);
                  } else if (currentStep === 2 && currentTurnIndex === 2) {
                    void handleAdvanceStep(2);
                  } else if (currentStep === 3 && currentTurnIndex === 4) {
                    void handleAdvanceStep(3);
                  } else if (currentStep === 4 && currentTurnIndex === 6) {
                    void handleAdvanceStep(4);
                  } else if (currentStep === 5 && currentTurnIndex === 8) {
                    void handleAdvanceStep(5);
                  }
                }}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

interface PasswordGateProps {
  step: number;
  label: string;
  buttonLabel: string;
  value: string;
  unlocked: boolean;
  error?: string;
  verifying: boolean;
  onBack?: () => void;
  onChange: (val: string) => void;
  onFocus: (el: HTMLInputElement) => void;
  onSubmit: () => void;
}

const PasswordGate: React.FC<PasswordGateProps> = ({
  step,
  label,
  buttonLabel,
  value,
  unlocked,
  error,
  verifying,
  onBack,
  onChange,
  onFocus,
  onSubmit,
}) => {
  return (
    <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50/70 p-4 sm:p-5 space-y-3">
      {unlocked ? (
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-emerald-800">
            Part {step} already unlocked by teacher.
          </span>
        </div>
      ) : (
        <div>
          <label htmlFor={`pw-${step}`} className="flex items-center gap-2 text-sm font-semibold text-amber-950 mb-1.5">
            <Lock className="w-4 h-4 text-amber-700" />
            {label}
          </label>
          <input
            id={`pw-${step}`}
            type="text"
            autoComplete="off"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={(e) => onFocus(e.currentTarget)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onSubmit();
              }
            }}
            placeholder="Enter teacher password..."
            className="w-full rounded-xl border border-amber-300 bg-white px-3.5 py-2.5 text-base text-stone-900 focus:outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-600/20"
          />
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm font-semibold text-rose-700">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
        ) : (
          <div />
        )}

        <button
          type="button"
          disabled={verifying}
          onClick={onSubmit}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-base font-semibold"
        >
          {verifying ? 'Checking...' : buttonLabel}
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
