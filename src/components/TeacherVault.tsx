import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderArchive,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Monitor,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  broadcastResetAllDevicesToCloud,
  clearLiveSessionsFromCloud,
  deleteSubmissionFromCloud,
  fetchSubmissionAudioUrl,
  subscribeToLiveSessions,
  subscribeToSubmissions,
  type LiveSessionRecord,
  type SavedSubmission,
} from '../services/submissionsService';
import { CLASS_OPTIONS, PADLET_URL, type StudentClass, type WizardStep } from '../types/song';
import { DEFAULT_CLASSROOM_SETTINGS, type ClassroomSettings } from '../utils/classroomSettings';
import { copyToClipboardWithFallback, formatList } from '../utils/lyricsBuilder';
import {
  GEMINI_TTS_VOICES,
  getEnglishVoices,
  isSpeechSynthesisSupported,
  pickPreferredVoice,
  speakText,
  stopSpeaking,
  subscribeSpeechState,
} from '../utils/speechReader';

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
  7: 'Part 7: Final Song',
};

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

interface TeacherVaultProps {
  classroomSettings: ClassroomSettings;
  testMode: boolean;
  onUpdateSettings: (next: ClassroomSettings) => void;
  onToggleTestMode: () => void;
  onResetAllLocalData: () => void;
  onResetThisTabletOnly: () => void;
  onExitToStudentView: () => void;
}

