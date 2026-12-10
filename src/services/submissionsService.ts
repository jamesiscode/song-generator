import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  CLASS_OPTIONS,
  INSTRUMENT_OPTIONS,
  type GeneratedAudioResult,
  type SongFormData,
  type StudentClass,
  type WizardStep,
} from '../types/song';
import { formatSongDisplayName } from '../utils/lyricsBuilder';
import type { ClassroomUiTheme } from '../utils/uiThemes';

export type QueueStatus = 'drafting' | 'submitted' | 'generating' | 'ready' | 'error';
export type UiStage = 'select_size' | 'confirm_student_a' | 'wizard';

export interface SavedSubmission {
  id: string;
  studentClass: StudentClass;
  groupName: string;
  groupMembers: string;
  songTitle: string;
  displayName?: string;
  lyrics: string;
  aiPrompt: string;
  character: string;
  setting?: string;
  feeling: string;
  genre: string;
  tempo?: string;
  vocalStyle?: string;
  action?: string;
  adjective?: string;
  detail?: string;
  storyHook?: string;
  instruments: string[];
  audioSource: 'browser-test' | 'lyria-ai';
  audioMimeType?: string;
  chunkCount?: number;
  audioUrl?: string;
  releaseToken?: string;
  createdByEmail?: string;
  draftCount: number;
  createdAt?: Timestamp | null;
}

export interface LiveSessionRecord {
  sessionId: string;
  studentClass: StudentClass;
  groupName: string;
  groupMembers: string;
  groupSize?: number;
  activeTurn?: string;
  uiStage: UiStage;
  currentStep: WizardStep;
  unlockedStep: WizardStep;
  character: string;
  setting: string;
  feeling: string;
  genre: string;
  tempo: string;
  vocalStyle: string;
  instruments: string[];
  action: string;
  adjective: string;
  detail: string;
  storyHook: string;
  songTitle: string;
  touchedFields: string[];
  lyricsPreview: string;
  promptPreview: string;
  queueStatus: QueueStatus;
  claimToken: string;
  submissionId: string;
  resumeCode: string;
  padletConfirmed: boolean;
  submittedAtMs?: number;
  queueError?: string;
  audioGenerated: boolean;
  savedToVault: boolean;
  pendingUnlockStep?: number;
  teacherUnlockedStep?: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TabletUnlockRecord {
  claimToken: string;
  sessionId: string;
  unlockedStep: WizardStep;
  updatedAt?: Timestamp | null;
}

export interface SongReleaseRecord {
  releaseToken: string;
  submissionId: string;
  studentClass: StudentClass;
  groupName: string;
  songTitle: string;
  lyrics: string;
  aiPrompt: string;
  character: string;
  setting?: string;
  feeling: string;
  genre: string;
  tempo?: string;
  vocalStyle?: string;
  instruments: string[];
  audioSource: 'browser-test' | 'lyria-ai';
  audioMimeType: string;
  chunkCount: number;
  status: 'ready';
  createdAt?: Timestamp | null;
}

export interface SavedDraftRecord {
  draftId: string;
  resumeCode: string;
  studentClass: StudentClass;
  groupName: string;
  groupSize: number;
  studentNames: string[];
  groupMembers: string;
  currentStep: WizardStep;
  unlockedStep: WizardStep;
  currentTurnIndex: number;
  unlockedTurnIndex: number;
  character: string;
  setting: string;
  feeling: string;
  genre: string;
  tempo: string;
  vocalStyle: string;
  instruments: string[];
  action: string;
  adjective: string;
  detail: string;
  storyHook: string;
  songTitle: string;
  touchedFields: string[];
  lyricsText: string;
  promptText: string;
  claimToken: string;
  sessionId: string;
  padletConfirmed: boolean;
  isActive: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type ClassroomUiVersion = 'v1' | 'v2';

export interface ClassroomGlobalConfig {
  resetNonce: number;
  uiVersion: ClassroomUiVersion;
  uiTheme: ClassroomUiTheme;
  v2SoundEffects: boolean;
  allowContinueSavedSong: boolean;
}

export const DEFAULT_CLASSROOM_GLOBAL_CONFIG: ClassroomGlobalConfig = {
  resetNonce: 0,
  uiVersion: 'v1',
  uiTheme: 'storybook',
  v2SoundEffects: true,
  allowContinueSavedSong: false,
};

export interface MusicLoungeRecord {
  loungeId: string;
  title: string;
  targetClass: 'ALL' | StudentClass;
  hideStudentNames: boolean;
  showLyrics?: boolean;
  trackCount: number;
  isActive: boolean;
  createdByEmail?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface LoungeTrackRecord {
  trackId: string;
  loungeId: string;
  submissionId: string;
  releaseToken: string;
  orderIndex: number;
  studentClass: StudentClass;
  groupName: string;
  groupMembersDisplay: string;
  songTitle: string;
  character: string;
  setting?: string;
  feeling: string;
  genre: string;
  tempo?: string;
  vocalStyle?: string;
  instruments: string[];
  lyrics: string;
  audioSource: 'browser-test' | 'lyria-ai';
  audioMimeType: string;
  chunkCount: number;
  createdAt?: Timestamp | null;
}

const ALLOWED_INSTRUMENTS = new Set<string>(INSTRUMENT_OPTIONS.map((item) => item.value));
const ALLOWED_CLASSES = new Set<string>(CLASS_OPTIONS);
const CHUNK_CHAR_SIZE = 450_000;
const MAX_CHUNKS = 20;

const SESSION_ID_KEY = 'ymtcps_tablet_session_id_v1';
const SESSION_CREATED_KEY = 'ymtcps_tablet_session_created_v1';
const CLAIM_TOKEN_KEY = 'ymtcps_tablet_claim_token_v1';
const RESUME_CODE_KEY = 'ymtcps_tablet_resume_code_v1';
const LAST_RESET_NONCE_KEY = 'ymtcps_last_reset_nonce_v1';
const GLOBAL_CONFIG_CACHE_KEY = 'ymtcps_classroom_global_config_v1';

export function hasCachedClassroomGlobalConfig(): boolean {
  try {
    return Boolean(localStorage.getItem(GLOBAL_CONFIG_CACHE_KEY));
  } catch {
    return false;
  }
}

export function loadCachedClassroomGlobalConfig(): ClassroomGlobalConfig {
  try {
    const raw = localStorage.getItem(GLOBAL_CONFIG_CACHE_KEY);
    if (!raw) return DEFAULT_CLASSROOM_GLOBAL_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ClassroomGlobalConfig>;
    return {
      resetNonce: 0,
      uiVersion: parsed.uiVersion === 'v2' ? 'v2' : 'v1',
      uiTheme:
        parsed.uiTheme === 'ocean' ||
        parsed.uiTheme === 'sunset' ||
        parsed.uiTheme === 'studio' ||
        parsed.uiTheme === 'storybook'
          ? parsed.uiTheme
          : 'storybook',
      v2SoundEffects: typeof parsed.v2SoundEffects === 'boolean' ? parsed.v2SoundEffects : true,
      allowContinueSavedSong:
        typeof parsed.allowContinueSavedSong === 'boolean' ? parsed.allowContinueSavedSong : false,
    };
  } catch {
    return DEFAULT_CLASSROOM_GLOBAL_CONFIG;
  }
}

function saveCachedClassroomGlobalConfig(cfg: ClassroomGlobalConfig): void {
  try {
    localStorage.setItem(
      GLOBAL_CONFIG_CACHE_KEY,
      JSON.stringify({
        uiVersion: cfg.uiVersion,
        uiTheme: cfg.uiTheme,
        v2SoundEffects: cfg.v2SoundEffects,
        allowContinueSavedSong: cfg.allowContinueSavedSong,
      })
    );
  } catch {
    // Ignore storage issues
  }
}

// Module-level session Blob URL cache so replays/loops/lounges never re-read audio chunks from Firestore
const releaseAudioBlobCache = new Map<string, string>();

function generateRandomChars(length: number): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const out: string[] = [];
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i++) {
      out.push(chars[bytes[i] % chars.length]);
    }
    return out.join('');
  }
  for (let i = 0; i < length; i++) {
    out.push(chars[Math.floor(Math.random() * chars.length)]);
  }
  return out.join('');
}

