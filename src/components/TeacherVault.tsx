import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FolderArchive,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Monitor,
  Music,
  Palette,
  Pencil,
  Play,
  Radio,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  broadcastResetAllDevicesToCloud,
  clearLiveSessionsFromCloud,
  createMusicLoungeInCloud,
  deleteMusicLoungeFromCloud,
  deleteSavedDraftFromCloud,
  deleteSubmissionFromCloud,
  fetchMusicLoungeTracksAdmin,
  fetchSubmissionAudioUrl,
  subscribeToLiveSessions,
  subscribeToMusicLounges,
  subscribeToSavedDrafts,
  subscribeToSubmissions,
  teacherCreateSubmissionAndReleaseFromSession,
  teacherUnlockAllWaitingSessions,
  teacherUnlockSessionStep,
  teacherUpdateLiveSessionQueue,
  toggleMusicLoungeActive,
  updateClassroomGlobalConfigInCloud,
  updateMusicLoungeInCloud,
  type ClassroomGlobalConfig,
  type ClassroomUiVersion,
  type LiveSessionRecord,
  type MusicLoungeRecord,
  type SavedDraftRecord,
  type SavedSubmission,
} from '../services/submissionsService';
import {
  CLASS_OPTIONS,
  PADLET_URL,
  formatSettingLabel,
  type GeneratedAudioResult,
  type SongFormData,
  type SongTempo,
  type StudentClass,
  type WizardStep,
} from '../types/song';
import { renderBrowserBackingTrack } from '../utils/browserAudioSynth';
import {
  DEFAULT_CLASSROOM_SETTINGS,
  type ClassroomSettings,
  type LocalUiPreviewMode,
} from '../utils/classroomSettings';
import {
  copyToClipboardWithFallback,
  formatList,
  formatSongDisplayName,
  sanitizeDownloadFilename,
} from '../utils/lyricsBuilder';
import {
  GEMINI_TTS_VOICES,
  getEnglishVoices,
  isSpeechSynthesisSupported,
  pickPreferredVoice,
  speakText,
  stopSpeaking,
  subscribeSpeechState,
} from '../utils/speechReader';
import {
  UI_THEME_ORDER,
  UI_THEMES,
  resolveUiTheme,
  type ClassroomUiTheme,
} from '../utils/uiThemes';

const AUTHORIZED_ADMIN_EMAILS = new Set([
  'jamesiscairns@gmail.com',
  'james@ymtcps.edu.hk',
]);

const STEP_LABELS: Record<WizardStep, string> = {
  1: 'Part 1: Group Info',
  2: 'Part 2: Story, Place & Mood',
  3: 'Part 3: Band, Genre & Speed',
  4: 'Part 4: Action, Word & Voice',
  5: 'Part 5: Hook & Title',
  6: 'Part 6: Lyric Studio',
  7: 'Part 7: Padlet & Unlock',
  8: 'Part 8: Listen to Song',
};

function formatUnlockStepLabel(step: number): string {
  if (step === 6) return 'Lyric Studio';
  if (step === 8) return 'Song (Part 8)';
  return `Part ${step}`;
}

function formatRelativeAge(ms: number | null, nowMs: number): { label: string; isLive: boolean; ageMinutes: number } {
  if (!ms) return { label: 'Connecting...', isLive: false, ageMinutes: 999 };
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 45) return { label: `Live · ${diffSec}s ago`, isLive: true, ageMinutes: 0 };
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 3) return { label: `Live · ${diffMin}m ago`, isLive: true, ageMinutes: diffMin };
  if (diffMin < 60) return { label: `Idle · ${diffMin}m ago`, isLive: false, ageMinutes: diffMin };
  const diffHr = Math.floor(diffMin / 60);
  return { label: `Idle · ${diffHr}h ago`, isLive: false, ageMinutes: diffMin };
}

function playGentleQueueChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.26);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Ignore audio context restrictions
  }
}

function liveSessionToFormData(session: LiveSessionRecord): SongFormData {
  return {
    studentClass: session.studentClass || '3A',
    groupName: session.groupName || 'Our Group',
    groupSize: session.groupSize || 4,
    studentNames: ['', '', '', '', '', ''],
    groupMembers: session.groupMembers || 'Awesome Students',
    character: session.character || 'Dog',
    setting: session.setting || 'On the Road to Bremen',
    feeling: session.feeling || 'Happy',
    instruments: Array.isArray(session.instruments) ? session.instruments : ['piano'],
    genre: session.genre || 'pop',
    tempo: (session.tempo as SongTempo) || 'medium',
    action: session.action || 'singing',
    adjective: session.adjective || 'brave',
    vocalStyle: session.vocalStyle || 'Kids Choir',
    detail: session.detail || 'making music with friends',
    storyHook: session.storyHook || 'Together we are stronger!',
    songTitle: session.songTitle || 'Untitled Song',
  };
}

interface TeacherVaultProps {
  classroomSettings: ClassroomSettings;
  cloudConfig: ClassroomGlobalConfig;
  isV2: boolean;
  testMode: boolean;
  onUpdateSettings: (next: ClassroomSettings) => void;
  onToggleTestMode: () => void;
  onResetAllLocalData: () => void;
  onResetThisTabletOnly: () => void;
  onExitToStudentView: () => void;
}

