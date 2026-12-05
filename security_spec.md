# Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. A `Submission` must strictly contain only the allowlisted fields defined in `firebase-blueprint.json` with bounded string lengths (`lyrics <= 5000`, `aiPrompt <= 1500`, `songTitle <= 120`, `audioMimeType <= 60`, `setting <= 60`, `tempo <= 20`, `vocalStyle <= 40`), `instruments.size() <= 3` from the 12-instrument allowlist, `chunkCount` in `1..20`, and `draftCount` in `1..3`.
2. `createdAt` on `Submission`, `AudioChunk`, and `LiveSession` must equal `request.time` (server timestamp) at creation, and remain immutable on update.
3. `AudioChunk` documents cannot be orphaned: `submissionId` must match the parent `{submissionId}` path variable, `chunkIndex` must be in `0..19` and strictly less than the parent submission's `chunkCount`, and the parent `/submissions/{submissionId}` document must exist after the atomic batch write (`existsAfter` / `getAfter`).
4. A `LiveSession` document must strictly match its `{sessionId}` path ID, enforce bounded string/array lengths, keep `createdAt` and `sessionId` immutable on update, and enforce `updatedAt == request.time`.
5. Only verified Teacher Admins (`isAdmin()`) may `get`, `list`, `update`, or `delete` submissions, audio chunks, read/list/delete live student screens, or write `/classroomConfig/global`—preventing any student tablet from reading, scraping, modifying, or deleting another group's work or triggering a classroom-wide reset.
6. Student tablets may atomically `create` new `Submission` + `AudioChunk` records, `create`/`update` their own `LiveSession` document (strictly validated by schema and bounds), and `get` `/classroomConfig/global` (single document containing only `resetNonce` and `updatedAt`, zero PII) without requiring every 8-year-old student to sign into a personal Google account.

## 2. Dirty Dozen Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Shadow Field Injection**: Creating a `Submission`, `LiveSession`, or `ClassroomConfig` with extra field `isAdmin: true` or `verified: true`.
2. **Oversized Lyrics / Denial of Wallet**: Creating or updating a `Submission` or `LiveSession` with a 100 KB `lyrics` / `lyricsPreview` string (`> 5000`).
3. **Invalid Document ID Poisoning**: Creating `/submissions/bad$id..`, `/liveSessions/bad$id..`, or writing `/classroomConfig/otherDoc`, or a 300-char ID.
4. **Unbounded or Unknown Instruments Array**: Creating a `Submission` or `LiveSession` with 10 instruments (`> 3`) or an unlisted instrument string.
5. **Timestamp Forgery**: Creating/updating `Submission`, `LiveSession`, or `ClassroomConfig` with a past/future `createdAt` or `updatedAt` instead of `request.time`, or mutating `createdAt` on a `LiveSession` update.
6. **Orphaned Audio Chunk**: Creating an `AudioChunk` for a non-existent `submissionId` or mismatched `submissionId` field.
7. **Oversized Audio Chunk**: Creating an `AudioChunk` with `data.size() > 500000` or `chunkIndex >= 20`.
8. **Unauthorized List Scraping**: Any non-admin client running `getDocs(collection(db, 'submissions'))`, listing `audioChunks`, listing `classroomConfig`, or running `getDocs(collection(db, 'liveSessions'))`.
9. **Unauthorized Single Get**: Any non-admin client running `getDoc(doc(db, 'submissions', id))` or `getDoc(doc(db, 'liveSessions', id))`.
10. **Unauthorized Update**: Any non-admin client attempting to edit a `Submission`, mutate an `AudioChunk`, mutate `sessionId` on a `LiveSession`, or modify `/classroomConfig/global`.
11. **Unauthorized Delete**: Any non-admin client attempting to delete a submission, audio chunk, live session, or classroomConfig.
12. **Unverified Email Spoof**: A signed-in user with `email == 'jamesiscairns@gmail.com'` or `email == 'james@ymtcps.edu.hk'` but `email_verified == false` attempting to read/delete submissions or live sessions, write `classroomConfig`, or self-escalate `/admins/{uid}`.