function generateSafeId(prefix = 'sub'): string {
  return `${prefix}_${Date.now()}_${generateRandomChars(10)}`;
}

export function generateClaimToken(): string {
  return `claim_${Date.now()}_${generateRandomChars(18)}`;
}

export function generateFourDigitCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function buildSavedDraftId(
  studentClass: StudentClass | '',
  groupName: string,
  resumeCode: string
): string {
  const safeClass = studentClass || '3A';
  const cleanGroup = groupName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  const cleanCode = resumeCode
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '')
    .slice(0, 12);
  return `draft_${safeClass}_${cleanGroup || 'group'}_${cleanCode || '0000'}`;
}

export function getLastAppliedResetNonce(): number {
  try {
    const raw = localStorage.getItem(LAST_RESET_NONCE_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export function setLastAppliedResetNonce(nonce: number): void {
  try {
    localStorage.setItem(LAST_RESET_NONCE_KEY, String(Math.floor(nonce)));
  } catch {
    // Ignore storage issues
  }
}

export function getOrCreateTabletSessionId(): string {
  try {
    const existing = localStorage.getItem(SESSION_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,128}$/.test(existing)) {
      return existing;
    }
    const fresh = generateSafeId('sess');
    localStorage.setItem(SESSION_ID_KEY, fresh);
    localStorage.removeItem(SESSION_CREATED_KEY);
    return fresh;
  } catch {
    return generateSafeId('sess');
  }
}

export function rotateTabletSessionId(): string {
  const fresh = generateSafeId('sess');
  try {
    localStorage.setItem(SESSION_ID_KEY, fresh);
    localStorage.removeItem(SESSION_CREATED_KEY);
  } catch {
    // Ignore storage issues
  }
  return fresh;
}

export function getOrCreateTabletClaimToken(): string {
  try {
    const existing = localStorage.getItem(CLAIM_TOKEN_KEY);
    if (existing && /^[a-zA-Z0-9_-]{20,128}$/.test(existing)) {
      return existing;
    }
    const fresh = generateClaimToken();
    localStorage.setItem(CLAIM_TOKEN_KEY, fresh);
    return fresh;
  } catch {
    return generateClaimToken();
  }
}

export function setTabletClaimToken(token: string): void {
  try {
    if (token && /^[a-zA-Z0-9_-]{20,128}$/.test(token)) {
      localStorage.setItem(CLAIM_TOKEN_KEY, token);
    }
  } catch {
    // Ignore storage issues
  }
}

export function rotateTabletClaimToken(): string {
  const fresh = generateClaimToken();
  try {
    localStorage.setItem(CLAIM_TOKEN_KEY, fresh);
  } catch {
    // Ignore storage issues
  }
  return fresh;
}

export function getOrCreateResumeCode(): string {
  try {
    const existing = localStorage.getItem(RESUME_CODE_KEY);
    if (existing && /^\d{4}$/.test(existing)) {
      return existing;
    }
    const fresh = generateFourDigitCode();
    localStorage.setItem(RESUME_CODE_KEY, fresh);
    return fresh;
  } catch {
    return generateFourDigitCode();
  }
}

export function setTabletResumeCode(code: string): void {
  try {
    if (code && /^\d{4,12}$/.test(code)) {
      localStorage.setItem(RESUME_CODE_KEY, code);
    }
  } catch {
    // Ignore storage issues
  }
}

export function rotateResumeCode(): string {
  const fresh = generateFourDigitCode();
  try {
    localStorage.setItem(RESUME_CODE_KEY, fresh);
  } catch {
    // Ignore storage issues
  }
  return fresh;
}

function isSessionCreatedLocally(sessionId: string): boolean {
  try {
    return localStorage.getItem(SESSION_CREATED_KEY) === sessionId;
  } catch {
    return false;
  }
}

function markSessionCreatedLocally(sessionId: string): void {
  try {
    localStorage.setItem(SESSION_ID_KEY, sessionId);
    localStorage.setItem(SESSION_CREATED_KEY, sessionId);
  } catch {
    // Ignore storage issues
  }
}

export function subscribeToClassroomGlobalConfig(
  onConfig: (config: ClassroomGlobalConfig) => void
): () => void {
  const ref = doc(db, 'classroomConfig', 'global');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onConfig(DEFAULT_CLASSROOM_GLOBAL_CONFIG);
        return;
      }
      const data = snap.data() as {
        resetNonce?: unknown;
        uiVersion?: unknown;
        uiTheme?: unknown;
        v2SoundEffects?: unknown;
        allowContinueSavedSong?: unknown;
      };
      const resetNonce =
        typeof data.resetNonce === 'number' &&
        Number.isFinite(data.resetNonce) &&
        data.resetNonce > 0
          ? Math.floor(data.resetNonce)
          : 0;
      const uiVersion: ClassroomUiVersion = data.uiVersion === 'v2' ? 'v2' : 'v1';
      const uiTheme: ClassroomUiTheme =
        data.uiTheme === 'ocean' ||
        data.uiTheme === 'sunset' ||
        data.uiTheme === 'studio' ||
        data.uiTheme === 'storybook'
          ? data.uiTheme
          : 'storybook';
      const v2SoundEffects =
        typeof data.v2SoundEffects === 'boolean' ? data.v2SoundEffects : true;
      const allowContinueSavedSong =
        typeof data.allowContinueSavedSong === 'boolean' ? data.allowContinueSavedSong : false;

      const nextConfig: ClassroomGlobalConfig = {
        resetNonce,
        uiVersion,
        uiTheme,
        v2SoundEffects,
        allowContinueSavedSong,
      };
      saveCachedClassroomGlobalConfig(nextConfig);
      onConfig(nextConfig);
    },
    (error) => {
      console.warn('Classroom config listener error:', error.message);
    }
  );
}