export const TeacherVault: React.FC<TeacherVaultProps> = ({
  classroomSettings,
  cloudConfig,
  isV2,
  testMode,
  onUpdateSettings,
  onToggleTestMode,
  onResetAllLocalData,
  onResetThisTabletOnly,
  onExitToStudentView,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');

  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [confirmPinResetTablet, setConfirmPinResetTablet] = useState(false);

  const [activeTab, setActiveTab] = useState<'monitor' | 'vault' | 'settings'>('monitor');
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>(() =>
    getEnglishVoices()
  );
  const [activeSpeechKey, setActiveSpeechKey] = useState<string | null>(null);

  const [liveSessions, setLiveSessions] = useState<LiveSessionRecord[]>([]);
  const [loadingMonitor, setLoadingMonitor] = useState(false);
  const [monitorError, setMonitorError] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [unlockingSessionId, setUnlockingSessionId] = useState<string | null>(null);
  const [unlockingAll, setUnlockingAll] = useState(false);
  const [unlockNoticeError, setUnlockNoticeError] = useState('');
  const [inspectedSession, setInspectedSession] = useState<LiveSessionRecord | null>(null);
  const [confirmClearScreens, setConfirmClearScreens] = useState(false);
  const [clearingScreens, setClearingScreens] = useState(false);
  const [confirmResetDevices, setConfirmResetDevices] = useState(false);
  const [resettingDevices, setResettingDevices] = useState(false);
  const [resetSuccessBanner, setResetSuccessBanner] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Teacher Queue State
  const [queueChimeEnabled, setQueueChimeEnabled] = useState(true);
  const [editingQueueSessionId, setEditingQueueSessionId] = useState<string | null>(null);
  const [queueDraftEdits, setQueueDraftEdits] = useState<
    Record<string, { lyrics: string; prompt: string }>
  >({});
  const [polishingQueueId, setPolishingQueueId] = useState<string | null>(null);
  const [creatingQueueId, setCreatingQueueId] = useState<string | null>(null);
  const [batchCreating, setBatchCreating] = useState(false);
  const [batchProgressText, setBatchProgressText] = useState('');
  const [queueNoticeError, setQueueNoticeError] = useState('');
  const seenSubmittedIdsRef = useRef<Set<string>>(new Set());
  const initialQueueLoadedRef = useRef(false);

  // Saved Multi-Day Drafts
  const [savedDrafts, setSavedDrafts] = useState<SavedDraftRecord[]>([]);
  const [showDraftsPanel, setShowDraftsPanel] = useState(false);

  // Saved Song Vault + Sorting/Group Filter
  const [submissions, setSubmissions] = useState<SavedSubmission[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState('');
  const [classFilter, setClassFilter] = useState<'ALL' | StudentClass>('ALL');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'class_group_title' | 'title_az'>('newest');
  const [searchQuery, setSearchQuery] = useState('');

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Music Lounge / Class Radio Publisher
  const [musicLounges, setMusicLounges] = useState<MusicLoungeRecord[]>([]);
  const [showLoungeBuilder, setShowLoungeBuilder] = useState(false);
  const [selectedLoungeSongOrder, setSelectedLoungeSongOrder] = useState<string[]>([]);
  const [loungeTitleInput, setLoungeTitleInput] = useState('P3 Bremen Town Radio Lounge');
  const [loungeTargetClass, setLoungeTargetClass] = useState<'ALL' | StudentClass>('ALL');
  const [loungeHideNames, setLoungeHideNames] = useState(true);
  const [loungeShowLyrics, setLoungeShowLyrics] = useState(true);
  const [editingLoungeId, setEditingLoungeId] = useState<string | null>(null);
  const [loadingEditLoungeId, setLoadingEditLoungeId] = useState<string | null>(null);
  const [creatingLounge, setCreatingLounge] = useState(false);
  const [loungeError, setLoungeError] = useState('');
  const [copiedLoungeId, setCopiedLoungeId] = useState<string | null>(null);
  const [savingGlobalConfig, setSavingGlobalConfig] = useState(false);
  const [globalConfigError, setGlobalConfigError] = useState('');

  const normalizedEmail = (user?.email ?? '').trim().toLowerCase();
  const isAuthorizedAdmin = Boolean(
    user &&
      user.emailVerified &&
      normalizedEmail &&
      AUTHORIZED_ADMIN_EMAILS.has(normalizedEmail)
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isSpeechSynthesisSupported()) return;
    const refreshVoices = () => setAvailableVoices(getEnglishVoices());
    refreshVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    const unsubSpeech = subscribeSpeechState(setActiveSpeechKey);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices);
      unsubSpeech();
      stopSpeaking();
    };
  }, []);

  const activeAutoVoice = useMemo(
    () => pickPreferredVoice(classroomSettings.ttsVoiceURI),
    [classroomSettings.ttsVoiceURI, availableVoices]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !isAuthorizedAdmin) {
      setSubmissions([]);
      setLiveSessions([]);
      setSavedDrafts([]);
      setMusicLounges([]);
      setLoadingList(false);
      setLoadingMonitor(false);
      setListError('');
      setMonitorError('');
      return;
    }

    setLoadingList(true);
    setLoadingMonitor(true);
    setListError('');
    setMonitorError('');

    const unsubSubmissions = subscribeToSubmissions(
      (items) => {
        setSubmissions(items);
        setLoadingList(false);
        setListError('');
      },
      (err) => {
        setLoadingList(false);
        if (err.message.toLowerCase().includes('permission')) {
          setListError(
            `Signed in as ${user?.email || 'unknown account'}, which does not have Teacher Dashboard permissions.`
          );
        } else {
          setListError('Could not load saved student songs from Firestore.');
        }
      }
    );

    const unsubLive = subscribeToLiveSessions(
      (items) => {
        setLiveSessions(items);
        setLoadingMonitor(false);
        setMonitorError('');
      },
      (err) => {
        setLoadingMonitor(false);
        if (err.message.toLowerCase().includes('permission')) {
          setMonitorError('Waiting for verified teacher permissions to view live student screens.');
        } else {
          setMonitorError('Could not load live classroom screens from Firestore.');
        }
      }
    );

    const unsubDrafts = subscribeToSavedDrafts(
      (items) => setSavedDrafts(items),
      () => {}
    );

    const unsubLounges = subscribeToMusicLounges(
      (items) => setMusicLounges(items),
      () => {}
    );

    return () => {
      unsubSubmissions();
      unsubLive();
      unsubDrafts();
      unsubLounges();
    };
  }, [authReady, isAuthorizedAdmin, user?.email]);

  // Chime notification when a new song arrives in the Teacher Queue
  useEffect(() => {
    const submittedIds = liveSessions
      .filter((s) => s.queueStatus === 'submitted')
      .map((s) => s.sessionId);

    if (!initialQueueLoadedRef.current) {
      initialQueueLoadedRef.current = true;
      seenSubmittedIdsRef.current = new Set(submittedIds);
      return;
    }

    let hasNewArrival = false;
    submittedIds.forEach((id) => {
      if (!seenSubmittedIdsRef.current.has(id)) {
        hasNewArrival = true;
      }
    });
    seenSubmittedIdsRef.current = new Set(submittedIds);

    if (hasNewArrival && queueChimeEnabled) {
      playGentleQueueChime();
    }
  }, [liveSessions, queueChimeEnabled]);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google Sign-In did not complete.'
      );
    }
  };

  const handleSignOut = async () => {
    setAuthError('');
    setPinUnlocked(false);
    setSubmissions([]);
    setLiveSessions([]);
    setSavedDrafts([]);
    setMusicLounges([]);
    setListError('');
    setMonitorError('');
    await signOut(auth);
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const entered = pinInput.trim();
    if (!entered) {
      setPinError('Please enter the teacher PIN.');
      return;
    }
    setVerifyingPin(true);
    setPinError('');
    try {
      const res = await fetch('/api/verify-teacher-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: entered }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && json.ok) {
        setPinUnlocked(true);
        setPinInput('');
        setPinError('');
        setConfirmPinResetTablet(false);
      } else {
        setPinError(json.error || 'Incorrect teacher PIN.');
      }
    } catch {
      setPinError('Could not verify PIN right now. Please try again.');
    } finally {
      setVerifyingPin(false);
    }
  };

  // Queue generation helpers (Teacher runs AI/Synth!)
  const getQueueText = (session: LiveSessionRecord): { lyrics: string; prompt: string } => {
    const edited = queueDraftEdits[session.sessionId];
    return {
      lyrics: edited?.lyrics ?? session.lyricsPreview ?? '',
      prompt: edited?.prompt ?? session.promptPreview ?? '',
    };
  };

  const handleTeacherAiLyrics = async (
    session: LiveSessionRecord,
    mode: 'draft' | 'polish'
  ) => {
    const { lyrics, prompt } = getQueueText(session);
    setPolishingQueueId(session.sessionId);
    setQueueNoticeError('');
    try {
      const formPayload = liveSessionToFormData(session);
      const res = await fetch('/api/generate-lyrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formPayload,
          mode,
          currentLyrics: lyrics,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { lyrics?: string; error?: string };
      if (!res.ok || !json.lyrics) {
        setQueueNoticeError(json.error || 'Could not update lyrics with AI.');
        return;
      }
      setQueueDraftEdits((prev) => ({
        ...prev,
        [session.sessionId]: { lyrics: json.lyrics!, prompt },
      }));
    } catch {
      setQueueNoticeError('Network error while contacting Gemini lyrics API.');
    } finally {
      setPolishingQueueId(null);
    }
  };

  const createSingleSongFromSession = async (session: LiveSessionRecord): Promise<boolean> => {
    const { lyrics, prompt } = getQueueText(session);
    if (!prompt.trim() || !lyrics.trim()) {
      setQueueNoticeError(
        `Missing lyrics or music prompt for ${formatSongDisplayName(
          session.studentClass,
          session.groupName,
          session.songTitle
        )}.`
      );
      return false;
    }

    setCreatingQueueId(session.sessionId);
    setQueueNoticeError('');
    try {
      await teacherUpdateLiveSessionQueue(session.sessionId, {
        queueStatus: 'generating',
        queueError: '',
      });

      let audioResult: GeneratedAudioResult;
      if (testMode) {
        const rendered = await renderBrowserBackingTrack(liveSessionToFormData(session), 0);
        audioResult = {
          audioUrl: rendered.audioUrl,
          mimeType: 'audio/mpeg',
          fileExtension: 'mp3',
          source: 'browser-test',
          summary: rendered.summary,
        };
      } else {
        const res = await fetch('/api/generate-song', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: prompt.trim(),
            lyrics: lyrics.trim(),
            vocalStyle: session.vocalStyle,
          }),
        });
        const json = (await res.json().catch(() => ({}))) as {
          audioDataUrl?: string;
          mimeType?: string;
          generatedText?: string;
          error?: string;
        };
        if (!res.ok || !json.audioDataUrl) {
          throw new Error(json.error || 'Lyria AI did not return audio.');
        }
        const mime = json.mimeType || 'audio/mpeg';
        audioResult = {
          audioUrl: json.audioDataUrl,
          mimeType: mime,
          fileExtension: mime.includes('wav') ? 'wav' : 'mp3',
          source: 'lyria-ai',
          summary: json.generatedText || '30s AI track generated with Lyria',
        };
      }

      await teacherCreateSubmissionAndReleaseFromSession({
        session,
        lyrics: lyrics.trim(),
        aiPrompt: prompt.trim(),
        audioResult,
        teacherEmail: user?.email || '',
      });

      if (audioResult.audioUrl.startsWith('blob:')) {
        URL.revokeObjectURL(audioResult.audioUrl);
      }

      if (editingQueueSessionId === session.sessionId) {
        setEditingQueueSessionId(null);
      }
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Song creation failed.';
      setQueueNoticeError(msg);
      await teacherUpdateLiveSessionQueue(session.sessionId, {
        queueStatus: 'error',
        queueError: msg.slice(0, 290),
      }).catch(() => {});
      return false;
    } finally {
      setCreatingQueueId(null);
    }
  };

  const pendingQueueSessions = useMemo(
    () =>
      liveSessions
        .filter((s) => s.queueStatus === 'submitted' || s.queueStatus === 'error')
        .sort((a, b) => (a.submittedAtMs || 0) - (b.submittedAtMs || 0)),
    [liveSessions]
  );

  const generatingQueueSessions = useMemo(
    () => liveSessions.filter((s) => s.queueStatus === 'generating'),
    [liveSessions]
  );

  const handleCreateAllPending = async () => {
    const targets = [...pendingQueueSessions];
    if (targets.length === 0 || batchCreating) return;
    setBatchCreating(true);
    setQueueNoticeError('');
    for (let i = 0; i < targets.length; i++) {
      const s = targets[i];
      setBatchProgressText(
        `Creating ${i + 1} of ${targets.length}: ${formatSongDisplayName(
          s.studentClass,
          s.groupName,
          s.songTitle
        )}...`
      );
      await createSingleSongFromSession(s);
    }
    setBatchProgressText('');
    setBatchCreating(false);
  };

  const handleCopySubmission = async (sub: SavedSubmission) => {
    const combined = `--- LYRICS ---\n${sub.lyrics}\n\n--- AI PROMPT ---\n${sub.aiPrompt}`;
    const ok = await copyToClipboardWithFallback(combined);
    if (ok) {
      setCopiedId(sub.id);
      setTimeout(() => setCopiedId((prev) => (prev === sub.id ? null : prev)), 2500);
    }
  };

  const handleDelete = async (sub: SavedSubmission) => {
    setDeletingId(sub.id);
    try {
      await deleteSubmissionFromCloud(sub.id);
      setSelectedLoungeSongOrder((prev) => prev.filter((id) => id !== sub.id));
      setConfirmDeleteId(null);
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not delete submission.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearScreens = async () => {
    setClearingScreens(true);
    try {
      await clearLiveSessionsFromCloud(liveSessions.map((s) => s.sessionId));
      setConfirmClearScreens(false);
    } catch (err) {
      setMonitorError(err instanceof Error ? err.message : 'Could not clear screens.');
    } finally {
      setClearingScreens(false);
    }
  };

  const handleResetAllDevices = async () => {
    setResettingDevices(true);
    setMonitorError('');
    setResetSuccessBanner('');
    try {
      await broadcastResetAllDevicesToCloud();
      await clearLiveSessionsFromCloud(liveSessions.map((s) => s.sessionId));
      onUpdateSettings(DEFAULT_CLASSROOM_SETTINGS);
      onResetAllLocalData();
      setConfirmResetDevices(false);
      setResetSuccessBanner(
        'Reset sent to all devices! Student tablets have reverted to default settings and cleared all previous textboxes and selections.'
      );
    } catch (err) {
      setMonitorError(
        err instanceof Error ? err.message : 'Could not reset classroom tablets.'
      );
    } finally {
      setResettingDevices(false);
    }
  };

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liveSessions.filter((item) => {
      if (classFilter !== 'ALL' && item.studentClass !== classFilter) return false;
      if (activeOnly) {
        const updatedMs = item.updatedAt?.toMillis ? item.updatedAt.toMillis() : null;
        const { ageMinutes } = formatRelativeAge(updatedMs, nowMs);
        if (ageMinutes > 15) return false;
      }
      if (!q) return true;
      return (
        item.groupName.toLowerCase().includes(q) ||
        item.groupMembers.toLowerCase().includes(q) ||
        item.songTitle.toLowerCase().includes(q) ||
        item.character.toLowerCase().includes(q) ||
        item.genre.toLowerCase().includes(q)
      );
    });
  }, [liveSessions, classFilter, activeOnly, searchQuery, nowMs]);

  const waitingUnlockSessions = useMemo(() => {
    return filteredSessions.filter((s) => {
      const ceiling = Math.max(1, s.teacherUnlockedStep ?? 1, s.unlockedStep ?? 1);
      const requested = s.pendingUnlockStep ?? 0;
      return requested > ceiling;
    });
  }, [filteredSessions]);

  const activeInspectedSession = useMemo(() => {
    if (!inspectedSession) return null;
    return liveSessions.find((s) => s.sessionId === inspectedSession.sessionId) ?? inspectedSession;
  }, [inspectedSession, liveSessions]);

  const handleUnlockSingleSession = async (session: LiveSessionRecord, targetStep: WizardStep) => {
    setUnlockingSessionId(session.sessionId);
    setUnlockNoticeError('');
    try {
      await teacherUnlockSessionStep(session, targetStep);
    } catch (err) {
      setUnlockNoticeError(
        err instanceof Error ? err.message : 'Could not unlock student screen right now.'
      );
    } finally {
      setUnlockingSessionId(null);
    }
  };

  const handleUnlockAllWaiting = async () => {
    if (waitingUnlockSessions.length === 0 || unlockingAll) return;
    setUnlockingAll(true);
    setUnlockNoticeError('');
    try {
      await teacherUnlockAllWaitingSessions(waitingUnlockSessions);
    } catch (err) {
      setUnlockNoticeError(
        err instanceof Error ? err.message : 'Could not unlock waiting student screens.'
      );
    } finally {
      setUnlockingAll(false);
    }
  };

  const monitorStats = useMemo(() => {
    let liveNow = 0;
    let inLyricStudio = 0;
    let waitingQueue = 0;
    let completed = 0;
    liveSessions.forEach((s) => {
      const updatedMs = s.updatedAt?.toMillis ? s.updatedAt.toMillis() : null;
      if (formatRelativeAge(updatedMs, nowMs).isLive) liveNow++;
      if (s.currentStep === 6) inLyricStudio++;
      if (s.queueStatus === 'submitted' || s.queueStatus === 'error') waitingQueue++;
      if (s.queueStatus === 'ready' || s.audioGenerated || s.savedToVault) completed++;
    });
    return {
      total: liveSessions.length,
      liveNow,
      inLyricStudio,
      waitingQueue,
      completed,
    };
  }, [liveSessions, nowMs]);

  const availableVaultGroups = useMemo(() => {
    const set = new Set<string>();
    submissions.forEach((s) => {
      if (classFilter === 'ALL' || s.studentClass === classFilter) {
        if (s.groupName.trim()) set.add(s.groupName.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [submissions, classFilter]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = submissions.filter((item) => {
      if (classFilter !== 'ALL' && item.studentClass !== classFilter) return false;
      if (groupFilter !== 'ALL' && item.groupName.trim() !== groupFilter) return false;
      if (!q) return true;
      return (
        item.songTitle.toLowerCase().includes(q) ||
        item.groupName.toLowerCase().includes(q) ||
        item.groupMembers.toLowerCase().includes(q) ||
        item.character.toLowerCase().includes(q) ||
        item.studentClass.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'class_group_title') {
      return [...list].sort((a, b) =>
        formatSongDisplayName(a.studentClass, a.groupName, a.songTitle).localeCompare(
          formatSongDisplayName(b.studentClass, b.groupName, b.songTitle)
        )
      );
    }
    if (sortBy === 'title_az') {
      return [...list].sort((a, b) => a.songTitle.localeCompare(b.songTitle));
    }
    return list;
  }, [submissions, classFilter, groupFilter, searchQuery, sortBy]);

  const selectedLoungeSongIdSet = useMemo(
    () => new Set(selectedLoungeSongOrder),
    [selectedLoungeSongOrder]
  );

  const selectedOrderedSubmissions = useMemo(() => {
    const map = new Map(submissions.map((s) => [s.id, s]));
    return selectedLoungeSongOrder
      .map((id) => map.get(id))
      .filter((s): s is SavedSubmission => Boolean(s));
  }, [submissions, selectedLoungeSongOrder]);

  const handleToggleLoungeSong = (id: string) => {
    setSelectedLoungeSongOrder((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleMoveLoungeSong = (index: number, direction: -1 | 1) => {
    setSelectedLoungeSongOrder((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleSelectAllFilteredForLounge = () => {
    setSelectedLoungeSongOrder(filteredSubmissions.map((s) => s.id));
  };

  const handleCancelEditLounge = () => {
    setEditingLoungeId(null);
    setLoungeTitleInput('P3 Bremen Town Radio Lounge');
    setLoungeTargetClass(classFilter);
    setLoungeHideNames(true);
    setLoungeShowLyrics(true);
    setLoungeError('');
  };

  const handleStartEditLounge = async (lounge: MusicLoungeRecord) => {
    setLoadingEditLoungeId(lounge.loungeId);
    setLoungeError('');
    try {
      const tracks = await fetchMusicLoungeTracksAdmin(lounge.loungeId);
      setEditingLoungeId(lounge.loungeId);
      setShowLoungeBuilder(true);
      setLoungeTitleInput(lounge.title);
      setLoungeTargetClass(lounge.targetClass || 'ALL');
      setLoungeHideNames(lounge.hideStudentNames);
      setLoungeShowLyrics(lounge.showLyrics !== false);
      const validIds = new Set(submissions.map((s) => s.id));
      setSelectedLoungeSongOrder(
        tracks
          .map((t) => t.submissionId)
          .filter((id) => validIds.has(id))
      );
    } catch (err) {
      setLoungeError(
        err instanceof Error ? err.message : 'Could not load existing lounge tracks for editing.'
      );
    } finally {
      setLoadingEditLoungeId(null);
    }
  };

  const handlePublishOrUpdateMusicLounge = async () => {
    if (selectedOrderedSubmissions.length === 0) {
      setLoungeError('Tick at least one song from the Saved Song Vault first.');
      return;
    }
    setCreatingLounge(true);
    setLoungeError('');
    try {
      if (editingLoungeId) {
        await updateMusicLoungeInCloud({
          loungeId: editingLoungeId,
          title: loungeTitleInput.trim() || 'P3 Bremen Town Radio Lounge',
          targetClass: loungeTargetClass,
          hideStudentNames: loungeHideNames,
          showLyrics: loungeShowLyrics,
          submissions: selectedOrderedSubmissions,
        });
        const updatedId = editingLoungeId;
        const url = `${window.location.origin}/?lounge=${updatedId}`;
        await copyToClipboardWithFallback(url);
        setCopiedLoungeId(updatedId);
        setEditingLoungeId(null);
        setTimeout(() => setCopiedLoungeId((prev) => (prev === updatedId ? null : prev)), 3500);
      } else {
        const { loungeId } = await createMusicLoungeInCloud({
          title: loungeTitleInput.trim() || 'P3 Bremen Town Radio Lounge',
          targetClass: loungeTargetClass,
          hideStudentNames: loungeHideNames,
          showLyrics: loungeShowLyrics,
          submissions: selectedOrderedSubmissions,
          teacherEmail: user?.email || '',
        });
        const url = `${window.location.origin}/?lounge=${loungeId}`;
        await copyToClipboardWithFallback(url);
        setCopiedLoungeId(loungeId);
        setTimeout(() => setCopiedLoungeId((prev) => (prev === loungeId ? null : prev)), 3500);
      }
    } catch (err) {
      setLoungeError(err instanceof Error ? err.message : 'Could not save Music Lounge.');
    } finally {
      setCreatingLounge(false);
    }
  };

  const handleUpdateGlobalCloudSetting = async (
    patch: Partial<{
      uiVersion: ClassroomUiVersion;
      uiTheme: ClassroomUiTheme;
      v2SoundEffects: boolean;
      allowContinueSavedSong: boolean;
    }>
  ) => {
    setSavingGlobalConfig(true);
    setGlobalConfigError('');
    try {
      await updateClassroomGlobalConfigInCloud(patch);
    } catch (err) {
      setGlobalConfigError(
        err instanceof Error ? err.message : 'Could not update classroom-wide setting.'
      );
    } finally {
      setSavingGlobalConfig(false);
    }
  };

  if (!authReady) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
        Checking teacher session...
      </div>
    );
  }

  if (!isAuthorizedAdmin && pinUnlocked) {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-amber-700">
                Student Tablet Mode · PIN Unlocked
              </div>
              <h1 className="text-xl font-bold text-slate-900 mt-0.5">
                Teacher Tablet Quick Tools
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Limited tools for troubleshooting a student tablet without signing in with your Google account.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPinUnlocked(false);
                  onExitToStudentView();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" />
                Lock &amp; Back to Student View
              </button>
            </div>
          </div>

          {/* Tablet Audio Mode */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-slate-900">Song Audio Mode on This Device</div>
              <p className="text-xs text-slate-600 mt-0.5">
                Switch between free browser test audio and live Lyria AI song generation.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTestMode}
              className={`px-3.5 py-2 rounded-lg border text-xs sm:text-sm font-semibold whitespace-nowrap ${
                testMode
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-sky-600 border-sky-700 text-white hover:bg-sky-700'
              }`}
            >
              {testMode ? 'Test Mode: Free Audio ON' : 'Live AI Mode (Lyria + Gemini)'}
            </button>
          </div>
        </div>

        {/* Read-Aloud & Studio Settings */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">Read-Aloud &amp; Tablet Options</h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Adjust the English voice, reading speed, or New Story Draft button on this tablet.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pin-tts-voice-select" className="block text-sm font-semibold text-slate-800 mb-1.5">
                English Voice Option
              </label>
              <select
                id="pin-tts-voice-select"
                value={classroomSettings.ttsVoiceURI}
                onChange={(e) =>
                  onUpdateSettings({
                    ...classroomSettings,
                    ttsVoiceURI: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              >
                <option value="">Auto (Best Natural AI Voice: Kore — Recommended)</option>
                <optgroup label="Natural AI Voices (Human-Sounding)">
                  {GEMINI_TTS_VOICES.map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Device Browser Voices (Offline Web Speech)">
                  <option value="browser:auto">
                    Auto Best Browser Voice{activeAutoVoice ? `: ${activeAutoVoice.name}` : ''}
                  </option>
                  {availableVoices.map((voice) => (
                    <option key={voice.voiceURI} value={voice.voiceURI}>
                      {voice.name} ({voice.lang})
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div>
              <span className="block text-sm font-semibold text-slate-800 mb-1.5">
                Reading Speed for P3 Students
              </span>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { rate: 0.8, label: '0.80x Slow' },
                  { rate: 0.92, label: '0.92x Clear' },
                  { rate: 1.05, label: '1.05x Natural' },
                ].map((opt) => {
                  const selected = Math.abs(classroomSettings.ttsRate - opt.rate) < 0.03;
                  return (
                    <button
                      key={opt.rate}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...classroomSettings,
                          ttsRate: opt.rate,
                        })
                      }
                      className={`px-3 py-2.5 rounded-lg border text-xs sm:text-sm font-semibold transition-colors ${
                        selected
                          ? 'bg-emerald-600 border-emerald-700 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() =>
                speakText(
                  'pin-teacher-voice-test',
                  'Hello Primary 3! Tap any speaker button to hear the question read aloud clearly.',
                  classroomSettings
                )
              }
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors ${
                activeSpeechKey === 'pin-teacher-voice-test'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-sky-600 hover:bg-sky-700'
              }`}
            >
              <Volume2 className="w-4 h-4" />
              {activeSpeechKey === 'pin-teacher-voice-test' ? 'Stop Voice Test' : 'Test Selected Voice'}
            </button>

            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={classroomSettings.allowNewStoryDraft}
                onChange={(e) =>
                  onUpdateSettings({
                    ...classroomSettings,
                    allowNewStoryDraft: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-emerald-600 cursor-pointer"
              />
              <span>Show &quot;New Story Draft&quot; button</span>
            </label>
          </div>
        </section>

        {/* Reset This Tablet + Full Google Login Option */}
        <section className="bg-white border border-amber-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">Reset This Student Tablet</h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
              Clear all previous group names, answers, textboxes, and drafts on this single tablet for the next class.
            </p>
          </div>

          {confirmPinResetTablet ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setPinUnlocked(false);
                  setConfirmPinResetTablet(false);
                  onResetThisTabletOnly();
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold"
              >
                <RotateCcw className="w-4 h-4" />
                Yes — Wipe Tablet &amp; Start Fresh
              </button>
              <button
                type="button"
                onClick={() => setConfirmPinResetTablet(false)}
                className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmPinResetTablet(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-50 border border-amber-300 hover:bg-amber-100 text-amber-950 text-sm font-semibold"
            >
              <RotateCcw className="w-4 h-4" />
              Reset This Tablet Now
            </button>
          )}
        </section>

        <section className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-slate-700">
            Need <strong>Live Class Monitor</strong>, <strong>Song Creation Queue</strong>, or <strong>Saved Song Vault</strong>? Sign in with your verified teacher Google account.
          </div>
          <button
            type="button"
            onClick={() => void handleSignIn()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
          >
            <LogIn className="w-4 h-4" />
            Sign in with Google
          </button>
        </section>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
          <h1 className="text-xl font-bold text-slate-900">Teacher Dashboard</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Sign in with an authorized teacher Google account (<span className="font-mono text-xs">jamesiscairns@gmail.com</span> or <span className="font-mono text-xs">james@ymtcps.edu.hk</span>) to open Live Class Monitor, Song Creation Queue, Saved Song Vault, and Music Lounges.
          </p>
          {authError && (
            <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
              {authError}
            </p>
          )}
          <button
            type="button"
            onClick={() => void handleSignIn()}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-base font-semibold"
          >
            <LogIn className="w-4 h-4" />
            Sign in with Google
          </button>
        </div>

        <form
          onSubmit={(e) => void handleVerifyPin(e)}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
        >
          <div className="flex items-center gap-2 text-slate-900">
            <KeyRound className="w-4 h-4 text-amber-600 shrink-0" />
            <h2 className="text-base font-bold">Student Tablet Limited Mode (Teacher PIN)</h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            On a shared student tablet? Enter your teacher PIN to switch audio mode, adjust Read-Aloud voice, or reset this tablet without signing into Google.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={12}
              value={pinInput}
              onChange={(e) => {
                setPinError('');
                setPinInput(e.target.value);
              }}
              placeholder="Enter teacher PIN..."
              aria-label="Teacher tablet PIN"
              className="flex-1 min-w-[160px] rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            />
            <button
              type="submit"
              disabled={verifyingPin}
              className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap"
            >
              {verifyingPin ? 'Checking...' : 'Unlock Limited View'}
            </button>
          </div>
          {pinError && (
            <p role="alert" className="text-xs font-semibold text-rose-700">
              {pinError}
            </p>
          )}
        </form>
      </div>
    );
  }

  if (!isAuthorizedAdmin) {
    return (
      <div className="max-w-lg mx-auto space-y-4">
        <div className="bg-white border border-rose-200 rounded-xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2.5 text-rose-700">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <h1 className="text-xl font-bold">Access Denied</h1>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">
            You are currently signed in as{' '}
            <span className="font-semibold text-slate-900">{user.email || 'an unknown account'}</span>
            {!user.emailVerified ? ' (email not verified)' : ''}. Only verified teacher accounts (
            <span className="font-mono text-xs">jamesiscairns@gmail.com</span> or{' '}
            <span className="font-mono text-xs">james@ymtcps.edu.hk</span>) can access the full Teacher Dashboard.
          </p>
          {authError && (
            <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
              {authError}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              Sign in with Google
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleVerifyPin(e)}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
        >
          <div className="flex items-center gap-2 text-slate-900">
            <KeyRound className="w-4 h-4 text-amber-600 shrink-0" />
            <h2 className="text-base font-bold">Or Use Student Tablet PIN (Limited Tools)</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={12}
              value={pinInput}
              onChange={(e) => {
                setPinError('');
                setPinInput(e.target.value);
              }}
              placeholder="Enter teacher PIN..."
              aria-label="Teacher tablet PIN"
              className="flex-1 min-w-[160px] rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            />
            <button
              type="submit"
              disabled={verifyingPin}
              className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap"
            >
              {verifyingPin ? 'Checking...' : 'Unlock Limited View'}
            </button>
          </div>
          {pinError && (
            <p role="alert" className="text-xs font-semibold text-rose-700">
              {pinError}
            </p>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Unified Classroom Action Banner for Waiting Unlocks & Pending Song Creations */}
      {(waitingUnlockSessions.length > 0 ||
        pendingQueueSessions.length > 0 ||
        generatingQueueSessions.length > 0 ||
        Boolean(unlockNoticeError)) && (
        <div
          role="status"
          className="rounded-xl border border-emerald-400 bg-emerald-50 px-4 py-3.5 space-y-2 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-emerald-950">
              <Bell className="w-5 h-5 text-emerald-700 shrink-0" />
              <div className="text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
                {batchCreating ? (
                  <span className="font-bold">{batchProgressText}</span>
                ) : (
                  <>
                    <span>
                      <span className="font-bold font-mono tabular-nums text-amber-900">
                        {waitingUnlockSessions.length}
                      </span>{' '}
                      <span className="font-semibold">
                        {waitingUnlockSessions.length === 1 ? 'group waiting for unlock' : 'groups waiting for unlock'}
                      </span>
                    </span>
                    <span aria-hidden="true" className="text-emerald-400">·</span>
                    <span>
                      <span className="font-bold font-mono tabular-nums">
                        {pendingQueueSessions.length}
                      </span>{' '}
                      <span className="font-semibold">
                        {pendingQueueSessions.length === 1 ? 'song pending creation' : 'songs pending creation'}
                      </span>
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setQueueChimeEnabled((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100 text-xs font-semibold text-emerald-900"
              >
                Chime {queueChimeEnabled ? 'ON' : 'OFF'}
              </button>
              {activeTab !== 'monitor' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('monitor')}
                  className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100 text-xs font-semibold text-emerald-900"
                >
                  Open Queue
                </button>
              )}
              <button
                type="button"
                disabled={waitingUnlockSessions.length === 0 || unlockingAll || unlockingSessionId !== null}
                onClick={() => void handleUnlockAllWaiting()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-bold whitespace-nowrap"
              >
                <Unlock className="w-3.5 h-3.5" />
                {unlockingAll
                  ? 'Unlocking Waiting...'
                  : `Unlock All Waiting (${waitingUnlockSessions.length})`}
              </button>
              <button
                type="button"
                disabled={batchCreating || creatingQueueId !== null || pendingQueueSessions.length === 0}
                onClick={() => void handleCreateAllPending()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold whitespace-nowrap"
              >
                <Music className="w-3.5 h-3.5" />
                {batchCreating
                  ? 'Creating All...'
                  : `Create All Pending (${pendingQueueSessions.length})`}
              </button>
            </div>
          </div>

          {unlockNoticeError && (
            <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
              {unlockNoticeError}
            </div>
          )}
        </div>
      )}

      {/* Top Teacher Control Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Teacher Dashboard</h1>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition-colors ${
                  cloudConfig.uiVersion === 'v2'
                    ? 'bg-amber-100 border-amber-300 text-amber-900'
                    : 'bg-slate-100 border-slate-300 text-slate-700'
                }`}
              >
                Class Mode: {cloudConfig.uiVersion === 'v2' ? 'Version 2 (Bremen)' : 'Version 1 (Classic)'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200 transition-colors"
              >
                Theme: {resolveUiTheme(cloudConfig.uiTheme).name}
              </button>
              {classroomSettings.previewV2Override !== 'follow_class' && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 border border-indigo-300 text-indigo-900">
                  Local Preview: {classroomSettings.previewV2Override.toUpperCase()}
                </span>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition-colors ${
                  cloudConfig.allowContinueSavedSong
                    ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                    : 'bg-slate-100 border-slate-300 text-slate-600'
                }`}
              >
                Continue Saved Song: {cloudConfig.allowContinueSavedSong ? 'ON' : 'OFF'}
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Signed in as {user.email} · {monitorStats.liveNow} live screens · {monitorStats.waitingQueue} in queue · {submissions.length} saved songs
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={PADLET_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
            >
              Open Padlet
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Mode Switcher + Class Filter + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('monitor')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'monitor'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Monitor className="w-4 h-4" />
              Live Monitor ({liveSessions.length})
              {waitingUnlockSessions.length > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px] font-mono tabular-nums">
                  {waitingUnlockSessions.length} unlock
                </span>
              )}
              {pendingQueueSessions.length > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-mono tabular-nums">
                  {pendingQueueSessions.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('vault')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'vault'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderArchive className="w-4 h-4" />
              Saved Song Vault ({submissions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'settings'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Settings className="w-4 h-4" />
              Settings
            </button>
          </div>

          {activeTab !== 'settings' && (
            <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['ALL', ...CLASS_OPTIONS] as const).map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => {
                      setClassFilter(cls);
                      setGroupFilter('ALL');
                    }}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      classFilter === cls
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cls === 'ALL' ? 'All' : cls}
                  </button>
                ))}
              </div>

              <div className="relative min-w-[200px] max-w-xs flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search group, student, or title..."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: LIVE CLASS MONITOR + CREATION QUEUE */}
      {activeTab === 'monitor' && (
        <div className="space-y-4">
          {/* Teacher Song Creation Queue */}
          {(pendingQueueSessions.length > 0 || generatingQueueSessions.length > 0) && (
            <section className="bg-white border border-emerald-300 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    Song Creation Queue ({pendingQueueSessions.length + generatingQueueSessions.length})
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Review or polish student songs if needed, then create one-by-one or all at once ({testMode ? 'Test Mode: Browser Audio' : 'Live AI Mode: Lyria 3 + Gemini'}).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={batchCreating || creatingQueueId !== null || pendingQueueSessions.length === 0}
                  onClick={() => void handleCreateAllPending()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold whitespace-nowrap"
                >
                  <Music className="w-4 h-4" />
                  {batchCreating
                    ? batchProgressText || 'Creating All...'
                    : `Create All Pending (${pendingQueueSessions.length})`}
                </button>
              </div>

              {queueNoticeError && (
                <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-800">
                  {queueNoticeError}
                </div>
              )}

              <div className="space-y-3">
                {[...generatingQueueSessions, ...pendingQueueSessions].map((s) => {
                  const isGeneratingThis =
                    s.queueStatus === 'generating' || creatingQueueId === s.sessionId;
                  const isEditingThis = editingQueueSessionId === s.sessionId;
                  const { lyrics, prompt } = getQueueText(s);
                  const displayName = formatSongDisplayName(s.studentClass, s.groupName, s.songTitle);

                  return (
                    <div
                      key={s.sessionId}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-sm sm:text-base font-bold text-slate-900">
                            {displayName}
                          </div>
                          <div className="text-xs text-slate-600">
                            {s.groupMembers || 'No member names'} · {s.character} · {s.genre} ({s.tempo}) · {s.vocalStyle}
                          </div>
                          {s.queueStatus === 'error' && s.queueError && (
                            <div className="text-xs font-semibold text-rose-700 mt-1">
                              Error: {s.queueError}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingQueueSessionId(isEditingThis ? null : s.sessionId)
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                          >
                            {isEditingThis ? 'Close Editor' : 'Review / AI Polish'}
                          </button>
                          <button
                            type="button"
                            disabled={isGeneratingThis || batchCreating}
                            onClick={() => void createSingleSongFromSession(s)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap"
                          >
                            <Play className="w-3.5 h-3.5" />
                            {isGeneratingThis
                              ? 'Creating Track...'
                              : s.queueStatus === 'error'
                              ? 'Retry Create Song'
                              : 'Create Song'}
                          </button>
                        </div>
                      </div>

                      {isEditingThis && (
                        <div className="pt-3 border-t border-slate-200 space-y-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={polishingQueueId === s.sessionId}
                              onClick={() => void handleTeacherAiLyrics(s, 'polish')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-semibold"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              {polishingQueueId === s.sessionId ? 'Polishing...' : 'AI Polish Rhymes'}
                            </button>
                            <button
                              type="button"
                              disabled={polishingQueueId === s.sessionId}
                              onClick={() => void handleTeacherAiLyrics(s, 'draft')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 disabled:opacity-60 text-sky-900 text-xs font-semibold"
                            >
                              <Wand2 className="w-3.5 h-3.5" />
                              AI Write Fresh Lyrics
                            </button>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-emerald-900 mb-1">
                                Lyrics (Teacher Edit)
                              </label>
                              <textarea
                                rows={7}
                                value={lyrics}
                                onChange={(e) =>
                                  setQueueDraftEdits((prev) => ({
                                    ...prev,
                                    [s.sessionId]: { lyrics: e.target.value, prompt },
                                  }))
                                }
                                className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs sm:text-sm text-slate-900"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-sky-900 mb-1">
                                Music Style &amp; Instrument Prompt
                              </label>
                              <textarea
                                rows={7}
                                value={prompt}
                                onChange={(e) =>
                                  setQueueDraftEdits((prev) => ({
                                    ...prev,
                                    [s.sessionId]: { lyrics, prompt: e.target.value },
                                  }))
                                }
                                className="w-full rounded-lg border border-sky-300 bg-white p-2.5 text-xs sm:text-sm text-slate-900"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Summary Strip & Monitor Controls */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 sm:gap-6">
              <div>
                <div className="text-xs text-slate-500">Total Screens</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900">{monitorStats.total}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Active (3m)</div>
                <div className="text-lg font-bold font-mono tabular-nums text-emerald-700">{monitorStats.liveNow}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">In Lyric Studio</div>
                <div className="text-lg font-bold font-mono tabular-nums text-sky-700">{monitorStats.inLyricStudio}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Waiting Queue</div>
                <div className="text-lg font-bold font-mono tabular-nums text-amber-700">{monitorStats.waitingQueue}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Ready / Saved</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900">{monitorStats.completed}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={activeOnly}
                  onChange={(e) => setActiveOnly(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600"
                />
                <span>Active last 15m</span>
              </label>

              <button
                type="button"
                onClick={() => setShowDraftsPanel((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                <BookmarkCheck className="w-3.5 h-3.5 text-emerald-700" />
                Resume Codes ({savedDrafts.length})
              </button>

              {confirmResetDevices ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={resettingDevices}
                    onClick={() => void handleResetAllDevices()}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 disabled:opacity-60"
                  >
                    {resettingDevices ? 'Resetting Tablets...' : 'Confirm Reset All'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetDevices(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClearScreens(false);
                    setConfirmResetDevices(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-300 hover:bg-amber-100 text-xs font-semibold text-amber-900"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset All Tablets (Next Class)
                </button>
              )}

              {liveSessions.length > 0 && (
                confirmClearScreens ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={clearingScreens}
                      onClick={() => void handleClearScreens()}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                    >
                      {clearingScreens ? 'Clearing...' : 'Confirm Clear All'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearScreens(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmResetDevices(false);
                      setConfirmClearScreens(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear Screens
                  </button>
                )
              )}
            </div>
          </div>

          {/* Multi-Day Saved Drafts & Resume Codes Lookup */}
          {showDraftsPanel && (
            <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Multi-Day Saved Group Drafts ({savedDrafts.length})
                  </h2>
                  <p className="text-xs text-slate-600">
                    If a group ends early and switches tablets on another day, give them their Class, Group, and 4-digit Resume Code below.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDraftsPanel(false)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900"
                >
                  Hide
                </button>
              </div>
              {savedDrafts.length === 0 ? (
                <div className="text-xs text-slate-500 py-2">No saved multi-day drafts yet.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {savedDrafts.map((d) => (
                    <div
                      key={d.draftId}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {formatSongDisplayName(d.studentClass, d.groupName, d.songTitle || 'In Progress')}
                        </div>
                        <div className="text-xs text-slate-600 truncate mt-0.5">
                          {d.groupMembers || 'No names'} · Part {d.currentStep}/8
                        </div>
                        <div className="text-xs font-mono font-bold text-emerald-800 mt-1">
                          Resume Code: {d.resumeCode}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteSavedDraftFromCloud(d.draftId)}
                        aria-label={`Delete draft for ${d.groupName}`}
                        className="p-1.5 rounded border border-slate-200 bg-white text-slate-400 hover:text-rose-700 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {resetSuccessBanner && (
            <div
              role="status"
              className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between gap-3"
            >
              <span>{resetSuccessBanner}</span>
              <button
                type="button"
                onClick={() => setResetSuccessBanner('')}
                className="text-xs font-semibold text-emerald-800 hover:underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {monitorError && (
            <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800">
              {monitorError}
            </div>
          )}

          {loadingMonitor ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
              Connecting to live student screens...
            </div>
          ) : filteredSessions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
              No active student screens match this filter yet. As soon as students open the Song Studio on their tablets, each group&apos;s live answers appear here automatically.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredSessions.map((session) => {
                const updatedMs = session.updatedAt?.toMillis ? session.updatedAt.toMillis() : null;
                const status = formatRelativeAge(updatedMs, nowMs);
                const stepTitle = STEP_LABELS[session.currentStep] ?? `Part ${session.currentStep}`;
                const touched = new Set(session.touchedFields || []);
                const effectiveCeiling = Math.max(
                  1,
                  session.teacherUnlockedStep ?? 1,
                  session.unlockedStep ?? 1
                );
                const requestedStep = session.pendingUnlockStep ?? 0;
                const hasValidClaimToken = Boolean(
                  session.claimToken && /^[a-zA-Z0-9_-]{20,128}$/.test(session.claimToken)
                );
                const isWaitingUnlock = requestedStep > effectiveCeiling;
                const nextPreUnlockStep =
                  !isWaitingUnlock &&
                  session.uiStage === 'wizard' &&
                  session.currentStep < 8 &&
                  session.currentStep !== 6 &&
                  effectiveCeiling <= session.currentStep
                    ? ((session.currentStep === 7 ? 8 : session.currentStep + 1) as WizardStep)
                    : null;
                const isUnlockingThis = unlockingSessionId === session.sessionId;
                const screenStateLabel =
                  session.uiStage === 'select_size'
                    ? 'Screen: Picking Group Size'
                    : session.uiStage === 'confirm_student_a'
                    ? 'Screen: Passing to Student A'
                    : stepTitle;

                return (
                  <article
                    key={session.sessionId}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                      isWaitingUnlock
                        ? 'border-amber-400 ring-2 ring-amber-200/70 bg-amber-50/25'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="space-y-2.5">
                      {/* Header line */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs text-slate-500 flex items-center gap-1.5">
                            <span className="font-bold text-emerald-700">
                              {session.studentClass || 'Class?'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-900 truncate">
                              {session.groupName || 'Picking Group...'}
                            </span>
                            {session.groupSize ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-slate-500 shrink-0">
                                  {session.groupSize}p
                                </span>
                              </>
                            ) : null}
                            {session.resumeCode ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-slate-600 shrink-0">
                                  #{session.resumeCode}
                                </span>
                              </>
                            ) : null}
                          </div>
                          <div className="text-xs text-slate-600 truncate mt-0.5">
                            {session.groupMembers || 'Entering student names...'}
                          </div>
                          {session.activeTurn && (
                            <div className="text-xs font-semibold text-sky-800 truncate mt-0.5">
                              Baton: {session.activeTurn}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums shrink-0 text-slate-600">
                          {status.isLive && (
                            <span
                              aria-hidden="true"
                              className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"
                            />
                          )}
                          <span>{status.label}</span>
                        </div>
                      </div>

                      {isWaitingUnlock && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-100 border border-amber-300 text-amber-950 text-xs font-bold">
                          <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                          <span>Waiting for Unlock → {formatUnlockStepLabel(requestedStep)}</span>
                        </div>
                      )}

                      {/* 8-step progress track */}
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold text-slate-800 truncate">{screenStateLabel}</span>
                          <span className="font-mono tabular-nums text-slate-500 shrink-0">
                            {session.currentStep}/8
                          </span>
                        </div>
                        <div className="grid grid-cols-8 gap-1" aria-label={`Step ${session.currentStep} of 8`}>
                          {([1, 2, 3, 4, 5, 6, 7, 8] as WizardStep[]).map((s) => {
                            const isCurrent = s === session.currentStep;
                            const isDone =
                              s < session.currentStep ||
                              (s === 8 && session.queueStatus === 'ready');
                            return (
                              <div
                                key={s}
                                className={`h-1.5 rounded-sm ${
                                  isCurrent
                                    ? 'bg-sky-600'
                                    : isDone
                                    ? 'bg-emerald-500'
                                    : 'bg-slate-200'
                                }`}
                              />
                            );
                          })}
                        </div>
                      </div>

                      {/* Full Live Q1-Q14 Student Answer Snapshot */}
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {session.songTitle || 'Title not chosen yet'}
                        </div>

                        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-slate-700 leading-snug">
                          <div className="truncate">
                            <span className="text-slate-400">Char:</span>{' '}
                            <span className={touched.has('character') ? 'font-semibold text-slate-900' : 'text-slate-400'}>
                              {touched.has('character') ? session.character || '—' : '—'}
                            </span>
                          </div>
                          <div className="truncate">
                            <span className="text-slate-400">Mood:</span>{' '}
                            <span className={touched.has('feeling') ? 'font-semibold text-slate-900' : 'text-slate-400'}>
                              {touched.has('feeling') ? session.feeling || '—' : '—'}
                            </span>
                          </div>
                          <div className="col-span-2 truncate">
                            <span className="text-slate-400">Place:</span>{' '}
                            <span className={touched.has('setting') ? 'font-semibold text-slate-900' : 'text-slate-400'}>
                              {touched.has('setting') ? formatSettingLabel(session.setting) || '—' : '—'}
                            </span>
                          </div>
                          <div className="col-span-2 truncate">
                            <span className="text-slate-400">Band:</span>{' '}
                            <span className={session.instruments?.length ? 'font-semibold text-slate-900' : 'text-slate-400'}>
                              {session.instruments?.length ? formatList(session.instruments) : 'Not picked yet'}
                            </span>
                          </div>
                          <div className="truncate">
                            <span className="text-slate-400">Style:</span>{' '}
                            <span className={touched.has('genre') || touched.has('tempo') ? 'font-semibold text-slate-900' : 'text-slate-400'}>
                              {touched.has('genre') || touched.has('tempo')
                                ? `${session.genre || '—'} (${session.tempo || '—'})`
                                : '—'}
                            </span>
                          </div>
                          <div className="truncate">
                            <span className="text-slate-400">Voice:</span>{' '}
                            <span className={touched.has('vocalStyle') ? 'font-semibold text-slate-900' : 'text-slate-400'}>
                              {touched.has('vocalStyle') ? session.vocalStyle || '—' : '—'}
                            </span>
                          </div>
                          <div className="truncate">
                            <span className="text-slate-400">Words:</span>{' '}
                            <span className={touched.has('adjective') || touched.has('action') ? 'font-semibold text-slate-900' : 'text-slate-400'}>
                              {touched.has('adjective') || touched.has('action')
                                ? `${session.adjective || '—'} · ${session.action || '—'}`
                                : '—'}
                            </span>
                          </div>
                          <div className="truncate">
                            <span className="text-slate-400">Padlet:</span>{' '}
                            <span className={session.padletConfirmed ? 'font-semibold text-emerald-700' : 'text-slate-400'}>
                              {session.padletConfirmed ? 'Posted' : 'Not yet'}
                            </span>
                          </div>
                          {(session.detail || session.storyHook) && (
                            <div className="col-span-2 truncate text-slate-700">
                              <span className="text-slate-400">Idea:</span>{' '}
                              {session.detail || '—'} · &ldquo;{session.storyHook || '—'}&rdquo;
                            </div>
                          )}
                        </div>

                        {session.lyricsPreview ? (
                          <pre className="mt-1.5 pt-1.5 border-t border-slate-200 text-xs font-sans text-slate-700 whitespace-pre-wrap line-clamp-3 leading-relaxed">
                            {session.lyricsPreview}
                          </pre>
                        ) : null}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          isWaitingUnlock
                            ? 'text-amber-800'
                            : session.queueStatus === 'ready' || session.savedToVault
                            ? 'text-emerald-700'
                            : session.queueStatus === 'submitted'
                            ? 'text-amber-700'
                            : session.queueStatus === 'generating'
                            ? 'text-sky-700'
                            : session.queueStatus === 'error'
                            ? 'text-rose-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {isWaitingUnlock
                          ? `Waiting: ${formatUnlockStepLabel(requestedStep)}`
                          : session.queueStatus === 'ready'
                          ? 'Song Ready for Student'
                          : session.queueStatus === 'submitted'
                          ? 'Submitted · Waiting for Teacher'
                          : session.queueStatus === 'generating'
                          ? 'Creating Track...'
                          : session.queueStatus === 'error'
                          ? 'Creation Error'
                          : 'Writing in Progress'}
                      </span>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {isWaitingUnlock && (
                          <button
                            type="button"
                            disabled={!hasValidClaimToken || isUnlockingThis || unlockingAll}
                            onClick={() =>
                              void handleUnlockSingleSession(session, requestedStep as WizardStep)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold shadow-xs"
                          >
                            <Unlock className="w-3 h-3" />
                            {isUnlockingThis
                              ? 'Unlocking...'
                              : `Unlock ${formatUnlockStepLabel(requestedStep)}`}
                          </button>
                        )}
                        {nextPreUnlockStep !== null && (
                          <button
                            type="button"
                            disabled={!hasValidClaimToken || isUnlockingThis || unlockingAll}
                            onClick={() =>
                              void handleUnlockSingleSession(session, nextPreUnlockStep)
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-900 font-semibold"
                          >
                            <Unlock className="w-3 h-3" />
                            {isUnlockingThis
                              ? 'Unlocking...'
                              : `Pre-Unlock ${formatUnlockStepLabel(nextPreUnlockStep)}`}
                          </button>
                        )}
                        {(session.queueStatus === 'submitted' || session.queueStatus === 'error') && (
                          <button
                            type="button"
                            disabled={creatingQueueId === session.sessionId || batchCreating}
                            onClick={() => void createSingleSongFromSession(session)}
                            className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                          >
                            Create
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInspectedSession(session)}
                          className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-medium"
                        >
                          Inspect Screen
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Inspect Full Live Screen Modal */}
      {activeInspectedSession && (() => {
        const inspectedCeiling = Math.max(
          1,
          activeInspectedSession.teacherUnlockedStep ?? 1,
          activeInspectedSession.unlockedStep ?? 1
        );
        const inspectedRequested = activeInspectedSession.pendingUnlockStep ?? 0;
        const inspectedWaiting = inspectedRequested > inspectedCeiling;
        const inspectedHasToken = Boolean(
          activeInspectedSession.claimToken &&
            /^[a-zA-Z0-9_-]{20,128}$/.test(activeInspectedSession.claimToken)
        );
        const inspectedTouched = new Set(activeInspectedSession.touchedFields || []);
        return (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200">
              <div>
                <div className="text-xs text-slate-500">
                  {activeInspectedSession.studentClass || 'Class?'} · {activeInspectedSession.groupName || 'Unnamed Group'} · {activeInspectedSession.groupMembers || 'No students entered'}
                  {activeInspectedSession.resumeCode ? ` · Resume Code: ${activeInspectedSession.resumeCode}` : ''}
                </div>
                <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                  {activeInspectedSession.songTitle || 'Untitled Song (In Progress)'}
                </h2>
                <div className="text-xs text-slate-600 mt-1">
                  {STEP_LABELS[activeInspectedSession.currentStep]}
                  {activeInspectedSession.activeTurn ? ` · Baton: ${activeInspectedSession.activeTurn}` : ''}
                  {activeInspectedSession.padletConfirmed ? ' · Padlet Confirmed' : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedSession(null)}
                aria-label="Close screen preview"
                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Complete 14-Question Table */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div><strong>1. Class / Group:</strong> {activeInspectedSession.studentClass || '—'} · {activeInspectedSession.groupName || '—'}</div>
              <div><strong>2. Students:</strong> {activeInspectedSession.groupMembers || '—'}</div>
              <div><strong>3. Character:</strong> {inspectedTouched.has('character') ? activeInspectedSession.character || '—' : '—'}</div>
              <div><strong>4. Place:</strong> {inspectedTouched.has('setting') ? formatSettingLabel(activeInspectedSession.setting) || '—' : '—'}</div>
              <div><strong>5. Mood:</strong> {inspectedTouched.has('feeling') ? activeInspectedSession.feeling || '—' : '—'}</div>
              <div><strong>6. Instruments:</strong> {activeInspectedSession.instruments?.length ? formatList(activeInspectedSession.instruments) : 'None yet'}</div>
              <div><strong>7. Genre:</strong> {inspectedTouched.has('genre') ? activeInspectedSession.genre || '—' : '—'}</div>
              <div><strong>8. Speed:</strong> {inspectedTouched.has('tempo') ? activeInspectedSession.tempo || '—' : '—'}</div>
              <div><strong>9. Action Verb:</strong> {inspectedTouched.has('action') ? activeInspectedSession.action || '—' : '—'}</div>
              <div><strong>10. Adjective:</strong> {inspectedTouched.has('adjective') ? activeInspectedSession.adjective || '—' : '—'}</div>
              <div><strong>11. Singing Voice:</strong> {inspectedTouched.has('vocalStyle') ? activeInspectedSession.vocalStyle || '—' : '—'}</div>
              <div><strong>12. Favourite Thing:</strong> {activeInspectedSession.detail || '—'}</div>
              <div className="sm:col-span-2"><strong>13. Chorus Message:</strong> {activeInspectedSession.storyHook || '—'}</div>
              <div className="sm:col-span-2"><strong>14. Song Title:</strong> {activeInspectedSession.songTitle || '—'}</div>
            </div>

            <div className="space-y-3">
              <div>
                <h3 className="text-xs font-semibold text-emerald-800 mb-1">Live Lyrics on Student Screen</h3>
                <pre className="rounded-lg border border-slate-200 bg-slate-50 p-4 whitespace-pre-wrap font-sans text-sm text-slate-900 leading-relaxed">
                  {activeInspectedSession.lyricsPreview || 'No lyrics drafted yet.'}
                </pre>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-sky-800 mb-1">Live Music Style &amp; Instrument Prompt</h3>
                <pre className="rounded-lg border border-sky-200 bg-sky-50/50 p-4 whitespace-pre-wrap font-sans text-sm text-slate-900 leading-relaxed">
                  {activeInspectedSession.promptPreview || 'Prompt will build when student reaches Part 6.'}
                </pre>
              </div>
            </div>

            {(inspectedWaiting ||
              activeInspectedSession.queueStatus === 'submitted' ||
              activeInspectedSession.queueStatus === 'error') && (
              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2">
                {inspectedWaiting && (
                  <button
                    type="button"
                    disabled={
                      !inspectedHasToken ||
                      unlockingSessionId === activeInspectedSession.sessionId ||
                      unlockingAll
                    }
                    onClick={() =>
                      void handleUnlockSingleSession(
                        activeInspectedSession,
                        inspectedRequested as WizardStep
                      )
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white text-sm font-bold"
                  >
                    <Unlock className="w-4 h-4" />
                    {unlockingSessionId === activeInspectedSession.sessionId
                      ? 'Unlocking...'
                      : `Unlock ${formatUnlockStepLabel(inspectedRequested)}`}
                  </button>
                )}
                {(activeInspectedSession.queueStatus === 'submitted' ||
                  activeInspectedSession.queueStatus === 'error') && (
                  <button
                    type="button"
                    disabled={creatingQueueId === activeInspectedSession.sessionId || batchCreating}
                    onClick={() => {
                      const target = activeInspectedSession;
                      setInspectedSession(null);
                      void createSingleSongFromSession(target);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
                  >
                    <Music className="w-4 h-4" />
                    Create Song Now
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* TAB 2: SAVED SONG VAULT + MUSIC LOUNGE PUBLISHER */}
      {activeTab === 'vault' && (
        <div className="space-y-4">
          {/* Vault Filter, Group, Sort & Radio Lounge Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter by group"
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm text-slate-800"
              >
                <option value="ALL">All Groups</option>
                {availableVaultGroups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>

              <select
                aria-label="Sort songs"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'newest' | 'class_group_title' | 'title_az')
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm text-slate-800"
              >
                <option value="newest">Sort: Newest First</option>
                <option value="class_group_title">Sort: Class · Group · Title</option>
                <option value="title_az">Sort: Title A–Z</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!showLoungeBuilder && !editingLoungeId) {
                  setLoungeTargetClass(classFilter);
                }
                setShowLoungeBuilder((prev) => !prev);
                if (!showLoungeBuilder && selectedLoungeSongOrder.length === 0 && filteredSubmissions.length > 0) {
                  setSelectedLoungeSongOrder(filteredSubmissions.map((s) => s.id));
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
            >
              <Radio className="w-4 h-4" />
              {showLoungeBuilder ? 'Hide Music Lounge Builder' : 'Class Music Lounge / Radio Links'}
            </button>
          </div>

          {/* Class Music Lounge / Radio Builder & Published Links */}
          {showLoungeBuilder && (
            <section className="bg-white border border-emerald-300 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    {editingLoungeId
                      ? 'Edit Classroom Music Lounge Playlist'
                      : 'Publish a Classroom Music Lounge / Radio Link'}
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Tick songs below, arrange track order, choose privacy &amp; lyrics visibility, and publish one listen-only station link.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {editingLoungeId && (
                    <button
                      type="button"
                      onClick={handleCancelEditLounge}
                      className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-900"
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSelectAllFilteredForLounge}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                  >
                    Select Visible ({filteredSubmissions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedLoungeSongOrder([])}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600"
                  >
                    Clear ({selectedLoungeSongOrder.length})
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label htmlFor="lounge-title-input" className="block text-xs font-semibold text-slate-700 mb-1">
                      Radio Lounge Title
                    </label>
                    <input
                      id="lounge-title-input"
                      type="text"
                      value={loungeTitleInput}
                      onChange={(e) => setLoungeTitleInput(e.target.value)}
                      placeholder="e.g. 3A Bremen Town Radio Lounge"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="lounge-class-select" className="block text-xs font-semibold text-slate-700 mb-1">
                      Audience Class
                    </label>
                    <select
                      id="lounge-class-select"
                      value={loungeTargetClass}
                      onChange={(e) => setLoungeTargetClass(e.target.value as 'ALL' | StudentClass)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                    >
                      <option value="ALL">All Classes</option>
                      {CLASS_OPTIONS.map((cls) => (
                        <option key={cls} value={cls}>
                          Class {cls}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={loungeHideNames}
                        onChange={(e) => setLoungeHideNames(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600"
                      />
                      <span>Hide student first names (Privacy)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={loungeShowLyrics}
                        onChange={(e) => setLoungeShowLyrics(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600"
                      />
                      <span>Show song lyrics to Radio Lounge listeners</span>
                    </label>
                  </div>
                  <button
                    type="button"
                    disabled={creatingLounge || selectedOrderedSubmissions.length === 0}
                    onClick={() => void handlePublishOrUpdateMusicLounge()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold whitespace-nowrap"
                  >
                    <Radio className="w-4 h-4" />
                    {creatingLounge
                      ? editingLoungeId
                        ? 'Saving Changes...'
                        : 'Publishing Radio...'
                      : editingLoungeId
                      ? `Save Lounge Changes (${selectedOrderedSubmissions.length} ${selectedOrderedSubmissions.length === 1 ? 'song' : 'songs'})`
                      : `Create Radio Link (${selectedOrderedSubmissions.length} ${selectedOrderedSubmissions.length === 1 ? 'song' : 'songs'})`}
                  </button>
                </div>
              </div>

              {/* Ordered Playlist Arrangement Queue */}
              {selectedOrderedSubmissions.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-600">
                    <span>Playlist Order ({selectedOrderedSubmissions.length} tracks)</span>
                    <span className="font-normal normal-case text-slate-500">Use ↑ / ↓ to arrange playback order</span>
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {selectedOrderedSubmissions.map((sub, idx) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold text-emerald-700 w-5 shrink-0">
                            {idx + 1}.
                          </span>
                          <span className="font-semibold text-slate-900 truncate">
                            {formatSongDisplayName(sub.studentClass, sub.groupName, sub.songTitle)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveLoungeSong(idx, -1)}
                            aria-label={`Move ${sub.songTitle} up`}
                            className="p-1 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-slate-700"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === selectedOrderedSubmissions.length - 1}
                            onClick={() => handleMoveLoungeSong(idx, 1)}
                            aria-label={`Move ${sub.songTitle} down`}
                            className="p-1 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-slate-700"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleLoungeSong(sub.id)}
                            aria-label={`Remove ${sub.songTitle} from lounge`}
                            className="p-1 rounded border border-slate-200 hover:bg-rose-50 hover:text-rose-700 text-slate-500"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {loungeError && (
                <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
                  {loungeError}
                </div>
              )}

              {musicLounges.length > 0 && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Published Radio Lounges ({musicLounges.length})
                  </h3>
                  <div className="space-y-2">
                    {musicLounges.map((lounge) => {
                      const loungeUrl = `${window.location.origin}/?lounge=${lounge.loungeId}`;
                      const isEditingThis = editingLoungeId === lounge.loungeId;
                      return (
                        <div
                          key={lounge.loungeId}
                          className={`rounded-lg border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 ${
                            isEditingThis
                              ? 'border-amber-400 bg-amber-50/70'
                              : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 truncate">
                              {lounge.title}
                            </div>
                            <div className="text-xs text-slate-600 font-mono tabular-nums">
                              {lounge.targetClass === 'ALL' ? 'All Classes' : lounge.targetClass} · {lounge.trackCount} {lounge.trackCount === 1 ? 'song' : 'songs'} · {lounge.hideStudentNames ? 'Names Hidden' : 'Names Visible'} · {lounge.showLyrics === false ? 'Lyrics Hidden' : 'Lyrics Shown'} · {lounge.isActive ? 'Live' : 'Paused'}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={loadingEditLoungeId === lounge.loungeId}
                              onClick={() => void handleStartEditLounge(lounge)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800"
                            >
                              <Pencil className="w-3 h-3" />
                              {loadingEditLoungeId === lounge.loungeId ? 'Loading...' : 'Edit'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void copyToClipboardWithFallback(loungeUrl);
                                setCopiedLoungeId(lounge.loungeId);
                                setTimeout(() => setCopiedLoungeId((prev) => (prev === lounge.loungeId ? null : prev)), 2500);
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white ${
                                copiedLoungeId === lounge.loungeId ? 'bg-emerald-600' : 'bg-sky-600 hover:bg-sky-700'
                              }`}
                            >
                              {copiedLoungeId === lounge.loungeId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              {copiedLoungeId === lounge.loungeId ? 'Link Copied!' : 'Copy Radio Link'}
                            </button>
                            <a
                              href={`/?lounge=${lounge.loungeId}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                            >
                              Open
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <button
                              type="button"
                              onClick={() => void toggleMusicLoungeActive(lounge.loungeId, !lounge.isActive)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700"
                            >
                              {lounge.isActive ? 'Pause' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteMusicLoungeFromCloud(lounge.loungeId)}
                              aria-label={`Delete ${lounge.title}`}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {listError && (
            <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800">
              {listError}
            </div>
          )}

          {loadingList ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
              Loading saved classroom songs...
            </div>
          ) : filteredSubmissions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
              No saved songs match this filter yet. Songs appear here as soon as you create submitted songs from the queue.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredSubmissions.map((sub) => {
                const isExpanded = expandedId === sub.id;
                const createdLabel = sub.createdAt?.toDate
                  ? sub.createdAt.toDate().toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'Just now';
                const displayName = formatSongDisplayName(
                  sub.studentClass,
                  sub.groupName,
                  sub.songTitle
                );
                const downloadBaseName = sanitizeDownloadFilename(
                  sub.studentClass,
                  sub.groupName,
                  sub.songTitle
                );

                return (
                  <article
                    key={sub.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {showLoungeBuilder && (
                          <input
                            type="checkbox"
                            aria-label={`Include ${displayName} in Music Lounge`}
                            checked={selectedLoungeSongIdSet.has(sub.id)}
                            onChange={() => handleToggleLoungeSong(sub.id)}
                            className="w-4 h-4 mt-1.5 accent-emerald-600 cursor-pointer shrink-0"
                          />
                        )}
                        <div className="space-y-1 min-w-0">
                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-emerald-700">{sub.studentClass}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-800">{sub.groupName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{sub.groupMembers}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{createdLabel}</span>
                          </div>
                          <h2 className="text-lg font-bold text-slate-900 break-words">
                            {displayName}
                          </h2>
                          <div className="text-xs text-slate-600">
                            {sub.character}
                            {sub.setting ? ` · ${formatSettingLabel(sub.setting)}` : ''}
                            {' · '}
                            {sub.feeling} · {sub.genre}
                            {sub.tempo ? ` (${sub.tempo})` : ''}
                            {sub.vocalStyle ? ` · ${sub.vocalStyle}` : ''}
                            {sub.instruments?.length ? ` · ${formatList(sub.instruments)}` : ''}
                            {' · '}
                            {sub.audioSource === 'lyria-ai' ? 'Lyria AI MP3' : 'Browser Synth MP3'}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopySubmission(sub)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap text-white ${
                            copiedId === sub.id ? 'bg-emerald-600' : 'bg-sky-600 hover:bg-sky-700'
                          }`}
                        >
                          {copiedId === sub.id ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copy Text
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : sub.id)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs sm:text-sm font-medium whitespace-nowrap"
                        >
                          {isExpanded ? (
                            <>
                              Hide Lyrics
                              <ChevronUp className="w-3.5 h-3.5" />
                            </>
                          ) : (
                            <>
                              View Lyrics
                              <ChevronDown className="w-3.5 h-3.5" />
                            </>
                          )}
                        </button>

                        {confirmDeleteId === sub.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === sub.id}
                              onClick={() => void handleDelete(sub)}
                              className="px-2.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                            >
                              {deletingId === sub.id ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-medium"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(sub.id)}
                            aria-label={`Delete ${sub.songTitle}`}
                            className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-700 hover:border-rose-300"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {(sub.chunkCount || sub.audioUrl) && (
                      <SubmissionAudioPlayer submission={sub} downloadBaseName={downloadBaseName} />
                    )}

                    {isExpanded && (
                      <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <h3 className="text-xs font-semibold text-emerald-800 mb-1">Lyrics</h3>
                          <pre className="rounded-lg border border-slate-200 bg-slate-50 p-3 whitespace-pre-wrap font-sans text-sm text-slate-900">
                            {sub.lyrics}
                          </pre>
                        </div>
                        <div>
                          <h3 className="text-xs font-semibold text-sky-800 mb-1">AI Prompt</h3>
                          <pre className="rounded-lg border border-sky-200 bg-sky-50/50 p-3 whitespace-pre-wrap font-sans text-sm text-slate-900">
                            {sub.aiPrompt}
                          </pre>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: TEACHER SETTINGS */}
      {activeTab === 'settings' && (
        <div className="space-y-4">
          <section className="bg-white border-2 border-amber-300 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Classroom Version, Engagement &amp; Student Resume Controls
                </h2>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  Switch live between Version 1 and Version 2 across all student tablets and Music Lounges without losing any group progress, sounds, or songs.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                Active on this tablet: {isV2 ? 'Version 2' : 'Version 1'}
              </span>
            </div>

            {globalConfigError && (
              <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                {globalConfigError}
              </div>
            )}

            {/* Global V1 vs V2 Switch */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    Classroom-Wide App Version (All Student Tablets &amp; Radio Lounge)
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Version 1 stays default until you activate Version 2. Same 14 questions, teacher unlock gates, queue, and vault!
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={savingGlobalConfig}
                  onClick={() => void handleUpdateGlobalCloudSetting({ uiVersion: 'v1' })}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    cloudConfig.uiVersion === 'v1'
                      ? 'bg-white border-emerald-600 ring-2 ring-emerald-500/20 shadow-xs'
                      : 'bg-white/70 border-slate-300 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">Version 1 · Classic Studio</span>
                    {cloudConfig.uiVersion === 'v1' && (
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    Clean, calm, classic studio look (default classroom layout).
                  </p>
                </button>

                <button
                  type="button"
                  disabled={savingGlobalConfig}
                  onClick={() => void handleUpdateGlobalCloudSetting({ uiVersion: 'v2' })}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    cloudConfig.uiVersion === 'v2'
                      ? 'bg-gradient-to-br from-amber-50 to-white border-amber-500 ring-2 ring-amber-400/30 shadow-xs'
                      : 'bg-white/70 border-slate-300 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">Version 2 · Interactive Bremen Edition</span>
                    {cloudConfig.uiVersion === 'v2' && (
                      <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-950 text-[11px] font-bold">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    Visual Song Journey bar, storybook artwork, themed per-part confetti, sound fanfares, and Bremen concert Radio Lounge.
                  </p>
                </button>
              </div>

              {/* Device-Only Preview */}
              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Preview Privately on This Tablet Only:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'follow_class', label: 'Follow Class' },
                      { id: 'v2', label: 'Preview V2 Here' },
                      { id: 'v1', label: 'Preview V1 Here' },
                    ] as Array<{ id: LocalUiPreviewMode; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...classroomSettings,
                          previewV2Override: opt.id,
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                        classroomSettings.previewV2Override === opt.id
                          ? 'bg-indigo-600 border-indigo-700 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Classroom Colour Theme Picker (Applies to Both V1 & V2) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div>
                <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Palette className="w-4 h-4 text-slate-700" />
                  Classroom Colour Theme (Applies to Both Version 1 &amp; Version 2)
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Pick one unified colour palette across every student tablet and Music Lounge. Warm Storybook is the default.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {UI_THEME_ORDER.map((themeId) => {
                  const theme = UI_THEMES[themeId];
                  const activeThemeId = cloudConfig.uiTheme || 'storybook';
                  const isSelected = activeThemeId === themeId;
                  return (
                    <button
                      key={themeId}
                      type="button"
                      disabled={savingGlobalConfig}
                      onClick={() => void handleUpdateGlobalCloudSetting({ uiTheme: themeId })}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        isSelected
                          ? 'bg-white border-emerald-600 ring-2 ring-emerald-500/20 shadow-xs'
                          : 'bg-white/80 border-slate-300 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5">
                          {theme.swatchClasses.map((swatchCls, idx) => (
                            <span
                              key={idx}
                              aria-hidden="true"
                              className={`w-4 h-4 rounded-full border border-black/15 ${swatchCls}`}
                            />
                          ))}
                        </div>
                        <div className="flex items-center gap-1">
                          {themeId === 'storybook' && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                              DEFAULT
                            </span>
                          )}
                          {isSelected && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              ACTIVE
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-slate-900">{theme.name}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                        {theme.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* V2 Sound Effects Switch */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  {cloudConfig.v2SoundEffects ? (
                    <Volume2 className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-slate-500" />
                  )}
                  Version 2 Classroom Sound Effects (Starts ON)
                </div>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Plays milestone fanfares when groups submit or unlock their finished song, plus gentle baton-pass cues on V2 devices.
                </p>
              </div>
              <button
                type="button"
                disabled={savingGlobalConfig}
                onClick={() =>
                  void handleUpdateGlobalCloudSetting({
                    v2SoundEffects: !cloudConfig.v2SoundEffects,
                  })
                }
                className={`px-4 py-2 rounded-lg border text-xs sm:text-sm font-bold whitespace-nowrap ${
                  cloudConfig.v2SoundEffects
                    ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cloudConfig.v2SoundEffects ? 'V2 Sounds: ON' : 'V2 Sounds: MUTED'}
              </button>
            </div>

            {/* Student Continue Saved Song Gate */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Allow Student &quot;Continue Saved Song&quot; (Multi-Day Resume)
                </div>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  OFF by default so single-session lessons stay clean and focused. Turn ON on Day 2 whenever a class returns to resume saved drafts with their 4-digit code. Tablets still back up Resume Codes silently to Teacher View either way.
                </p>
              </div>
              <button
                type="button"
                disabled={savingGlobalConfig}
                onClick={() =>
                  void handleUpdateGlobalCloudSetting({
                    allowContinueSavedSong: !cloudConfig.allowContinueSavedSong,
                  })
                }
                className={`px-4 py-2 rounded-lg border text-xs sm:text-sm font-bold whitespace-nowrap ${
                  cloudConfig.allowContinueSavedSong
                    ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cloudConfig.allowContinueSavedSong ? 'Continue Button: SHOWN' : 'Continue Button: HIDDEN'}
              </button>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Student Read-Aloud Voice Options</h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Students can tap Listen buttons across the entire website so every prompt, question, and card can be read aloud. Read-Aloud defaults to a natural human-sounding AI voice (with instant device Web Speech fallback if offline).
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="tts-voice-select" className="block text-sm font-semibold text-slate-800 mb-1.5">
                  English Voice Option
                </label>
                <select
                  id="tts-voice-select"
                  value={classroomSettings.ttsVoiceURI}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...classroomSettings,
                      ttsVoiceURI: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                >
                  <option value="">
                    Auto (Best Natural AI Voice: Kore — Recommended)
                  </option>
                  <optgroup label="Natural AI Voices (Human-Sounding)">
                    {GEMINI_TTS_VOICES.map((voice) => (
                      <option key={voice.id} value={voice.id}>
                        {voice.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Device Browser Voices (Offline Web Speech)">
                    <option value="browser:auto">
                      Auto Best Browser Voice{activeAutoVoice ? `: ${activeAutoVoice.name}` : ''}
                    </option>
                    {availableVoices.map((voice) => (
                      <option key={voice.voiceURI} value={voice.voiceURI}>
                        {voice.name} ({voice.lang})
                      </option>
                    ))}
                  </optgroup>
                </select>
                <p className="text-xs text-slate-500 mt-1.5">
                  {availableVoices.length > 0
                    ? `5 Natural AI voices ready + ${availableVoices.length} device fallback English voices detected.`
                    : '5 Natural AI voices ready for student tablets and laptops.'}
                </p>
              </div>

              <div>
                <span className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Reading Speed for P3 Students
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { rate: 0.8, label: '0.80x Slow' },
                    { rate: 0.92, label: '0.92x Clear' },
                    { rate: 1.05, label: '1.05x Natural' },
                  ].map((opt) => {
                    const selected = Math.abs(classroomSettings.ttsRate - opt.rate) < 0.03;
                    return (
                      <button
                        key={opt.rate}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            ...classroomSettings,
                            ttsRate: opt.rate,
                          })
                        }
                        className={`px-3 py-2.5 rounded-lg border text-xs sm:text-sm font-semibold transition-colors ${
                          selected
                            ? 'bg-emerald-600 border-emerald-700 text-white'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  speakText(
                    'teacher-voice-test',
                    'Hello Primary 3! Tap any speaker button to hear the question read aloud clearly.',
                    classroomSettings
                  )
                }
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors ${
                  activeSpeechKey === 'teacher-voice-test'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-sky-600 hover:bg-sky-700'
                }`}
              >
                <Volume2 className="w-4 h-4" />
                {activeSpeechKey === 'teacher-voice-test' ? 'Stop Voice Test' : 'Test Selected Voice'}
              </button>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Lyric Studio &amp; Queue Features</h2>
              <p className="text-sm text-slate-600 mt-1">
                Control optional drafting tools and queue audio synthesis mode.
              </p>
            </div>

            <label className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 cursor-pointer">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Show &quot;New Story Draft&quot; button in Student Lyric Studio
                </div>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Off by default so students focus on editing their generated lyrics cleanly without accidentally replacing their draft.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0 pt-0.5">
                <input
                  type="checkbox"
                  checked={classroomSettings.allowNewStoryDraft}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...classroomSettings,
                      allowNewStoryDraft: e.target.checked,
                    })
                  }
                  className="w-5 h-5 accent-emerald-600 cursor-pointer"
                />
                <span className="text-xs font-bold uppercase tracking-wide text-slate-700 w-8">
                  {classroomSettings.allowNewStoryDraft ? 'ON' : 'OFF'}
                </span>
              </div>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Queue Song Creation Engine (Teacher Dashboard)
                </div>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Defaults to Live AI Mode (Lyria 3). Switch to Test Mode to generate instant free browser test audio when rehearsing without API credits.
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleTestMode}
                className={`px-3.5 py-2 rounded-lg border text-xs sm:text-sm font-semibold whitespace-nowrap ${
                  testMode
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-sky-600 border-sky-700 text-white hover:bg-sky-700'
                }`}
              >
                {testMode ? 'Test Mode: Free Audio ON' : 'Live AI Mode (Lyria + Gemini)'}
              </button>
            </div>
          </section>

          <section className="bg-white border border-amber-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Switch Classes · Reset All Shared Tablets</h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Press this between classes (for example before 3B arrives after 3A). All connected student tablets will immediately clear their textboxes, selections, and saved local drafts, revert settings to default, and return to the Group Size screen. Saved songs already in the Teacher Vault and multi-day Resume Codes are never deleted.
              </p>
            </div>

            {resetSuccessBanner && (
              <div
                role="status"
                className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
              >
                {resetSuccessBanner}
              </div>
            )}

            {monitorError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800"
              >
                {monitorError}
              </div>
            )}

            {confirmResetDevices ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={resettingDevices}
                  onClick={() => void handleResetAllDevices()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-sm font-semibold"
                >
                  <RotateCcw className="w-4 h-4" />
                  {resettingDevices
                    ? 'Resetting All Tablets...'
                    : 'Yes — Reset All Devices & Default Settings'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetDevices(false)}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmResetDevices(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-50 border border-amber-300 hover:bg-amber-100 text-amber-950 text-sm font-semibold"
              >
                <RotateCcw className="w-4 h-4" />
                Reset All Tablets &amp; Default Settings
              </button>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

interface SubmissionAudioPlayerProps {
  submission: SavedSubmission;
  downloadBaseName: string;
}

const SubmissionAudioPlayer: React.FC<SubmissionAudioPlayerProps> = ({
  submission,
  downloadBaseName,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const mountedRef = useRef<boolean>(true);
  const loadedKeyRef = useRef<string>('');

  const legacyHttpsUrl =
    submission.audioUrl && submission.audioUrl.startsWith('https://') ? submission.audioUrl : '';

  const [resolvedUrl, setResolvedUrl] = useState<string>(legacyHttpsUrl);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [shouldLoad, setShouldLoad] = useState<boolean>(Boolean(legacyHttpsUrl));

  const fileExt = submission.audioMimeType?.includes('wav') ? 'wav' : 'mp3';
  const audioKey = `${submission.id}::${submission.chunkCount ?? 0}::${legacyHttpsUrl}`;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (objectUrlRef.current && objectUrlRef.current.startsWith('blob:') && !submission.releaseToken) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [submission.releaseToken]);

  useEffect(() => {
    if (shouldLoad || resolvedUrl) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldLoad, resolvedUrl]);

  const loadAudio = useCallback(
    async (isCancelled?: () => boolean) => {
      if (legacyHttpsUrl) {
        loadedKeyRef.current = audioKey;
        setResolvedUrl(legacyHttpsUrl);
        return;
      }
      setLoading(true);
      setError('');
      try {
        const url = await fetchSubmissionAudioUrl(submission);
        if (!mountedRef.current || isCancelled?.()) {
          return;
        }
        if (url.startsWith('blob:')) {
          objectUrlRef.current = url;
        }
        loadedKeyRef.current = audioKey;
        setResolvedUrl(url);
      } catch (err) {
        if (!mountedRef.current || isCancelled?.()) return;
        setError(err instanceof Error ? err.message : 'Could not load audio track.');
      } finally {
        if (mountedRef.current && !isCancelled?.()) {
          setLoading(false);
        }
      }
    },
    [audioKey, legacyHttpsUrl, submission]
  );

  useEffect(() => {
    if (!shouldLoad) return;
    if (loadedKeyRef.current === audioKey) return;
    let cancelled = false;
    void loadAudio(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [shouldLoad, audioKey, loadAudio]);

  const isRemoteUrl = resolvedUrl.startsWith('https://');

  return (
    <div ref={containerRef} className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-3">
      {resolvedUrl ? (
        <>
          <audio controls src={resolvedUrl} className="flex-1 min-w-[240px]" />
          <a
            href={resolvedUrl}
            download={`${downloadBaseName}.${fileExt}`}
            {...(isRemoteUrl ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download .{fileExt}
          </a>
        </>
      ) : loading ? (
        <span className="text-xs text-slate-500 py-1.5">Loading 30s audio...</span>
      ) : error ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-rose-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadAudio()}
            className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold hover:bg-rose-700"
          >
            Retry Audio
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setShouldLoad(true)}
          className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Load Audio
        </button>
      )}
    </div>
  );
};