export const TeacherVault: React.FC<TeacherVaultProps> = ({
  classroomSettings,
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
  const [showPasswords, setShowPasswords] = useState(false);
  const [inspectedSession, setInspectedSession] = useState<LiveSessionRecord | null>(null);
  const [confirmClearScreens, setConfirmClearScreens] = useState(false);
  const [clearingScreens, setClearingScreens] = useState(false);
  const [confirmResetDevices, setConfirmResetDevices] = useState(false);
  const [resettingDevices, setResettingDevices] = useState(false);
  const [resetSuccessBanner, setResetSuccessBanner] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [submissions, setSubmissions] = useState<SavedSubmission[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState('');

  const [classFilter, setClassFilter] = useState<'ALL' | StudentClass>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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

    return () => {
      unsubSubmissions();
      unsubLive();
    };
  }, [authReady, isAuthorizedAdmin, user?.email]);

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
        setShowPasswords(false);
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

  const monitorStats = useMemo(() => {
    let liveNow = 0;
    let inLyricStudio = 0;
    let completed = 0;
    liveSessions.forEach((s) => {
      const updatedMs = s.updatedAt?.toMillis ? s.updatedAt.toMillis() : null;
      if (formatRelativeAge(updatedMs, nowMs).isLive) liveNow++;
      if (s.currentStep === 6) inLyricStudio++;
      if (s.audioGenerated || s.savedToVault) completed++;
    });
    return {
      total: liveSessions.length,
      liveNow,
      inLyricStudio,
      completed,
    };
  }, [liveSessions, nowMs]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((item) => {
      if (classFilter !== 'ALL' && item.studentClass !== classFilter) return false;
      if (!q) return true;
      return (
        item.songTitle.toLowerCase().includes(q) ||
        item.groupName.toLowerCase().includes(q) ||
        item.groupMembers.toLowerCase().includes(q) ||
        item.character.toLowerCase().includes(q)
      );
    });
  }, [submissions, classFilter, searchQuery]);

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
                onClick={() => setShowPasswords((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium whitespace-nowrap"
              >
                {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showPasswords ? 'Hide Passwords' : 'Step Passwords'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPinUnlocked(false);
                  setShowPasswords(false);
                  onExitToStudentView();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" />
                Lock &amp; Back to Student View
              </button>
            </div>
          </div>

          {showPasswords && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs sm:text-sm text-amber-950 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
              <span className="font-sans font-semibold">Lesson Gate Passwords:</span>
              <span>Part 1: Bremen</span>
              <span>·</span>
              <span>Part 2: P3</span>
              <span>·</span>
              <span>Part 3: YMTCPS</span>
              <span>·</span>
              <span>Part 4: MrJames</span>
              <span>·</span>
              <span>Part 5: Create</span>
            </div>
          )}

          {/* Tablet Audio Mode */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-slate-900">Song Audio Mode on This Tablet</div>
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
            Need <strong>Live Class Monitor</strong>, <strong>Saved Song Vault</strong>, or <strong>Reset All Tablets</strong>? Sign in with your verified teacher Google account.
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
            Sign in with an authorized teacher Google account (<span className="font-mono text-xs">jamesiscairns@gmail.com</span> or <span className="font-mono text-xs">james@ymtcps.edu.hk</span>) to open Live Class Monitor, Saved Song Vault, and Reset All Tablets.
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
            On a shared student tablet? Enter your teacher PIN to view step passwords, toggle Test Mode, adjust Read-Aloud voice, or reset this tablet without signing into Google.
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
      {/* Top Teacher Control Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Teacher Dashboard</h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Signed in as {user.email} · {monitorStats.liveNow} live screens · {submissions.length} saved songs
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowPasswords((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium whitespace-nowrap"
            >
              {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showPasswords ? 'Hide Passwords' : 'Step Passwords'}
            </button>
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

        {showPasswords && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs sm:text-sm text-amber-950 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
            <span className="font-sans font-semibold">Lesson Gate Passwords:</span>
            <span>Part 1: Bremen</span>
            <span>·</span>
            <span>Part 2: P3</span>
            <span>·</span>
            <span>Part 3: YMTCPS</span>
            <span>·</span>
            <span>Part 4: MrJames</span>
            <span>·</span>
            <span>Part 5: Create</span>
          </div>
        )}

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
              Live Class Monitor ({liveSessions.length})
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
                    onClick={() => setClassFilter(cls)}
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

      {/* TAB 1: LIVE CLASS MONITOR */}
      {activeTab === 'monitor' && (
        <div className="space-y-4">
          {/* Summary Strip & Monitor Controls */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-8">
              <div>
                <div className="text-xs text-slate-500">Total Screens</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900">{monitorStats.total}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Active (Last 3m)</div>
                <div className="text-lg font-bold font-mono tabular-nums text-emerald-700">{monitorStats.liveNow}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">In Lyric Studio</div>
                <div className="text-lg font-bold font-mono tabular-nums text-sky-700">{monitorStats.inLyricStudio}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Track Created</div>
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
                <span>Active last 15m only</span>
              </label>

              {confirmResetDevices ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={resettingDevices}
                    onClick={() => void handleResetAllDevices()}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 disabled:opacity-60"
                  >
                    {resettingDevices ? 'Resetting Tablets...' : 'Confirm Reset All Devices'}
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
              No active student screens match this filter yet. As soon as students open the Song Generator on their tablets, each group&apos;s live screen appears here automatically.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredSessions.map((session) => {
                const updatedMs = session.updatedAt?.toMillis ? session.updatedAt.toMillis() : null;
                const status = formatRelativeAge(updatedMs, nowMs);
                const stepTitle = STEP_LABELS[session.currentStep] ?? `Part ${session.currentStep}`;

                return (
                  <article
                    key={session.sessionId}
                    className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      {/* Header line */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs text-slate-500 flex items-center gap-1.5">
                            <span className="font-bold text-emerald-700">{session.studentClass}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-900 truncate">
                              {session.groupName || 'Unnamed Group'}
                            </span>
                            {session.groupSize ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-slate-500 shrink-0">
                                  {session.groupSize}p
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

                      {/* 7-step progress track */}
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold text-slate-800">{stepTitle}</span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {session.currentStep}/7
                          </span>
                        </div>
                        <div className="grid grid-cols-7 gap-1" aria-label={`Step ${session.currentStep} of 7`}>
                          {([1, 2, 3, 4, 5, 6, 7] as WizardStep[]).map((s) => {
                            const isCurrent = s === session.currentStep;
                            const isDone = s < session.currentStep || (s === 7 && session.savedToVault);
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

                      {/* Live Mini Screen Preview */}
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {session.songTitle || 'Title not chosen yet'}
                        </div>
                        <div className="text-xs text-slate-600 leading-relaxed">
                          {session.character} · {session.setting} · {session.feeling} · {session.genre} ({session.tempo})
                          {session.instruments?.length ? ` · ${formatList(session.instruments)}` : ''}
                        </div>
                        {session.lyricsPreview ? (
                          <pre className="mt-1.5 pt-1.5 border-t border-slate-200 text-xs font-sans text-slate-700 whitespace-pre-wrap line-clamp-4 leading-relaxed">
                            {session.lyricsPreview}
                          </pre>
                        ) : (
                          <div className="mt-1.5 pt-1.5 border-t border-slate-200 text-xs text-slate-400">
                            Still answering Parts 1–5 before Lyric Studio...
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-medium ${
                          session.savedToVault
                            ? 'text-emerald-700'
                            : session.audioGenerated
                            ? 'text-sky-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {session.savedToVault
                          ? 'Saved to Vault'
                          : session.audioGenerated
                          ? 'Audio Created'
                          : 'In Progress'}
                      </span>

                      <button
                        type="button"
                        onClick={() => setInspectedSession(session)}
                        className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-medium"
                      >
                        Inspect Screen
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Inspect Full Live Screen Modal */}
      {inspectedSession && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200">
              <div>
                <div className="text-xs text-slate-500">
                  {inspectedSession.studentClass} · {inspectedSession.groupName || 'Unnamed Group'} · {inspectedSession.groupMembers || 'No members entered'}
                </div>
                <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                  {inspectedSession.songTitle || 'Untitled Song (In Progress)'}
                </h2>
                <div className="text-xs text-slate-600 mt-1">
                  {STEP_LABELS[inspectedSession.currentStep]}
                  {inspectedSession.activeTurn ? ` · Baton: ${inspectedSession.activeTurn}` : ''}
                  {` · ${inspectedSession.character} · ${inspectedSession.setting} · ${inspectedSession.feeling} · ${inspectedSession.genre}`}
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

            <div className="space-y-3">
              <div>
                <h3 className="text-xs font-semibold text-emerald-800 mb-1">Live Lyrics on Student Screen</h3>
                <pre className="rounded-lg border border-slate-200 bg-slate-50 p-4 whitespace-pre-wrap font-sans text-sm text-slate-900 leading-relaxed">
                  {inspectedSession.lyricsPreview || 'No lyrics drafted yet.'}
                </pre>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-sky-800 mb-1">Live AI Music Prompt</h3>
                <pre className="rounded-lg border border-sky-200 bg-sky-50/50 p-4 whitespace-pre-wrap font-sans text-sm text-slate-900 leading-relaxed">
                  {inspectedSession.promptPreview || 'Prompt will build when student reaches Part 6.'}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SAVED SONG VAULT */}
      {activeTab === 'vault' && (
        <div className="space-y-4">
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
              No saved songs match this filter yet. Songs appear here as soon as students save their final song.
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
                const cleanName = (sub.songTitle || 'student-song')
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')
                  .replace(/^-|-$/g, '');

                return (
                  <article
                    key={sub.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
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
                          {sub.songTitle}
                        </h2>
                        <div className="text-xs text-slate-600">
                          {sub.character}
                          {sub.setting ? ` · ${sub.setting}` : ''}
                          {' · '}
                          {sub.feeling} · {sub.genre}
                          {sub.tempo ? ` (${sub.tempo})` : ''}
                          {sub.instruments?.length ? ` · ${formatList(sub.instruments)}` : ''}
                          {' · '}
                          {sub.audioSource === 'lyria-ai' ? 'Lyria AI MP3' : 'Browser Synth MP3'}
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
                      <SubmissionAudioPlayer submission={sub} cleanName={cleanName} />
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
              <h2 className="text-lg font-bold text-slate-900">Lyric Studio Features</h2>
              <p className="text-sm text-slate-600 mt-1">
                Control optional drafting tools visible on student screens.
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
                  Song Audio Mode on This Tablet
                </div>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Defaults to Live AI Mode (Lyria + Gemini) for launch. Teachers can switch this tablet to free browser test audio here if needed.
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
                Press this between classes (for example before 3B arrives after 3A). All connected student tablets will immediately clear their textboxes, selections, and saved local drafts, revert settings to default, and return to the Group Size screen. Saved songs already in the Teacher Vault are never deleted.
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
  cleanName: string;
}

const SubmissionAudioPlayer: React.FC<SubmissionAudioPlayerProps> = ({ submission, cleanName }) => {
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
      if (objectUrlRef.current && objectUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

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
          if (url.startsWith('blob:')) {
            URL.revokeObjectURL(url);
          }
          return;
        }
        if (objectUrlRef.current && objectUrlRef.current.startsWith('blob:')) {
          URL.revokeObjectURL(objectUrlRef.current);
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
            download={`${submission.studentClass}-${cleanName}.${fileExt}`}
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
