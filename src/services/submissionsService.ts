import {
  collection,
  doc,
  getDocs,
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

export interface SavedSubmission {
  id: string;
  studentClass: StudentClass;
  groupName: string;
  groupMembers: string;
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
  audioMimeType?: string;
  chunkCount?: number;
  audioUrl?: string;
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
  currentStep: WizardStep;
  unlockedStep: WizardStep;
  character: string;
  setting: string;
  feeling: string;
  genre: string;
  tempo: string;
  vocalStyle: string;
  instruments: string[];
  songTitle: string;
  lyricsPreview: string;
  promptPreview: string;
  audioGenerated: boolean;
  savedToVault: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

const ALLOWED_INSTRUMENTS = new Set<string>(INSTRUMENT_OPTIONS.map((item) => item.value));
const ALLOWED_CLASSES = new Set<string>(CLASS_OPTIONS);
const CHUNK_CHAR_SIZE = 450_000;
const MAX_CHUNKS = 20;

const SESSION_ID_KEY = 'ymtcps_tablet_session_id_v1';
const SESSION_CREATED_KEY = 'ymtcps_tablet_session_created_v1';
const LAST_RESET_NONCE_KEY = 'ymtcps_last_reset_nonce_v1';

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

export function subscribeToClassroomResetNonce(
  onNonce: (resetNonce: number) => void
): () => void {
  const ref = doc(db, 'classroomConfig', 'global');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as { resetNonce?: unknown };
      if (
        typeof data.resetNonce === 'number' &&
        Number.isFinite(data.resetNonce) &&
        data.resetNonce > 0
      ) {
        onNonce(Math.floor(data.resetNonce));
      }
    },
    (error) => {
      // Log quietly so offline tablets keep working uninterrupted
      console.warn('Classroom reset config listener error:', error.message);
    }
  );
}

