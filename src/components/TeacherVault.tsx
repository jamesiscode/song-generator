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
  LogIn,
  LogOut,
  Monitor,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  clearLiveSessionsFromCloud,
  deleteSubmissionFromCloud,
  fetchSubmissionAudioUrl,
  subscribeToLiveSessions,
  subscribeToSubmissions,
  type LiveSessionRecord,
  type SavedSubmission,
} from '../services/submissionsService';
import { CLASS_OPTIONS, PADLET_URL, type StudentClass, type WizardStep } from '../types/song';
import { copyToClipboardWithFallback, formatList } from '../utils/lyricsBuilder';

const AUTHORIZED_ADMIN_EMAILS = new Set([
  'jamesiscairns@gmail.com',
  'james@ymtcps.edu.hk',
]);

const STEP_LABELS: Record<WizardStep, string> = {
  1: 'Part 1: Group Info',
  2: 'Part 2: Story & Mood',
  3: 'Part 3: Band & Style',
  4: 'Part 4: Words & Voice',
  5: 'Part 5: Final Details',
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

export const TeacherVault: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<'monitor' | 'vault'>('monitor');

  const [liveSessions, setLiveSessions] = useState<LiveSessionRecord[]>([]);
  const [loadingMonitor, setLoadingMonitor] = useState(false);
  const [monitorError, setMonitorError] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);
  const [inspectedSession, setInspectedSession] = useState<LiveSessionRecord | null>(null);
  const [confirmClearScreens, setConfirmClearScreens] = useState(false);
  const [clearingScreens, setClearingScreens] = useState(false);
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
    setSubmissions([]);
    setLiveSessions([]);
    setListError('');
    setMonitorError('');
    await signOut(auth);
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

  if (!user) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
        <h1 className="text-xl font-bold text-slate-900">Teacher Dashboard</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Watch all student tablet screens live in real time and manage saved MP3 songs in the Teacher Vault. Sign in with an authorized teacher Google account to continue.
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
    );
  }

  if (!isAuthorizedAdmin) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-rose-200 rounded-xl p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2.5 text-rose-700">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <h1 className="text-xl font-bold">Access Denied</h1>
        </div>
        <p className="text-sm text-slate-700 leading-relaxed">
          You are currently signed in as{' '}
          <span className="font-semibold text-slate-900">{user.email || 'an unknown account'}</span>
          {!user.emailVerified ? ' (email not verified)' : ''}. Only verified teacher accounts (
          <span className="font-mono text-xs">jamesiscairns@gmail.com</span> or{' '}
          <span className="font-mono text-xs">james@ymtcps.edu.hk</span>) can access the Teacher Dashboard.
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
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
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
          </div>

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
                    onClick={() => setConfirmClearScreens(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear Screens
                  </button>
                )
              )}
            </div>
          </div>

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
