import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Headphones,
  Lock,
  Monitor,
  Music2,
  Sparkles,
  TabletSmartphone,
  Unlock,
  Users,
  Volume2,
  X,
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
  getGroupOptionsForClass,
  getVocalStyleOptions,
  formatSettingLabel,
  type SongFormData,
  type StudentClass,
  type WizardStep,
} from './types/song';
import {
  buildAiPrompt,
  buildVariedSongText,
  copySyncWithFallback,
  copyToClipboardWithFallback,
  formatSongDisplayName,
  maskStudentNamesInLyrics,
  sanitizeDownloadFilename,
  suggestSongTitles,
} from './utils/lyricsBuilder';
import {
  DEFAULT_CLASSROOM_SETTINGS,
  loadClassroomSettings,
  resolveEffectiveIsV2,
  saveClassroomSettings,
  type ClassroomSettings,
} from './utils/classroomSettings';
import { stopSpeaking } from './utils/speechReader';
import {
  CharacterAvatar,
  STORY_ROAD_IMAGE,
  STUDIO_HERO_IMAGE,
} from './components/CharacterAvatar';
import { TurnHandoffModal } from './components/TurnHandoffModal';
import { VirtualKeyboard } from './components/VirtualKeyboard';
import { LyricDeveloperPanel } from './components/LyricDeveloperPanel';
import { SpeakButton } from './components/SpeakButton';
import { TeacherVault } from './components/TeacherVault';
import { MusicLounge } from './components/MusicLounge';
import { ThemedConfetti, type ConfettiContext, type ConfettiTheme } from './components/ThemedConfetti';
import { V2StoryJourneyBar } from './components/V2StoryJourneyBar';
import { SceneIllustration, getStoryAtmosphereTheme } from './components/SceneIllustration';
import { resolveUiTheme, type UiThemeConfig } from './utils/uiThemes';
import {
  playTapPop,
  playUnlockCelebration,
  type UnlockCelebrationStage,
} from './utils/v2SoundEffects';
import {
  DEFAULT_CLASSROOM_GLOBAL_CONFIG,
  fetchSongReleaseAudioUrlCached,
  getLastAppliedResetNonce,
  getOrCreateResumeCode,
  getOrCreateTabletClaimToken,
  getOrCreateTabletSessionId,
  hasCachedClassroomGlobalConfig,
  loadCachedClassroomGlobalConfig,
  loadDraftFromCloudByCode,
  rotateResumeCode,
  rotateTabletClaimToken,
  rotateTabletSessionId,
  saveDraftToCloud,
  setLastAppliedResetNonce,
  setTabletClaimToken,
  setTabletResumeCode,
  subscribeToClassroomGlobalConfig,
  subscribeToSongRelease,
  subscribeToTabletUnlock,
  syncLiveSessionToCloud,
  type ClassroomGlobalConfig,
  type QueueStatus,
  type SongReleaseRecord,
} from './services/submissionsService';

const STORAGE_KEY = 'ymtcps_song_generator_v7_state';
const STALE_DRAFT_MAX_AGE_MS = 4 * 60 * 60 * 1000;

const DEFAULT_FORM: SongFormData = {
  studentClass: '',
  groupName: '',
  groupSize: 0,
  studentNames: ['', '', '', '', '', ''],
  groupMembers: '',
  character: '',
  setting: '',
  feeling: '',
  instruments: [],
  genre: '',
  tempo: '',
  action: '',
  adjective: '',
  vocalStyle: '',
  detail: '',
  storyHook: '',
  songTitle: '',
};

function createFreshFormData(): SongFormData {
  return {
    ...DEFAULT_FORM,
    studentNames: ['', '', '', '', '', ''],
    instruments: [],
  };
}

type IntroStage = 'select_size' | 'confirm_student_a' | 'done';

interface SavedState {
  introStage: IntroStage;
  formData: SongFormData;
  currentStep: WizardStep;
  unlockedStep: WizardStep;
  teacherUnlockedStep?: WizardStep;
  pendingUnlockStep?: number;
  currentTurnIndex: number;
  unlockedTurnIndex: number;
  lyricsText: string;
  promptText: string;
  testMode: boolean;
  claimToken?: string;
  resumeCode?: string;
  touchedFields?: string[];
  queueStatus?: QueueStatus;
  padletConfirmed?: boolean;
  submittedAtMs?: number | null;
  savedAtMs?: number;
}

function buildGroupMembersString(names: string[], size: number): string {
  if (size < 1) return '';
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
  const safeSize = Math.min(6, Math.max(1, groupSize || 1));
  const slot = Math.max(0, turnIndex) % safeSize;
  const letter = STUDENT_LETTERS[slot] ?? 'A';
  const name = (studentNames[slot] ?? '').trim();
  return name ? `Student ${letter} (${name})` : `Student ${letter}`;
}