export async function broadcastResetAllDevicesToCloud(): Promise<number> {
  const resetNonce = Date.now();
  const path = 'classroomConfig/global';
  try {
    await setDoc(doc(db, 'classroomConfig', 'global'), {
      resetNonce,
      updatedAt: serverTimestamp(),
    });
    setLastAppliedResetNonce(resetNonce);
    return resetNonce;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function clampString(val: string, maxLen: number, fallback: string): string {
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function clampOptionalString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function generateSafeId(prefix = 'sub'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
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

export async function syncLiveSessionToCloud(params: {
  sessionId: string;
  formData: SongFormData;
  activeTurn: string;
  currentStep: WizardStep;
  unlockedStep: WizardStep;
  lyricsText: string;
  promptText: string;
  audioGenerated: boolean;
  savedToVault: boolean;
}): Promise<string> {
  const {
    sessionId,
    formData,
    activeTurn,
    currentStep,
    unlockedStep,
    lyricsText,
    promptText,
    audioGenerated,
    savedToVault,
  } = params;

  const safeClass: StudentClass = ALLOWED_CLASSES.has(formData.studentClass)
    ? formData.studentClass
    : '3A';

  const sanitizedInstruments = formData.instruments
    .filter((item) => ALLOWED_INSTRUMENTS.has(item))
    .slice(0, 3);

  const safeGroupSize = Math.min(6, Math.max(1, Math.round(formData.groupSize || 4)));

  const mutableFields = {
    studentClass: safeClass,
    groupName: clampOptionalString(formData.groupName, 80),
    groupMembers: clampOptionalString(formData.groupMembers, 200),
    groupSize: safeGroupSize,
    activeTurn: clampOptionalString(activeTurn, 60),
    currentStep: Math.min(7, Math.max(1, Math.round(currentStep))) as WizardStep,
    unlockedStep: Math.min(7, Math.max(1, Math.round(unlockedStep))) as WizardStep,
    character: clampString(formData.character, 40, 'Dog'),
    setting: clampString(formData.setting, 60, 'On the Road to Bremen'),
    feeling: clampString(formData.feeling, 40, 'Happy'),
    genre: clampString(formData.genre, 40, 'pop'),
    tempo: clampString(formData.tempo, 20, 'medium'),
    vocalStyle: clampString(formData.vocalStyle, 40, 'Kids Choir'),
    instruments: sanitizedInstruments,
    songTitle: clampOptionalString(formData.songTitle, 120),
    lyricsPreview: clampOptionalString(lyricsText, 5000),
    promptPreview: clampOptionalString(promptText, 1500),
    audioGenerated: Boolean(audioGenerated),
    savedToVault: Boolean(savedToVault),
    updatedAt: serverTimestamp(),
  };

  if (isSessionCreatedLocally(sessionId)) {
    try {
      await updateDoc(doc(db, 'liveSessions', sessionId), mutableFields);
      return sessionId;
    } catch {
      // Document may have been cleared by teacher; rotate to a fresh sessionId and create
      const freshId = rotateTabletSessionId();
      await setDoc(doc(db, 'liveSessions', freshId), {
        ...mutableFields,
        sessionId: freshId,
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
      createdAt: serverTimestamp(),
    });
    markSessionCreatedLocally(sessionId);
    return sessionId;
  } catch {
    // If document already existed from an earlier session, try update or rotate
    const freshId = rotateTabletSessionId();
    try {
      await setDoc(doc(db, 'liveSessions', freshId), {
        ...mutableFields,
        sessionId: freshId,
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
  const q = query(collection(db, path), orderBy('updatedAt', 'desc'));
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

export async function saveSubmissionToCloud(params: {
  formData: SongFormData;
  lyrics: string;
  aiPrompt: string;
  audioResult: GeneratedAudioResult;
  draftCount?: number;
}): Promise<{ id: string }> {
  const { formData, lyrics, aiPrompt, audioResult, draftCount = 1 } = params;
  const submissionId = generateSafeId('sub');

  const { base64, mimeType } = await extractAudioBase64AndMime(
    audioResult.audioUrl,
    audioResult.mimeType || 'audio/mpeg'
  );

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

  const sanitizedInstruments = formData.instruments
    .filter((item) => ALLOWED_INSTRUMENTS.has(item))
    .slice(0, 3);

  const clampedDraftCount = Math.min(3, Math.max(1, Math.round(draftCount)));
  const safeMimeType = clampString(mimeType, 60, 'audio/mpeg');

  const submissionPayload = {
    studentClass: formData.studentClass,
    groupName: clampString(formData.groupName, 80, 'Our Group'),
    groupMembers: clampString(formData.groupMembers, 200, 'Students'),
    songTitle: clampString(formData.songTitle, 120, 'Untitled Song'),
    lyrics: clampString(lyrics, 5000, 'Lyrics pending'),
    aiPrompt: clampString(aiPrompt, 1500, 'Song prompt'),
    character: clampString(formData.character, 40, 'Dog'),
    setting: clampString(formData.setting, 60, 'On the Road to Bremen'),
    feeling: clampString(formData.feeling, 40, 'Happy'),
    genre: clampString(formData.genre, 40, 'pop'),
    tempo: clampString(formData.tempo, 20, 'medium'),
    vocalStyle: clampString(formData.vocalStyle, 40, 'Kids Choir'),
    instruments: sanitizedInstruments,
    audioSource: audioResult.source,
    audioMimeType: safeMimeType.startsWith('audio/') ? safeMimeType : 'audio/mpeg',
    chunkCount: chunks.length,
    draftCount: clampedDraftCount,
    createdAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  const submissionRef = doc(db, 'submissions', submissionId);
  batch.set(submissionRef, submissionPayload);

  chunks.forEach((chunkData, index) => {
    const chunkId = `chunk_${String(index).padStart(2, '0')}`;
    const chunkRef = doc(db, 'submissions', submissionId, 'audioChunks', chunkId);
    batch.set(chunkRef, {
      submissionId,
      chunkIndex: index,
      data: chunkData,
      createdAt: serverTimestamp(),
    });
  });

  const submissionPath = `submissions/${submissionId}`;
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, submissionPath);
  }

  return { id: submissionId };
}

export async function fetchSubmissionAudioUrl(submission: SavedSubmission): Promise<string> {
  if (submission.audioUrl && submission.audioUrl.startsWith('https://')) {
    return submission.audioUrl;
  }

  const chunksPath = `submissions/${submission.id}/audioChunks`;
  try {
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

    if (
      typeof submission.chunkCount === 'number' &&
      orderedChunks.length !== submission.chunkCount
    ) {
      throw new Error(
        `Audio data is incomplete (${orderedChunks.length}/${submission.chunkCount} chunks).`
      );
    }

    for (let i = 0; i < orderedChunks.length; i++) {
      if (orderedChunks[i].chunkIndex !== i || !orderedChunks[i].data) {
        throw new Error(`Audio chunk ${i} is missing or out of order.`);
      }
    }

    const combinedBase64 = orderedChunks.map((c) => c.data).join('');
    const bytes = base64ToUint8Array(combinedBase64);
    const blob = new Blob([bytes], {
      type: submission.audioMimeType || 'audio/mpeg',
    });
    return URL.createObjectURL(blob);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('No audio chunks') ||
        error.message.includes('Audio data is incomplete') ||
        error.message.includes('Audio chunk'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, chunksPath);
  }
}

export function subscribeToSubmissions(
  onUpdate: (items: SavedSubmission[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'submissions';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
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