export async function updateClassroomGlobalConfigInCloud(
  updates: Partial<ClassroomGlobalConfig>
): Promise<void> {
  const ref = doc(db, 'classroomConfig', 'global');
  const path = 'classroomConfig/global';
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        resetNonce: typeof updates.resetNonce === 'number' ? updates.resetNonce : 0,
        uiVersion: updates.uiVersion === 'v2' ? 'v2' : 'v1',
        uiTheme:
          updates.uiTheme === 'ocean' ||
          updates.uiTheme === 'sunset' ||
          updates.uiTheme === 'studio' ||
          updates.uiTheme === 'storybook'
            ? updates.uiTheme
            : 'storybook',
        v2SoundEffects:
          typeof updates.v2SoundEffects === 'boolean' ? updates.v2SoundEffects : true,
        allowContinueSavedSong:
          typeof updates.allowContinueSavedSong === 'boolean'
            ? updates.allowContinueSavedSong
            : false,
        updatedAt: serverTimestamp(),
      });
    } else {
      const payload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (typeof updates.resetNonce === 'number') payload.resetNonce = updates.resetNonce;
      if (updates.uiVersion === 'v1' || updates.uiVersion === 'v2') {
        payload.uiVersion = updates.uiVersion;
      }
      if (
        updates.uiTheme === 'storybook' ||
        updates.uiTheme === 'ocean' ||
        updates.uiTheme === 'sunset' ||
        updates.uiTheme === 'studio'
      ) {
        payload.uiTheme = updates.uiTheme;
      }
      if (typeof updates.v2SoundEffects === 'boolean') {
        payload.v2SoundEffects = updates.v2SoundEffects;
      }
      if (typeof updates.allowContinueSavedSong === 'boolean') {
        payload.allowContinueSavedSong = updates.allowContinueSavedSong;
      }
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function broadcastResetAllDevicesToCloud(): Promise<number> {
  const resetNonce = Date.now();
  await updateClassroomGlobalConfigInCloud({ resetNonce });
  setLastAppliedResetNonce(resetNonce);
  return resetNonce;
}

function clampString(val: string, maxLen: number, fallback: string): string {
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function clampOptionalString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function sanitizeTouchedFields(fields: string[]): string[] {
  return Array.from(new Set(fields.map((f) => f.trim().slice(0, 30)).filter(Boolean))).slice(0, 20);
}

export async function syncLiveSessionToCloud(params: {
  sessionId: string;
  claimToken: string;
  resumeCode: string;
  formData: SongFormData;
  activeTurn: string;
  uiStage: UiStage;
  currentStep: WizardStep;
  unlockedStep: WizardStep;
  touchedFields: string[];
  lyricsText: string;
  promptText: string;
  queueStatus: QueueStatus;
  padletConfirmed: boolean;
  submittedAtMs?: number | null;
  audioGenerated: boolean;
  savedToVault: boolean;
  pendingUnlockStep?: number;
}): Promise<string> {
  const {
    sessionId,
    claimToken,
    resumeCode,
    formData,
    activeTurn,
    uiStage,
    currentStep,
    unlockedStep,
    touchedFields,
    lyricsText,
    promptText,
    queueStatus,
    padletConfirmed,
    submittedAtMs,
    audioGenerated,
    savedToVault,
    pendingUnlockStep,
  } = params;

  const safeClass: StudentClass = ALLOWED_CLASSES.has(formData.studentClass)
    ? (formData.studentClass as StudentClass)
    : '3A';

  const sanitizedInstruments = formData.instruments
    .filter((item) => ALLOWED_INSTRUMENTS.has(item))
    .slice(0, 4);

  const safeGroupSize = Math.min(6, Math.max(1, Math.round(formData.groupSize || 4)));

  // Never let a student tablet forge 'ready' or 'generating'
  const studentSafeQueueStatus: QueueStatus =
    queueStatus === 'ready'
      ? 'ready'
      : queueStatus === 'submitted' || queueStatus === 'generating'
      ? 'submitted'
      : 'drafting';

  const mutableFields: Record<string, unknown> = {
    studentClass: safeClass,
    groupName: clampOptionalString(formData.groupName, 80),
    groupMembers: clampOptionalString(formData.groupMembers, 200),
    groupSize: safeGroupSize,
    activeTurn: clampOptionalString(activeTurn, 60),
    uiStage,
    currentStep: Math.min(8, Math.max(1, Math.round(currentStep))) as WizardStep,
    unlockedStep: Math.min(8, Math.max(1, Math.round(unlockedStep))) as WizardStep,
    character: clampString(formData.character, 40, 'Dog'),
    setting: clampString(formData.setting, 60, 'On the Road to Bremen'),
    feeling: clampString(formData.feeling, 40, 'Happy'),
    genre: clampString(formData.genre, 40, 'pop'),
    tempo: clampString(formData.tempo, 20, 'medium'),
    vocalStyle: clampString(formData.vocalStyle, 40, 'Kids Choir'),
    instruments: sanitizedInstruments,
    action: clampOptionalString(formData.action, 40),
    adjective: clampOptionalString(formData.adjective, 40),
    detail: clampOptionalString(formData.detail, 200),
    storyHook: clampOptionalString(formData.storyHook, 200),
    songTitle: clampOptionalString(formData.songTitle, 120),
    touchedFields: sanitizeTouchedFields(touchedFields),
    lyricsPreview: clampOptionalString(lyricsText, 5000),
    promptPreview: clampOptionalString(promptText, 1500),
    queueStatus: studentSafeQueueStatus,
    resumeCode: clampString(resumeCode, 20, '0000'),
    padletConfirmed: Boolean(padletConfirmed),
    audioGenerated: Boolean(audioGenerated),
    savedToVault: Boolean(savedToVault),
    pendingUnlockStep: Math.min(8, Math.max(0, Math.round(pendingUnlockStep ?? 0))),
    updatedAt: serverTimestamp(),
  };

  if (typeof submittedAtMs === 'number' && Number.isFinite(submittedAtMs) && submittedAtMs > 0) {
    mutableFields.submittedAtMs = Math.floor(submittedAtMs);
  }

  if (isSessionCreatedLocally(sessionId)) {
    try {
      await updateDoc(doc(db, 'liveSessions', sessionId), mutableFields);
      return sessionId;
    } catch {
      const freshId = rotateTabletSessionId();
      await setDoc(doc(db, 'liveSessions', freshId), {
        ...mutableFields,
        sessionId: freshId,
        claimToken,
        submissionId: '',
        queueStatus: studentSafeQueueStatus === 'ready' ? 'submitted' : studentSafeQueueStatus,
        createdAt: serverTimestamp(),
      });
      markSessionCreatedLocally(freshId);
      return freshId;
    }
  }

  try {
    await setDoc(doc(db, 'liveSessions', sessionId), {
      ...mutableFields,
      sessionId,
      claimToken,
      submissionId: '',
      queueStatus: studentSafeQueueStatus === 'ready' ? 'submitted' : studentSafeQueueStatus,
      createdAt: serverTimestamp(),
    });
    markSessionCreatedLocally(sessionId);
    return sessionId;
  } catch {
    const freshId = rotateTabletSessionId();
    try {
      await setDoc(doc(db, 'liveSessions', freshId), {
        ...mutableFields,
        sessionId: freshId,
        claimToken,
        submissionId: '',
        queueStatus: studentSafeQueueStatus === 'ready' ? 'submitted' : studentSafeQueueStatus,
        createdAt: serverTimestamp(),
      });
      markSessionCreatedLocally(freshId);
      return freshId;
    } catch {
      return sessionId;
    }
  }
}

export function subscribeToLiveSessions(
  onUpdate: (items: LiveSessionRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'liveSessions';
  const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: LiveSessionRecord[] = snapshot.docs.map((docSnap) => ({
        ...(docSnap.data() as LiveSessionRecord),
        sessionId: docSnap.id,
      }));
      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function clearLiveSessionsFromCloud(sessionIds: string[]): Promise<void> {
  if (sessionIds.length === 0) return;
  try {
    const chunkSize = 400;
    for (let i = 0; i < sessionIds.length; i += chunkSize) {
      const batch = writeBatch(db);
      sessionIds.slice(i, i + chunkSize).forEach((id) => {
        batch.delete(doc(db, 'liveSessions', id));
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'liveSessions');
  }
}

export async function teacherUpdateLiveSessionQueue(
  sessionId: string,
  updates: Partial<{
    lyricsPreview: string;
    promptPreview: string;
    queueStatus: QueueStatus;
    submissionId: string;
    queueError: string;
    audioGenerated: boolean;
    savedToVault: boolean;
  }>
): Promise<void> {
  const path = `liveSessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'liveSessions', sessionId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- TEACHER REMOTE UNLOCK (ZERO PASSWORDS ON STUDENT TABLETS) ---

export function subscribeToTabletUnlock(
  claimToken: string,
  onUpdate: (unlock: TabletUnlockRecord | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!claimToken || !/^[a-zA-Z0-9_-]{20,128}$/.test(claimToken)) {
    onUpdate(null);
    return () => {};
  }
  const path = `tabletUnlocks/${claimToken}`;
  return onSnapshot(
    doc(db, 'tabletUnlocks', claimToken),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(snap.data() as TabletUnlockRecord);
    },
    (error) => {
      if (onError) {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    }
  );
}

export async function teacherUnlockSessionStep(
  session: LiveSessionRecord,
  targetStep: WizardStep
): Promise<void> {
  if (!session.claimToken || !/^[a-zA-Z0-9_-]{20,128}$/.test(session.claimToken)) {
    throw new Error('This student tablet does not have a valid unlock token yet.');
  }
  const safeCeiling = Math.min(
    8,
    Math.max(
      Math.round(targetStep),
      session.teacherUnlockedStep ?? 1,
      session.unlockedStep ?? 1
    )
  ) as WizardStep;
  const path = `tabletUnlocks/${session.claimToken}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tabletUnlocks', session.claimToken), {
      claimToken: session.claimToken,
      sessionId: session.sessionId,
      unlockedStep: safeCeiling,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'liveSessions', session.sessionId), {
      teacherUnlockedStep: safeCeiling,
      pendingUnlockStep: 0,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function teacherUnlockAllWaitingSessions(
  sessions: LiveSessionRecord[]
): Promise<number> {
  const waiting = sessions.filter((s) => {
    const requested = s.pendingUnlockStep ?? 0;
    const ceiling = Math.max(1, s.teacherUnlockedStep ?? 1, s.unlockedStep ?? 1);
    return (
      requested > ceiling &&
      Boolean(s.claimToken && /^[a-zA-Z0-9_-]{20,128}$/.test(s.claimToken))
    );
  });
  if (waiting.length === 0) return 0;

  try {
    const chunkSize = 200; // 2 writes per session = 400 writes max per batch
    for (let i = 0; i < waiting.length; i += chunkSize) {
      const batch = writeBatch(db);
      waiting.slice(i, i + chunkSize).forEach((session) => {
        const safeCeiling = Math.min(
          8,
          Math.max(
            Math.round(session.pendingUnlockStep ?? 1),
            session.teacherUnlockedStep ?? 1,
            session.unlockedStep ?? 1
          )
        ) as WizardStep;
        batch.set(doc(db, 'tabletUnlocks', session.claimToken), {
          claimToken: session.claimToken,
          sessionId: session.sessionId,
          unlockedStep: safeCeiling,
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'liveSessions', session.sessionId), {
          teacherUnlockedStep: safeCeiling,
          pendingUnlockStep: 0,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
    return waiting.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'tabletUnlocks');
  }
}

// --- MULTI-DAY FAILSAFE DRAFTS ---

export async function saveDraftToCloud(params: {
  resumeCode: string;
  sessionId: string;
  claimToken: string;
  formData: SongFormData;
  currentStep: WizardStep;
  unlockedStep: WizardStep;
  currentTurnIndex: number;
  unlockedTurnIndex: number;
  touchedFields: string[];
  lyricsText: string;
  promptText: string;
  padletConfirmed: boolean;
}): Promise<{ draftId: string }> {
  const {
    resumeCode,
    sessionId,
    claimToken,
    formData,
    currentStep,
    unlockedStep,
    currentTurnIndex,
    unlockedTurnIndex,
    touchedFields,
    lyricsText,
    promptText,
    padletConfirmed,
  } = params;

  const groupName = formData.groupName.trim();
  if (!groupName) {
    throw new Error('Select your group before saving your multi-day draft.');
  }

  const draftId = buildSavedDraftId(formData.studentClass, groupName, resumeCode);
  const sanitizedInstruments = formData.instruments
    .filter((item) => ALLOWED_INSTRUMENTS.has(item))
    .slice(0, 4);
  const sanitizedNames = formData.studentNames
    .slice(0, 6)
    .map((n) => n.trim().slice(0, 40));

  const mutableFields = {
    groupSize: Math.min(6, Math.max(1, Math.round(formData.groupSize || 4))),
    studentNames: sanitizedNames,
    groupMembers: clampOptionalString(formData.groupMembers, 200),
    currentStep: Math.min(8, Math.max(1, Math.round(currentStep))) as WizardStep,
    unlockedStep: Math.min(8, Math.max(1, Math.round(unlockedStep))) as WizardStep,
    currentTurnIndex: Math.min(7, Math.max(0, Math.round(currentTurnIndex))),
    unlockedTurnIndex: Math.min(7, Math.max(0, Math.round(unlockedTurnIndex))),
    character: clampOptionalString(formData.character, 40),
    setting: clampOptionalString(formData.setting, 60),
    feeling: clampOptionalString(formData.feeling, 40),
    genre: clampOptionalString(formData.genre, 40),
    tempo: clampOptionalString(formData.tempo, 20),
    vocalStyle: clampOptionalString(formData.vocalStyle, 40),
    instruments: sanitizedInstruments,
    action: clampOptionalString(formData.action, 40),
    adjective: clampOptionalString(formData.adjective, 40),
    detail: clampOptionalString(formData.detail, 200),
    storyHook: clampOptionalString(formData.storyHook, 200),
    songTitle: clampOptionalString(formData.songTitle, 120),
    touchedFields: sanitizeTouchedFields(touchedFields),
    lyricsText: clampOptionalString(lyricsText, 5000),
    promptText: clampOptionalString(promptText, 1500),
    claimToken,
    sessionId,
    padletConfirmed: Boolean(padletConfirmed),
    isActive: true,
    updatedAt: serverTimestamp(),
  };

  const ref = doc(db, 'savedDrafts', draftId);
  try {
    await updateDoc(ref, mutableFields);
    return { draftId };
  } catch {
    try {
      await setDoc(ref, {
        draftId,
        resumeCode: clampString(resumeCode, 12, '0000'),
        studentClass: ALLOWED_CLASSES.has(formData.studentClass) ? formData.studentClass : '3A',
        groupName: clampString(groupName, 80, 'Our Group'),
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
      return { draftId };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `savedDrafts/${draftId}`);
    }
  }
}

export async function loadDraftFromCloudByCode(params: {
  studentClass: StudentClass;
  groupName: string;
  resumeCode: string;
}): Promise<SavedDraftRecord | null> {
  const { studentClass, groupName, resumeCode } = params;
  const draftId = buildSavedDraftId(studentClass, groupName, resumeCode);
  const path = `savedDrafts/${draftId}`;
  try {
    const snap = await getDoc(doc(db, 'savedDrafts', draftId));
    if (!snap.exists()) return null;
    const data = snap.data() as SavedDraftRecord;
    if (!data.isActive) return null;
    return { ...data, draftId: snap.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeToSavedDrafts(
  onUpdate: (items: SavedDraftRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'savedDrafts';
  const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedDraftRecord[] = snapshot.docs.map((docSnap) => ({
        ...(docSnap.data() as SavedDraftRecord),
        draftId: docSnap.id,
      }));
      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function deleteSavedDraftFromCloud(draftId: string): Promise<void> {
  const path = `savedDrafts/${draftId}`;
  try {
    await deleteDoc(doc(db, 'savedDrafts', draftId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- AUDIO BASE64 CHUNK HELPERS ---

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const blockSize = 0x4000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += blockSize) {
    const slice = bytes.subarray(i, i + blockSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const cleanBase64 = base64.replace(/\s+/g, '');
  const binary = atob(cleanBase64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function extractAudioBase64AndMime(
  audioUrl: string,
  fallbackMime = 'audio/mpeg'
): Promise<{ base64: string; mimeType: string }> {
  if (audioUrl.startsWith('data:')) {
    const commaIdx = audioUrl.indexOf(',');
    if (commaIdx !== -1) {
      const header = audioUrl.slice(5, commaIdx);
      const mimePart = header.split(';')[0]?.trim();
      const base64Part = audioUrl.slice(commaIdx + 1).replace(/\s+/g, '');
      if (base64Part && header.includes('base64')) {
        return {
          base64: base64Part,
          mimeType: mimePart && mimePart.startsWith('audio/') ? mimePart : fallbackMime,
        };
      }
    }
  }

  const response = await fetch(audioUrl);
  if (!response.ok) {
    throw new Error(`Could not read generated audio (${response.status}).`);
  }
  const blob = await response.blob();
  const buffer = await blob.arrayBuffer();
  const mime = blob.type && blob.type.startsWith('audio/') ? blob.type : fallbackMime;
  return {
    base64: arrayBufferToBase64(buffer),
    mimeType: mime,
  };
}

function splitBase64Chunks(base64: string): string[] {
  const chunks: string[] = [];
  for (let offset = 0; offset < base64.length; offset += CHUNK_CHAR_SIZE) {
    chunks.push(base64.slice(offset, offset + CHUNK_CHAR_SIZE));
  }
  if (chunks.length === 0) {
    throw new Error('Generated audio was empty and could not be saved.');
  }
  if (chunks.length > MAX_CHUNKS) {
    throw new Error('Generated audio file is too large to save to the classroom vault.');
  }
  return chunks;
}

async function readOrderedAudioChunks(parentPath: string, expectedChunkCount?: number): Promise<string> {
  const chunksPath = `${parentPath}/audioChunks`;
  const q = query(collection(db, chunksPath), orderBy('chunkIndex', 'asc'));
  const snap = await getDocs(q);
  if (snap.empty) {
    throw new Error('No audio chunks found for this song.');
  }

  const orderedChunks = snap.docs
    .map((d) => {
      const raw = d.data() as { chunkIndex?: unknown; data?: unknown };
      return {
        chunkIndex: typeof raw.chunkIndex === 'number' ? raw.chunkIndex : -1,
        data: typeof raw.data === 'string' ? raw.data : '',
      };
    })
    .sort((a, b) => a.chunkIndex - b.chunkIndex);

  if (typeof expectedChunkCount === 'number' && orderedChunks.length !== expectedChunkCount) {
    throw new Error(`Audio data is incomplete (${orderedChunks.length}/${expectedChunkCount} chunks).`);
  }

  for (let i = 0; i < orderedChunks.length; i++) {
    if (orderedChunks[i].chunkIndex !== i || !orderedChunks[i].data) {
      throw new Error(`Audio chunk ${i} is missing or out of order.`);
    }
  }

  return orderedChunks.map((c) => c.data).join('');
}

// --- TEACHER SONG CREATION & SONG RELEASE ---

export async function teacherCreateSubmissionAndReleaseFromSession(params: {
  session: LiveSessionRecord;
  lyrics: string;
  aiPrompt: string;
  audioResult: GeneratedAudioResult;
  teacherEmail?: string;
}): Promise<{ submissionId: string; releaseToken: string }> {
  const { session, lyrics, aiPrompt, audioResult, teacherEmail = '' } = params;
  const submissionId = generateSafeId('sub');
  const releaseToken =
    session.claimToken && /^[a-zA-Z0-9_-]{20,128}$/.test(session.claimToken)
      ? session.claimToken
      : generateClaimToken();

  const { base64, mimeType } = await extractAudioBase64AndMime(
    audioResult.audioUrl,
    audioResult.mimeType || 'audio/mpeg'
  );
  const chunks = splitBase64Chunks(base64);

  const sanitizedInstruments = (session.instruments || [])
    .filter((item) => ALLOWED_INSTRUMENTS.has(item))
    .slice(0, 4);
  const safeMimeType = clampString(mimeType, 60, 'audio/mpeg');
  const finalMime = safeMimeType.startsWith('audio/') ? safeMimeType : 'audio/mpeg';

  const studentClass: StudentClass = ALLOWED_CLASSES.has(session.studentClass)
    ? session.studentClass
    : '3A';
  const groupName = clampString(session.groupName, 80, 'Our Group');
  const groupMembers = clampString(session.groupMembers, 200, 'Students');
  const songTitle = clampString(session.songTitle, 120, 'Untitled Song');
  const safeLyrics = clampString(lyrics, 5000, 'Lyrics pending');
  const safePrompt = clampString(aiPrompt, 1500, 'Song prompt');
  const displayName = clampString(
    formatSongDisplayName(studentClass, groupName, songTitle),
    240,
    `${studentClass} - ${groupName} - ${songTitle}`
  );

  // Batch 1: Teacher Vault submission + chunks
  const subBatch = writeBatch(db);
  const subPayload: Record<string, unknown> = {
    studentClass,
    groupName,
    groupMembers,
    songTitle,
    displayName,
    lyrics: safeLyrics,
    aiPrompt: safePrompt,
    character: clampString(session.character, 40, 'Dog'),
    setting: clampString(session.setting, 60, 'On the Road to Bremen'),
    feeling: clampString(session.feeling, 40, 'Happy'),
    genre: clampString(session.genre, 40, 'pop'),
    tempo: clampString(session.tempo, 20, 'medium'),
    vocalStyle: clampString(session.vocalStyle, 40, 'Kids Choir'),
    action: clampOptionalString(session.action, 40),
    adjective: clampOptionalString(session.adjective, 40),
    detail: clampOptionalString(session.detail, 200),
    storyHook: clampOptionalString(session.storyHook, 200),
    instruments: sanitizedInstruments,
    audioSource: audioResult.source,
    audioMimeType: finalMime,
    chunkCount: chunks.length,
    draftCount: 1,
    releaseToken,
    createdAt: serverTimestamp(),
  };
  if (teacherEmail.trim()) {
    subPayload.createdByEmail = clampOptionalString(teacherEmail, 200);
  }
  subBatch.set(doc(db, 'submissions', submissionId), subPayload);
  chunks.forEach((chunkData, index) => {
    const chunkId = `chunk_${String(index).padStart(2, '0')}`;
    subBatch.set(doc(db, 'submissions', submissionId, 'audioChunks', chunkId), {
      submissionId,
      chunkIndex: index,
      data: chunkData,
      createdAt: serverTimestamp(),
    });
  });

  try {
    await subBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `submissions/${submissionId}`);
  }

  // Batch 2: Token-gated Student Release (no student names / PII!)
  const relBatch = writeBatch(db);
  relBatch.set(doc(db, 'songReleases', releaseToken), {
    releaseToken,
    submissionId,
    studentClass,
    groupName,
    songTitle,
    lyrics: safeLyrics,
    aiPrompt: safePrompt,
    character: clampString(session.character, 40, 'Dog'),
    setting: clampString(session.setting, 60, 'On the Road to Bremen'),
    feeling: clampString(session.feeling, 40, 'Happy'),
    genre: clampString(session.genre, 40, 'pop'),
    tempo: clampString(session.tempo, 20, 'medium'),
    vocalStyle: clampString(session.vocalStyle, 40, 'Kids Choir'),
    instruments: sanitizedInstruments,
    audioSource: audioResult.source,
    audioMimeType: finalMime,
    chunkCount: chunks.length,
    status: 'ready',
    createdAt: serverTimestamp(),
  });
  chunks.forEach((chunkData, index) => {
    const chunkId = `chunk_${String(index).padStart(2, '0')}`;
    relBatch.set(doc(db, 'songReleases', releaseToken, 'audioChunks', chunkId), {
      submissionId: releaseToken,
      chunkIndex: index,
      data: chunkData,
      createdAt: serverTimestamp(),
    });
  });

  try {
    await relBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `songReleases/${releaseToken}`);
  }

  // Step 3: Mark liveSession ready for student Part 8
  await teacherUpdateLiveSessionQueue(session.sessionId, {
    lyricsPreview: safeLyrics,
    promptPreview: safePrompt,
    queueStatus: 'ready',
    submissionId,
    queueError: '',
    audioGenerated: true,
    savedToVault: true,
  });

  return { submissionId, releaseToken };
}

export function subscribeToSongRelease(
  releaseToken: string,
  onUpdate: (release: SongReleaseRecord | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!releaseToken || !/^[a-zA-Z0-9_-]{20,128}$/.test(releaseToken)) {
    onUpdate(null);
    return () => {};
  }
  const path = `songReleases/${releaseToken}`;
  return onSnapshot(
    doc(db, 'songReleases', releaseToken),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(snap.data() as SongReleaseRecord);
    },
    (error) => {
      if (onError) {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    }
  );
}

export async function fetchSongReleaseAudioUrlCached(
  releaseToken: string,
  audioMimeType = 'audio/mpeg',
  chunkCount?: number
): Promise<string> {
  const existingCached = releaseAudioBlobCache.get(releaseToken);
  if (existingCached) {
    return existingCached;
  }

  const path = `songReleases/${releaseToken}`;
  try {
    const combinedBase64 = await readOrderedAudioChunks(path, chunkCount);
    const bytes = base64ToUint8Array(combinedBase64);
    const blob = new Blob([bytes], { type: audioMimeType || 'audio/mpeg' });
    const url = URL.createObjectURL(blob);
    releaseAudioBlobCache.set(releaseToken, url);
    return url;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('No audio chunks') ||
        error.message.includes('Audio data is incomplete') ||
        error.message.includes('Audio chunk'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, `${path}/audioChunks`);
  }
}

// --- SUBMISSIONS VAULT ---

export async function fetchSubmissionAudioUrl(submission: SavedSubmission): Promise<string> {
  if (submission.audioUrl && submission.audioUrl.startsWith('https://')) {
    return submission.audioUrl;
  }
  if (submission.releaseToken) {
    const cached = releaseAudioBlobCache.get(submission.releaseToken);
    if (cached) return cached;
  }

  const subPath = `submissions/${submission.id}`;
  try {
    const combinedBase64 = await readOrderedAudioChunks(subPath, submission.chunkCount);
    const bytes = base64ToUint8Array(combinedBase64);
    const blob = new Blob([bytes], {
      type: submission.audioMimeType || 'audio/mpeg',
    });
    const url = URL.createObjectURL(blob);
    if (submission.releaseToken) {
      releaseAudioBlobCache.set(submission.releaseToken, url);
    }
    return url;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('No audio chunks') ||
        error.message.includes('Audio data is incomplete') ||
        error.message.includes('Audio chunk'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, `${subPath}/audioChunks`);
  }
}

export function subscribeToSubmissions(
  onUpdate: (items: SavedSubmission[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'submissions';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(250));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedSubmission[] = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<SavedSubmission, 'id'>),
      }));
      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function deleteSubmissionFromCloud(submissionId: string): Promise<void> {
  const subPath = `submissions/${submissionId}`;
  const chunksPath = `submissions/${submissionId}/audioChunks`;
  try {
    const chunkSnap = await getDocs(collection(db, chunksPath));
    const batch = writeBatch(db);
    chunkSnap.docs.forEach((chunkDoc) => {
      batch.delete(chunkDoc.ref);
    });
    batch.delete(doc(db, 'submissions', submissionId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, subPath);
  }
}

// --- CLASSROOM MUSIC LOUNGE / RADIO ---

async function ensureSubmissionHasReleaseToken(sub: SavedSubmission): Promise<string> {
  if (sub.releaseToken && /^[a-zA-Z0-9_-]{20,128}$/.test(sub.releaseToken)) {
    const relSnap = await getDoc(doc(db, 'songReleases', sub.releaseToken));
    if (relSnap.exists()) {
      return sub.releaseToken;
    }
  }

  const releaseToken = generateClaimToken();
  const subChunksSnap = await getDocs(
    query(collection(db, `submissions/${sub.id}/audioChunks`), orderBy('chunkIndex', 'asc'))
  );
  if (subChunksSnap.empty) {
    throw new Error(`No audio chunks found for "${sub.songTitle}".`);
  }

  const relBatch = writeBatch(db);
  relBatch.set(doc(db, 'songReleases', releaseToken), {
    releaseToken,
    submissionId: sub.id,
    studentClass: ALLOWED_CLASSES.has(sub.studentClass) ? sub.studentClass : '3A',
    groupName: clampString(sub.groupName, 80, 'Our Group'),
    songTitle: clampString(sub.songTitle, 120, 'Untitled Song'),
    lyrics: clampString(sub.lyrics, 5000, 'Lyrics'),
    aiPrompt: clampString(sub.aiPrompt, 1500, 'Prompt'),
    character: clampString(sub.character, 40, 'Dog'),
    setting: clampString(sub.setting || 'On the Road to Bremen', 60, 'On the Road to Bremen'),
    feeling: clampString(sub.feeling, 40, 'Happy'),
    genre: clampString(sub.genre, 40, 'pop'),
    tempo: clampString(sub.tempo || 'medium', 20, 'medium'),
    vocalStyle: clampString(sub.vocalStyle || 'Kids Choir', 40, 'Kids Choir'),
    instruments: (sub.instruments || []).filter((i) => ALLOWED_INSTRUMENTS.has(i)).slice(0, 4),
    audioSource: sub.audioSource,
    audioMimeType: sub.audioMimeType || 'audio/mpeg',
    chunkCount: subChunksSnap.size,
    status: 'ready',
    createdAt: serverTimestamp(),
  });

  subChunksSnap.docs.forEach((d, idx) => {
    const raw = d.data() as { chunkIndex?: number; data?: string };
    const chunkIndex = typeof raw.chunkIndex === 'number' ? raw.chunkIndex : idx;
    const chunkId = `chunk_${String(chunkIndex).padStart(2, '0')}`;
    relBatch.set(doc(db, 'songReleases', releaseToken, 'audioChunks', chunkId), {
      submissionId: releaseToken,
      chunkIndex,
      data: raw.data || '',
      createdAt: serverTimestamp(),
    });
  });

  await relBatch.commit();

  // Backfill releaseToken onto submission so future lounges reuse it directly
  await updateDoc(doc(db, 'submissions', sub.id), {
    releaseToken,
  });

  return releaseToken;
}

export async function createMusicLoungeInCloud(params: {
  title: string;
  targetClass: 'ALL' | StudentClass;
  hideStudentNames: boolean;
  showLyrics?: boolean;
  submissions: SavedSubmission[];
  teacherEmail?: string;
}): Promise<{ loungeId: string }> {
  const {
    title,
    targetClass,
    hideStudentNames,
    showLyrics = true,
    submissions,
    teacherEmail = '',
  } = params;
  if (submissions.length === 0) {
    throw new Error('Select at least 1 saved song to create a Music Lounge.');
  }
  const selected = submissions.slice(0, 100);
  const loungeId = `radio_${Date.now()}_${generateRandomChars(8)}`;

  // Ensure every selected song has a SongRelease token (zero audio duplication!)
  const resolvedTokens: string[] = [];
  for (const sub of selected) {
    const token = await ensureSubmissionHasReleaseToken(sub);
    resolvedTokens.push(token);
  }

  const batch = writeBatch(db);
  const loungePayload: Record<string, unknown> = {
    loungeId,
    title: clampString(title, 120, 'Bremen Class Music Lounge'),
    targetClass,
    hideStudentNames: Boolean(hideStudentNames),
    showLyrics: Boolean(showLyrics),
    trackCount: selected.length,
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (teacherEmail.trim()) {
    loungePayload.createdByEmail = clampOptionalString(teacherEmail, 200);
  }
  batch.set(doc(db, 'musicLounges', loungeId), loungePayload);

  selected.forEach((sub, idx) => {
    const trackId = `track_${String(idx).padStart(3, '0')}`;
    batch.set(doc(db, 'musicLounges', loungeId, 'tracks', trackId), {
      trackId,
      loungeId,
      submissionId: sub.id,
      releaseToken: resolvedTokens[idx],
      orderIndex: idx,
      studentClass: ALLOWED_CLASSES.has(sub.studentClass) ? sub.studentClass : '3A',
      groupName: clampString(sub.groupName, 80, 'Our Group'),
      groupMembersDisplay: hideStudentNames ? '' : clampOptionalString(sub.groupMembers, 200),
      songTitle: clampString(sub.songTitle, 120, 'Untitled Song'),
      character: clampOptionalString(sub.character, 40),
      setting: clampOptionalString(sub.setting || 'On the Road to Bremen', 60),
      feeling: clampOptionalString(sub.feeling, 40),
      genre: clampOptionalString(sub.genre, 40),
      tempo: clampOptionalString(sub.tempo || 'medium', 20),
      vocalStyle: clampOptionalString(sub.vocalStyle || 'Kids Choir', 40),
      instruments: (sub.instruments || []).filter((i) => ALLOWED_INSTRUMENTS.has(i)).slice(0, 4),
      lyrics: clampOptionalString(sub.lyrics, 5000),
      audioSource: sub.audioSource,
      audioMimeType: sub.audioMimeType || 'audio/mpeg',
      chunkCount: sub.chunkCount || 1,
      createdAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `musicLounges/${loungeId}`);
  }

  return { loungeId };
}

export async function fetchMusicLoungeTracksAdmin(
  loungeId: string
): Promise<LoungeTrackRecord[]> {
  const path = `musicLounges/${loungeId}/tracks`;
  try {
    const tracksSnap = await getDocs(query(collection(db, path), orderBy('orderIndex', 'asc')));
    return tracksSnap.docs.map((d) => ({
      ...(d.data() as LoungeTrackRecord),
      trackId: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateMusicLoungeInCloud(params: {
  loungeId: string;
  title: string;
  targetClass: 'ALL' | StudentClass;
  hideStudentNames: boolean;
  showLyrics: boolean;
  submissions: SavedSubmission[];
}): Promise<void> {
  const { loungeId, title, targetClass, hideStudentNames, showLyrics, submissions } = params;
  if (submissions.length === 0) {
    throw new Error('Select at least 1 saved song for this Music Lounge.');
  }
  const selected = submissions.slice(0, 100);
  const resolvedTokens: string[] = [];
  for (const sub of selected) {
    const token = await ensureSubmissionHasReleaseToken(sub);
    resolvedTokens.push(token);
  }

  const existingTracksSnap = await getDocs(collection(db, `musicLounges/${loungeId}/tracks`));
  const editEpoch = Date.now();
  const batch = writeBatch(db);

  batch.update(doc(db, 'musicLounges', loungeId), {
    title: clampString(title, 120, 'Bremen Class Music Lounge'),
    targetClass,
    hideStudentNames: Boolean(hideStudentNames),
    showLyrics: Boolean(showLyrics),
    trackCount: selected.length,
    updatedAt: serverTimestamp(),
  });

  existingTracksSnap.docs.forEach((d) => {
    batch.delete(d.ref);
  });

  selected.forEach((sub, idx) => {
    const trackId = `track_${editEpoch}_${String(idx).padStart(3, '0')}`;
    batch.set(doc(db, 'musicLounges', loungeId, 'tracks', trackId), {
      trackId,
      loungeId,
      submissionId: sub.id,
      releaseToken: resolvedTokens[idx],
      orderIndex: idx,
      studentClass: ALLOWED_CLASSES.has(sub.studentClass) ? sub.studentClass : '3A',
      groupName: clampString(sub.groupName, 80, 'Our Group'),
      groupMembersDisplay: hideStudentNames ? '' : clampOptionalString(sub.groupMembers, 200),
      songTitle: clampString(sub.songTitle, 120, 'Untitled Song'),
      character: clampOptionalString(sub.character, 40),
      setting: clampOptionalString(sub.setting || 'On the Road to Bremen', 60),
      feeling: clampOptionalString(sub.feeling, 40),
      genre: clampOptionalString(sub.genre, 40),
      tempo: clampOptionalString(sub.tempo || 'medium', 20),
      vocalStyle: clampOptionalString(sub.vocalStyle || 'Kids Choir', 40),
      instruments: (sub.instruments || []).filter((i) => ALLOWED_INSTRUMENTS.has(i)).slice(0, 4),
      lyrics: clampOptionalString(sub.lyrics, 5000),
      audioSource: sub.audioSource,
      audioMimeType: sub.audioMimeType || 'audio/mpeg',
      chunkCount: sub.chunkCount || 1,
      createdAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `musicLounges/${loungeId}`);
  }
}

export function subscribeToMusicLounges(
  onUpdate: (items: MusicLoungeRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'musicLounges';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: MusicLoungeRecord[] = snapshot.docs.map((d) => ({
        ...(d.data() as MusicLoungeRecord),
        loungeId: d.id,
      }));
      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function toggleMusicLoungeActive(loungeId: string, isActive: boolean): Promise<void> {
  const path = `musicLounges/${loungeId}`;
  try {
    await updateDoc(doc(db, 'musicLounges', loungeId), {
      isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMusicLoungeFromCloud(loungeId: string): Promise<void> {
  const path = `musicLounges/${loungeId}`;
  try {
    const tracksSnap = await getDocs(collection(db, `musicLounges/${loungeId}/tracks`));
    const batch = writeBatch(db);
    tracksSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'musicLounges', loungeId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchMusicLoungeAndTracks(loungeId: string): Promise<{
  lounge: MusicLoungeRecord;
  tracks: LoungeTrackRecord[];
} | null> {
  const path = `musicLounges/${loungeId}`;
  try {
    const loungeSnap = await getDoc(doc(db, 'musicLounges', loungeId));
    if (!loungeSnap.exists()) return null;
    const lounge = { ...(loungeSnap.data() as MusicLoungeRecord), loungeId: loungeSnap.id };
    if (!lounge.isActive) return null;

    const tracksSnap = await getDocs(
      query(collection(db, `musicLounges/${loungeId}/tracks`), orderBy('orderIndex', 'asc'))
    );
    const tracks: LoungeTrackRecord[] = tracksSnap.docs.map((d) => ({
      ...(d.data() as LoungeTrackRecord),
      trackId: d.id,
    }));

    return { lounge, tracks };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