export default function App() {
  const [loungeId, setLoungeId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const param = new URLSearchParams(window.location.search).get('lounge');
    return param && param.trim() ? param.trim() : null;
  });

  const [introStage, setIntroStage] = useState<IntroStage>('select_size');
  const [formData, setFormData] = useState<SongFormData>(DEFAULT_FORM);
  const [currentStep, setCurrentStep] = useState<WizardStep>(1);
  const [unlockedStep, setUnlockedStep] = useState<WizardStep>(1);
  const [currentTurnIndex, setCurrentTurnIndex] = useState<number>(0);
  const [unlockedTurnIndex, setUnlockedTurnIndex] = useState<number>(0);
  const [testMode, setTestMode] = useState<boolean>(false);

  const [handoffModalOpen, setHandoffModalOpen] = useState<boolean>(false);
  const [handoffPreviousStudent, setHandoffPreviousStudent] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState<boolean>(false);

  const [stepErrors, setStepErrors] = useState<Record<number, string>>({});
  const [introSizeError, setIntroSizeError] = useState<string>('');
  const [instrumentWarning, setInstrumentWarning] = useState<string>('');
  const [teacherUnlockedStep, setTeacherUnlockedStep] = useState<WizardStep>(1);
  const [pendingUnlockStep, setPendingUnlockStep] = useState<number>(0);
  const [requestingUnlockStep, setRequestingUnlockStep] = useState<number | null>(null);

  const [lyricsText, setLyricsText] = useState<string>('');
  const [promptText, setPromptText] = useState<string>('');
  const [lastIndices, setLastIndices] = useState<{ verse: number; chorus: number }>({
    verse: -1,
    chorus: -1,
  });

  const [touchedFields, setTouchedFields] = useState<string[]>([]);
  const [resumeCode, setResumeCode] = useState<string>(() => getOrCreateResumeCode());
  const [claimTokenVersion, setClaimTokenVersion] = useState<number>(0);
  const [queueStatus, setQueueStatus] = useState<QueueStatus>('drafting');
  const [padletConfirmed, setPadletConfirmed] = useState<boolean>(false);
  const [submittedAtMs, setSubmittedAtMs] = useState<number | null>(null);

  const [isSubmittingToTeacher, setIsSubmittingToTeacher] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [songRelease, setSongRelease] = useState<SongReleaseRecord | null>(null);
  const [releaseAudioUrl, setReleaseAudioUrl] = useState<string>('');
  const [loadingReleaseAudio, setLoadingReleaseAudio] = useState<boolean>(false);
  const [releaseAudioError, setReleaseAudioError] = useState<string>('');

  const [draftSaveStatus, setDraftSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [draftSaveMessage, setDraftSaveMessage] = useState<string>('');
  const [showResumeModal, setShowResumeModal] = useState<boolean>(false);
  const [resumeClass, setResumeClass] = useState<StudentClass>('3A');
  const [resumeGroup, setResumeGroup] = useState<string>('');
  const [resumeInputCode, setResumeInputCode] = useState<string>('');
  const [isLoadingDraft, setIsLoadingDraft] = useState<boolean>(false);
  const [resumeError, setResumeError] = useState<string>('');

  const [viewMode, setViewMode] = useState<'wizard' | 'vault'>('wizard');
  const [classroomSettings, setClassroomSettings] = useState<ClassroomSettings>(() =>
    loadClassroomSettings()
  );
  const [cloudConfig, setCloudConfig] = useState<ClassroomGlobalConfig>(() =>
    loadCachedClassroomGlobalConfig()
  );
  const [cloudConfigReady, setCloudConfigReady] = useState<boolean>(() =>
    hasCachedClassroomGlobalConfig()
  );
  const [confettiBurst, setConfettiBurst] = useState<{
    theme: ConfettiTheme | null;
    key: number;
  }>({ theme: null, key: 0 });
  const [step8Playing, setStep8Playing] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const [activeInput, setActiveInput] = useState<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [activeFieldLabel, setActiveFieldLabel] = useState<string>('Tap a typing box above');
  const [resetCounter, setResetCounter] = useState<number>(0);
  const [teacherButtonRevealed, setTeacherButtonRevealed] = useState<boolean>(false);

  const brandClickTimesRef = useRef<number[]>([]);
  const topAnchorRef = useRef<HTMLDivElement | null>(null);
  const prevHandoffOpenRef = useRef<boolean>(false);
  const prevReadyReleaseRef = useRef<boolean>(false);
  const prevTeacherUnlockedRef = useRef<number>(1);
  const sessionIdRef = useRef<string>(getOrCreateTabletSessionId());
  const claimTokenRef = useRef<string>(getOrCreateTabletClaimToken());
  const lastFormSignatureRef = useRef<string>('');
  const hydratedRef = useRef<boolean>(false);
  const initialSavedAtRef = useRef<number>(0);
  const seenResetSnapshotRef = useRef<boolean>(false);
  const lastAppliedResetNonceRef = useRef<number>(getLastAppliedResetNonce());
  const hasDraftRef = useRef<boolean>(false);

  const latestUnlockUiRef = useRef<{
    isV2: boolean;
    v2SoundOn: boolean;
    viewMode: 'wizard' | 'vault';
    introStage: IntroStage;
    feeling: string;
  }>({
    isV2: false,
    v2SoundOn: false,
    viewMode: 'wizard',
    introStage: 'select_size',
    feeling: '',
  });

  const isV2 = resolveEffectiveIsV2(cloudConfig.uiVersion, classroomSettings.previewV2Override);
  const v2SoundOn = isV2 && cloudConfig.v2SoundEffects;

  latestUnlockUiRef.current = {
    isV2,
    v2SoundOn,
    viewMode,
    introStage,
    feeling: formData.feeling,
  };

  const confettiContext = useMemo<ConfettiContext>(
    () => ({
      character: formData.character,
      setting: formData.setting,
      feeling: formData.feeling,
      instruments: formData.instruments,
      genre: formData.genre,
      groupSize: formData.groupSize,
    }),
    [
      formData.character,
      formData.setting,
      formData.feeling,
      formData.instruments,
      formData.genre,
      formData.groupSize,
    ]
  );

  const triggerConfetti = (theme: ConfettiTheme) => {
    if (!isV2) return;
    setConfettiBurst((prev) => ({ theme, key: prev.key + 1 }));
  };

  hasDraftRef.current =
    introStage !== 'select_size' ||
    touchedFields.length > 0 ||
    Boolean(formData.groupName.trim()) ||
    formData.studentNames.some((n) => n.trim().length > 0) ||
    Boolean(lyricsText.trim());

  const scrollToTop = () => {
    if (typeof window === 'undefined') return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) {
      active.blur();
    }
    const resetNow = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      topAnchorRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
    };
    resetNow();
    requestAnimationFrame(resetNow);
    window.setTimeout(resetNow, 60);
    window.setTimeout(resetNow, 240);
  };

  const performFullReset = ({
    returnToWizard,
    revertSettings,
  }: {
    returnToWizard: boolean;
    revertSettings: boolean;
  }) => {
    stopSpeaking();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage issues
    }
    sessionIdRef.current = rotateTabletSessionId();
    claimTokenRef.current = rotateTabletClaimToken();
    setClaimTokenVersion((v) => v + 1);
    setResumeCode(rotateResumeCode());
    lastFormSignatureRef.current = '';
    initialSavedAtRef.current = 0;
    setIntroStage('select_size');
    setFormData(createFreshFormData());
    setCurrentStep(1);
    setUnlockedStep(1);
    setCurrentTurnIndex(0);
    setUnlockedTurnIndex(0);
    setHandoffModalOpen(false);
    setHandoffPreviousStudent(null);
    setStepErrors({});
    setIntroSizeError('');
    setInstrumentWarning('');
    setTeacherUnlockedStep(1);
    prevTeacherUnlockedRef.current = 1;
    setPendingUnlockStep(0);
    setRequestingUnlockStep(null);
    setLastIndices({ verse: -1, chorus: -1 });
    setTouchedFields([]);
    setQueueStatus('drafting');
    setPadletConfirmed(false);
    setSubmittedAtMs(null);
    setIsSubmittingToTeacher(false);
    setSubmitError('');
    setSongRelease(null);
    setReleaseAudioUrl('');
    setLoadingReleaseAudio(false);
    setReleaseAudioError('');
    setStep8Playing(false);
    prevReadyReleaseRef.current = false;
    setConfettiBurst({ theme: null, key: 0 });
    setDraftSaveStatus('idle');
    setDraftSaveMessage('');
    setLyricsText('');
    setPromptText('');
    setCopied(false);
    setActiveInput(null);
    setActiveFieldLabel('Tap a typing box above');
    setTestMode(false);
    setTeacherButtonRevealed(false);
    brandClickTimesRef.current = [];
    setResetCounter((c) => c + 1);
    if (revertSettings) {
      setClassroomSettings(DEFAULT_CLASSROOM_SETTINGS);
      saveClassroomSettings(DEFAULT_CLASSROOM_SETTINGS);
    }
    if (returnToWizard) {
      setViewMode('wizard');
    }
    scrollToTop();
  };

  // Restore saved progress on initial load (auto-expire stale local drafts from previous classes/days)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedState>;
        const savedAt = typeof parsed.savedAtMs === 'number' ? parsed.savedAtMs : 0;
        const isStale = savedAt > 0 && Date.now() - savedAt > STALE_DRAFT_MAX_AGE_MS;

        if (isStale) {
          localStorage.removeItem(STORAGE_KEY);
          sessionIdRef.current = rotateTabletSessionId();
          claimTokenRef.current = rotateTabletClaimToken();
          setClaimTokenVersion((v) => v + 1);
          setResumeCode(rotateResumeCode());
        } else {
          initialSavedAtRef.current = savedAt;
          if (parsed.claimToken && /^[a-zA-Z0-9_-]{20,128}$/.test(parsed.claimToken)) {
            claimTokenRef.current = parsed.claimToken;
            setTabletClaimToken(parsed.claimToken);
            setClaimTokenVersion((v) => v + 1);
          }
          if (parsed.resumeCode && /^\d{4,12}$/.test(parsed.resumeCode)) {
            setResumeCode(parsed.resumeCode);
            setTabletResumeCode(parsed.resumeCode);
          }
          let restoredForm: SongFormData | null = null;
          if (parsed.formData) {
            const restoredNames = Array.isArray(parsed.formData.studentNames)
              ? [...parsed.formData.studentNames, '', '', '', '', '', ''].slice(0, 6)
              : ['', '', '', '', '', ''];
            const rawSize = typeof parsed.formData.groupSize === 'number' ? parsed.formData.groupSize : 0;
            const restoredSize = rawSize >= 1 ? Math.min(6, Math.max(1, rawSize)) : 0;
            const rawVocal = parsed.formData.vocalStyle || '';
            restoredForm = {
              ...createFreshFormData(),
              ...parsed.formData,
              vocalStyle: rawVocal === 'Instrumental' ? '' : rawVocal,
              groupSize: restoredSize,
              studentNames: restoredNames,
              instruments: Array.isArray(parsed.formData.instruments)
                ? parsed.formData.instruments.slice(0, 4)
                : [],
              groupMembers:
                parsed.formData.groupMembers ||
                (restoredSize >= 1 ? buildGroupMembersString(restoredNames, restoredSize) : ''),
            };
            setFormData(restoredForm);
          }
          if (parsed.introStage) {
            setIntroStage(parsed.introStage);
          } else if ((parsed.unlockedStep ?? 1) > 1 || (parsed.unlockedTurnIndex ?? 0) > 0) {
            setIntroStage('done');
          }
          if (parsed.currentStep) {
            setCurrentStep(Math.min(8, Math.max(1, parsed.currentStep)) as WizardStep);
          }
          if (parsed.unlockedStep) {
            const restoredUnlocked = Math.min(8, Math.max(1, parsed.unlockedStep)) as WizardStep;
            setUnlockedStep(restoredUnlocked);
            const restoredTeacherUnlocked = Math.min(
              8,
              Math.max(restoredUnlocked, parsed.teacherUnlockedStep ?? restoredUnlocked)
            ) as WizardStep;
            setTeacherUnlockedStep(restoredTeacherUnlocked);
            prevTeacherUnlockedRef.current = restoredTeacherUnlocked;
          } else if (parsed.teacherUnlockedStep) {
            const restoredTeacherUnlocked = Math.min(8, Math.max(1, parsed.teacherUnlockedStep)) as WizardStep;
            setTeacherUnlockedStep(restoredTeacherUnlocked);
            prevTeacherUnlockedRef.current = restoredTeacherUnlocked;
          }
          if (typeof parsed.pendingUnlockStep === 'number') {
            setPendingUnlockStep(Math.min(8, Math.max(0, parsed.pendingUnlockStep)));
          }
          if (typeof parsed.currentTurnIndex === 'number') {
            setCurrentTurnIndex(Math.min(TURN_TASKS.length - 1, Math.max(0, parsed.currentTurnIndex)));
          }
          if (typeof parsed.unlockedTurnIndex === 'number') {
            setUnlockedTurnIndex(Math.min(TURN_TASKS.length - 1, Math.max(0, parsed.unlockedTurnIndex)));
          }
          if (Array.isArray(parsed.touchedFields)) {
            setTouchedFields(parsed.touchedFields.filter((f): f is string => typeof f === 'string'));
          }
          if (
            parsed.queueStatus === 'drafting' ||
            parsed.queueStatus === 'submitted' ||
            parsed.queueStatus === 'generating' ||
            parsed.queueStatus === 'ready' ||
            parsed.queueStatus === 'error'
          ) {
            setQueueStatus(parsed.queueStatus);
          }
          if (typeof parsed.padletConfirmed === 'boolean') {
            setPadletConfirmed(parsed.padletConfirmed);
          }
          if (typeof parsed.submittedAtMs === 'number') {
            setSubmittedAtMs(parsed.submittedAtMs);
          }
          if (typeof parsed.lyricsText === 'string') {
            setLyricsText(parsed.lyricsText);
            if (parsed.lyricsText.trim() && restoredForm) {
              lastFormSignatureRef.current = JSON.stringify(restoredForm);
            }
          }
          if (typeof parsed.promptText === 'string') setPromptText(parsed.promptText);
          if (typeof parsed.testMode === 'boolean') setTestMode(parsed.testMode);
        }
      }
    } catch {
      // Ignore corrupt localStorage entries
    } finally {
      hydratedRef.current = true;
    }
  }, []);

  // Listen for Teacher Mode global settings (V1/V2, sound effects, Continue Saved Song gate, resetAll nonce)
  useEffect(() => {
    const failsafeTimer = window.setTimeout(() => {
      setCloudConfigReady(true);
    }, 450);

    const unsubscribe = subscribeToClassroomGlobalConfig((cfg) => {
      window.clearTimeout(failsafeTimer);
      setCloudConfig(cfg);
      setCloudConfigReady(true);
      if (loungeId) return;

      const serverNonce = cfg.resetNonce;
      const lastApplied = lastAppliedResetNonceRef.current;
      if (!seenResetSnapshotRef.current) {
        seenResetSnapshotRef.current = true;
        if (serverNonce > lastApplied) {
          const savedAt = initialSavedAtRef.current;
          const hadPreResetDraft =
            (savedAt > 0 && savedAt <= serverNonce) ||
            (savedAt === 0 && hasDraftRef.current);
          lastAppliedResetNonceRef.current = serverNonce;
          setLastAppliedResetNonce(serverNonce);
          if (hadPreResetDraft) {
            performFullReset({ returnToWizard: false, revertSettings: true });
          }
        }
        return;
      }

      if (serverNonce > lastApplied) {
        lastAppliedResetNonceRef.current = serverNonce;
        setLastAppliedResetNonce(serverNonce);
        performFullReset({ returnToWizard: false, revertSettings: true });
      }
    });

    return () => {
      window.clearTimeout(failsafeTimer);
      unsubscribe();
    };
  }, [loungeId]);

  useEffect(() => {
    if (!cloudConfig.allowContinueSavedSong && showResumeModal) {
      setShowResumeModal(false);
    }
  }, [cloudConfig.allowContinueSavedSong, showResumeModal]);

  const handleUpdateClassroomSettings = (next: ClassroomSettings) => {
    setClassroomSettings(next);
    saveClassroomSettings(next);
  };

  // Persist progress locally (keep untouched Screen 1 clean so shared tablets don't accumulate stale drafts)
  useEffect(() => {
    if (!hydratedRef.current || loungeId) return;
    const isUntouched =
      introStage === 'select_size' &&
      touchedFields.length === 0 &&
      !formData.groupName.trim() &&
      !lyricsText.trim() &&
      !formData.studentNames.some((n) => n.trim().length > 0);
    try {
      if (isUntouched) {
        localStorage.removeItem(STORAGE_KEY);
        return;
      }
      const now = Date.now();
      initialSavedAtRef.current = now;
      const stateToSave: SavedState = {
        introStage,
        formData,
        currentStep,
        unlockedStep,
        teacherUnlockedStep,
        pendingUnlockStep,
        currentTurnIndex,
        unlockedTurnIndex,
        lyricsText,
        promptText,
        testMode,
        claimToken: claimTokenRef.current,
        resumeCode,
        touchedFields,
        queueStatus,
        padletConfirmed,
        submittedAtMs,
        savedAtMs: now,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
    } catch {
      // Ignore storage quota issues
    }
  }, [
    loungeId,
    introStage,
    formData,
    currentStep,
    unlockedStep,
    teacherUnlockedStep,
    pendingUnlockStep,
    currentTurnIndex,
    unlockedTurnIndex,
    lyricsText,
    promptText,
    testMode,
    resumeCode,
    touchedFields,
    queueStatus,
    padletConfirmed,
    submittedAtMs,
  ]);

  const activeTurnLabel = useMemo(() => {
    if (introStage === 'select_size') return 'Group Size Check-In';
    if (introStage === 'confirm_student_a') {
      return formData.groupSize === 1 ? 'Solo Check-In (Student A)' : 'Hand Device to Student A';
    }
    return getStudentLabel(currentTurnIndex, formData.groupSize, formData.studentNames);
  }, [introStage, currentTurnIndex, formData.groupSize, formData.studentNames]);

  // Live Classroom Monitor sync once a group starts interacting
  useEffect(() => {
    if (!hydratedRef.current || loungeId || viewMode !== 'wizard') return;
    const started =
      introStage !== 'select_size' ||
      touchedFields.length > 0 ||
      Boolean(formData.groupName.trim()) ||
      formData.studentNames.some((n) => n.trim().length > 0) ||
      Boolean(lyricsText.trim()) ||
      pendingUnlockStep > 0;
    if (!started) return;

    const uiStage = introStage === 'done' ? 'wizard' : introStage;
    const effectiveQueueStatus: QueueStatus =
      songRelease?.status === 'ready' ? 'ready' : queueStatus;

    const timer = window.setTimeout(() => {
      void syncLiveSessionToCloud({
        sessionId: sessionIdRef.current,
        claimToken: claimTokenRef.current,
        resumeCode,
        formData,
        activeTurn: activeTurnLabel,
        uiStage,
        currentStep,
        unlockedStep,
        touchedFields,
        lyricsText,
        promptText,
        queueStatus: effectiveQueueStatus,
        padletConfirmed,
        submittedAtMs,
        audioGenerated: songRelease?.status === 'ready',
        savedToVault: songRelease?.status === 'ready',
        pendingUnlockStep,
      }).then((resolvedId) => {
        sessionIdRef.current = resolvedId;
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    loungeId,
    formData,
    activeTurnLabel,
    introStage,
    currentStep,
    unlockedStep,
    pendingUnlockStep,
    touchedFields,
    lyricsText,
    promptText,
    queueStatus,
    padletConfirmed,
    submittedAtMs,
    songRelease?.status,
    resumeCode,
    viewMode,
  ]);

  // Silent multi-day cloud backup once a group selects its Class + Group so ending class early never loses work
  useEffect(() => {
    if (
      !hydratedRef.current ||
      loungeId ||
      viewMode !== 'wizard' ||
      introStage !== 'done' ||
      !formData.groupName.trim()
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      void saveDraftToCloud({
        resumeCode,
        sessionId: sessionIdRef.current,
        claimToken: claimTokenRef.current,
        formData,
        currentStep,
        unlockedStep,
        currentTurnIndex,
        unlockedTurnIndex,
        touchedFields,
        lyricsText,
        promptText,
        padletConfirmed,
      }).catch(() => {
        // Silent best-effort backup
      });
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [
    loungeId,
    viewMode,
    introStage,
    resumeCode,
    formData,
    currentStep,
    unlockedStep,
    currentTurnIndex,
    unlockedTurnIndex,
    touchedFields,
    lyricsText,
    promptText,
    padletConfirmed,
  ]);

  // Listen in real time for Teacher remote unlocks for this tablet's claimToken
  useEffect(() => {
    if (!hydratedRef.current || loungeId) return;
    const unsubscribe = subscribeToTabletUnlock(
      claimTokenRef.current,
      (unlock) => {
        if (!unlock) return;
        const remoteCeiling = Math.min(8, Math.max(1, unlock.unlockedStep)) as WizardStep;
        const previousCeiling = prevTeacherUnlockedRef.current;
        if (remoteCeiling > previousCeiling) {
          prevTeacherUnlockedRef.current = remoteCeiling;
          setTeacherUnlockedStep((prev) => (remoteCeiling > prev ? remoteCeiling : prev));
          setPendingUnlockStep((prev) => (prev > 0 && remoteCeiling >= prev ? 0 : prev));
          setStepErrors((prev) => {
            const next = { ...prev };
            for (let s = 1; s < remoteCeiling; s++) {
              delete next[s];
            }
            return next;
          });

          const uiState = latestUnlockUiRef.current;
          if (uiState.isV2 && uiState.viewMode === 'wizard' && uiState.introStage === 'done') {
            if (remoteCeiling >= 8) {
              setConfettiBurst((prev) => ({ theme: 'grand_milestone', key: prev.key + 1 }));
              if (uiState.v2SoundOn) {
                playUnlockCelebration(true, 8, uiState.feeling);
              }
            } else if (remoteCeiling >= 2 && remoteCeiling <= 6) {
              const unlockedStage = Math.min(5, Math.max(1, remoteCeiling - 1)) as 1 | 2 | 3 | 4 | 5;
              const partThemes: Record<1 | 2 | 3 | 4 | 5, ConfettiTheme> = {
                1: 'team_stars',
                2: 'story_forest',
                3: 'music_notes',
                4: 'word_sparkles',
                5: 'golden_trophy',
              };
              setConfettiBurst((prev) => ({
                theme: partThemes[unlockedStage],
                key: prev.key + 1,
              }));
              if (uiState.v2SoundOn) {
                playUnlockCelebration(true, unlockedStage as UnlockCelebrationStage, uiState.feeling);
              }
            }
          }
        }
      },
      (err) => {
        console.warn('Tablet unlock listener warning:', err.message);
      }
    );
    return () => unsubscribe();
  }, [loungeId, claimTokenVersion]);

  // Listen in real time for Teacher-created song release for this tablet's claimToken
  useEffect(() => {
    if (!hydratedRef.current || loungeId) return;
    const shouldWatch =
      queueStatus === 'submitted' ||
      queueStatus === 'generating' ||
      queueStatus === 'ready' ||
      currentStep >= 7;
    if (!shouldWatch) return;

    const unsubscribe = subscribeToSongRelease(
      claimTokenRef.current,
      (release) => {
        setSongRelease(release);
        if (release?.status === 'ready') {
          setQueueStatus('ready');
        }
      },
      (err) => {
        console.warn('Song release listener warning:', err.message);
      }
    );
    return () => unsubscribe();
  }, [loungeId, queueStatus, currentStep, claimTokenVersion]);

  // Trigger grand milestone celebration when teacher finishes creating a group's song on Part 8 in V2
  useEffect(() => {
    const isNowReady = songRelease?.status === 'ready';
    if (isNowReady && !prevReadyReleaseRef.current) {
      if (isV2 && !loungeId && viewMode === 'wizard' && introStage === 'done' && currentStep === 8) {
        prevReadyReleaseRef.current = true;
        setConfettiBurst((prev) => ({ theme: 'grand_milestone', key: prev.key + 1 }));
        if (v2SoundOn) {
          playUnlockCelebration(true, 8, latestUnlockUiRef.current.feeling);
        }
      }
    } else if (!isNowReady) {
      prevReadyReleaseRef.current = false;
    }
  }, [songRelease?.status, isV2, v2SoundOn, loungeId, viewMode, introStage, currentStep]);

  // Lazy-load cached audio once SongRelease is ready (never re-reads on replays!)
  useEffect(() => {
    if (!songRelease || songRelease.status !== 'ready' || releaseAudioUrl) return;
    let cancelled = false;
    setLoadingReleaseAudio(true);
    setReleaseAudioError('');
    fetchSongReleaseAudioUrlCached(
      songRelease.releaseToken,
      songRelease.audioMimeType,
      songRelease.chunkCount
    )
      .then((url) => {
        if (!cancelled) {
          setReleaseAudioUrl(url);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setReleaseAudioError(
            err instanceof Error ? err.message : 'Could not load your finished song audio.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingReleaseAudio(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [songRelease, releaseAudioUrl]);

  // Clear stale input reference, stop speech, and scroll to top when changing steps or views
  useEffect(() => {
    setActiveInput(null);
    setActiveFieldLabel('Tap a typing box above');
    stopSpeaking();
    scrollToTop();
  }, [currentStep, currentTurnIndex, introStage, viewMode]);

  // Also ensure viewport resets to the top whenever a Turn Card closes
  useEffect(() => {
    if (prevHandoffOpenRef.current && !handoffModalOpen) {
      scrollToTop();
    }
    prevHandoffOpenRef.current = handoffModalOpen;
  }, [handoffModalOpen]);

  const enterActionRef = useRef<() => void>(() => {});
  enterActionRef.current = () => {
    if (loungeId || viewMode !== 'wizard' || handoffModalOpen || showResumeModal) {
      return;
    }
    if (introStage === 'select_size') {
      if (formData.groupSize < 1) {
        setIntroSizeError('Please tap the number of students (1 to 6) in your group first.');
        return;
      }
      setIntroSizeError('');
      setIntroStage('confirm_student_a');
      return;
    }
    if (introStage === 'confirm_student_a') {
      setCurrentTurnIndex(0);
      setCurrentStep(1);
      setIntroStage('done');
      return;
    }
    if (introStage === 'done' && currentStep >= 1 && currentStep <= 5) {
      void handleStepUnlockAction(currentStep as 1 | 2 | 3 | 4 | 5);
      return;
    }
    if (introStage === 'done' && currentStep === 7) {
      void handleStepUnlockAction(7);
    }
  };

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showResumeModal) {
          e.preventDefault();
          setShowResumeModal(false);
          return;
        }
      }
      if (e.key !== 'Enter' || e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      if (loungeId || viewMode !== 'wizard' || handoffModalOpen || showResumeModal) {
        return;
      }
      if (introStage === 'done' && (currentStep === 6 || currentStep === 8)) {
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      const tag = active?.tagName;
      if (
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        tag === 'A' ||
        active?.closest('header, nav, [role="dialog"], [data-no-enter-advance="true"], [data-speak-button="true"]')
      ) {
        return;
      }
      e.preventDefault();
      enterActionRef.current();
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [loungeId, viewMode, handoffModalOpen, showResumeModal, introStage, currentStep]);

  const titleSuggestions = useMemo(() => suggestSongTitles(formData), [formData]);

  const vocalStyleOptions = useMemo(
    () => getVocalStyleOptions(formData.character, formData.setting),
    [formData.character, formData.setting]
  );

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

  const resumeGroupOptions = useMemo(
    () => getGroupOptionsForClass(resumeClass),
    [resumeClass]
  );

  const currentTurnDef =
    TURN_TASKS[Math.min(TURN_TASKS.length - 1, Math.max(0, currentTurnIndex))];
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

  const markFieldTouched = (field: string) => {
    setTouchedFields((prev) => (prev.includes(field) ? prev : [...prev, field]));
  };

  const updateField = <K extends keyof SongFormData>(key: K, value: SongFormData[K]) => {
    if (v2SoundOn && typeof value !== 'string') {
      playTapPop(true);
    } else if (v2SoundOn && key !== 'detail' && key !== 'storyHook' && key !== 'songTitle') {
      playTapPop(true);
    }
    markFieldTouched(String(key));
    setStepErrors((prev) => (prev[currentStep] ? { ...prev, [currentStep]: '' } : prev));
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectClass = (cls: StudentClass) => {
    if (v2SoundOn) playTapPop(true);
    markFieldTouched('studentClass');
    setStepErrors((prev) => (prev[1] ? { ...prev, 1: '' } : prev));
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
    if (v2SoundOn) playTapPop(true);
    markFieldTouched('groupSize');
    setIntroSizeError('');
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
    markFieldTouched('studentNames');
    setStepErrors((prev) => (prev[1] ? { ...prev, 1: '' } : prev));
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
    if (v2SoundOn) playTapPop(true);
    markFieldTouched('instruments');
    setFormData((prev) => {
      const exists = prev.instruments.includes(instrumentValue);
      if (exists) {
        setInstrumentWarning('');
        return {
          ...prev,
          instruments: prev.instruments.filter((item) => item !== instrumentValue),
        };
      }
      if (prev.instruments.length >= 4) {
        setInstrumentWarning('You can only select a maximum of 4 instruments!');
        return prev;
      }
      setInstrumentWarning('');
      return {
        ...prev,
        instruments: [...prev.instruments, instrumentValue],
      };
    });
  };

  const validateStepFields = (step: 1 | 2 | 3 | 4 | 5 | 7): string | null => {
    if (step === 1) {
      if (!formData.studentClass) {
        return 'Please tap your class (3A–3E) first.';
      }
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
    if (step === 2) {
      if (!formData.character) {
        return 'Please pick a Bremen character (Question 3).';
      }
      if (!formData.setting) {
        return 'Please pick where your song happens (Question 4).';
      }
      if (!formData.feeling) {
        return 'Please pick how listeners should feel (Question 5).';
      }
    }
    if (step === 3) {
      if (formData.instruments.length === 0) {
        return 'Please pick at least 1 instrument (up to 4) for your song (Question 6).';
      }
      if (!formData.genre) {
        return 'Please choose a Musical Genre (Question 7).';
      }
      if (!formData.tempo) {
        return 'Please choose how fast your song should be (Question 8).';
      }
    }
    if (step === 4) {
      if (!formData.action) {
        return 'Please choose an action word (Question 9).';
      }
      if (!formData.adjective) {
        return 'Please tap a describing word (Question 10).';
      }
      if (!formData.vocalStyle) {
        return 'Please choose who should sing your song (Question 11).';
      }
    }
    if (step === 5) {
      if (!formData.detail.trim()) {
        return `Please answer Question 12 about the ${characterLower}.`;
      }
      if (!formData.storyHook.trim()) {
        return 'Please pick or type a special chorus message (Question 13).';
      }
      if (!formData.songTitle.trim()) {
        return 'Please choose or enter a Song Title (Question 14).';
      }
    }
    if (step === 7 && !padletConfirmed) {
      return 'Please tick the checkbox to confirm you posted on Padlet first!';
    }
    return null;
  };

  const triggerHandoffToTurn = (nextIdx: number, previousLabel: string | null) => {
    const clampedIdx = Math.min(TURN_TASKS.length - 1, Math.max(0, nextIdx));
    const nextTask = TURN_TASKS[clampedIdx];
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

  const enterUnlockedNextStep = (step: 1 | 2 | 3 | 4 | 5 | 7) => {
    setStepErrors((prev) => ({ ...prev, [step]: '' }));
    setPendingUnlockStep(0);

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

    if (step === 7) {
      const prevStudent = getStudentLabel(6, formData.groupSize, formData.studentNames);
      if (unlockedTurnIndex > 7) {
        setCurrentTurnIndex(7);
        setUnlockedStep(8);
        setCurrentStep(8);
        return;
      }
      triggerHandoffToTurn(7, prevStudent);
      return;
    }

    const stepEndTurnIndex = step - 1;
    const prevStudent = getStudentLabel(stepEndTurnIndex, formData.groupSize, formData.studentNames);
    const nextIdx = step;

    if (unlockedTurnIndex > nextIdx) {
      const targetStep = TURN_TASKS[nextIdx].wizardStep;
      setCurrentTurnIndex(nextIdx);
      setCurrentStep(targetStep);
      return;
    }

    triggerHandoffToTurn(nextIdx, prevStudent);
  };

  const handleStepUnlockAction = async (step: 1 | 2 | 3 | 4 | 5 | 7) => {
    const fieldError = validateStepFields(step);
    if (fieldError) {
      setStepErrors((prev) => ({ ...prev, [step]: fieldError }));
      return;
    }

    const targetNextStep: WizardStep = step === 7 ? 8 : ((step + 1) as WizardStep);
    const alreadyEnteredNext = unlockedStep > step;
    const teacherHasApproved = teacherUnlockedStep >= targetNextStep;

    if (alreadyEnteredNext || teacherHasApproved) {
      enterUnlockedNextStep(step);
      return;
    }

    // Request teacher unlock from Teacher View Live Monitor immediately
    setStepErrors((prev) => ({ ...prev, [step]: '' }));
    setPendingUnlockStep(targetNextStep);
    setRequestingUnlockStep(step);
    try {
      const resolvedId = await syncLiveSessionToCloud({
        sessionId: sessionIdRef.current,
        claimToken: claimTokenRef.current,
        resumeCode,
        formData,
        activeTurn: activeTurnLabel,
        uiStage: 'wizard',
        currentStep: step,
        unlockedStep,
        touchedFields,
        lyricsText,
        promptText,
        queueStatus: songRelease?.status === 'ready' ? 'ready' : queueStatus,
        padletConfirmed,
        submittedAtMs,
        audioGenerated: songRelease?.status === 'ready',
        savedToVault: songRelease?.status === 'ready',
        pendingUnlockStep: targetNextStep,
      });
      sessionIdRef.current = resolvedId;
    } catch {
      // Background listener/debounce will retry sync
    } finally {
      setRequestingUnlockStep(null);
    }
  };

  const handleNavigateToStep = (targetStep: WizardStep) => {
    if (targetStep === 6 && queueStatus === 'drafting') {
      const currentSignature = JSON.stringify(formData);
      if (!lyricsText.trim() || lastFormSignatureRef.current !== currentSignature) {
        const built = buildVariedSongText(formData, lastIndices);
        setLyricsText(built.text);
        setLastIndices({ verse: built.verseIndex, chorus: built.chorusIndex });
        setPromptText(buildAiPrompt(formData));
        lastFormSignatureRef.current = currentSignature;
      }
    }
    setCurrentStep(targetStep);
  };

  const handleShuffleLyrics = () => {
    const built = buildVariedSongText(formData, lastIndices);
    setLyricsText(built.text);
    setLastIndices({ verse: built.verseIndex, chorus: built.chorusIndex });
    setPromptText(buildAiPrompt(formData));
    markFieldTouched('lyricsPreview');
  };

  const handleSubmitToTeacher = async () => {
    if (!lyricsText.trim()) {
      setSubmitError('Please write or review your song lyrics before submitting to your teacher.');
      return;
    }
    if (!promptText.trim()) {
      setSubmitError('Please make sure your Music Style Plan has text before submitting.');
      return;
    }

    const alreadyEnteredPadlet = unlockedStep >= 7 || unlockedTurnIndex >= 6;
    const prevStudent = getStudentLabel(5, formData.groupSize, formData.studentNames);
    const nowMs = Date.now();
    const nextQueueStatus: QueueStatus = songRelease?.status === 'ready' ? 'ready' : 'submitted';
    setIsSubmittingToTeacher(true);
    setSubmitError('');
    setQueueStatus(nextQueueStatus);
    setSubmittedAtMs(nowMs);

    try {
      const resolvedId = await syncLiveSessionToCloud({
        sessionId: sessionIdRef.current,
        claimToken: claimTokenRef.current,
        resumeCode,
        formData,
        activeTurn: activeTurnLabel,
        uiStage: 'wizard',
        currentStep: 7,
        unlockedStep: Math.max(unlockedStep, 7) as WizardStep,
        touchedFields,
        lyricsText,
        promptText,
        queueStatus: nextQueueStatus,
        padletConfirmed,
        submittedAtMs: nowMs,
        audioGenerated: songRelease?.status === 'ready',
        savedToVault: songRelease?.status === 'ready',
      });
      sessionIdRef.current = resolvedId;

      if (formData.groupName.trim()) {
        void saveDraftToCloud({
          resumeCode,
          sessionId: resolvedId,
          claimToken: claimTokenRef.current,
          formData,
          currentStep: 7,
          unlockedStep: Math.max(unlockedStep, 7) as WizardStep,
          currentTurnIndex: 6,
          unlockedTurnIndex: Math.max(unlockedTurnIndex, 6),
          touchedFields,
          lyricsText,
          promptText,
          padletConfirmed,
        }).catch(() => {});
      }

      // Auto-advance Part 6 -> Part 7 so students post to Padlet while teacher generates song
      setTeacherUnlockedStep((prev) => (prev < 7 ? 7 : prev));
      prevTeacherUnlockedRef.current = Math.max(prevTeacherUnlockedRef.current, 7);
      setPendingUnlockStep(0);

      // Big Milestone 1: Submitted Song to Teacher Studio Queue
      triggerConfetti('grand_milestone');
      if (v2SoundOn) playUnlockCelebration(true, 6, formData.feeling);

      if (alreadyEnteredPadlet) {
        setCurrentTurnIndex(6);
        setUnlockedStep((prev) => (prev < 7 ? 7 : prev));
        setCurrentStep(7);
      } else {
        triggerHandoffToTurn(6, prevStudent);
      }
    } catch {
      setSubmitError('Could not reach classroom server to submit your song. Please check Wi-Fi and try again.');
    } finally {
      setIsSubmittingToTeacher(false);
    }
  };

  const handleSaveForLater = async () => {
    if (!formData.groupName.trim()) {
      setDraftSaveStatus('error');
      setDraftSaveMessage('Pick your Group in Part 1 first, then tap Save for Later!');
      window.setTimeout(() => setDraftSaveMessage(''), 4500);
      return;
    }
    setDraftSaveStatus('saving');
    setDraftSaveMessage('');
    try {
      await saveDraftToCloud({
        resumeCode,
        sessionId: sessionIdRef.current,
        claimToken: claimTokenRef.current,
        formData,
        currentStep,
        unlockedStep,
        currentTurnIndex,
        unlockedTurnIndex,
        touchedFields,
        lyricsText,
        promptText,
        padletConfirmed,
      });
      setDraftSaveStatus('saved');
      setDraftSaveMessage(
        `Saved! To continue on another day: ${formData.studentClass} · ${formData.groupName} · Code ${resumeCode}`
      );
    } catch (err) {
      setDraftSaveStatus('error');
      setDraftSaveMessage(
        err instanceof Error ? err.message : 'Could not save draft right now.'
      );
    }
  };

  const handleLoadDraft = async () => {
    if (!resumeGroup.trim()) {
      setResumeError('Please pick your Group first.');
      return;
    }
    if (resumeInputCode.trim().length < 4) {
      setResumeError('Please enter your 4-digit Resume Code.');
      return;
    }
    setIsLoadingDraft(true);
    setResumeError('');
    try {
      const draft = await loadDraftFromCloudByCode({
        studentClass: resumeClass,
        groupName: resumeGroup,
        resumeCode: resumeInputCode.trim(),
      });
      if (!draft) {
        setResumeError(
          `No active saved song found for ${resumeClass} · ${resumeGroup} with code ${resumeInputCode.trim()}. Check with your teacher!`
        );
        return;
      }

      const restoredNames = Array.isArray(draft.studentNames)
        ? [...draft.studentNames, '', '', '', '', '', ''].slice(0, 6)
        : ['', '', '', '', '', ''];
      const restoredSize = Math.min(6, Math.max(1, draft.groupSize || 4));
      const nextStep = Math.min(8, Math.max(1, draft.currentStep || 1)) as WizardStep;
      const nextUnlockedStep = Math.min(8, Math.max(nextStep, draft.unlockedStep || nextStep)) as WizardStep;

      // Preserve claimToken so any submitted/created song matches automatically; use fresh tablet sessionId
      sessionIdRef.current = rotateTabletSessionId();
      claimTokenRef.current = draft.claimToken;
      setTabletClaimToken(draft.claimToken);
      setClaimTokenVersion((v) => v + 1);
      setResumeCode(draft.resumeCode);
      setTabletResumeCode(draft.resumeCode);

      const restoredForm: SongFormData = {
        studentClass: draft.studentClass || '',
        groupName: draft.groupName || '',
        groupSize: restoredSize,
        studentNames: restoredNames,
        groupMembers: draft.groupMembers || buildGroupMembersString(restoredNames, restoredSize),
        character: draft.character || '',
        setting: draft.setting || '',
        feeling: draft.feeling || '',
        genre: draft.genre || '',
        tempo:
          draft.tempo === 'slow' || draft.tempo === 'medium' || draft.tempo === 'fast'
            ? draft.tempo
            : '',
        vocalStyle:
          !draft.vocalStyle || draft.vocalStyle === 'Instrumental' ? '' : draft.vocalStyle,
        instruments: Array.isArray(draft.instruments) ? draft.instruments.slice(0, 4) : [],
        action: draft.action || '',
        adjective: draft.adjective || '',
        detail: draft.detail || '',
        storyHook: draft.storyHook || '',
        songTitle: draft.songTitle || '',
      };
      setFormData(restoredForm);
      const restoredLyrics = draft.lyricsText || '';
      lastFormSignatureRef.current = restoredLyrics.trim() ? JSON.stringify(restoredForm) : '';
      setTouchedFields(Array.isArray(draft.touchedFields) ? draft.touchedFields : []);
      setLyricsText(restoredLyrics);
      setPromptText(draft.promptText || '');
      setPadletConfirmed(Boolean(draft.padletConfirmed));
      setCurrentStep(nextStep);
      setUnlockedStep(nextUnlockedStep);
      setTeacherUnlockedStep(nextUnlockedStep);
      prevTeacherUnlockedRef.current = nextUnlockedStep;
      setPendingUnlockStep(0);
      setCurrentTurnIndex(Math.min(7, Math.max(0, draft.currentTurnIndex ?? nextStep - 1)));
      setUnlockedTurnIndex(Math.min(7, Math.max(0, draft.unlockedTurnIndex ?? nextUnlockedStep - 1)));
      setQueueStatus(nextStep >= 7 ? 'submitted' : 'drafting');
      setSongRelease(null);
      setReleaseAudioUrl('');
      setLoadingReleaseAudio(false);
      setReleaseAudioError('');
      setStep8Playing(false);
      setSubmitError('');
      setStepErrors({});
      prevReadyReleaseRef.current = false;
      setIntroStage('done');
      setShowResumeModal(false);
      setResumeError('');
    } catch (err) {
      setResumeError(
        err instanceof Error ? err.message : 'Could not load saved song. Check Wi-Fi and try again.'
      );
    } finally {
      setIsLoadingDraft(false);
    }
  };

  const handleCopyAll = async () => {
    const maskedLyrics = maskStudentNamesInLyrics(lyricsText);
    const combinedText = `--- LYRICS ---\n${maskedLyrics}\n\n--- AI PROMPT ---\n${promptText}`;
    const ok = await copyToClipboardWithFallback(combinedText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    }
  };

  const handleOpenPadletAutoCopy = () => {
    const maskedLyrics = maskStudentNamesInLyrics(lyricsText);
    const combinedText = `--- LYRICS ---\n${maskedLyrics}\n\n--- AI PROMPT ---\n${promptText}`;
    copySyncWithFallback(combinedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 4000);
  };

  const handleBrandTap = () => {
    const now = Date.now();
    const recent = brandClickTimesRef.current.filter((t) => now - t <= 3000);
    recent.push(now);
    brandClickTimesRef.current = recent;
    if (recent.length >= 3) {
      brandClickTimesRef.current = [];
      setTeacherButtonRevealed(true);
    }
  };

  const downloadBaseName = sanitizeDownloadFilename(
    formData.studentClass || 'P3',
    formData.groupName,
    formData.songTitle
  );
  const releaseExtension: 'mp3' | 'wav' = songRelease?.audioMimeType?.includes('wav') ? 'wav' : 'mp3';

  const stepLabel =
    currentStep <= 5
      ? `Part ${currentStep} of 5`
      : currentStep === 6
      ? 'Lyric Developer Studio'
      : currentStep === 7
      ? 'Post on Padlet & Unlock Song'
      : 'Listen to Your Finished Song';

  const characterLower = !formData.character
    ? 'character'
    : formData.character === 'Bremen Band'
    ? 'Bremen Band'
    : formData.character.toLowerCase();

  const selectedGenreObj = GENRE_OPTIONS.find((g) => g.value === formData.genre);

  const isViewingEarlierStep =
    introStage === 'done' && currentStep < currentTurnDef.wizardStep;

  const atmosphere = getStoryAtmosphereTheme(formData.setting || 'On the Road to Bremen');
  const uiTheme = resolveUiTheme(cloudConfig.uiTheme);

  if (loungeId) {
    return (
      <MusicLounge
        loungeId={loungeId}
        classroomSettings={classroomSettings}
        isV2={isV2}
        uiTheme={cloudConfig.uiTheme}
        onExitToStudio={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('lounge');
          window.history.replaceState({}, '', url.toString());
          setLoungeId(null);
        }}
      />
    );
  }

  if (!loungeId && !cloudConfigReady) {
    return (
      <div className="min-h-[100dvh] bg-[#f7f7f5] flex items-center justify-center p-6">
        <div className="w-8 h-8 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" aria-label="Loading studio" />
      </div>
    );
  }

  return (
    <div
      ref={topAnchorRef}
      className={`min-h-[100dvh] text-stone-900 flex flex-col ${
        isV2 && viewMode === 'wizard'
          ? uiTheme.pageBgV2
          : viewMode === 'wizard'
          ? uiTheme.pageBgV1
          : 'bg-[#f7f7f5]'
      }`}
    >
      <ThemedConfetti
        theme={confettiBurst.theme}
        burstKey={confettiBurst.key}
        context={confettiContext}
      />

      {/* Three-Zone Top Bar (V1 Studio & Teacher View only — removed in V2 Student View) */}
      {(!isV2 || viewMode === 'vault') && (
        <header className="bg-white border-b border-stone-200 px-4 sm:px-6 lg:px-8 py-2.5 sm:py-3">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 sm:gap-8">
            <span
              onClick={handleBrandTap}
              className="text-base sm:text-xl font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0 select-none cursor-default"
            >
              Bremen Song Studio
            </span>

            <nav aria-label="Wizard progress" className="hidden md:flex items-center gap-4 lg:gap-5 text-sm text-stone-600">
              {viewMode === 'wizard' ? (
                introStage === 'done' ? (
                  ([1, 2, 3, 4, 5, 6, 7, 8] as WizardStep[]).map((s) => {
                    const label =
                      s <= 5 ? `Part ${s}` : s === 6 ? 'Lyrics' : s === 7 ? 'Padlet' : 'Listen';
                    const canJump = s <= unlockedStep;
                    const isActive = s === currentStep;
                    return (
                      <button
                        key={s}
                        type="button"
                        disabled={!canJump}
                        onClick={() => canJump && handleNavigateToStep(s)}
                        className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
                          isActive
                            ? uiTheme.headerNavActive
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
                  Teacher Queue, Live Monitor &amp; Saved Song Vault
                </span>
              )}
            </nav>

            {(teacherButtonRevealed || viewMode === 'vault') && (
              <button
                type="button"
                onClick={() => {
                  if (viewMode === 'vault') {
                    setViewMode('wizard');
                    setTeacherButtonRevealed(false);
                    brandClickTimesRef.current = [];
                  } else {
                    setViewMode('vault');
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'vault'
                    ? 'bg-stone-900 border-stone-900 text-white'
                    : 'bg-white border-stone-300 text-stone-800 hover:bg-stone-100'
                }`}
              >
                <Monitor className="w-4 h-4" />
                <span>{viewMode === 'vault' ? 'Back to Student View' : 'Teacher View'}</span>
              </button>
            )}
          </div>
        </header>
      )}

      {/* Workspace Mode Bar (V1 Student View only — in V2 this sits cleanly below the Journey stops) */}
      {!isV2 && viewMode === 'wizard' && introStage === 'done' && (
        <div className="bg-white/90 border-b border-stone-200 px-4 sm:px-6 lg:px-8 py-1.5 sm:py-2">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div className="text-xs text-stone-600 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Primary 3 · Town Musicians of Bremen</span>
              <span aria-hidden="true">·</span>
              <span className={uiTheme.batonText}>
                Baton: {currentStudentLabel}
              </span>
              {cloudConfig.allowContinueSavedSong && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-stone-700">
                    Resume Code: <strong>{resumeCode}</strong>
                  </span>
                </>
              )}
            </div>
            {cloudConfig.allowContinueSavedSong && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-no-enter-advance="true"
                  disabled={draftSaveStatus === 'saving'}
                  onClick={() => void handleSaveForLater()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <BookmarkCheck className="w-3.5 h-3.5" />
                  {draftSaveStatus === 'saving'
                    ? 'Saving...'
                    : draftSaveStatus === 'saved'
                    ? 'Saved for Later ✓'
                    : 'Save for Later'}
                </button>
              </div>
            )}
          </div>
          {cloudConfig.allowContinueSavedSong && draftSaveMessage && (
            <div
              className={`max-w-7xl mx-auto mt-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border ${
                draftSaveStatus === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-sky-50 border-sky-200 text-sky-900'
              }`}
            >
              {draftSaveMessage}
            </div>
          )}
        </div>
      )}

      {/* Automated Pass-The-Device Turn Modal */}
      <TurnHandoffModal
        isOpen={handoffModalOpen}
        turnIndex={currentTurnIndex}
        groupSize={formData.groupSize}
        studentNames={formData.studentNames}
        previousStudentLabel={handoffPreviousStudent}
        classroomSettings={classroomSettings}
        isV2={isV2}
        uiTheme={cloudConfig.uiTheme}
        soundEffectsEnabled={v2SoundOn}
        onConfirmTurn={() => {
          setHandoffModalOpen(false);
          scrollToTop();
        }}
      />

      {/* Continue Saved Song Modal (Multi-day resume) */}
      {showResumeModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-stone-950/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div className="bg-white border border-stone-200 rounded-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
                  <FolderOpen className="w-5 h-5 text-sky-700" />
                  Continue Saved Song
                </h3>
                <p className="text-xs text-stone-600 mt-1">
                  Enter your Class, Group, and 4-digit Resume Code to continue where your group stopped.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowResumeModal(false)}
                className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <div className="text-xs font-semibold text-stone-700 mb-1.5">1. Your Class</div>
              <div className="grid grid-cols-5 gap-1.5">
                {CLASS_OPTIONS.map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => {
                      setResumeClass(cls);
                      setResumeGroup('');
                      setResumeError('');
                    }}
                    className={`py-2 rounded-xl border text-xs font-bold transition-colors ${
                      resumeClass === cls
                        ? 'bg-sky-600 border-sky-700 text-white'
                        : 'bg-stone-50 border-stone-200 text-stone-800 hover:bg-stone-100'
                    }`}
                  >
                    {cls}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-stone-700 mb-1.5">2. Your Group</div>
              <div className="grid grid-cols-3 gap-1.5">
                {resumeGroupOptions.map((grp) => (
                  <button
                    key={grp}
                    type="button"
                    onClick={() => {
                      setResumeGroup(grp);
                      setResumeError('');
                    }}
                    className={`py-2 px-2 rounded-xl border text-xs font-bold transition-colors ${
                      resumeGroup === grp
                        ? 'bg-sky-600 border-sky-700 text-white'
                        : 'bg-stone-50 border-stone-200 text-stone-800 hover:bg-stone-100'
                    }`}
                  >
                    {grp}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="resume-code-input" className="block text-xs font-semibold text-stone-700 mb-1.5">
                3. 4-Digit Resume Code
              </label>
              <input
                id="resume-code-input"
                type="text"
                inputMode="numeric"
                maxLength={8}
                autoComplete="off"
                value={resumeInputCode}
                onChange={(e) => {
                  setResumeInputCode(e.target.value.replace(/[^0-9]/g, ''));
                  setResumeError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleLoadDraft();
                  }
                }}
                placeholder="e.g. 4821"
                className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-lg font-mono tracking-widest text-stone-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20"
              />
            </div>

            {resumeError && (
              <p role="alert" className="text-xs font-semibold text-rose-700">
                {resumeError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowResumeModal(false)}
                className="px-4 py-2 rounded-xl border border-stone-300 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isLoadingDraft}
                onClick={() => void handleLoadDraft()}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-sm font-bold"
              >
                <FolderOpen className="w-4 h-4" />
                {isLoadingDraft ? 'Loading...' : 'Load Saved Song'}
              </button>
            </div>
          </div>
        </div>
      )}



      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-5">
        {viewMode === 'vault' ? (
          <TeacherVault
            classroomSettings={classroomSettings}
            cloudConfig={cloudConfig}
            isV2={isV2}
            testMode={testMode}
            onUpdateSettings={handleUpdateClassroomSettings}
            onToggleTestMode={() => setTestMode((prev) => !prev)}
            onResetAllLocalData={() =>
              performFullReset({ returnToWizard: false, revertSettings: true })
            }
            onResetThisTabletOnly={() =>
              performFullReset({ returnToWizard: true, revertSettings: true })
            }
            onExitToStudentView={() => {
              setViewMode('wizard');
              setTeacherButtonRevealed(false);
              brandClickTimesRef.current = [];
            }}
          />
        ) : introStage !== 'done' ? (
          <div
            key={`intro-${resetCounter}`}
            className="max-w-2xl lg:max-w-3xl mx-auto min-h-[calc(100dvh-6.5rem)] flex flex-col justify-center py-2 sm:py-4"
          >
            <div
              className={`bg-white rounded-2xl p-4 sm:p-6 md:p-7 ${
                isV2 ? uiTheme.introCardV2 : 'border border-stone-200 shadow-xs'
              }`}
            >
              {/* STEP 0a: Load-up Group Size Selection (1-6) */}
              {introStage === 'select_size' && (
                <div className="space-y-4 sm:space-y-5">
                  {isV2 && (
                    <div className="relative rounded-2xl overflow-hidden border border-stone-200 bg-slate-900 shadow-sm">
                      <img
                        src={STORY_ROAD_IMAGE}
                        alt="The Town Musicians of Bremen walking together along the forest road toward Bremen Town"
                        loading="eager"
                        decoding="sync"
                        fetchPriority="high"
                        referrerPolicy="no-referrer"
                        className="w-full h-28 sm:h-36 object-cover object-center"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent flex items-end justify-between gap-2 p-3.5 sm:p-4">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                            Primary 3 Storytelling &amp; Music
                          </div>
                          <div
                            onClick={handleBrandTap}
                            className="text-base sm:text-lg font-extrabold text-white leading-tight select-none cursor-default"
                          >
                            Welcome to the Bremen Song Studio!
                          </div>
                        </div>
                        {teacherButtonRevealed && (
                          <button
                            type="button"
                            data-no-enter-advance="true"
                            onClick={() => setViewMode('vault')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 hover:bg-white text-slate-900 text-xs font-bold shadow-sm whitespace-nowrap shrink-0"
                          >
                            <Monitor className="w-3.5 h-3.5" />
                            Teacher View
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className={`text-xs font-bold uppercase tracking-wide ${uiTheme.eyebrowText}`}>
                        Before You Begin
                      </div>
                      <SpeakButton
                        text="Before you begin. How many students are in your group? Choose 1 to 6 students to start building your Bremen Band song."
                        settings={classroomSettings}
                        label="Read Aloud"
                      />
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
                      <Users className={`w-4 h-4 ${uiTheme.iconAccent}`} />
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
                                ? `${uiTheme.selectedSolidBtn} ring-2 ring-offset-1 scale-[1.03]`
                                : 'bg-stone-50 border-stone-300 text-stone-800 hover:bg-stone-100'
                            }`}
                          >
                            {count}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {introSizeError && (
                    <p role="alert" className="text-sm font-semibold text-rose-700">
                      {introSizeError}
                    </p>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    {cloudConfig.allowContinueSavedSong && (
                      <button
                        type="button"
                        data-no-enter-advance="true"
                        onClick={() => {
                          setResumeError('');
                          setShowResumeModal(true);
                        }}
                        className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-900 text-sm font-bold whitespace-nowrap"
                      >
                        <FolderOpen className="w-4 h-4 shrink-0" />
                        Continue Saved Song
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (formData.groupSize < 1) {
                          setIntroSizeError('Please tap the number of students (1 to 6) in your group first.');
                          return;
                        }
                        setIntroSizeError('');
                        if (v2SoundOn) playTapPop(true);
                        setIntroStage('confirm_student_a');
                      }}
                      className={`flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-white text-base font-bold shadow-xs ${
                        isV2 ? uiTheme.primaryBtnV2 : uiTheme.primaryBtn
                      }`}
                    >
                      <span>
                        {formData.groupSize >= 1
                          ? `Confirm ${formData.groupSize} ${formData.groupSize === 1 ? 'Student' : 'Students'} & Continue`
                          : 'Tap 1 to 6 Students Above to Continue'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                      <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-black/15 text-[11px] font-semibold">
                        Enter ↵
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 0b: Hand Device to Student A / Solo Ready Confirmation */}
              {introStage === 'confirm_student_a' && (
                <div className="space-y-4 sm:space-y-5">
                  <div className={`flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 sm:px-4 sm:py-3 text-xs sm:text-sm font-semibold ${uiTheme.companionStripV2}`}>
                    <div className={`flex items-center gap-2.5 ${uiTheme.eyebrowText}`}>
                      <TabletSmartphone className="w-5 h-5 shrink-0" />
                      <span
                        onClick={handleBrandTap}
                        className="select-none cursor-default"
                      >
                        {formData.groupSize === 1
                          ? '1 student ready · Confirm before starting Part 1!'
                          : `Group of ${formData.groupSize} ready · Pass the device before starting Part 1!`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isV2 && teacherButtonRevealed && (
                        <button
                          type="button"
                          data-no-enter-advance="true"
                          onClick={() => setViewMode('vault')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold whitespace-nowrap"
                        >
                          <Monitor className="w-3.5 h-3.5" />
                          Teacher View
                        </button>
                      )}
                      <SpeakButton
                        text={
                          formData.groupSize === 1
                            ? 'You are writing a solo song as Student A. Choose your class, select your group, and enter your name in Part 1 to begin.'
                            : `Group of ${formData.groupSize} ready. Hand the device to Student A. Student A will choose your class, select your group, and enter everyone's names in Part 1, then pass the device to Student B.`
                        }
                        settings={classroomSettings}
                        label="Read Aloud"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-3.5 sm:gap-4">
                    <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl text-white flex flex-col items-center justify-center shrink-0 shadow-sm ${uiTheme.primaryBtn}`}>
                      <span className="text-[10px] font-semibold uppercase tracking-wider opacity-90">
                        Student
                      </span>
                      <span className="text-2xl sm:text-3xl font-extrabold leading-none">A</span>
                    </div>
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                        {formData.groupSize === 1 ? 'Solo Songwriter Check-In' : 'First Turn Confirmation'}
                      </div>
                      <h1 className="text-xl sm:text-2xl font-bold text-stone-900 text-balance mt-0.5">
                        {formData.groupSize === 1
                          ? 'Ready to Start, Student A?'
                          : 'Hand the Device to Student A'}
                      </h1>
                    </div>
                  </div>

                  <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 sm:p-4 space-y-1">
                    <div className="text-sm font-bold text-stone-900">
                      Student A&apos;s First Mission:
                    </div>
                    <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                      {formData.groupSize === 1
                        ? 'Choose your class, select your group, and enter your name in Part 1 to start creating your song.'
                        : "Student A will choose your class, select your group, and enter everyone's names in Part 1, then pass the device to Student B."}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      data-no-enter-advance="true"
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
                      className={`flex-1 sm:flex-initial min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-white text-sm sm:text-base font-bold shadow-xs ${
                        isV2 ? uiTheme.primaryBtnV2 : uiTheme.primaryBtn
                      }`}
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span>
                        {formData.groupSize === 1
                          ? 'OK — I Am Ready to Start!'
                          : 'OK — Student A Is Holding the Device'}
                      </span>
                      <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-black/15 text-[11px] font-semibold">
                        Enter ↵
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div key={`wizard-${resetCounter}`} className="max-w-5xl mx-auto space-y-4">
            {/* Primary Interactive Studio Column */}
            <div className="space-y-4">
              {isV2 && (
                <V2StoryJourneyBar
                  currentStep={currentStep}
                  unlockedStep={unlockedStep}
                  onSelectStep={handleNavigateToStep}
                  character={formData.character}
                  queueStatus={songRelease?.status === 'ready' ? 'ready' : queueStatus}
                  padletConfirmed={padletConfirmed}
                  currentStudentLabel={currentStudentLabel}
                  uiTheme={cloudConfig.uiTheme}
                  onBrandTap={handleBrandTap}
                  teacherButtonRevealed={teacherButtonRevealed}
                  onOpenTeacherView={() => setViewMode('vault')}
                  allowContinueSavedSong={cloudConfig.allowContinueSavedSong}
                  resumeCode={resumeCode}
                  draftSaveStatus={draftSaveStatus}
                  draftSaveMessage={draftSaveMessage}
                  onSaveForLater={() => void handleSaveForLater()}
                />
              )}

              {/* Storybook Studio Hero Banner on Part 1 (V1 only — V2 uses Journey Bar) */}
              {!isV2 && currentStep === 1 && !heroImgFailed && (
                <div className="relative rounded-2xl overflow-hidden bg-stone-900 border border-stone-200 shadow-xs">
                  <img
                    src={STUDIO_HERO_IMAGE}
                    alt="The Town Musicians of Bremen performing together in a warm music studio"
                    loading="eager"
                    decoding="sync"
                    fetchPriority="high"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-28 sm:h-36 lg:h-44 object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-stone-950/85 via-stone-950/35 to-transparent flex items-end p-4 sm:p-5">
                    <div className="max-w-xl">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        Group Songwriting Studio
                      </div>
                      <h2 className="text-lg sm:text-2xl font-bold text-white text-balance leading-snug mt-0.5">
                        Create Your Bremen Band&apos;s Original Song Together
                      </h2>
                    </div>
                  </div>
                </div>
              )}

              <div
                className={`rounded-2xl p-4 sm:p-6 lg:p-7 ${
                  isV2
                    ? uiTheme.studioCardV2
                    : 'bg-white border border-stone-200 shadow-xs'
                }`}
              >
                {/* Card Header + Active Turn Strip (V1 only) */}
                {!isV2 && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-200">
                      <div className={`text-xs font-bold tracking-wide uppercase ${uiTheme.eyebrowText}`}>
                        {stepLabel}
                      </div>
                      <div className="text-xs text-stone-500 font-mono tabular-nums">
                        Task {currentTurnIndex + 1} / {TURN_TASKS.length} · Step {currentStep} / 8
                      </div>
                    </div>

                    <div className={`mt-4 rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${uiTheme.v1TurnStrip}`}>
                      <div className="min-w-0 flex-1">
                        <div className={`text-xs font-semibold ${uiTheme.v1TurnStripTitle}`}>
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

                      <div className="flex items-center gap-2 shrink-0">
                        <SpeakButton
                          text={`${currentStudentLabel}. ${currentTurnDef.title}. ${currentTurnDef.instruction}`}
                          settings={classroomSettings}
                          label="Read Turn"
                        />
                        {isViewingEarlierStep ? (
                          <button
                            type="button"
                            data-no-enter-advance="true"
                            onClick={() => handleNavigateToStep(currentTurnDef.wizardStep)}
                            className={`px-3 py-1.5 rounded-lg text-white text-xs font-semibold whitespace-nowrap ${uiTheme.primaryBtn}`}
                          >
                            Jump to Task {currentTurnIndex + 1}
                          </button>
                        ) : formData.groupSize > 1 ? (
                          <button
                            type="button"
                            data-no-enter-advance="true"
                            onClick={() => {
                              setHandoffPreviousStudent(null);
                              setHandoffModalOpen(true);
                            }}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap ${uiTheme.v1TurnButton}`}
                          >
                            Show Turn Card
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </>
                )}

                {/* V2 Helpful Return Strip when reviewing an earlier unlocked stop */}
                {isV2 && isViewingEarlierStep && (
                  <div className={`mb-3 rounded-xl border px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${uiTheme.companionStripV2}`}>
                    <span className="font-medium text-stone-800">
                      Reviewing Stop {currentStep} · Ready to jump back to your current stop?
                    </span>
                    <button
                      type="button"
                      data-no-enter-advance="true"
                      onClick={() => handleNavigateToStep(currentTurnDef.wizardStep)}
                      className={`px-3 py-1.5 rounded-lg text-white text-xs font-bold whitespace-nowrap ${uiTheme.primaryBtn}`}
                    >
                      Jump to Stop {currentTurnDef.wizardStep}
                    </button>
                  </div>
                )}

                {/* V2 Bremen Story Companion Strip across Parts 2-7 */}
                {isV2 && currentStep >= 2 && currentStep <= 7 && (
                  <div className={`mt-3 rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-xs ${uiTheme.companionStripV2}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      {formData.character ? (
                        <CharacterAvatar
                          character={formData.character}
                          className="w-10 h-10 rounded-xl border border-stone-300"
                        />
                      ) : (
                        <div className={`w-10 h-10 rounded-xl border border-stone-200 bg-white flex items-center justify-center shrink-0 ${uiTheme.iconAccent}`}>
                          <Music2 className="w-5 h-5" />
                        </div>
                      )}
                      {formData.setting && (
                        <SceneIllustration
                          setting={formData.setting}
                          className="w-12 h-10 rounded-xl border border-stone-200"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-stone-900 truncate">
                          {formData.groupName
                            ? `${formData.studentClass} · ${formData.groupName}`
                            : formData.studentClass || 'Your Group'}
                          {formData.character ? ` · ${formData.character}` : ''}
                        </div>
                        <div className="text-[11px] text-stone-600 truncate">
                          {[
                            formData.setting ? atmosphere.vibeLabel : 'Choose your story details',
                            formData.feeling,
                            formData.genre,
                            formData.songTitle.trim() ? `“${formData.songTitle.trim()}”` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    </div>
                    {formData.setting && (
                      <span
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 ${atmosphere.badgeBg}`}
                      >
                        {formatSettingLabel(formData.setting)}
                      </span>
                    )}
                  </div>
                )}

                {/* STEP 1 (Turn 0, Student A): Class, Group Name (3A A-H / 3B-3E 1-9) & Student A-F Names */}
                {currentStep === 1 && (
                  <div className="mt-5 space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h1 className="text-2xl font-bold text-stone-900 text-balance">
                            Who Is in Your Band?
                          </h1>
                          <SpeakButton
                            text={`Who is in your band? ${
                              formData.groupSize === 1
                                ? `${currentStudentLabel}: Choose your class, group, and type your name below.`
                                : `${currentStudentLabel}: Choose your class, group, and type everyone's names below.`
                            }`}
                            settings={classroomSettings}
                            label="Read Aloud"
                          />
                        </div>
                        <p className="text-sm text-stone-600 mt-1">
                          {formData.groupSize === 1
                            ? `${currentStudentLabel}: Choose your class, group, and type your name below.`
                            : `${currentStudentLabel}: Choose your class, group, and type everyone's names below.`}
                        </p>
                      </div>
                      <button
                        type="button"
                        data-no-enter-advance="true"
                        onClick={() => setIntroStage('select_size')}
                        className="text-xs font-semibold text-sky-700 hover:text-sky-900 px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 whitespace-nowrap"
                      >
                        Group of {formData.groupSize} · Change
                      </button>
                    </div>

                    {/* 1a. Class */}
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-sm font-semibold text-stone-800">
                          1a. Tap your class:
                        </span>
                        <SpeakButton
                          text="Question 1a. Tap your class: 3A, 3B, 3C, 3D, or 3E."
                          settings={classroomSettings}
                          compact
                          ariaLabel="Read question 1a aloud"
                        />
                      </div>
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
                                  ? uiTheme.selectedSolidBtn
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
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-stone-800">
                            {formData.studentClass
                              ? `1b. Select your group (${formData.studentClass === '3A' ? 'Group A – H' : 'Group 1 – 9'}):`
                              : '1b. Select your group:'}
                          </span>
                          <SpeakButton
                            text={
                              formData.studentClass
                                ? `Question 1b. Select your group for Class ${formData.studentClass}.`
                                : 'Question 1b. Tap your class above first to see your group buttons.'
                            }
                            settings={classroomSettings}
                            compact
                            ariaLabel="Read question 1b aloud"
                          />
                        </div>
                        {formData.studentClass && (
                          <span className="text-xs font-mono text-stone-500">
                            Class {formData.studentClass} Groups
                          </span>
                        )}
                      </div>

                      {!formData.studentClass ? (
                        <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-3 text-xs sm:text-sm text-stone-600">
                          Tap your class above first (3A–3E) to see your group buttons.
                        </div>
                      ) : (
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
                                    ? uiTheme.selectedSolidBtn
                                    : 'bg-stone-50 border-stone-200 text-stone-800 hover:bg-stone-100'
                                }`}
                              >
                                {preset}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* 2. Individual Student A..F names */}
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-sm font-semibold text-stone-800">
                          {formData.groupSize === 1
                            ? '2. Enter your name:'
                            : `2. Enter each student's name (in A → ${STUDENT_LETTERS[formData.groupSize - 1]} seating order):`}
                        </span>
                        <SpeakButton
                          text={
                            formData.groupSize === 1
                              ? 'Question 2. Enter your name using the keyboard below.'
                              : 'Question 2. Enter each student name in alphabetical order using the keyboard below.'
                          }
                          settings={classroomSettings}
                          compact
                          ariaLabel="Read question 2 aloud"
                        />
                      </div>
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
                              autoComplete="off"
                              autoCorrect="off"
                              spellCheck={false}
                              value={formData.studentNames[idx] ?? ''}
                              onChange={(e) => handleUpdateStudentName(idx, e.target.value)}
                              onFocus={(e) => registerFocus(e.currentTarget, `Student ${letter} Name`)}
                              placeholder={`Type Student ${letter}'s name...`}
                              className={`w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-base text-stone-900 focus:outline-none ${uiTheme.inputFocus}`}
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    <TeacherUnlockGate
                      step={1}
                      targetStep={2}
                      targetLabel="Part 2"
                      alreadyEnteredNext={unlockedStep > 1}
                      teacherUnlocked={teacherUnlockedStep >= 2}
                      isWaiting={pendingUnlockStep >= 2 && teacherUnlockedStep < 2}
                      submitting={requestingUnlockStep === 1}
                      error={stepErrors[1]}
                      classroomSettings={classroomSettings}
                      uiTheme={uiTheme}
                      onSubmit={() => void handleStepUnlockAction(1)}
                    />
                  </div>
                )}

                {/* STEP 2 (Combined Tasks 2 & 3): Character, Story Place, Song Mood + Gate 2 */}
                {currentStep === 2 && (
                  <div className="mt-5 space-y-6">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-2xl font-bold text-stone-900 text-balance">
                          Choose Character, Story Place &amp; Mood
                        </h1>
                        <SpeakButton
                          text={`Choose Character, Story Place and Mood. ${currentStudentLabel}: Pick your Bremen character, where the scene happens, how listeners should feel, then ask your teacher to unlock Part 3.`}
                          settings={classroomSettings}
                          label="Read Aloud"
                        />
                      </div>
                      <p className="text-sm text-stone-600 mt-1">
                        {currentStudentLabel}: Pick your Bremen character, story place, and mood, then ask your teacher to unlock Part 3.
                      </p>
                    </div>

                    {/* Q3: Character */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-sm font-semibold text-stone-800">
                          3. Which Bremen character is your song about?
                        </span>
                        <SpeakButton
                          text="Question 3. Which Bremen character is your song about? Tap any speaker icon on a card to hear the character name."
                          settings={classroomSettings}
                          label="Read Question"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {CHARACTER_OPTIONS.map((char) => {
                          const selected = formData.character === char.value;
                          return (
                            <div
                              key={char.value}
                              role="button"
                              tabIndex={0}
                              onClick={() => updateField('character', char.value)}
                              onKeyDown={(e) => {
                                if (e.key === ' ') {
                                  e.preventDefault();
                                  updateField('character', char.value);
                                }
                              }}
                              className={`text-left rounded-xl border p-3 transition-all flex items-center justify-between gap-2 cursor-pointer ${
                                selected
                                  ? uiTheme.selectedCard
                                  : 'bg-white border-stone-200 text-stone-800 hover:border-stone-300'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <CharacterAvatar character={char.value} className="w-12 h-12" />
                                <div className="min-w-0">
                                  <div className="text-sm font-bold leading-tight">{char.label}</div>
                                  <div className="text-xs text-stone-600 mt-0.5 leading-snug">{char.hint}</div>
                                </div>
                              </div>
                              <SpeakButton
                                text={`${char.label}. ${char.hint}`}
                                settings={classroomSettings}
                                compact
                                ariaLabel={`Read ${char.label} aloud`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Q4: Story Place */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-sm font-semibold text-stone-800">
                          4. Where does your song happen in the story?
                        </span>
                        <SpeakButton
                          text="Question 4. Where does your song happen in the story?"
                          settings={classroomSettings}
                          label="Read Question"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {SETTING_OPTIONS.map((place) => {
                          const selected = formData.setting === place.value;
                          return (
                            <div
                              key={place.value}
                              role="button"
                              tabIndex={0}
                              onClick={() => updateField('setting', place.value)}
                              onKeyDown={(e) => {
                                if (e.key === ' ') {
                                  e.preventDefault();
                                  updateField('setting', place.value);
                                }
                              }}
                              className={`text-left rounded-xl border p-3.5 transition-all flex items-center justify-between gap-2.5 cursor-pointer ${
                                selected
                                  ? uiTheme.selectedCard
                                  : 'bg-white border-stone-200 text-stone-800 hover:border-stone-300'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {isV2 && (
                                  <SceneIllustration
                                    setting={place.value}
                                    className="w-16 h-12 shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="text-sm font-bold">{place.label}</div>
                                  <div className="text-xs text-stone-600 mt-0.5 leading-snug">{place.hint}</div>
                                </div>
                              </div>
                              <SpeakButton
                                text={`${place.label}. ${place.hint}`}
                                settings={classroomSettings}
                                compact
                                ariaLabel={`Read ${place.label} aloud`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Q5: Mood */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-sm font-semibold text-stone-800">
                          5. How should listeners feel?
                        </span>
                        <SpeakButton
                          text="Question 5. How should listeners feel?"
                          settings={classroomSettings}
                          label="Read Question"
                        />
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {FEELING_OPTIONS.map((item) => {
                          const selected = formData.feeling === item.value;
                          return (
                            <div
                              key={item.value}
                              role="button"
                              tabIndex={0}
                              onClick={() => updateField('feeling', item.value)}
                              onKeyDown={(e) => {
                                if (e.key === ' ') {
                                  e.preventDefault();
                                  updateField('feeling', item.value);
                                }
                              }}
                              className={`text-left rounded-xl border p-3 transition-all flex items-start justify-between gap-2 cursor-pointer ${
                                selected
                                  ? uiTheme.selectedCard
                                  : 'bg-white border-stone-200 text-stone-800 hover:border-stone-300'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-bold">{item.label}</div>
                                <div className="text-xs text-stone-600 mt-0.5 leading-snug">{item.hint}</div>
                              </div>
                              <SpeakButton
                                text={`${item.label}. ${item.hint}`}
                                settings={classroomSettings}
                                compact
                                ariaLabel={`Read ${item.label} aloud`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <TeacherUnlockGate
                      step={2}
                      targetStep={3}
                      targetLabel="Part 3"
                      alreadyEnteredNext={unlockedStep > 2}
                      teacherUnlocked={teacherUnlockedStep >= 3}
                      isWaiting={pendingUnlockStep >= 3 && teacherUnlockedStep < 3}
                      submitting={requestingUnlockStep === 2}
                      error={stepErrors[2]}
                      classroomSettings={classroomSettings}
                      uiTheme={uiTheme}
                      onBack={() => setCurrentStep(1)}
                      onSubmit={() => void handleStepUnlockAction(2)}
                    />
                  </div>
                )}

                {/* STEP 3 (Combined Tasks 4 & 5): Instruments, Genre, Speed + Gate 3 */}
                {currentStep === 3 && (
                  <div className="mt-5 space-y-6">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-2xl font-bold text-stone-900 text-balance">
                          Pick Instruments, Genre &amp; Speed
                        </h1>
                        <SpeakButton
                          text={`Pick Instruments, Genre and Speed. ${currentStudentLabel}: Pick up to 4 instruments, choose a genre and a speed, then ask your teacher to unlock Part 4.`}
                          settings={classroomSettings}
                          label="Read Aloud"
                        />
                      </div>
                      <p className="text-sm text-stone-600 mt-1">
                        {currentStudentLabel}: Pick up to 4 instruments, choose a genre and a speed, then ask your teacher to unlock Part 4.
                      </p>
                    </div>

                    {/* Q6: Instruments */}
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-stone-800">
                            6. Select up to 4 instruments:
                          </span>
                          <SpeakButton
                            text="Question 6. Select up to 4 instruments. Tap a speaker icon to read an instrument's name and role aloud."
                            settings={classroomSettings}
                            label="Read Question"
                          />
                        </div>
                        <span className="text-xs font-mono tabular-nums text-stone-600">
                          {formData.instruments.length} / 4 selected
                        </span>
                      </div>

                      {instrumentWarning && (
                        <p role="alert" className="text-sm font-medium text-rose-700">
                          {instrumentWarning}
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
                                  ? uiTheme.selectedCard
                                  : 'bg-white border-stone-200 text-stone-800 hover:border-stone-300'
                              }`}
                            >
                              <label className="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    setStepErrors((prev) => ({ ...prev, 3: '' }));
                                    toggleInstrument(inst.value);
                                  }}
                                  className={`w-4 h-4 mt-0.5 cursor-pointer shrink-0 ${uiTheme.sliderAccent}`}
                                />
                                <div className="min-w-0">
                                  <div className="text-sm font-bold leading-tight">{inst.label}</div>
                                  <div className="text-xs text-stone-500 leading-snug mt-0.5">
                                    {inst.role} · {inst.desc}
                                  </div>
                                </div>
                              </label>
                              <SpeakButton
                                text={`${inst.label}. ${inst.role}. ${inst.desc}`}
                                settings={classroomSettings}
                                compact
                                ariaLabel={`Read ${inst.label} aloud`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Q7: Genre */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-stone-800">
                            7. Choose your Musical Genre:
                          </span>
                          <SpeakButton
                            text="Question 7. Choose your musical genre."
                            settings={classroomSettings}
                            label="Read Question"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {GENRE_OPTIONS.map((g) => {
                          const selected = formData.genre === g.value;
                          return (
                            <div
                              key={g.value}
                              role="button"
                              tabIndex={0}
                              onClick={() => updateField('genre', g.value)}
                              onKeyDown={(e) => {
                                if (e.key === ' ') {
                                  e.preventDefault();
                                  updateField('genre', g.value);
                                }
                              }}
                              className={`text-left rounded-xl border p-3 transition-all flex items-start justify-between gap-2 cursor-pointer ${
                                selected
                                  ? uiTheme.selectedCard
                                  : 'bg-white border-stone-200 text-stone-800 hover:border-stone-300'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="text-sm font-bold">{g.label}</span>
                                  <span className="text-[11px] font-mono text-stone-500">{g.bpm}</span>
                                </div>
                                <div className="text-xs text-stone-600 mt-0.5 leading-snug">{g.desc}</div>
                              </div>
                              <SpeakButton
                                text={`${g.label}. ${g.desc}`}
                                settings={classroomSettings}
                                compact
                                ariaLabel={`Read ${g.label} aloud`}
                              />
                            </div>
                          );
                        })}
                      </div>
                      {selectedGenreObj && (
                        <p className="text-xs text-stone-600 mt-2">
                          Selected: <span className="font-semibold text-stone-900">{selectedGenreObj.label}</span> · {selectedGenreObj.desc}.
                        </p>
                      )}
                    </div>

                    {/* Q8: Speed */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-sm font-semibold text-stone-800">
                          8. How fast should your song be?
                        </span>
                        <SpeakButton
                          text="Question 8. How fast should your song be? Slow and gentle, medium groove, or fast and bouncy."
                          settings={classroomSettings}
                          label="Read Question"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {TEMPO_OPTIONS.map((t) => {
                          const selected = formData.tempo === t.value;
                          return (
                            <div
                              key={t.value}
                              role="button"
                              tabIndex={0}
                              onClick={() => updateField('tempo', t.value)}
                              onKeyDown={(e) => {
                                if (e.key === ' ') {
                                  e.preventDefault();
                                  updateField('tempo', t.value);
                                }
                              }}
                              className={`text-left rounded-xl border p-3 transition-all flex items-start justify-between gap-2 cursor-pointer ${
                                selected
                                  ? uiTheme.selectedCard
                                  : 'bg-white border-stone-200 text-stone-800 hover:border-stone-300'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-bold">{t.label}</div>
                                <div className="text-xs text-stone-600 mt-0.5">{t.hint}</div>
                              </div>
                              <SpeakButton
                                text={`${t.label}. ${t.hint}`}
                                settings={classroomSettings}
                                compact
                                ariaLabel={`Read ${t.label} aloud`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <TeacherUnlockGate
                      step={3}
                      targetStep={4}
                      targetLabel="Part 4"
                      alreadyEnteredNext={unlockedStep > 3}
                      teacherUnlocked={teacherUnlockedStep >= 4}
                      isWaiting={pendingUnlockStep >= 4 && teacherUnlockedStep < 4}
                      submitting={requestingUnlockStep === 3}
                      error={stepErrors[3]}
                      classroomSettings={classroomSettings}
                      uiTheme={uiTheme}
                      onBack={() => setCurrentStep(2)}
                      onSubmit={() => void handleStepUnlockAction(3)}
                    />
                  </div>
                )}

                {/* STEP 4 (Combined Tasks 6 & 7): Action, Describing Word, Singing Voice + Gate 4 */}
                {currentStep === 4 && (
                  <div className="mt-5 space-y-6">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-2xl font-bold text-stone-900 text-balance">
                          Choose Action, Describing Word &amp; Singing Voice
                        </h1>
                        <SpeakButton
                          text={`Choose Action, Describing Word and Singing Voice. ${currentStudentLabel}: Pick an action verb, a describing word, and who sings your song, then ask your teacher to unlock Part 5.`}
                          settings={classroomSettings}
                          label="Read Aloud"
                        />
                      </div>
                      <p className="text-sm text-stone-600 mt-1">
                        {currentStudentLabel}: Pick an action verb, a describing word, and a singing voice, then ask your teacher to unlock Part 5.
                      </p>
                    </div>

                    {/* Q9: Action Verb */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <label htmlFor="action" className="text-sm font-semibold text-stone-800">
                          9. Choose an action word (verb):
                        </label>
                        <SpeakButton
                          text={
                            formData.action
                              ? `Question 9. Choose an action word. Currently chosen: ${
                                  ACTION_OPTIONS.find((a) => a.value === formData.action)?.label || formData.action
                                }.`
                              : 'Question 9. Choose an action word from the list.'
                          }
                          settings={classroomSettings}
                          label="Read Question"
                        />
                      </div>
                      <select
                        id="action"
                        value={formData.action}
                        onChange={(e) => updateField('action', e.target.value)}
                        className={`w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-base text-stone-900 focus:outline-none ${uiTheme.inputFocus}`}
                      >
                        <option value="">-- Choose an action word --</option>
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

                    {/* Q10: Adjective */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-sm font-semibold text-stone-800">
                          10. Tap a describing word (adjective):
                        </span>
                        <SpeakButton
                          text={`Question 10. Tap a describing word. Choices include: ${ADJECTIVE_OPTIONS.join(', ')}.`}
                          settings={classroomSettings}
                          label="Read Words"
                        />
                      </div>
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
                                  ? uiTheme.selectedSolidBtn
                                  : 'bg-white border-stone-200 text-stone-800 hover:bg-stone-50'
                              }`}
                            >
                              {adj}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Q11: Singing Voice (Connected to Character & Story Place — NO Instrumental Only) */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div>
                          <span className="text-sm font-semibold text-stone-800">
                            11. Who should sing your {formData.character ? `${formData.character} ` : ''}song?
                          </span>
                          <p className="text-xs text-stone-500 mt-0.5">
                            Singers matched to {formData.character || 'your character'}
                            {formData.setting ? ` · ${formatSettingLabel(formData.setting)}` : ''}
                          </p>
                        </div>
                        <SpeakButton
                          text={`Question 11. Who should sing your ${formData.character ? `${formData.character} ` : ''}song? Choose a singer or choir for your story.`}
                          settings={classroomSettings}
                          label="Read Question"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {vocalStyleOptions.map((v) => {
                          const selected = formData.vocalStyle === v.value;
                          return (
                            <div
                              key={v.value}
                              role="button"
                              tabIndex={0}
                              onClick={() => updateField('vocalStyle', v.value)}
                              onKeyDown={(e) => {
                                if (e.key === ' ') {
                                  e.preventDefault();
                                  updateField('vocalStyle', v.value);
                                }
                              }}
                              className={`text-left rounded-xl border p-3.5 transition-all flex items-start justify-between gap-2 cursor-pointer ${
                                selected
                                  ? uiTheme.selectedCard
                                  : 'bg-white border-stone-200 text-stone-800 hover:border-stone-300'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-bold">{v.label}</div>
                                <div className="text-xs text-stone-600 mt-0.5">{v.hint}</div>
                              </div>
                              <SpeakButton
                                text={`${v.label}. ${v.hint}`}
                                settings={classroomSettings}
                                compact
                                ariaLabel={`Read ${v.label} aloud`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <TeacherUnlockGate
                      step={4}
                      targetStep={5}
                      targetLabel="Part 5"
                      alreadyEnteredNext={unlockedStep > 4}
                      teacherUnlocked={teacherUnlockedStep >= 5}
                      isWaiting={pendingUnlockStep >= 5 && teacherUnlockedStep < 5}
                      submitting={requestingUnlockStep === 4}
                      error={stepErrors[4]}
                      classroomSettings={classroomSettings}
                      uiTheme={uiTheme}
                      onBack={() => setCurrentStep(3)}
                      onSubmit={() => void handleStepUnlockAction(4)}
                    />
                  </div>
                )}

                {/* STEP 5 (Combined Tasks 8 & 9 + 3 Song Title Suggestions): Favourite Activity, Chorus Hook, Title + Gate 5 */}
                {currentStep === 5 && (
                  <div className="mt-5 space-y-6">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-2xl font-bold text-stone-900 text-balance">
                          Add Activity, Chorus Hook &amp; Song Title
                        </h1>
                        <SpeakButton
                          text={`Add Activity, Chorus Hook and Song Title. ${currentStudentLabel}: Add what your character loves doing, pick a chorus hook, choose one of the 3 title ideas or type your own, then ask your teacher to unlock the Lyric Studio.`}
                          settings={classroomSettings}
                          label="Read Aloud"
                        />
                      </div>
                      <p className="text-sm text-stone-600 mt-1">
                        {currentStudentLabel}: Add your character&apos;s favourite thing, chorus hook, and song title, then ask your teacher to unlock the Lyric Studio.
                      </p>
                    </div>

                    {/* Q12: Favourite Activity */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <label htmlFor="detail" className="text-sm font-semibold text-stone-800">
                          12. What is the {characterLower}&apos;s favourite thing to do?
                        </label>
                        <SpeakButton
                          text={`Question 12. What is the ${characterLower}'s favourite thing to do? Ideas: ${DETAIL_SUGGESTIONS.join(', ')}.`}
                          settings={classroomSettings}
                          label="Read Ideas"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {DETAIL_SUGGESTIONS.map((idea) => (
                          <button
                            key={idea}
                            type="button"
                            onClick={() => {
                              setStepErrors((prev) => ({ ...prev, 5: '' }));
                              updateField('detail', idea);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                              formData.detail === idea
                                ? uiTheme.selectedTagChip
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
                        autoComplete="off"
                        value={formData.detail}
                        onChange={(e) => {
                          setStepErrors((prev) => ({ ...prev, 5: '' }));
                          updateField('detail', e.target.value);
                        }}
                        onFocus={(e) =>
                          registerFocus(
                            e.currentTarget,
                            `12. ${formData.character || 'Character'}'s Favourite Thing`
                          )
                        }
                        placeholder="e.g. eating crunchy apples, playing music with friends"
                        className={`w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-base text-stone-900 focus:outline-none ${uiTheme.inputFocus}`}
                      />
                    </div>

                    {/* Q13: Chorus Hook */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <label htmlFor="story-hook" className="text-sm font-semibold text-stone-800">
                          13. Pick or type a special message for your Chorus:
                        </label>
                        <SpeakButton
                          text={`Question 13. Pick or type a special message for your chorus. Ideas: ${HOOK_SUGGESTIONS.join(', ')}.`}
                          settings={classroomSettings}
                          label="Read Ideas"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {HOOK_SUGGESTIONS.map((hook) => (
                          <button
                            key={hook}
                            type="button"
                            onClick={() => updateField('storyHook', hook)}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                              formData.storyHook === hook
                                ? uiTheme.selectedTagChip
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
                        autoComplete="off"
                        value={formData.storyHook}
                        onChange={(e) => updateField('storyHook', e.target.value)}
                        onFocus={(e) => registerFocus(e.currentTarget, '13. Special Chorus Message')}
                        placeholder="e.g. Together we are stronger!"
                        className={`w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-base text-stone-900 focus:outline-none ${uiTheme.inputFocus}`}
                      />
                    </div>

                    {/* Q14: Song Title + 3 Auto Suggestions */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <label htmlFor="song-title" className="text-sm font-semibold text-stone-800">
                          14. What is the Title of your song?
                        </label>
                        <SpeakButton
                          text={`Question 14. What is the title of your song? Here are 3 ideas: ${titleSuggestions.join(', ')}.`}
                          settings={classroomSettings}
                          label="Read 3 Title Ideas"
                        />
                      </div>

                      <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3 mb-2.5 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-900">
                          <Sparkles className="w-3.5 h-3.5 text-sky-700" />
                          <span>3 Title Suggestions (Tap one to use, or type your own):</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {titleSuggestions.map((title) => {
                            const selected = formData.songTitle === title;
                            return (
                              <div
                                key={title}
                                role="button"
                                tabIndex={0}
                                onClick={() => {
                                  setStepErrors((prev) => ({ ...prev, 5: '' }));
                                  updateField('songTitle', title);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === ' ') {
                                    e.preventDefault();
                                    setStepErrors((prev) => ({ ...prev, 5: '' }));
                                    updateField('songTitle', title);
                                  }
                                }}
                                className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                  selected
                                    ? uiTheme.selectedSolidBtn
                                    : 'bg-white border-sky-200 hover:bg-sky-100/70 text-sky-950'
                                }`}
                              >
                                <span className="text-xs sm:text-sm font-semibold leading-snug">
                                  {title}
                                </span>
                                <SpeakButton
                                  text={title}
                                  settings={classroomSettings}
                                  compact
                                  ariaLabel={`Read title ${title} aloud`}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <input
                        id="song-title"
                        type="text"
                        autoComplete="off"
                        value={formData.songTitle}
                        onChange={(e) => {
                          setStepErrors((prev) => ({ ...prev, 5: '' }));
                          updateField('songTitle', e.target.value);
                        }}
                        onFocus={(e) => registerFocus(e.currentTarget, '14. Song Title')}
                        placeholder="e.g. The Brave Little Dog"
                        className={`w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-base text-stone-900 focus:outline-none ${uiTheme.inputFocus}`}
                      />
                    </div>

                    <TeacherUnlockGate
                      step={5}
                      targetStep={6}
                      targetLabel="the Lyric Studio"
                      alreadyEnteredNext={unlockedStep > 5}
                      teacherUnlocked={teacherUnlockedStep >= 6}
                      isWaiting={pendingUnlockStep >= 6 && teacherUnlockedStep < 6}
                      submitting={requestingUnlockStep === 5}
                      error={stepErrors[5]}
                      classroomSettings={classroomSettings}
                      uiTheme={uiTheme}
                      onBack={() => setCurrentStep(4)}
                      onSubmit={() => void handleStepUnlockAction(5)}
                    />
                  </div>
                )}

                {/* STEP 6: Lyric Developer Studio (Student Edits Lyrics -> Submits to Teacher Queue) */}
                {currentStep === 6 && (
                  <LyricDeveloperPanel
                    lyricsText={lyricsText}
                    promptText={promptText}
                    isSubmitting={isSubmittingToTeacher}
                    hasSubmitted={queueStatus !== 'drafting'}
                    submitError={submitError}
                    currentStudentLabel={currentStudentLabel}
                    classroomSettings={classroomSettings}
                    isV2={isV2}
                    uiTheme={cloudConfig.uiTheme}
                    onChangeLyrics={(next) => {
                      markFieldTouched('lyricsPreview');
                      setLyricsText(next);
                    }}
                    onChangePrompt={(next) => {
                      markFieldTouched('promptPreview');
                      setPromptText(next);
                    }}
                    onResetPrompt={() => {
                      markFieldTouched('promptPreview');
                      setPromptText(buildAiPrompt(formData));
                    }}
                    onShuffleLyrics={handleShuffleLyrics}
                    onBackToStep5={() => setCurrentStep(5)}
                    onSubmitToTeacher={() => void handleSubmitToTeacher()}
                    onGoToPadletStep={() => {
                      setUnlockedStep((prev) => (prev < 7 ? 7 : prev));
                      setTeacherUnlockedStep((prev) => (prev < 7 ? 7 : prev));
                      prevTeacherUnlockedRef.current = Math.max(prevTeacherUnlockedRef.current, 7);
                      setCurrentTurnIndex(6);
                      setCurrentStep(7);
                    }}
                    onRegisterFocus={(el, label) => registerFocus(el, label)}
                  />
                )}

                {/* STEP 7: Post Lyrics & Style Plan on Padlet + Remote Teacher Unlock ("Part 8") */}
                {currentStep === 7 && (
                  <div className="mt-5 space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <h1 className="text-2xl font-bold text-stone-900 text-balance">
                          Post on Padlet &amp; Unlock Your Song
                        </h1>
                        <SpeakButton
                          text={`Part 7: Post your group's lyrics and music plan on Padlet. When you finish posting, tick the confirmation box and tap Ask Teacher to Unlock Part 8 to hear your finished song!`}
                          settings={classroomSettings}
                          label="Read Page"
                        />
                      </div>
                      <button
                        type="button"
                        data-no-enter-advance="true"
                        onClick={() => setCurrentStep(6)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-300 text-sm font-medium text-stone-700 hover:bg-stone-50"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        Back to Lyrics
                      </button>
                    </div>

                    {/* Teacher Status Pill */}
                    <div
                      className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm ${
                        songRelease?.status === 'ready'
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                          : 'bg-sky-50 border-sky-200 text-sky-950'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold">
                        <Music2 className="w-4 h-4 shrink-0" />
                        <span>
                          {songRelease?.status === 'ready'
                            ? 'Great news! Your teacher finished creating your song — unlock Part 8 below after posting on Padlet!'
                            : 'Sent to your teacher! While your teacher creates your song audio, post your lyrics on Padlet below.'}
                        </span>
                      </div>
                    </div>

                    {/* Lyrics & Style Plan Display + Copy */}
                    <div className="space-y-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <h3 className="text-sm font-semibold text-emerald-900">Your Group&apos;s Lyrics</h3>
                          <SpeakButton
                            text={lyricsText}
                            settings={classroomSettings}
                            label="Read Lyrics"
                          />
                        </div>
                        <pre className="rounded-xl border border-stone-200 bg-stone-50 p-4 whitespace-pre-wrap font-sans text-base leading-relaxed text-stone-900">
                          {lyricsText}
                        </pre>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <h3 className="text-sm font-semibold text-sky-900">Your Music Style Plan</h3>
                          <SpeakButton
                            text={promptText}
                            settings={classroomSettings}
                            label="Read Plan"
                          />
                        </div>
                        <pre className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 whitespace-pre-wrap font-sans text-sm sm:text-base leading-relaxed text-stone-900">
                          {promptText}
                        </pre>
                      </div>

                      <button
                        type="button"
                        data-no-enter-advance="true"
                        onClick={handleCopyAll}
                        className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-base font-semibold text-white transition-colors ${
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
                            Copy BOTH Lyrics &amp; Style Plan
                          </>
                        )}
                      </button>
                    </div>

                    {/* Padlet Link + Confirm Checkbox */}
                    <section
                      aria-label="Share on Padlet"
                      className="rounded-xl border border-rose-200 bg-rose-50/60 p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-rose-900">Step 1: Post on Padlet</h3>
                        <SpeakButton
                          text="Step 1: Click Open Padlet below — it automatically copies your Lyrics and Style Plan. On Padlet, press plus, Paste your work with your Class and Group name, then come back here and tick the box!"
                          settings={classroomSettings}
                          label="Read Steps"
                        />
                      </div>
                      <ol className="text-sm text-stone-700 space-y-1 list-decimal list-inside leading-relaxed">
                        <li>
                          Tap <strong>Open Padlet</strong> below (it automatically copies your Lyrics &amp; Style Plan).
                        </li>
                        <li>
                          On Padlet, press <strong>+</strong>, include your <strong>{formData.studentClass} · {formData.groupName || 'Group'}</strong>, and <strong>Paste</strong> your lyrics.
                        </li>
                        <li>
                          Come back to this tablet and tick the confirmation box below!
                        </li>
                      </ol>
                      <a
                        href={PADLET_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={handleOpenPadletAutoCopy}
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-base font-semibold transition-colors"
                      >
                        Open Padlet (Auto-Copies Lyrics &amp; Style Plan)
                        <ExternalLink className="w-4 h-4" />
                      </a>

                      <label
                        data-no-enter-advance="true"
                        className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer transition-colors ${
                          padletConfirmed
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                            : 'bg-white border-rose-300 text-stone-800 hover:bg-rose-50/40'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={padletConfirmed}
                          onChange={(e) => {
                            setPadletConfirmed(e.target.checked);
                            markFieldTouched('padletConfirmed');
                            if (e.target.checked) {
                              setStepErrors((prev) => ({ ...prev, 7: '' }));
                            }
                          }}
                          className="w-5 h-5 mt-0.5 accent-emerald-600 cursor-pointer shrink-0"
                        />
                        <div>
                          <div className="text-sm font-bold">
                            I posted our group&apos;s lyrics and prompt on Padlet!
                          </div>
                          <div className="text-xs text-stone-600 mt-0.5">
                            Tick this box once your post appears on Padlet, then ask your teacher to unlock your song below.
                          </div>
                        </div>
                      </label>
                    </section>

                    <TeacherUnlockGate
                      step={7}
                      targetStep={8}
                      targetLabel="Part 8"
                      alreadyEnteredNext={unlockedStep > 7}
                      teacherUnlocked={teacherUnlockedStep >= 8}
                      isWaiting={pendingUnlockStep >= 8 && teacherUnlockedStep < 8}
                      submitting={requestingUnlockStep === 7}
                      error={stepErrors[7]}
                      classroomSettings={classroomSettings}
                      uiTheme={uiTheme}
                      onBack={() => setCurrentStep(6)}
                      onSubmit={() => void handleStepUnlockAction(7)}
                    />
                  </div>
                )}

                {/* STEP 8: Listen to Your Finished Song (Real-Time Release from Teacher Queue) */}
                {currentStep === 8 && (
                  <div className="mt-5 space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <h1 className="text-2xl font-bold text-stone-900 text-balance">
                          {songRelease?.status === 'ready'
                            ? 'Listen to Your Finished Song!'
                            : 'Waiting for Your Teacher to Create Your Song'}
                        </h1>
                        <SpeakButton
                          text={
                            songRelease?.status === 'ready'
                              ? `Hooray! ${formatSongDisplayName(songRelease.studentClass, songRelease.groupName, songRelease.songTitle)} is ready! Press Play below to listen to your 30-second song together!`
                              : 'Your song is submitted to your teacher. Wait right here and your finished song will pop up automatically as soon as your teacher creates it!'
                          }
                          settings={classroomSettings}
                          label="Read Page"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(7)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-300 text-sm font-medium text-stone-700 hover:bg-stone-50"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        Back to Padlet
                      </button>
                    </div>

                    {songRelease?.status === 'ready' ? (
                      <>
                        <section
                          aria-label="Listen to your song"
                          className={`rounded-2xl border-2 p-5 sm:p-6 space-y-4 ${
                            isV2
                              ? uiTheme.songReadyPanelV2
                              : 'border-emerald-400 bg-gradient-to-br from-emerald-50 via-white to-amber-50 shadow-xs'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-3.5 min-w-0">
                              {isV2 ? (
                                <div className="relative shrink-0">
                                  <div
                                    className={`w-16 h-16 rounded-full p-1.5 bg-gradient-to-tr from-slate-900 via-stone-700 to-slate-900 border-2 border-amber-400 shadow-sm flex items-center justify-center ${
                                      step8Playing ? 'animate-spin-slow' : ''
                                    }`}
                                  >
                                    <CharacterAvatar
                                      character={songRelease.character || formData.character || 'Bremen Band'}
                                      className="w-11 h-11 rounded-full border border-amber-300"
                                    />
                                  </div>
                                  {(songRelease.setting || formData.setting) && (
                                    <SceneIllustration
                                      setting={songRelease.setting || formData.setting}
                                      className="w-8 h-6 absolute -bottom-1 -right-1 shadow-sm border border-white"
                                    />
                                  )}
                                </div>
                              ) : (
                                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                                  <Headphones className="w-6 h-6" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                                  Created &amp; Ready!
                                </div>
                                <div className="flex items-center gap-2.5">
                                  <h2 className="text-lg sm:text-xl font-bold text-stone-900 leading-snug">
                                    {formatSongDisplayName(
                                      songRelease.studentClass,
                                      songRelease.groupName,
                                      songRelease.songTitle
                                    )}
                                  </h2>
                                  {isV2 && step8Playing && (
                                    <div className="flex items-end gap-1 h-4 shrink-0" aria-hidden="true">
                                      <span className="w-1 bg-emerald-500 rounded-full eq-bar-1 h-2" />
                                      <span className="w-1 bg-amber-500 rounded-full eq-bar-2 h-3.5" />
                                      <span className="w-1 bg-rose-500 rounded-full eq-bar-3 h-2.5" />
                                      <span className="w-1 bg-indigo-500 rounded-full eq-bar-4 h-4" />
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            {releaseAudioUrl && (
                              <a
                                href={releaseAudioUrl}
                                download={`${downloadBaseName}.${releaseExtension}`}
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold whitespace-nowrap shadow-xs"
                              >
                                <Download className="w-4 h-4" />
                                Download Song (.{releaseExtension})
                              </a>
                            )}
                          </div>

                          {loadingReleaseAudio && (
                            <div className="rounded-xl border border-emerald-200 bg-white p-4 text-sm text-stone-700">
                              Loading your group&apos;s 30-second song audio...
                            </div>
                          )}

                          {releaseAudioError && (
                            <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800 space-y-2">
                              <p>{releaseAudioError}</p>
                              <button
                                type="button"
                                onClick={() => {
                                  setReleaseAudioError('');
                                  setReleaseAudioUrl('');
                                }}
                                className="px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-xs font-semibold"
                              >
                                Try Loading Again
                              </button>
                            </div>
                          )}

                          {releaseAudioUrl && (
                            <div className="rounded-xl border border-emerald-200 bg-white p-4 space-y-3">
                              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                                <Volume2 className="w-4 h-4" />
                                <span>
                                  Press Play below to listen to your song! ({songRelease.genre} · {songRelease.character})
                                </span>
                              </div>
                              <audio
                                controls
                                src={releaseAudioUrl}
                                onPlay={() => setStep8Playing(true)}
                                onPause={() => setStep8Playing(false)}
                                onEnded={() => setStep8Playing(false)}
                                className="w-full"
                              />
                            </div>
                          )}
                        </section>

                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-950">
                          All done! You can go back to review your lyrics or replay your song anytime — your teacher will reset all tablets for the next class.
                        </div>
                      </>
                    ) : (
                      <section
                        aria-label="Waiting for teacher"
                        className="rounded-2xl border border-sky-200 bg-sky-50/70 p-6 text-center space-y-3"
                      >
                        <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-600 text-white flex items-center justify-center">
                          <Music2 className="w-6 h-6" />
                        </div>
                        <h2 className="text-lg font-bold text-sky-950">
                          Your Song Is in Your Teacher&apos;s Studio Queue!
                        </h2>
                        <p className="text-sm text-sky-900 max-w-lg mx-auto leading-relaxed">
                          Great job posting on Padlet! Keep this screen open — your finished 30-second song will pop up right here automatically as soon as your teacher creates it.
                        </p>
                        <div className="inline-flex flex-wrap items-center justify-center gap-2 text-xs font-mono text-sky-800 bg-white border border-sky-200 rounded-xl px-4 py-2">
                          <span>
                            {formData.studentClass || 'P3'} · {formData.groupName || 'Our Group'} · &ldquo;{formData.songTitle || 'Untitled Song'}&rdquo;
                          </span>
                          {cloudConfig.allowContinueSavedSong && (
                            <>
                              <span>·</span>
                              <span>
                                Resume Code: <strong>{resumeCode}</strong>
                              </span>
                            </>
                          )}
                        </div>
                      </section>
                    )}

                    {/* Song Lyrics & Plan Preview */}
                    <div className="space-y-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <h3 className="text-sm font-semibold text-emerald-900">Your Lyrics</h3>
                          <SpeakButton
                            text={songRelease?.lyrics || lyricsText}
                            settings={classroomSettings}
                            label="Read Lyrics"
                          />
                        </div>
                        <pre className="rounded-xl border border-stone-200 bg-stone-50 p-4 whitespace-pre-wrap font-sans text-base leading-relaxed text-stone-900">
                          {songRelease?.lyrics || lyricsText}
                        </pre>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <h3 className="text-sm font-semibold text-sky-900">Music Style &amp; Instruments</h3>
                          <SpeakButton
                            text={songRelease?.aiPrompt || promptText}
                            settings={classroomSettings}
                            label="Read Style"
                          />
                        </div>
                        <pre className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 whitespace-pre-wrap font-sans text-sm sm:text-base leading-relaxed text-stone-900">
                          {songRelease?.aiPrompt || promptText}
                        </pre>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Shared Virtual Keyboard (Steps 1 to 7, after intro check-in) */}
              <VirtualKeyboard
                visible={introStage === 'done' && currentStep <= 7}
                activeInput={activeInput}
                activeFieldLabel={activeFieldLabel}
                onEnterInInput={() => {
                  if (currentStep >= 1 && currentStep <= 5) {
                    void handleStepUnlockAction(currentStep as 1 | 2 | 3 | 4 | 5);
                  } else if (currentStep === 7) {
                    void handleStepUnlockAction(7);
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

interface TeacherUnlockGateProps {
  step: 1 | 2 | 3 | 4 | 5 | 7;
  targetStep: WizardStep;
  targetLabel: string;
  alreadyEnteredNext: boolean;
  teacherUnlocked: boolean;
  isWaiting: boolean;
  submitting: boolean;
  error?: string;
  classroomSettings: ClassroomSettings;
  uiTheme: UiThemeConfig;
  onBack?: () => void;
  onSubmit: () => void;
}

const TeacherUnlockGate: React.FC<TeacherUnlockGateProps> = ({
  step,
  targetStep,
  targetLabel,
  alreadyEnteredNext,
  teacherUnlocked,
  isWaiting,
  submitting,
  error,
  classroomSettings,
  uiTheme,
  onBack,
  onSubmit,
}) => {
  const isReadyToContinue = alreadyEnteredNext || teacherUnlocked;

  const displayLabel = targetLabel.startsWith('the ')
    ? `${targetLabel.charAt(0).toUpperCase()}${targetLabel.slice(1)}`
    : targetLabel;

  const buttonText = alreadyEnteredNext
    ? `Go to ${displayLabel}`
    : teacherUnlocked
    ? `${displayLabel} Unlocked! Tap to Continue`
    : isWaiting
    ? `Waiting for Your Teacher to Unlock ${targetLabel}...`
    : `Ask Your Teacher to Unlock ${targetLabel}`;

  const statusTitle = alreadyEnteredNext
    ? `${displayLabel} is already unlocked!`
    : teacherUnlocked
    ? `Your teacher unlocked ${targetLabel}!`
    : isWaiting
    ? `Waiting for Your Teacher's Approval (Part ${step} → ${targetStep})`
    : `Teacher Check-In Before ${displayLabel}`;

  const statusHelper = alreadyEnteredNext
    ? 'Tap Continue below whenever your group is ready.'
    : teacherUnlocked
    ? 'Hooray! Tap the green button below to see who takes the next turn.'
    : isWaiting
    ? 'Keep this tablet open — as soon as your teacher clicks Unlock, this button turns bright green!'
    : 'Finished checking your answers on this page? Tap below so your teacher can unlock the next part.';

  return (
    <div
      className={`mt-6 rounded-xl border-2 p-4 sm:p-5 space-y-3 transition-colors ${
        isReadyToContinue
          ? 'border-emerald-400 bg-emerald-50/80'
          : isWaiting
          ? 'border-amber-400 bg-amber-50/90'
          : 'border-slate-200 bg-slate-50/90'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              isReadyToContinue
                ? 'bg-emerald-600 text-white'
                : isWaiting
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-200 text-slate-700'
            }`}
          >
            {isReadyToContinue ? (
              <Unlock className="w-4 h-4" />
            ) : isWaiting ? (
              <Clock className="w-4 h-4" />
            ) : (
              <Lock className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <div
              className={`text-sm font-bold ${
                isReadyToContinue
                  ? 'text-emerald-950'
                  : isWaiting
                  ? 'text-amber-950'
                  : 'text-slate-900'
              }`}
            >
              {statusTitle}
            </div>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{statusHelper}</p>
          </div>
        </div>

        <SpeakButton
          text={`${statusTitle}. ${statusHelper}`}
          settings={classroomSettings}
          compact
          ariaLabel={`Read unlock status for Part ${step} aloud`}
        />
      </div>

      {error && (
        <p role="alert" className="text-sm font-semibold text-rose-700">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {onBack ? (
          <button
            type="button"
            data-no-enter-advance="true"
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
          disabled={submitting}
          onClick={onSubmit}
          className={`flex-1 sm:flex-initial min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm sm:text-base font-bold transition-all shadow-xs disabled:opacity-60 ${
            isReadyToContinue
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-4 ring-emerald-500/20'
              : isWaiting
              ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
              : `${uiTheme.primaryBtn} text-white`
          }`}
        >
          {isReadyToContinue ? (
            <Unlock className="w-4 h-4 shrink-0" />
          ) : isWaiting ? (
            <Clock className="w-4 h-4 shrink-0" />
          ) : (
            <Lock className="w-4 h-4 shrink-0" />
          )}
          <span>{submitting ? 'Sending Request...' : buttonText}</span>
          {isReadyToContinue && <ArrowRight className="w-4 h-4 shrink-0" />}
          {!submitting && (isReadyToContinue || !isWaiting) && (
            <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-black/15 text-[11px] font-semibold">
              Enter ↵
            </span>
          )}
        </button>
      </div>
    </div>
  );
};
