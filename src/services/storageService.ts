import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import {
  ActivityLogItem,
  AppState,
  AuthState,
  ExerciseItem,
  HomeworkMeta,
  MaterialFormat,
  MaterialItem,
  MaterialType,
  Participant,
  PracticeRoom,
  ScheduleSlot,
  Submission,
  SubmissionAnswerData,
  SupabaseConfig,
  SupabaseTeacherRow,
  UserAccount,
  WeeklyScheduleMap,
} from '../types';
import {
  DEFAULT_WEEKLY_LESSONS,
  DEFAULT_WEEKLY_SCHEDULE,
  PRESET_ACCOUNTS,
  detectMaterialFormat,
  extractBaseRoomKey,
  getMaterialSectionKey,
  sanitizeMaterialUrl,
} from '../data/sparkleCurriculum';
import { SUPABASE_SEED_SNAPSHOT } from '../data/supabaseSeedSnapshot';
import { dailyBandwidthGuard } from '../utils/bandwidthGuard';
import { WebRtcSignalMessage } from '../utils/webrtcScreenShare';

const DATA_STORAGE_KEY = 'sparkle_teacher_toan6_v2_data';
const ACCOUNTS_STORAGE_KEY = 'sparkle_teacher_accounts_v3';
const AUTH_STORAGE_KEY = 'sparkle_teacher_auth_v3';
const SUPABASE_CFG_KEY = 'sparkle_teacher_supabase_cfg_v1';
const WEEKLY_LESSONS_KEY = 'sparkle_weekly_lessons_v1';
const WEEKLY_SCHEDULES_KEY = 'sparkle_weekly_schedules_v1';

const IDB_NAME = 'SparkleTeacherMath6DB';
const IDB_STORE = 'file_blobs';
const IDB_VERSION = 1;

export const DEFAULT_SUPABASE_CONFIG: SupabaseConfig = {
  url: 'https://qszwqiyppioufaohauen.supabase.co',
  anonKey:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFzendxaXlwcGlvdWZhb2hhdWVuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ5MzI1MDgsImV4cCI6MjExMDUwODUwOH0.Q1R-M5dOnc0ipp3SfSUutF5FniLAkFPEJdmdj0nKBro',
  bucket: 'sparkle-materials',
};

export const SUPABASE_MIGRATION_SQL = `-- SPARKLE ADMIN & TEACHER RBAC MIGRATION (Non-destructive)
CREATE TABLE IF NOT EXISTS public.lessons (
  id TEXT PRIMARY KEY,
  lesson_number INT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  topic_id TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.teachers (
  id TEXT PRIMARY KEY,
  teacher_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'teacher' CHECK (role IN ('admin', 'teacher')),
  pin_hash TEXT NOT NULL,
  status TEXT DEFAULT 'active'
);
ALTER TABLE public.teachers ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'teacher';

CREATE TABLE IF NOT EXISTS public.lesson_materials (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  material_type TEXT NOT NULL CHECK (material_type IN ('lecture', 'homework')),
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_url TEXT,
  storage_path TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.practice_rooms (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  room_number INT NOT NULL CHECK (room_number BETWEEN 1 AND 5),
  teacher_id TEXT NOT NULL REFERENCES public.teachers(id),
  room_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  allow_rejoin BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  opened_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  UNIQUE(lesson_id, room_number, teacher_id)
);

CREATE TABLE IF NOT EXISTS public.room_participants (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES public.practice_rooms(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL,
  student_name TEXT,
  session_token_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  joined_at TIMESTAMPTZ DEFAULT now(),
  last_seen_at TIMESTAMPTZ DEFAULT now(),
  removed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.exercises (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES public.practice_rooms(id) ON DELETE CASCADE,
  exercise_title TEXT NOT NULL,
  exercise_url TEXT,
  exercise_type TEXT NOT NULL,
  answer_key TEXT,
  max_score NUMERIC DEFAULT 10,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.student_submissions (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES public.practice_rooms(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL,
  exercise_id TEXT NOT NULL REFERENCES public.exercises(id) ON DELETE CASCADE,
  answer_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  auto_score NUMERIC,
  teacher_score NUMERIC,
  teacher_feedback TEXT,
  submitted_at TIMESTAMPTZ DEFAULT now(),
  graded_at TIMESTAMPTZ,
  graded_by TEXT REFERENCES public.teachers(id),
  status TEXT NOT NULL DEFAULT 'submitted'
);

ALTER PUBLICATION supabase_realtime ADD TABLE public.practice_rooms, public.room_participants, public.student_submissions;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'exercises'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.exercises;
  END IF;
END $$;`;

export const GAME_ROOM_SQL_PATCH = `ALTER TABLE public.practice_rooms DROP CONSTRAINT IF EXISTS practice_rooms_room_number_check;
ALTER TABLE public.practice_rooms ADD CONSTRAINT practice_rooms_room_number_check CHECK (room_number BETWEEN 1 AND 5);`;

export const SUPABASE_PROFILES_SYNC_SQL = `-- ĐỒNG BỘ TỰ ĐỘNG AUTH.USERS -> PUBLIC.PROFILES & QUYỀN ADMIN QUẢN LÝ GIÁO VIÊN
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'display_title'), ''),
    split_part(COALESCE(NEW.email, ''), '@', 1),
    'Giáo viên'
  );
  v_username text := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'username'), ''),
    split_part(COALESCE(NEW.email, ''), '@', 1)
  );
  v_initials text := UPPER(LEFT(REGEXP_REPLACE(v_name, '\\s+', '', 'g'), 2));
BEGIN
  INSERT INTO public.profiles (id, full_name, username, email, avatar_initials, status, created_at, updated_at)
  VALUES (NEW.id, v_name, v_username, NEW.email, COALESCE(NULLIF(v_initials, ''), 'GV'), 'active', now(), now())
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = COALESCE(EXCLUDED.email, public.profiles.email),
    updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_sync_profile ON auth.users;
CREATE TRIGGER on_auth_user_created_sync_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Tự động khôi phục các tài khoản giáo viên đã tạo trước đó chưa có trong public.profiles
INSERT INTO public.profiles (id, full_name, username, email, avatar_initials, status, created_at, updated_at)
SELECT
  u.id,
  COALESCE(
    NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(u.raw_user_meta_data->>'display_title'), ''),
    split_part(COALESCE(u.email, ''), '@', 1),
    'Giáo viên'
  ),
  split_part(COALESCE(u.email, ''), '@', 1),
  u.email,
  UPPER(LEFT(COALESCE(NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''), u.email, 'GV'), 2)),
  'active',
  COALESCE(u.created_at, now()),
  now()
FROM auth.users u
JOIN public.user_roles ur ON ur.user_id = u.id
ON CONFLICT (id) DO NOTHING;

-- Cho phép Admin trực tiếp thêm/cập nhật/xóa hồ sơ trong public.profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'admin_manage_profiles'
  ) THEN
    CREATE POLICY admin_manage_profiles ON public.profiles
      FOR ALL TO authenticated
      USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'))
      WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'));
  END IF;
END $$;`;

// =========================================================================
// IndexedDB Blob Storage
// =========================================================================
let dbPromise: Promise<IDBDatabase> | null = null;

function openBlobDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !('indexedDB' in window)) {
        reject(new Error('Trình duyệt không hỗ trợ IndexedDB'));
        return;
      }
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

export async function saveFileBlob(blobKey: string, blob: Blob): Promise<boolean> {
  try {
    const db = await openBlobDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, blobKey);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB save failed:', err);
    return false;
  }
}

export async function getFileBlob(blobKey: string): Promise<Blob | null> {
  try {
    const db = await openBlobDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(blobKey);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteFileBlob(blobKey: string): Promise<boolean> {
  try {
    const db = await openBlobDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(blobKey);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

export async function clearAllFileBlobs(): Promise<boolean> {
  try {
    const db = await openBlobDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

// =========================================================================
// AppState & LocalStorage Persistence (Seeded from Supabase Snapshot)
// =========================================================================
function cloneSeedSnapshot(homeworkMetaOverride?: Record<string, HomeworkMeta>): AppState {
  return {
    materials: SUPABASE_SEED_SNAPSHOT.materials.map((m) => ({
      ...m,
      sectionKey: getMaterialSectionKey(m),
      url: sanitizeMaterialUrl(m.url),
    })),
    homeworkMeta: { ...SUPABASE_SEED_SNAPSHOT.homeworkMeta, ...(homeworkMetaOverride || {}) },
    practiceRooms: Object.fromEntries(
      Object.entries(SUPABASE_SEED_SNAPSHOT.practiceRooms).map(([k, r]) => [k, { ...r }])
    ),
    exercises: SUPABASE_SEED_SNAPSHOT.exercises.map((e) => ({
      ...e,
      url: sanitizeMaterialUrl(e.url),
    })),
    participants: SUPABASE_SEED_SNAPSHOT.participants.map((p) => ({ ...p })),
    submissions: SUPABASE_SEED_SNAPSHOT.submissions.map((s) => ({ ...s })),
  };
}

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(DATA_STORAGE_KEY);
    if (!raw) return cloneSeedSnapshot();
    const parsed = JSON.parse(raw);
    const hwMeta =
      parsed.homeworkMeta && typeof parsed.homeworkMeta === 'object'
        ? (parsed.homeworkMeta as Record<string, HomeworkMeta>)
        : {};
    const mats = Array.isArray(parsed.materials) ? (parsed.materials as MaterialItem[]) : [];
    const rooms =
      parsed.practiceRooms && typeof parsed.practiceRooms === 'object'
        ? (parsed.practiceRooms as Record<string, PracticeRoom>)
        : {};
    const exs = Array.isArray(parsed.exercises) ? (parsed.exercises as ExerciseItem[]) : [];

    // Upgrade empty legacy local caches automatically with the bundled Supabase seed snapshot
    if (mats.length === 0 && exs.length === 0 && Object.keys(rooms).length === 0) {
      return cloneSeedSnapshot(hwMeta);
    }

    return {
      materials: mats
        .filter((m) => !isInternalConfigMaterialId(String(m?.id || '')))
        .map((m) => ({
          ...m,
          sectionKey: getMaterialSectionKey(m),
          url: sanitizeMaterialUrl(m.url || ''),
        })),
      homeworkMeta: hwMeta,
      practiceRooms: rooms,
      exercises: exs.map((e) => ({
        ...e,
        url: sanitizeMaterialUrl(e.url || ''),
      })),
      participants: Array.isArray(parsed.participants) ? parsed.participants : [],
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
    };
  } catch {
    return cloneSeedSnapshot();
  }
}

let pendingSaveState: AppState | null = null;
let saveAppStateTimer: number | null = null;
let saveFlushHooked = false;

function writeAppStateNow(state: AppState): void {
  try {
    const slimParticipants = state.participants.map(
      ({ latestCanvasUrl: _c, latestIframeUrl: _i, latestPhotoUrl: _p, livePhotos: _lp, ...rest }) =>
        rest
    );
    localStorage.setItem(
      DATA_STORAGE_KEY,
      JSON.stringify({
        materials: state.materials,
        homeworkMeta: state.homeworkMeta,
        practiceRooms: state.practiceRooms,
        exercises: state.exercises,
        participants: slimParticipants,
        submissions: state.submissions,
      })
    );
  } catch {
    // Storage quota exceeded - keep running in memory
  }
}

export function flushSaveAppState(): void {
  if (saveAppStateTimer !== null) {
    window.clearTimeout(saveAppStateTimer);
    saveAppStateTimer = null;
  }
  if (pendingSaveState) {
    const toWrite = pendingSaveState;
    pendingSaveState = null;
    writeAppStateNow(toWrite);
  }
}

export function saveAppState(state: AppState): void {
  pendingSaveState = state;
  if (typeof window === 'undefined') {
    writeAppStateNow(state);
    pendingSaveState = null;
    return;
  }
  if (!saveFlushHooked) {
    saveFlushHooked = true;
    window.addEventListener('beforeunload', flushSaveAppState);
    window.addEventListener('pagehide', flushSaveAppState);
  }
  if (saveAppStateTimer !== null) {
    window.clearTimeout(saveAppStateTimer);
  }
  // Debounce localStorage serialization by 1.5s to eliminate UI lag during live updates
  saveAppStateTimer = window.setTimeout(() => {
    saveAppStateTimer = null;
    if (pendingSaveState) {
      const toWrite = pendingSaveState;
      pendingSaveState = null;
      writeAppStateNow(toWrite);
    }
  }, 1500);
}

export function loadAccounts(): UserAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback
  }
  return PRESET_ACCOUNTS.map((a) => ({ ...a }));
}

export function saveAccounts(accounts: UserAccount[]): void {
  try {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore
  }
}

export function loadAuthState(): AuthState {
  return { teacherId: '', authenticated: false, isSupabaseSession: false };
}

export function saveAuthState(auth: AuthState): void {
  try {
    if (!auth.authenticated || !auth.isSupabaseSession) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return;
    }
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
  } catch {
    // Ignore
  }
}

export function clearAuthState(): void {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function loadSupabaseConfig(): SupabaseConfig {
  try {
    const raw = localStorage.getItem(SUPABASE_CFG_KEY);
    if (!raw) return { ...DEFAULT_SUPABASE_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      url: parsed.url || DEFAULT_SUPABASE_CONFIG.url,
      anonKey: parsed.anonKey || DEFAULT_SUPABASE_CONFIG.anonKey,
      bucket: parsed.bucket || DEFAULT_SUPABASE_CONFIG.bucket,
    };
  } catch {
    return { ...DEFAULT_SUPABASE_CONFIG };
  }
}

export function saveSupabaseConfig(cfg: SupabaseConfig): void {
  try {
    localStorage.setItem(SUPABASE_CFG_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore
  }
}

export function loadWeeklyLessons(): number[] {
  try {
    const raw = localStorage.getItem(WEEKLY_LESSONS_KEY);
    if (raw) {
      const arr = JSON.parse(raw)
        .map(Number)
        .filter((n: number) => n >= 47 && n <= 94);
      if (arr.length > 0) return arr;
    }
  } catch {
    // Ignore
  }
  return [...DEFAULT_WEEKLY_LESSONS];
}

export function saveWeeklyLessons(nums: number[]): void {
  try {
    localStorage.setItem(WEEKLY_LESSONS_KEY, JSON.stringify(nums));
  } catch {
    // Ignore
  }
}

function sanitizeSafeClassInUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'classin:'
    ) {
      return trimmed;
    }
  } catch {
    // Reject invalid URLs
  }
  return undefined;
}

function parseSlotSortMinutes(timeStr: string): [number, number] {
  const matches = timeStr.match(/(\d{1,2})\s*[:hH]\s*(\d{2})/g);
  if (!matches || matches.length === 0) return [9999, 9999];
  const toMin = (token: string) => {
    const m = token.match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
    if (!m) return 9999;
    return Number(m[1]) * 60 + Number(m[2]);
  };
  const start = toMin(matches[0]);
  const end = matches.length > 1 ? toMin(matches[1]) : start;
  return [start, end];
}

export function normalizeWeeklySchedule(raw: unknown): WeeklyScheduleMap {
  const result: WeeklyScheduleMap = {};
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  [0, 1, 2, 3, 4, 5, 6].forEach((day) => {
    const list = Array.isArray(src[day]) ? (src[day] as Array<Record<string, unknown>>) : [];
    result[day] = list
      .map((slot) => ({
        time: String(slot.time || '').trim(),
        classes: Array.isArray(slot.classes)
          ? slot.classes.map((c) => String(c).trim()).filter(Boolean)
          : [],
        teacher: slot.teacher ? String(slot.teacher) : undefined,
        room: slot.room ? String(slot.room) : undefined,
        type: slot.type ? String(slot.type) : undefined,
        classInUrl: sanitizeSafeClassInUrl(slot.classInUrl),
        classInCourseId: slot.classInCourseId ? String(slot.classInCourseId).trim() : undefined,
        classInClassId: slot.classInClassId ? String(slot.classInClassId).trim() : undefined,
        classInTeacherPhone: slot.classInTeacherPhone
          ? String(slot.classInTeacherPhone).trim()
          : undefined,
        syncedFromClassIn: slot.syncedFromClassIn ? true : undefined,
      }))
      .sort((a, b) => {
        const [aStart, aEnd] = parseSlotSortMinutes(a.time);
        const [bStart, bEnd] = parseSlotSortMinutes(b.time);
        if (aStart !== bStart) return aStart - bStart;
        if (aEnd !== bEnd) return aEnd - bEnd;
        return a.classes.join(',').localeCompare(b.classes.join(','), 'vi');
      });
  });
  return result;
}

export function loadWeeklySchedule(): WeeklyScheduleMap {
  try {
    const raw = localStorage.getItem(WEEKLY_SCHEDULES_KEY);
    if (raw) {
      return normalizeWeeklySchedule(JSON.parse(raw));
    }
  } catch {
    // Ignore
  }
  return normalizeWeeklySchedule(DEFAULT_WEEKLY_SCHEDULE);
}

export function saveWeeklySchedule(schedule: WeeklyScheduleMap): void {
  try {
    localStorage.setItem(WEEKLY_SCHEDULES_KEY, JSON.stringify(normalizeWeeklySchedule(schedule)));
  } catch {
    // Ignore
  }
}

// =========================================================================
// Supabase Row Mappers
// =========================================================================
type DbRecord = Record<string, unknown>;

export function mapPracticeRoomRow(r: DbRecord): PracticeRoom {
  const teacherId = String(r.teacher_id || 'shared');
  const lessonId = String(r.lesson_id || '');
  const roomNumber = Number(r.room_number || 1);
  const id = String(r.id || `${lessonId}__r${roomNumber}__${teacherId}`);
  const rawStatus = String(r.status || 'draft');
  const status: PracticeRoom['status'] =
    rawStatus === 'open' || rawStatus === 'closed' ? rawStatus : 'draft';
  const openedAt = r.opened_at ? String(r.opened_at) : null;
  const closedAt = r.closed_at ? String(r.closed_at) : null;
  const openedMs = openedAt ? Date.parse(openedAt) : NaN;
  const autoCloseAt =
    status === 'open' && Number.isFinite(openedMs)
      ? new Date(openedMs + 15 * 60 * 1000).toISOString()
      : null;
  return {
    id,
    lessonId,
    roomNumber,
    teacherId,
    roomCode: String(r.room_code || ''),
    status,
    allowRejoin: r.allow_rejoin !== false,
    createdAt: r.created_at ? String(r.created_at) : null,
    openedAt,
    closedAt,
    autoCloseAt,
  };
}

export function mapMaterialRow(m: DbRecord, prev?: MaterialItem): MaterialItem {
  const id = String(m.id || '');
  const materialType = ((m.material_type as MaterialType) || prev?.materialType || 'lecture') as MaterialType;
  const fileUrl = sanitizeMaterialUrl(String(m.file_url ?? m.url ?? ''));
  const title = String(m.file_name ?? m.title ?? '');
  const storagePath = (m.storage_path ?? m.blobKey ?? null) as string | null;
  const rawFormat = String(m.file_type ?? m.format ?? '');
  const format = (rawFormat || detectMaterialFormat(fileUrl || title)) as MaterialFormat;
  return {
    ...prev,
    id,
    lessonId: String(m.lesson_id ?? m.lessonId ?? ''),
    sectionKey: getMaterialSectionKey({ id, sectionKey: prev?.sectionKey, materialType }),
    materialType,
    title,
    format,
    sourceType: storagePath ? 'file' : fileUrl ? 'link' : prev?.sourceType || 'link',
    blobKey: storagePath,
    url: fileUrl,
    updatedAt: String(m.updated_at || m.created_at || prev?.updatedAt || new Date().toISOString()),
  };
}

export function mapExerciseRow(ex: DbRecord, prev?: ExerciseItem): ExerciseItem {
  const url = sanitizeMaterialUrl(String(ex.exercise_url ?? ex.url ?? ''));
  const rawFmt = String(ex.exercise_type ?? ex.format ?? 'html');
  const format = (rawFmt || 'html') as ExerciseItem['format'];
  return {
    ...prev,
    id: String(ex.id || ''),
    roomId: String(ex.room_id ?? ex.roomId ?? ''),
    title: String(ex.exercise_title ?? ex.title ?? 'Bài tập'),
    url,
    format,
    answerKey: String(ex.answer_key ?? ex.answerKey ?? ''),
    maxScore: Number(ex.max_score ?? ex.maxScore ?? 10),
    sourceType: prev?.sourceType || 'link',
    updatedAt: String(ex.created_at || ex.updatedAt || prev?.updatedAt || new Date().toISOString()),
  };
}

export function mapParticipantRow(p: DbRecord, prev?: Participant): Participant {
  const rawStatus = String(p.status || 'active');
  const status: Participant['status'] =
    rawStatus === 'submitted' || rawStatus === 'graded' || rawStatus === 'removed'
      ? rawStatus
      : 'active';
  return {
    ...prev,
    id: String(p.id || ''),
    roomId: String(p.room_id || ''),
    studentId: String(p.student_id || ''),
    studentName: String(p.student_name || p.student_id || ''),
    sessionTokenHash: p.session_token_hash ? String(p.session_token_hash) : prev?.sessionTokenHash,
    status,
    joinedAt: String(p.joined_at || prev?.joinedAt || new Date().toISOString()),
    lastSeenAt: String(p.last_seen_at || prev?.lastSeenAt || new Date().toISOString()),
    removedAt: p.removed_at ? String(p.removed_at) : null,
  };
}

export function mapSubmissionRow(s: DbRecord, prev?: Submission): Submission {
  const rawAns = (s.answer_data && typeof s.answer_data === 'object' ? s.answer_data : {}) as Record<
    string,
    unknown
  >;
  const answerData: SubmissionAnswerData = {
    text: typeof rawAns.text === 'string' ? rawAns.text : undefined,
    textAnswer:
      typeof rawAns.textAnswer === 'string'
        ? rawAns.textAnswer
        : typeof rawAns.text === 'string'
        ? rawAns.text
        : undefined,
    photoDataUrl: typeof rawAns.photoDataUrl === 'string' ? rawAns.photoDataUrl : null,
    canvasDataUrl:
      typeof rawAns.canvasDataUrl === 'string'
        ? rawAns.canvasDataUrl
        : typeof rawAns.photoDataUrl === 'string'
        ? rawAns.photoDataUrl
        : undefined,
    iframeSnapshotUrl:
      typeof rawAns.iframeSnapshotUrl === 'string' ? rawAns.iframeSnapshotUrl : undefined,
    liveFields:
      rawAns.liveFields && typeof rawAns.liveFields === 'object'
        ? (rawAns.liveFields as Record<string, string>)
        : undefined,
    quizAnswers:
      rawAns.quizAnswers && typeof rawAns.quizAnswers === 'object'
        ? (rawAns.quizAnswers as Record<string, string>)
        : undefined,
    source: typeof rawAns.source === 'string' ? rawAns.source : undefined,
    note: typeof rawAns.note === 'string' ? rawAns.note : undefined,
  };
  const rawStatus = String(s.status || 'submitted');
  return {
    ...prev,
    id: String(s.id || ''),
    roomId: String(s.room_id || ''),
    studentId: String(s.student_id || ''),
    exerciseId: String(s.exercise_id || ''),
    answerData,
    autoScore: typeof s.auto_score === 'number' ? s.auto_score : s.auto_score != null ? Number(s.auto_score) : null,
    teacherScore:
      typeof s.teacher_score === 'number'
        ? s.teacher_score
        : s.teacher_score != null
        ? Number(s.teacher_score)
        : null,
    teacherFeedback: String(s.teacher_feedback || ''),
    submittedAt: String(s.submitted_at || prev?.submittedAt || new Date().toISOString()),
    gradedAt: s.graded_at ? String(s.graded_at) : null,
    gradedBy: s.graded_by ? String(s.graded_by) : null,
    status: rawStatus === 'graded' ? 'graded' : 'submitted',
  };
}

// =========================================================================
// Realtime Events & Supabase Service
// =========================================================================
export interface RealtimePayload {
  type:
    | 'state_sync'
    | 'room_updated'
    | 'participant_joined'
    | 'participant_heartbeat'
    | 'participant_removed'
    | 'submission_added'
    | 'submission_graded'
    | 'exercise_added'
    | 'student_live_progress'
    | 'teacher_sync_request'
    | 'teacher_focus_student'
    | 'room_economy_mode'
    | 'room_status_changed'
    | 'data_sync'
    | 'webrtc_signal';
  roomId?: string;
  senderId?: string;
  payload?: unknown;
}

export const WEEKLY_LESSONS_RECORD_ID = '__sparkle_weekly_lessons__';
export const HOMEWORK_META_RECORD_ID = '__sparkle_homework_meta__';

function isInternalConfigMaterialId(id: string): boolean {
  return id === WEEKLY_LESSONS_RECORD_ID || id === HOMEWORK_META_RECORD_ID;
}

function parseWeeklyLessonsFromDbRow(row: DbRecord | null | undefined): number[] | null {
  if (!row) return null;
  const candidates = [String(row.file_url ?? '').trim(), String(row.file_name ?? '').trim()].filter(
    Boolean
  );
  for (const raw of candidates) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const clean = parsed
          .map((n) => Number(n))
          .filter((n) => Number.isInteger(n) && n >= 47 && n <= 94);
        if (clean.length > 0) return Array.from(new Set(clean));
      }
    } catch {
      // Fallback comma-separated or URL query format
      const clean = raw
        .split(/[^0-9]+/)
        .map((s) => Number(s))
        .filter((n) => Number.isInteger(n) && n >= 47 && n <= 94);
      if (clean.length > 0) return Array.from(new Set(clean));
    }
  }
  return null;
}

function parseHomeworkMetaFromDbRow(
  row: DbRecord | null | undefined
): Record<string, HomeworkMeta> | null {
  if (!row) return null;
  const raw = String(row.file_url ?? '').trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, HomeworkMeta>;
    }
  } catch {
    // Ignore malformed JSON
  }
  return null;
}

export interface SupabaseSyncBundle {
  materials?: MaterialItem[];
  homeworkMeta?: Record<string, HomeworkMeta>;
  exercises?: ExerciseItem[];
  practiceRooms?: Record<string, PracticeRoom>;
  participants?: Participant[];
  submissions?: Submission[];
  accounts?: UserAccount[];
  schedules?: WeeklyScheduleMap;
  weeklyLessons?: number[];
  syncedAt: string;
}

export interface AdminRealtimeCallbacks {
  onPracticeRoomChange?: (eventType: string, row: PracticeRoom | null, oldId?: string) => void;
  onParticipantChange?: (eventType: string, row: Participant | null, oldId?: string) => void;
  onSubmissionChange?: (eventType: string, row: Submission | null, oldId?: string) => void;
  onExerciseChange?: (eventType: string, row: ExerciseItem | null, oldId?: string) => void;
  onMaterialChange?: (eventType: string, row: MaterialItem | null, oldId?: string) => void;
  onWeeklyLessonsChange?: (nums: number[]) => void;
  onHomeworkMetaChange?: (metaMap: Record<string, HomeworkMeta>) => void;
  onScheduleChange?: () => void;
  onBroadcastEvent?: (eventType: string, payload: Record<string, unknown>) => void;
  onStatusChange?: (status: string) => void;
}

export interface RoomCtrlCallbacks {
  onRoomStatusChanged?: (roomId: string, roomCode: string, status: PracticeRoom['status']) => void;
  onBroadcastEvent?: (eventType: string, payload: Record<string, unknown>) => void;
}

class SparkleRealtimeService {
  private bc: BroadcastChannel | null = null;
  private listeners = new Set<(event: RealtimePayload) => void>();
  private webrtcListeners = new Set<(msg: WebRtcSignalMessage) => void>();
  private client: SupabaseClient | null = null;
  private clientSig = '';

  private adminChannel: RealtimeChannel | null = null;
  private adminChannelReady = false;
  private adminBroadcastQueue: Array<{
    eventType: string;
    payload: Record<string, unknown>;
    ts: number;
  }> = [];
  private activeTeacherRoomId: string | null = null;
  private roomCtrlChannels = new Map<
    string,
    {
      ch: RealtimeChannel;
      ready: boolean;
      callbacks?: RoomCtrlCallbacks;
      queue: Array<{ eventType: string; payload: Record<string, unknown>; ts: number }>;
    }
  >();
  private studentLiveChannels = new Map<
    string,
    { ch: RealtimeChannel; roomId: string; studentId: string; ready: boolean; pendingLatest: Record<string, unknown> | null }
  >();
  private lastFullSyncAt = 0;
  private lastSyncError = '';

  constructor() {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      this.bc = new BroadcastChannel('sparkle_teacher_realtime_v2');
      this.bc.onmessage = (ev) => {
        if (ev.data) {
          const data = ev.data as RealtimePayload;
          if (data.type === 'webrtc_signal' && data.payload) {
            this.emitWebRtcSignal(data.payload as WebRtcSignalMessage);
          }
          this.listeners.forEach((cb) => {
            try {
              cb(data);
            } catch {
              // Ignore listener errors
            }
          });
        }
      };
    }
  }

  private emitWebRtcSignal(msg: WebRtcSignalMessage): void {
    this.webrtcListeners.forEach((cb) => {
      try {
        cb(msg);
      } catch {
        // Ignore listener errors
      }
    });
  }

  subscribe(cb: (event: RealtimePayload) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  subscribeWebRtcSignals(cb: (msg: WebRtcSignalMessage) => void): () => void {
    this.webrtcListeners.add(cb);
    return () => this.webrtcListeners.delete(cb);
  }

  broadcast(event: RealtimePayload): void {
    try {
      this.bc?.postMessage(event);
    } catch {
      // Ignore
    }
  }

  getLastError(): string {
    return this.lastSyncError;
  }

  getSupabaseClient(cfg?: SupabaseConfig, isStudentMode = false): SupabaseClient | null {
    const config = cfg || loadSupabaseConfig();
    const cleanUrl = String(config.url || '').trim().replace(/\/+$/, '');
    const cleanKey = String(config.anonKey || '').trim();
    if (!cleanUrl || !cleanKey) return null;

    const modeTag = isStudentMode ? 'stu' : 'staff';
    const sig = `${modeTag}|${cleanUrl}|${cleanKey}`;
    if (!this.client || this.clientSig !== sig) {
      if (this.client) {
        try {
          void this.client.removeAllChannels();
        } catch {
          // Ignore
        }
      }
      try {
        this.client = createClient(cleanUrl, cleanKey, {
          auth: isStudentMode
            ? { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
            : { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
        });
        this.clientSig = sig;
        this.adminChannel = null;
        this.adminChannelReady = false;
        this.adminBroadcastQueue = [];
        this.roomCtrlChannels.clear();
        this.studentLiveChannels.clear();
      } catch {
        return null;
      }
    }
    return this.client;
  }

  async testSupabaseConnection(cfg: SupabaseConfig): Promise<{ ok: boolean; message: string }> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        ok: false,
        message: 'Thiết bị đang ngoại tuyến (Offline). Dữ liệu vẫn được lưu an toàn trên máy.',
      };
    }
    const client = this.getSupabaseClient(cfg);
    if (!client) {
      return { ok: false, message: 'Cấu hình Supabase URL hoặc Anon Key chưa hợp lệ.' };
    }
    try {
      const { error } = await client.from('lesson_materials').select('id').limit(1);
      if (error) {
        return {
          ok: false,
          message: `Đã kết nối máy chủ nhưng bảng chưa sẵn sàng hoặc bị giới hạn (${error.message}). Chế độ cục bộ vẫn hoạt động bình thường.`,
        };
      }
      return { ok: true, message: 'Kết nối Supabase & bảng dữ liệu SPARKLE thành công!' };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Không thể kết nối Supabase.',
      };
    }
  }

  async uploadToSupabaseStorage(file: File, path: string): Promise<string | null> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
    const cfg = loadSupabaseConfig();
    const client = this.getSupabaseClient(cfg);
    if (!client) return null;
    try {
      const { error } = await client.storage.from(cfg.bucket).upload(path, file, { upsert: true });
      if (error) return null;
      const { data } = client.storage.from(cfg.bucket).getPublicUrl(path);
      return data?.publicUrl || null;
    } catch {
      return null;
    }
  }

  // =========================================================================
  // Full & Scoped Supabase Fetches
  // =========================================================================
  async syncFromSupabase(
    force = false,
    currentAccounts: UserAccount[] = []
  ): Promise<SupabaseSyncBundle | null> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
    if (!force && this.lastFullSyncAt && Date.now() - this.lastFullSyncAt < 30000) return null;
    const client = this.getSupabaseClient();
    if (!client) return null;

    this.lastFullSyncAt = Date.now();
    try {
      // Narrow initial sync window to 14 days to stay comfortably inside Supabase Free Tier bandwidth
      const cutoffIso = new Date(Date.now() - 14 * 86400000).toISOString();
      const [roomsRes, partsRes, subsRes, exRes, matsRes, profRes, schedRes] = await Promise.all([
        client
          .from('practice_rooms')
          .select(
            'id, lesson_id, room_number, teacher_id, room_code, status, allow_rejoin, created_at, opened_at, closed_at'
          ),
        client
          .from('room_participants')
          .select(
            'id, room_id, student_id, student_name, session_token_hash, status, joined_at, last_seen_at, removed_at'
          )
          .gte('joined_at', cutoffIso)
          .limit(600),
        client
          .from('student_submissions')
          .select(
            'id, room_id, student_id, exercise_id, answer_data, auto_score, teacher_score, teacher_feedback, submitted_at, graded_at, graded_by, status'
          )
          .gte('submitted_at', cutoffIso)
          .limit(600),
        client
          .from('exercises')
          .select('id, room_id, exercise_title, exercise_url, exercise_type, answer_key, max_score, created_at'),
        client
          .from('lesson_materials')
          .select(
            'id, lesson_id, material_type, file_name, file_type, file_url, storage_path, created_at, updated_at'
          ),
        client.from('profiles').select('id, full_name, avatar_initials, status'),
        client.from('weekly_schedules').select('day_of_week, slots'),
      ]);

      const bundle: SupabaseSyncBundle = { syncedAt: new Date().toISOString() };

      if (!roomsRes.error && Array.isArray(roomsRes.data)) {
        const roomsMap: Record<string, PracticeRoom> = {};
        roomsRes.data.forEach((r) => {
          const mapped = mapPracticeRoomRow(r as DbRecord);
          roomsMap[mapped.id] = mapped;
        });
        bundle.practiceRooms = roomsMap;
      }

      if (!partsRes.error && Array.isArray(partsRes.data)) {
        bundle.participants = partsRes.data.map((p) => mapParticipantRow(p as DbRecord));
      }

      if (!subsRes.error && Array.isArray(subsRes.data)) {
        bundle.submissions = subsRes.data.map((s) => mapSubmissionRow(s as DbRecord));
      }

      if (!exRes.error && Array.isArray(exRes.data)) {
        bundle.exercises = exRes.data.map((ex) => mapExerciseRow(ex as DbRecord));
      }

      if (!matsRes.error && Array.isArray(matsRes.data)) {
        const regularMats: MaterialItem[] = [];
        matsRes.data.forEach((m) => {
          const rec = m as DbRecord;
          const recId = String(rec.id || '');
          if (recId === WEEKLY_LESSONS_RECORD_ID) {
            const parsedNums = parseWeeklyLessonsFromDbRow(rec);
            if (parsedNums) bundle.weeklyLessons = parsedNums;
          } else if (recId === HOMEWORK_META_RECORD_ID) {
            const parsedHw = parseHomeworkMetaFromDbRow(rec);
            if (parsedHw) bundle.homeworkMeta = parsedHw;
          } else {
            regularMats.push(mapMaterialRow(rec));
          }
        });
        bundle.materials = regularMats;
      }

      if (!profRes.error && Array.isArray(profRes.data) && profRes.data.length > 0) {
        const mergedAccounts = [...currentAccounts];
        profRes.data.forEach((pr) => {
          if (!pr?.id) return;
          const name = String(pr.full_name || 'Giáo viên');
          const initials = String(pr.avatar_initials || name.slice(0, 2).toUpperCase());
          const status = pr.status === 'locked' ? 'locked' : 'active';
          const idx = mergedAccounts.findIndex((a) => a.id === pr.id);
          if (idx >= 0) {
            mergedAccounts[idx] = { ...mergedAccounts[idx], name, initials, status };
          } else {
            mergedAccounts.push({
              id: String(pr.id),
              name,
              initials,
              role: 'teacher',
              status,
            });
          }
        });
        bundle.accounts = mergedAccounts;
      }

      if (!schedRes.error && Array.isArray(schedRes.data) && schedRes.data.length > 0) {
        const rawMap: Record<number, ScheduleSlot[]> = {};
        schedRes.data.forEach((row) => {
          const d = Number((row as DbRecord).day_of_week);
          const slots = (row as DbRecord).slots;
          if (!Number.isNaN(d) && Array.isArray(slots)) {
            rawMap[d] = slots as ScheduleSlot[];
          }
        });
        bundle.schedules = normalizeWeeklySchedule(rawMap);
      }

      this.lastSyncError = '';
      dailyBandwidthGuard.recordTraffic(
        'db',
        dailyBandwidthGuard.estimatePayloadBytes(bundle, false),
        true
      );
      return bundle;
    } catch (err) {
      this.lastSyncError = err instanceof Error ? err.message : 'Lỗi đồng bộ Supabase';
      return null;
    }
  }

  private lastContentSyncAt = 0;

  async syncCurriculumContentFromSupabase(
    force = false
  ): Promise<{
    materials?: MaterialItem[];
    homeworkMeta?: Record<string, HomeworkMeta>;
    exercises?: ExerciseItem[];
    weeklyLessons?: number[];
    schedules?: WeeklyScheduleMap;
  } | null> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
    if (!force && this.lastContentSyncAt && Date.now() - this.lastContentSyncAt < 15_000) {
      return null;
    }
    const client = this.getSupabaseClient();
    if (!client) return null;

    this.lastContentSyncAt = Date.now();
    try {
      const [matsRes, exRes, schedRes] = await Promise.all([
        client
          .from('lesson_materials')
          .select(
            'id, lesson_id, material_type, file_name, file_type, file_url, storage_path, created_at, updated_at'
          ),
        client
          .from('exercises')
          .select(
            'id, room_id, exercise_title, exercise_url, exercise_type, answer_key, max_score, created_at'
          ),
        client.from('weekly_schedules').select('day_of_week, slots'),
      ]);

      const result: {
        materials?: MaterialItem[];
        homeworkMeta?: Record<string, HomeworkMeta>;
        exercises?: ExerciseItem[];
        weeklyLessons?: number[];
        schedules?: WeeklyScheduleMap;
      } = {};
      if (!matsRes.error && Array.isArray(matsRes.data)) {
        const regularMats: MaterialItem[] = [];
        matsRes.data.forEach((m) => {
          const rec = m as DbRecord;
          const recId = String(rec.id || '');
          if (recId === WEEKLY_LESSONS_RECORD_ID) {
            const parsedNums = parseWeeklyLessonsFromDbRow(rec);
            if (parsedNums) result.weeklyLessons = parsedNums;
          } else if (recId === HOMEWORK_META_RECORD_ID) {
            const parsedHw = parseHomeworkMetaFromDbRow(rec);
            if (parsedHw) result.homeworkMeta = parsedHw;
          } else {
            regularMats.push(mapMaterialRow(rec));
          }
        });
        result.materials = regularMats;
      }
      if (!exRes.error && Array.isArray(exRes.data)) {
        result.exercises = exRes.data.map((ex) => mapExerciseRow(ex as DbRecord));
      }
      if (!schedRes.error && Array.isArray(schedRes.data) && schedRes.data.length > 0) {
        const rawMap: Record<number, ScheduleSlot[]> = {};
        schedRes.data.forEach((row) => {
          const d = Number((row as DbRecord).day_of_week);
          const slots = (row as DbRecord).slots;
          if (!Number.isNaN(d) && Array.isArray(slots)) {
            rawMap[d] = slots as ScheduleSlot[];
          }
        });
        result.schedules = normalizeWeeklySchedule(rawMap);
      }
      if (
        result.materials ||
        result.homeworkMeta ||
        result.exercises ||
        result.weeklyLessons ||
        result.schedules
      ) {
        dailyBandwidthGuard.recordTraffic(
          'db',
          dailyBandwidthGuard.estimatePayloadBytes(result, false),
          true
        );
        return result;
      }
      return null;
    } catch {
      return null;
    }
  }

  async syncSingleRoomData(
    roomId: string,
    sinceIso?: string
  ): Promise<{ participants: Participant[]; submissions: Submission[] } | null> {
    const client = this.getSupabaseClient();
    if (!client || !roomId) return null;
    try {
      const partsQuery = client
        .from('room_participants')
        .select(
          'id, room_id, student_id, student_name, session_token_hash, status, joined_at, last_seen_at, removed_at'
        )
        .eq('room_id', roomId)
        .neq('status', 'removed');

      let subsQuery = client
        .from('student_submissions')
        .select(
          'id, room_id, student_id, exercise_id, answer_data, auto_score, teacher_score, teacher_feedback, submitted_at, graded_at, graded_by, status'
        )
        .eq('room_id', roomId);
      if (sinceIso) {
        subsQuery = subsQuery.gte('submitted_at', sinceIso);
      }

      const [partsRes, subsRes] = await Promise.all([partsQuery, subsQuery]);
      const participants =
        !partsRes.error && Array.isArray(partsRes.data)
          ? partsRes.data.map((p) => mapParticipantRow(p as DbRecord))
          : [];
      const submissions =
        !subsRes.error && Array.isArray(subsRes.data)
          ? subsRes.data.map((s) => mapSubmissionRow(s as DbRecord))
          : [];

      dailyBandwidthGuard.recordTraffic(
        'db',
        dailyBandwidthGuard.estimatePayloadBytes({ participants, submissions }, false),
        true
      );

      return { participants, submissions };
    } catch {
      return null;
    }
  }

  async fetchRoomByCode(roomCode: string, isStudentMode = true): Promise<PracticeRoom | null> {
    const cleanCode = String(roomCode || '').trim().toUpperCase();
    if (!cleanCode) return null;
    const client = this.getSupabaseClient(undefined, isStudentMode);
    if (!client) return null;
    try {
      const { data, error } = await client
        .from('practice_rooms')
        .select('*')
        .ilike('room_code', cleanCode)
        .limit(1);
      if (error) {
        this.lastSyncError = error.message;
        return null;
      }
      if (Array.isArray(data) && data.length > 0) {
        this.lastSyncError = '';
        dailyBandwidthGuard.recordTraffic(
          'db',
          dailyBandwidthGuard.estimatePayloadBytes(data[0], false),
          true
        );
        return mapPracticeRoomRow(data[0] as DbRecord);
      }
    } catch (e) {
      this.lastSyncError = e instanceof Error ? e.message : 'Lỗi mạng';
    }
    return null;
  }

  async fetchRoomStatusLightweight(
    roomId: string,
    isStudentMode = true
  ): Promise<{
    status: PracticeRoom['status'];
    allowRejoin: boolean;
    roomCode: string;
    openedAt: string | null;
    closedAt: string | null;
    teacherId: string;
  } | null> {
    if (!roomId) return null;
    const client = this.getSupabaseClient(undefined, isStudentMode);
    if (!client) return null;
    try {
      const { data, error } = await client
        .from('practice_rooms')
        .select('status, allow_rejoin, room_code, opened_at, closed_at, teacher_id')
        .eq('id', roomId)
        .single();
      if (error || !data) return null;
      dailyBandwidthGuard.recordTraffic(
        'db',
        dailyBandwidthGuard.estimatePayloadBytes(data, false),
        true
      );
      const rec = data as DbRecord;
      const rawStatus = String(rec.status || 'closed');
      const status: PracticeRoom['status'] =
        rawStatus === 'open' || rawStatus === 'draft' ? rawStatus : 'closed';
      return {
        status,
        allowRejoin: rec.allow_rejoin !== false,
        roomCode: String(rec.room_code || ''),
        openedAt: rec.opened_at ? String(rec.opened_at) : null,
        closedAt: rec.closed_at ? String(rec.closed_at) : null,
        teacherId: String(rec.teacher_id || ''),
      };
    } catch {
      return null;
    }
  }

  async fetchExercisesForRoom(roomId: string, isStudentMode = true): Promise<ExerciseItem[]> {
    if (!roomId) return [];
    const client = this.getSupabaseClient(undefined, isStudentMode);
    if (!client) return [];
    try {
      const baseKey = extractBaseRoomKey(roomId);
      const roomKeys = Array.from(new Set([roomId, baseKey].filter(Boolean)));
      const { data, error } = await client
        .from('exercises')
        .select('id, room_id, exercise_title, exercise_url, exercise_type, answer_key, max_score, created_at')
        .in('room_id', roomKeys)
        .order('created_at', { ascending: true });
      if (error) {
        this.lastSyncError = error.message;
        return [];
      }
      this.lastSyncError = '';
      return (data || []).map((ex) => mapExerciseRow(ex as DbRecord));
    } catch (e) {
      this.lastSyncError = e instanceof Error ? e.message : 'Lỗi tải bài tập';
      return [];
    }
  }

  async fetchMaterialsForLesson(lessonId: string, isStudentMode = true): Promise<MaterialItem[]> {
    if (!lessonId) return [];
    const client = this.getSupabaseClient(undefined, isStudentMode);
    if (!client) return [];
    try {
      const { data, error } = await client
        .from('lesson_materials')
        .select('*')
        .eq('lesson_id', lessonId);
      if (!error && Array.isArray(data)) {
        return data
          .filter((m) => !isInternalConfigMaterialId(String((m as DbRecord).id || '')))
          .map((m) => mapMaterialRow(m as DbRecord));
      }
    } catch {
      // Fallback
    }
    return [];
  }

  // =========================================================================
  // Supabase Writes (Materials, Rooms, Exercises, Participants, Submissions)
  // =========================================================================
  async upsertMaterial(material: MaterialItem): Promise<{ error?: string }> {
    const client = this.getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { error: 'Thiết bị đang ngoại tuyến hoặc chưa kết nối Supabase.' };
    }
    try {
      let { error } = await client.from('lesson_materials').upsert(
        {
          id: material.id,
          lesson_id: material.lessonId,
          material_type: material.materialType === 'homework' ? 'homework' : 'lecture',
          file_name: material.title,
          file_type: material.format || 'html',
          file_url: material.url || null,
          storage_path: material.blobKey || null,
          updated_at: material.updatedAt,
        },
        { onConflict: 'id' }
      );
      if (error) {
        // Fallback retry without updated_at in case remote table schema omits it
        const retry = await client.from('lesson_materials').upsert(
          {
            id: material.id,
            lesson_id: material.lessonId,
            material_type: material.materialType === 'homework' ? 'homework' : 'lecture',
            file_name: material.title,
            file_type: material.format || 'html',
            file_url: material.url || null,
            storage_path: material.blobKey || null,
          },
          { onConflict: 'id' }
        );
        error = retry.error;
      }
      if (error) return { error: error.message };
      this.broadcastAdminEvent('DATA_SYNC', {
        action: 'upsert',
        table: 'lesson_materials',
        item: material,
        ts: Date.now(),
      });
      return {};
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Lỗi đồng bộ material' };
    }
  }

  async deleteMaterialFromSupabase(id: string): Promise<{ error?: string }> {
    const client = this.getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { error: 'Thiết bị đang ngoại tuyến hoặc chưa kết nối Supabase.' };
    }
    try {
      const { error } = await client.from('lesson_materials').delete().eq('id', id);
      if (error) return { error: error.message };
      this.broadcastAdminEvent('DATA_SYNC', {
        action: 'delete',
        table: 'lesson_materials',
        id,
        ts: Date.now(),
      });
      return {};
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Lỗi xóa material' };
    }
  }

  async upsertPracticeRoom(room: PracticeRoom): Promise<{ error?: string }> {
    const client = this.getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) return {};
    try {
      const fullPayload = {
        id: room.id,
        lesson_id: room.lessonId,
        room_number: room.roomNumber,
        teacher_id: room.teacherId,
        room_code: room.roomCode || `DRAFT-${room.id}`,
        status: room.status,
        allow_rejoin: room.allowRejoin,
        opened_at: room.openedAt || null,
        closed_at: room.closedAt || null,
      };
      let res = await client.from('practice_rooms').upsert(fullPayload, { onConflict: 'id' });
      if (res.error) {
        const minPayload = {
          id: room.id,
          lesson_id: room.lessonId,
          room_number: room.roomNumber,
          teacher_id: room.teacherId,
          room_code: room.roomCode || `DRAFT-${room.id}`,
          status: room.status,
        };
        res = await client.from('practice_rooms').upsert(minPayload, { onConflict: 'id' });
      }
      if (res.error) return { error: res.error.message };
      return {};
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Lỗi đồng bộ phòng' };
    }
  }

  async upsertExercise(exercise: ExerciseItem, toFront = false): Promise<{ error?: string }> {
    const client = this.getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { error: 'Thiết bị đang ngoại tuyến hoặc chưa kết nối Supabase.' };
    }
    const baseRoomId = extractBaseRoomKey(exercise.roomId);
    try {
      let { error } = await client.from('exercises').upsert(
        {
          id: exercise.id,
          room_id: baseRoomId,
          exercise_title: exercise.title,
          exercise_url: exercise.url || null,
          exercise_type: exercise.format || 'html',
          answer_key: exercise.answerKey || null,
          max_score: exercise.maxScore || 10,
          created_at: exercise.updatedAt || new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
      if (error && exercise.roomId && exercise.roomId !== baseRoomId) {
        const retry = await client.from('exercises').upsert(
          {
            id: exercise.id,
            room_id: exercise.roomId,
            exercise_title: exercise.title,
            exercise_url: exercise.url || null,
            exercise_type: exercise.format || 'html',
            answer_key: exercise.answerKey || null,
            max_score: exercise.maxScore || 10,
            created_at: exercise.updatedAt || new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
        error = retry.error;
      }
      if (error) return { error: error.message };
      const normalizedItem: ExerciseItem = { ...exercise, roomId: baseRoomId };
      this.broadcastAdminEvent('DATA_SYNC', {
        action: 'upsert',
        table: 'exercises',
        roomId: baseRoomId,
        item: normalizedItem,
        toFront,
        ts: Date.now(),
      });
      return {};
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Lỗi lưu bài tập' };
    }
  }

  async deleteExerciseFromSupabase(id: string, roomId: string): Promise<{ error?: string }> {
    const client = this.getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { error: 'Thiết bị đang ngoại tuyến hoặc chưa kết nối Supabase.' };
    }
    try {
      const { error } = await client.from('exercises').delete().eq('id', id);
      if (error) return { error: error.message };
      this.broadcastAdminEvent('DATA_SYNC', {
        action: 'delete',
        table: 'exercises',
        roomId,
        id,
        ts: Date.now(),
      });
      return {};
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Lỗi xóa bài tập' };
    }
  }

  async upsertParticipant(p: Participant, isStudentMode = false): Promise<void> {
    const client = this.getSupabaseClient(undefined, isStudentMode);
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    try {
      await client.from('room_participants').upsert(
        {
          id: p.id,
          room_id: p.roomId,
          student_id: p.studentId,
          student_name: p.studentName,
          session_token_hash: p.sessionTokenHash || 'session_ok',
          status: p.status,
          joined_at: p.joinedAt,
          last_seen_at: p.lastSeenAt,
          removed_at: p.removedAt || null,
        },
        { onConflict: 'id' }
      );
    } catch {
      // Ignore network drops
    }
  }

  async updateParticipantInSupabase(
    id: string,
    patch: { status?: string; removed_at?: string | null; last_seen_at?: string }
  ): Promise<void> {
    const client = this.getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    try {
      await client.from('room_participants').update(patch).eq('id', id);
    } catch {
      // Ignore
    }
  }

  async clearRoomParticipantsInSupabase(roomId: string): Promise<void> {
    if (!roomId) return;
    this.clearTeacherLiveChannelsForRoom(roomId);
    const client = this.getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    const nowIso = new Date().toISOString();
    try {
      await client
        .from('room_participants')
        .update({ status: 'removed', removed_at: nowIso })
        .eq('room_id', roomId)
        .neq('status', 'removed');
    } catch {
      // Ignore network/RLS errors; sessionTokenHash filtering still isolates new sessions
    }
  }

  async upsertSubmission(sub: Submission, isStudentMode = false): Promise<void> {
    const client = this.getSupabaseClient(undefined, isStudentMode);
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    try {
      await client.from('student_submissions').upsert(
        {
          id: sub.id,
          room_id: sub.roomId,
          student_id: sub.studentId,
          exercise_id: sub.exerciseId,
          answer_data: sub.answerData,
          auto_score: sub.autoScore,
          teacher_score: sub.teacherScore,
          teacher_feedback: sub.teacherFeedback,
          submitted_at: sub.submittedAt,
          graded_at: sub.gradedAt || null,
          graded_by: sub.gradedBy || null,
          status: sub.status,
        },
        { onConflict: 'id' }
      );
    } catch {
      // Ignore
    }
  }

  // =========================================================================
  // Weekly Schedules Sync
  // =========================================================================
  async loadWeeklyScheduleFromSupabase(): Promise<WeeklyScheduleMap | null> {
    const client = this.getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) return null;
    try {
      const { data, error } = await client.from('weekly_schedules').select('day_of_week, slots');
      if (!error && Array.isArray(data) && data.length > 0) {
        const rawMap: Record<number, ScheduleSlot[]> = {};
        data.forEach((row) => {
          const d = Number((row as DbRecord).day_of_week);
          const slots = (row as DbRecord).slots;
          if (!Number.isNaN(d) && Array.isArray(slots)) {
            rawMap[d] = slots as ScheduleSlot[];
          }
        });
        return normalizeWeeklySchedule(rawMap);
      }
    } catch {
      // Fallback
    }
    return null;
  }

  async saveWeeklyLessonsToSupabase(nums: number[]): Promise<{ error?: string }> {
    const clean = Array.from(
      new Set(nums.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 47 && n <= 94))
    );
    if (clean.length === 0) {
      return { error: 'Danh sách bài học trong tuần không hợp lệ.' };
    }
    const client = this.getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { error: 'Thiết bị đang ngoại tuyến hoặc chưa kết nối Supabase.' };
    }
    const nowIso = new Date().toISOString();
    const encodedName = `${WEEKLY_LESSONS_RECORD_ID}:${clean.join(',')}`;
    const baseRow = {
      id: WEEKLY_LESSONS_RECORD_ID,
      lesson_id: 'lesson-48',
      material_type: 'lecture',
      file_name: encodedName,
      file_type: 'html',
      file_url: JSON.stringify(clean),
      storage_path: null,
    };

    try {
      // Attempt 1: Standard upsert matching proven lesson_materials schema (file_type: 'html')
      let { error } = await client
        .from('lesson_materials')
        .upsert({ ...baseRow, updated_at: nowIso }, { onConflict: 'id' });

      // Attempt 2: Retry without updated_at in case remote schema omits it
      if (error) {
        const retry = await client.from('lesson_materials').upsert(baseRow, { onConflict: 'id' });
        error = retry.error;
      }

      // Attempt 3: Retry with URL-formatted file_url in case DB validates URL syntax
      if (error) {
        const urlRow = {
          ...baseRow,
          file_url: `https://sparkle.local/weekly-lessons?ids=${clean.join(',')}`,
        };
        const retryUrl = await client
          .from('lesson_materials')
          .upsert({ ...urlRow, updated_at: nowIso }, { onConflict: 'id' });
        error = retryUrl.error;
        if (error) {
          const retryUrlMin = await client
            .from('lesson_materials')
            .upsert(urlRow, { onConflict: 'id' });
          error = retryUrlMin.error;
        }
      }

      // Attempt 4: Explicit update-then-insert fallback for strict RLS policies
      if (error) {
        const { data: updatedRows, error: updErr } = await client
          .from('lesson_materials')
          .update({
            file_name: encodedName,
            file_type: 'html',
            file_url: JSON.stringify(clean),
            updated_at: nowIso,
          })
          .eq('id', WEEKLY_LESSONS_RECORD_ID)
          .select('id');
        if (!updErr && Array.isArray(updatedRows) && updatedRows.length > 0) {
          error = null;
        } else {
          const ins = await client.from('lesson_materials').insert(baseRow);
          error = ins.error;
        }
      }

      if (error) return { error: error.message };
      this.broadcastAdminEvent('DATA_SYNC', {
        action: 'upsert',
        table: 'weekly_lessons',
        weeklyLessons: clean,
        ts: Date.now(),
      });
      return {};
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Lỗi lưu Bài học trong tuần' };
    }
  }

  async saveHomeworkMetaToSupabase(
    homeworkMeta: Record<string, HomeworkMeta>
  ): Promise<{ error?: string }> {
    const client = this.getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { error: 'Thiết bị đang ngoại tuyến hoặc chưa kết nối Supabase.' };
    }
    const nowIso = new Date().toISOString();
    const baseRow = {
      id: HOMEWORK_META_RECORD_ID,
      lesson_id: 'lesson-48',
      material_type: 'lecture',
      file_name: HOMEWORK_META_RECORD_ID,
      file_type: 'html',
      file_url: JSON.stringify(homeworkMeta),
      storage_path: null,
    };
    try {
      let { error } = await client
        .from('lesson_materials')
        .upsert({ ...baseRow, updated_at: nowIso }, { onConflict: 'id' });
      if (error) {
        const retry = await client.from('lesson_materials').upsert(baseRow, { onConflict: 'id' });
        error = retry.error;
      }
      if (error) return { error: error.message };
      return {};
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Lỗi đồng bộ dặn dò BTVN' };
    }
  }

  async saveWeeklyScheduleToSupabase(
    schedule: WeeklyScheduleMap,
    updatedBy?: string | null
  ): Promise<{ error?: string }> {
    const client = this.getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { error: 'Thiết bị đang ngoại tuyến hoặc chưa kết nối Supabase.' };
    }
    try {
      const normalized = normalizeWeeklySchedule(schedule);
      const rows = [0, 1, 2, 3, 4, 5, 6].map((d) => ({
        day_of_week: d,
        slots: Array.isArray(normalized[d]) ? normalized[d] : [],
        updated_by: updatedBy || null,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await client
        .from('weekly_schedules')
        .upsert(rows, { onConflict: 'day_of_week' });
      if (error) return { error: error.message };
      this.broadcastAdminEvent('DATA_SYNC', {
        action: 'upsert',
        table: 'weekly_schedules',
        schedules: normalized,
        ts: Date.now(),
      });
      return {};
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Lỗi lưu lịch dạy' };
    }
  }

  // =========================================================================
  // Supabase Auth + RBAC + Edge Function (admin-manage-teacher) + Logs
  // =========================================================================
  async getSupabaseAccessToken(): Promise<string | null> {
    const client = this.getSupabaseClient();
    if (!client) return null;
    try {
      const {
        data: { session },
      } = await client.auth.getSession();
      return session?.access_token || null;
    } catch {
      return null;
    }
  }

  async getSupabaseSessionProfile(): Promise<{
    account: UserAccount;
    email?: string;
  } | null> {
    const client = this.getSupabaseClient();
    if (!client) return null;
    try {
      const {
        data: { session },
      } = await client.auth.getSession();
      if (!session?.user) return null;
      const user = session.user;
      const [{ data: profile }, { data: roleRow }] = await Promise.all([
        client.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        client.from('user_roles').select('role').eq('user_id', user.id).maybeSingle(),
      ]);
      const meta = (user.user_metadata || {}) as Record<string, unknown>;
      const isLocked = profile?.status === 'locked' || meta.status === 'locked';
      if (!roleRow || isLocked) {
        await client.auth.signOut().catch(() => {});
        return null;
      }
      const metaName =
        (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
        (typeof meta.display_title === 'string' && meta.display_title.trim()) ||
        '';
      const fullName = String(profile?.full_name || metaName || user.email || 'Giáo viên').trim();
      const words = fullName.split(/\s+/).filter(Boolean);
      const fallbackInitials =
        words.length >= 2
          ? `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
          : fullName.slice(0, 2).toUpperCase();
      const initials = String(profile?.avatar_initials || fallbackInitials || 'GV');
      return {
        email: user.email,
        account: {
          id: user.id,
          name: fullName,
          initials,
          role: roleRow.role === 'admin' ? 'admin' : 'teacher',
          status: 'active',
          email: user.email,
        },
      };
    } catch {
      return null;
    }
  }

  async signInWithSupabaseEmail(
    email: string,
    password: string
  ): Promise<{ ok: boolean; account?: UserAccount; email?: string; error?: string }> {
    const client = this.getSupabaseClient();
    if (!client) return { ok: false, error: 'Chưa kết nối được máy chủ xác thực.' };
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { ok: false, error: 'Vui lòng nhập đầy đủ email và mật khẩu.' };
    }
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error || !data.user) {
        const rawMsg = (error?.message || '').toLowerCase();
        if (rawMsg.includes('invalid login credentials')) {
          return {
            ok: false,
            error: 'Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.',
          };
        }
        if (rawMsg.includes('email not confirmed')) {
          return { ok: false, error: 'Tài khoản email chưa được xác thực.' };
        }
        if (rawMsg.includes('too many requests')) {
          return {
            ok: false,
            error: 'Thử đăng nhập quá nhiều lần. Vui lòng đợi một chút rồi thử lại.',
          };
        }
        return { ok: false, error: error?.message || 'Đăng nhập thất bại.' };
      }
      const resolved = await this.getSupabaseSessionProfile();
      if (!resolved) {
        await client.auth.signOut().catch(() => {});
        return {
          ok: false,
          error: 'Tài khoản đã bị khóa hoặc chưa được Quản trị viên cấp quyền truy cập.',
        };
      }
      await this.logActivity(
        resolved.account.id,
        resolved.account.name,
        resolved.account.role,
        'login',
        'auth',
        resolved.account.id
      );
      return { ok: true, account: resolved.account, email: resolved.email };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'Lỗi xác thực.' };
    }
  }

  async signOutSupabase(): Promise<void> {
    clearAuthState();
    const client = this.getSupabaseClient();
    if (!client) return;
    try {
      await client.auth.signOut();
    } catch {
      // Ignore
    }
  }

  subscribeSupabaseAuthChange(callbacks: {
    onSignedOut: () => void;
    onSignedIn?: (profile: { account: UserAccount; email?: string }) => void;
  }): () => void {
    const client = this.getSupabaseClient();
    if (!client) return () => {};
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        clearAuthState();
        callbacks.onSignedOut();
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        void this.getSupabaseSessionProfile().then((prof) => {
          if (prof) {
            callbacks.onSignedIn?.(prof);
          } else {
            callbacks.onSignedOut();
          }
        });
      }
    });
    return () => {
      subscription.unsubscribe();
    };
  }

  async fetchTeachersList(): Promise<{ rows: SupabaseTeacherRow[]; error?: string }> {
    const client = this.getSupabaseClient();
    if (!client) return { rows: [], error: 'Chưa kết nối Supabase.' };
    try {
      const [profilesRes, rolesRes, teachersRes] = await Promise.all([
        client
          .from('profiles')
          .select('id, full_name, username, email, avatar_initials, status, created_at')
          .order('created_at', { ascending: true }),
        client.from('user_roles').select('user_id, role'),
        client.from('teachers').select('*').order('created_at', { ascending: true }),
      ]);

      const roleMap = new Map<string, 'admin' | 'teacher'>();
      if (!rolesRes.error && Array.isArray(rolesRes.data)) {
        rolesRes.data.forEach((r) => {
          const rec = r as DbRecord;
          const uid = String(rec.user_id || '');
          if (uid) {
            roleMap.set(uid, rec.role === 'admin' ? 'admin' : 'teacher');
          }
        });
      }

      const merged: SupabaseTeacherRow[] = [];
      const seenUserIds = new Set<string>();
      const seenEmails = new Set<string>();

      if (!profilesRes.error && Array.isArray(profilesRes.data)) {
        profilesRes.data.forEach((p) => {
          const rec = p as DbRecord;
          const uid = String(rec.id || '');
          if (!uid) return;
          const email = String(rec.email || '').trim();
          const role = roleMap.get(uid) || 'teacher';
          seenUserIds.add(uid);
          if (email) seenEmails.add(email.toLowerCase());
          merged.push({
            id: uid,
            user_id: uid,
            full_name: String(rec.full_name || email || 'Giáo viên'),
            username: rec.username ? String(rec.username) : undefined,
            email,
            role,
            display_title: role === 'admin' ? 'Quản trị viên' : 'Giáo viên',
            avatar_initials: rec.avatar_initials ? String(rec.avatar_initials) : undefined,
            status: rec.status === 'locked' ? 'locked' : 'active',
            created_at: rec.created_at ? String(rec.created_at) : undefined,
            source: 'profiles',
          });
        });
      }

      if (!teachersRes.error && Array.isArray(teachersRes.data)) {
        teachersRes.data.forEach((t) => {
          const rec = t as DbRecord;
          const rowId = String(rec.id || '');
          const userId = String(rec.user_id || rowId);
          const email = String(rec.email || '').trim();
          const lowerEmail = email.toLowerCase();
          if (seenUserIds.has(userId) || seenUserIds.has(rowId) || (lowerEmail && seenEmails.has(lowerEmail))) {
            const existing = merged.find(
              (m) =>
                m.user_id === userId ||
                m.id === rowId ||
                (lowerEmail && m.email.toLowerCase() === lowerEmail)
            );
            if (existing) existing.source = 'both';
            return;
          }
          const role =
            roleMap.get(userId) ||
            (String(rec.role || '').toLowerCase() === 'admin' ? 'admin' : 'teacher');
          merged.push({
            id: rowId || userId,
            user_id: userId,
            full_name: String(rec.full_name || rec.teacher_name || email || rowId || 'Giáo viên'),
            username: rec.username ? String(rec.username) : undefined,
            email,
            role,
            display_title: String(
              rec.display_title || (role === 'admin' ? 'Quản trị viên' : 'Giáo viên')
            ),
            status: rec.status === 'locked' ? 'locked' : 'active',
            created_at: rec.created_at ? String(rec.created_at) : undefined,
            source: 'teachers',
          });
        });
      }

      if (merged.length === 0 && profilesRes.error && teachersRes.error) {
        return { rows: [], error: profilesRes.error.message || teachersRes.error.message };
      }
      return { rows: merged };
    } catch (e) {
      return { rows: [], error: e instanceof Error ? e.message : 'Lỗi tải danh sách GV' };
    }
  }

  async fetchActivityLogs(limit = 50): Promise<{ rows: ActivityLogItem[]; error?: string }> {
    const client = this.getSupabaseClient();
    if (!client) return { rows: [], error: 'Chưa kết nối Supabase.' };
    try {
      const { data, error } = await client
        .from('activity_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) return { rows: [], error: error.message };
      return { rows: (data || []) as ActivityLogItem[] };
    } catch (e) {
      return { rows: [], error: e instanceof Error ? e.message : 'Lỗi tải nhật ký' };
    }
  }

  async logActivity(
    actorId: string,
    actorName: string,
    actorRole: string,
    actionType: string,
    targetType: string | null = null,
    targetId: string | null = null,
    details: Record<string, unknown> = {}
  ): Promise<void> {
    const client = this.getSupabaseClient();
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    try {
      await client.from('activity_logs').insert({
        actor_id: actorId,
        actor_name: actorName,
        actor_role: actorRole,
        action_type: actionType,
        target_type: targetType,
        target_id: targetId,
        details,
      });
    } catch {
      // Ignore if RLS blocks unauthenticated logs
    }
  }

  async invokeAdminManageTeacher(payload: Record<string, unknown>): Promise<{
    ok: boolean;
    data?: Record<string, unknown>;
    error?: string;
  }> {
    const client = this.getSupabaseClient();
    if (!client) return { ok: false, error: 'Chưa kết nối Supabase.' };
    try {
      const { data: rawData, error } = await client.functions.invoke('admin-manage-teacher', {
        body: payload,
      });
      if (error) return { ok: false, error: error.message };

      let parsed: Record<string, unknown> | undefined;
      if (typeof rawData === 'string') {
        try {
          parsed = JSON.parse(rawData) as Record<string, unknown>;
        } catch {
          parsed = { raw: rawData };
        }
      } else if (rawData && typeof rawData === 'object') {
        parsed = rawData as Record<string, unknown>;
      }

      if (parsed && 'error' in parsed && parsed.error) {
        return { ok: false, data: parsed, error: String(parsed.error) };
      }
      if (parsed && 'ok' in parsed && parsed.ok === false) {
        return { ok: false, data: parsed, error: 'Edge Function từ chối yêu cầu.' };
      }
      return { ok: true, data: parsed };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'Lỗi Edge Function' };
    }
  }

  async createTeacherAccount(params: {
    fullName: string;
    email: string;
    password: string;
    role: 'teacher' | 'admin';
    actorId?: string;
    actorName?: string;
  }): Promise<{
    ok: boolean;
    userId?: string;
    profileSaved?: boolean;
    profileError?: string;
    createdRow?: SupabaseTeacherRow;
    error?: string;
  }> {
    const client = this.getSupabaseClient();
    if (!client) return { ok: false, error: 'Chưa kết nối Supabase.' };

    const cleanName = params.fullName.trim();
    const cleanEmail = params.email.trim().toLowerCase();
    const cleanPassword = params.password;
    const role: 'teacher' | 'admin' = params.role === 'admin' ? 'admin' : 'teacher';

    if (!cleanName || !cleanEmail) {
      return { ok: false, error: 'Vui lòng nhập đầy đủ họ tên và email.' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Định dạng email không hợp lệ.' };
    }
    if (cleanPassword.length < 6) {
      return { ok: false, error: 'Mật khẩu phải có ít nhất 6 ký tự.' };
    }

    const words = cleanName.split(/\s+/).filter(Boolean);
    const initials =
      words.length >= 2
        ? `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
        : cleanName.slice(0, 2).toUpperCase() || 'GV';
    const username = cleanEmail.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 40) || 'teacher';

    // Edge Function copies display_title into user_metadata.full_name, so send the teacher's display name in both
    const fnRes = await this.invokeAdminManageTeacher({
      action: 'create',
      email: cleanEmail,
      password: cleanPassword,
      full_name: cleanName,
      display_title: cleanName,
      username,
      avatar_initials: initials,
      role,
    });

    if (!fnRes.ok) {
      return { ok: false, error: fnRes.error || 'Không thể tạo tài khoản trên Supabase Auth.' };
    }

    const userObj =
      fnRes.data?.user && typeof fnRes.data.user === 'object'
        ? (fnRes.data.user as Record<string, unknown>)
        : undefined;
    const userId = String(
      userObj?.id || fnRes.data?.user_id || fnRes.data?.id || ''
    ).trim();

    let profileSaved = false;
    let profileError: string | undefined;

    if (userId) {
      const nowIso = new Date().toISOString();
      // 1. Check if Edge Function / trigger already created the profiles row; otherwise upsert it directly
      const { data: existingProfile } = await client
        .from('profiles')
        .select('id')
        .eq('id', userId)
        .maybeSingle();

      if (existingProfile?.id) {
        profileSaved = true;
        // Ensure full_name and email match what Admin entered
        await client
          .from('profiles')
          .update({ full_name: cleanName, username, email: cleanEmail, avatar_initials: initials, updated_at: nowIso })
          .eq('id', userId);
      } else {
        const { error: profErr } = await client.from('profiles').upsert(
          {
            id: userId,
            full_name: cleanName,
            username,
            email: cleanEmail,
            avatar_initials: initials,
            status: 'active',
            created_at: nowIso,
            updated_at: nowIso,
          },
          { onConflict: 'id' }
        );
        if (!profErr) {
          profileSaved = true;
        } else {
          profileError = profErr.message;
        }
      }

      // 2. Best-effort sync to public.teachers (ignore if legacy schema or RLS rejects)
      await client
        .from('teachers')
        .upsert(
          {
            id: userId,
            user_id: userId,
            full_name: cleanName,
            display_title: role === 'admin' ? 'Quản trị viên' : 'Giáo viên',
            username,
            email: cleanEmail,
            status: 'active',
          },
          { onConflict: 'id' }
        )
        .then(() => undefined, () => undefined);

      // 3. Log activity (never log password)
      if (params.actorId) {
        void this.logActivity(
          params.actorId,
          params.actorName || 'Quản trị viên',
          'admin',
          'create_teacher',
          'teacher',
          userId,
          { email: cleanEmail, full_name: cleanName, role, profile_saved: profileSaved }
        );
      }
    }

    const createdRow: SupabaseTeacherRow | undefined = userId
      ? {
          id: userId,
          user_id: userId,
          full_name: cleanName,
          username,
          email: cleanEmail,
          role,
          display_title: role === 'admin' ? 'Quản trị viên' : 'Giáo viên',
          avatar_initials: initials,
          status: 'active',
          created_at: new Date().toISOString(),
          source: 'profiles',
        }
      : undefined;

    return { ok: true, userId: userId || undefined, profileSaved, profileError, createdRow };
  }

  async resetTeacherPassword(
    row: SupabaseTeacherRow,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> {
    const targetUuid = (row.user_id || row.id || '').trim();
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidPattern.test(targetUuid)) {
      return {
        ok: false,
        error: 'Tài khoản cũ chưa có mã Auth UUID. Hãy thao tác trên tài khoản có email đăng nhập.',
      };
    }
    if (newPassword.length < 6) {
      return { ok: false, error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' };
    }
    return this.invokeAdminManageTeacher({
      action: 'update',
      user_id: targetUuid,
      password: newPassword,
      new_password: newPassword,
    });
  }

  async toggleTeacherLock(
    row: SupabaseTeacherRow
  ): Promise<{ ok: boolean; nextStatus?: 'active' | 'locked'; error?: string }> {
    const client = this.getSupabaseClient();
    const nextStatus: 'active' | 'locked' = row.status === 'locked' ? 'active' : 'locked';
    const targetUuid = (row.user_id || row.id || '').trim();
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (uuidPattern.test(targetUuid)) {
      const fnRes = await this.invokeAdminManageTeacher({
        action: nextStatus === 'locked' ? 'lock' : 'unlock',
        user_id: targetUuid,
        status: nextStatus,
      });
      if (!fnRes.ok) {
        return { ok: false, error: fnRes.error || 'Không thể cập nhật trạng thái khóa.' };
      }
    }

    if (client) {
      await Promise.allSettled([
        client.from('profiles').update({ status: nextStatus, updated_at: new Date().toISOString() }).eq('id', targetUuid),
        client.from('teachers').update({ status: nextStatus }).eq('id', row.id),
      ]);
    }
    return { ok: true, nextStatus };
  }

  async deleteTeacherAccount(
    row: SupabaseTeacherRow
  ): Promise<{ ok: boolean; error?: string }> {
    const client = this.getSupabaseClient();
    const targetUuid = (row.user_id || row.id || '').trim();
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (uuidPattern.test(targetUuid)) {
      const fnRes = await this.invokeAdminManageTeacher({
        action: 'delete',
        user_id: targetUuid,
        teacher_id: row.id,
      });
      if (!fnRes.ok) {
        return { ok: false, error: fnRes.error || 'Không thể xóa tài khoản trên Supabase Auth.' };
      }
    }

    if (client) {
      await Promise.allSettled([
        client.from('profiles').delete().eq('id', targetUuid),
        client.from('teachers').delete().eq('id', row.id),
      ]);
    }
    return { ok: true };
  }

  // =========================================================================
  // Supabase Realtime Channels (Admin Global + Scoped Practice Room)
  // =========================================================================
  subscribeAdminSync(callbacks: AdminRealtimeCallbacks): () => void {
    const client = this.getSupabaseClient();
    if (!client) return () => {};
    if (this.adminChannel) {
      try {
        void client.removeChannel(this.adminChannel);
      } catch {
        // Ignore
      }
      this.adminChannel = null;
      this.adminChannelReady = false;
    }

    const ch = client
      .channel('sparkle-admin-sync', { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'sparkle_event' }, ({ payload }) => {
        const msg = payload as { eventType?: string; payload?: Record<string, unknown> } | undefined;
        if (msg?.eventType) {
          callbacks.onBroadcastEvent?.(msg.eventType, msg.payload || {});
        }
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'practice_rooms' },
        (payload) => {
          const oldId = (payload.old as DbRecord | null)?.id
            ? String((payload.old as DbRecord).id)
            : undefined;
          const mapped =
            payload.eventType === 'DELETE'
              ? null
              : payload.new
              ? mapPracticeRoomRow(payload.new as DbRecord)
              : null;
          callbacks.onPracticeRoomChange?.(payload.eventType, mapped, oldId);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_participants' },
        (payload) => {
          const oldId = (payload.old as DbRecord | null)?.id
            ? String((payload.old as DbRecord).id)
            : undefined;
          const mapped =
            payload.eventType === 'DELETE'
              ? null
              : payload.new
              ? mapParticipantRow(payload.new as DbRecord)
              : null;
          callbacks.onParticipantChange?.(payload.eventType, mapped, oldId);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'student_submissions' },
        (payload) => {
          const oldId = (payload.old as DbRecord | null)?.id
            ? String((payload.old as DbRecord).id)
            : undefined;
          const mapped =
            payload.eventType === 'DELETE'
              ? null
              : payload.new
              ? mapSubmissionRow(payload.new as DbRecord)
              : null;
          callbacks.onSubmissionChange?.(payload.eventType, mapped, oldId);
        }
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exercises' }, (payload) => {
        const oldId = (payload.old as DbRecord | null)?.id
          ? String((payload.old as DbRecord).id)
          : undefined;
        const mapped =
          payload.eventType === 'DELETE'
            ? null
            : payload.new
            ? mapExerciseRow(payload.new as DbRecord)
            : null;
        callbacks.onExerciseChange?.(payload.eventType, mapped, oldId);
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'lesson_materials' },
        (payload) => {
          const newRec = payload.new as DbRecord | null;
          const oldId = (payload.old as DbRecord | null)?.id
            ? String((payload.old as DbRecord).id)
            : undefined;
          const recId = String(newRec?.id || oldId || '');
          if (recId === WEEKLY_LESSONS_RECORD_ID) {
            const parsedNums = parseWeeklyLessonsFromDbRow(newRec);
            if (parsedNums) {
              callbacks.onWeeklyLessonsChange?.(parsedNums);
            }
            return;
          }
          if (recId === HOMEWORK_META_RECORD_ID) {
            const parsedHw = parseHomeworkMetaFromDbRow(newRec);
            if (parsedHw) {
              callbacks.onHomeworkMetaChange?.(parsedHw);
            }
            return;
          }
          const mapped =
            payload.eventType === 'DELETE'
              ? null
              : newRec
              ? mapMaterialRow(newRec)
              : null;
          callbacks.onMaterialChange?.(payload.eventType, mapped, oldId);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'weekly_schedules' },
        () => {
          callbacks.onScheduleChange?.();
        }
      )
      .subscribe((status) => {
        this.adminChannelReady = status === 'SUBSCRIBED';
        if (this.adminChannelReady && this.adminBroadcastQueue.length > 0) {
          while (this.adminBroadcastQueue.length > 0) {
            const queued = this.adminBroadcastQueue.shift();
            if (queued) {
              ch.send({ type: 'broadcast', event: 'sparkle_event', payload: queued }).catch(
                () => {}
              );
            }
          }
        }
        callbacks.onStatusChange?.(status);
      });

    this.adminChannel = ch;
    return () => {
      if (this.adminChannel === ch) {
        try {
          void client.removeChannel(ch);
        } catch {
          // Ignore
        }
        this.adminChannel = null;
        this.adminChannelReady = false;
      }
    };
  }

  private getOrJoinRoomCtrlChannel(
    roomId: string,
    isStudentMode: boolean,
    callbacks?: RoomCtrlCallbacks
  ) {
    const client = this.getSupabaseClient(undefined, isStudentMode);
    if (!client || !roomId) return null;
    const existing = this.roomCtrlChannels.get(roomId);
    if (existing) {
      if (callbacks) {
        existing.callbacks = {
          onRoomStatusChanged: callbacks.onRoomStatusChanged || existing.callbacks?.onRoomStatusChanged,
          onBroadcastEvent: callbacks.onBroadcastEvent || existing.callbacks?.onBroadcastEvent,
        };
      }
      return existing;
    }

    const entry = {
      ch: null as unknown as RealtimeChannel,
      ready: false,
      callbacks,
      queue: [] as Array<{ eventType: string; payload: Record<string, unknown>; ts: number }>,
    };

    const ch = client
      .channel(`sparkle-room-ctrl-${roomId}`, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'sparkle_ctrl' }, ({ payload }) => {
        const msg = payload as { eventType?: string; payload?: Record<string, unknown> } | undefined;
        if (msg?.eventType) {
          dailyBandwidthGuard.recordTraffic(
            'signal',
            dailyBandwidthGuard.estimatePayloadBytes(msg.payload || {}, false),
            true
          );
          if (msg.eventType === 'WEBRTC_SIGNAL' && msg.payload) {
            this.emitWebRtcSignal(msg.payload as unknown as WebRtcSignalMessage);
          }
          entry.callbacks?.onBroadcastEvent?.(msg.eventType, msg.payload || {});
        }
      });

    if (isStudentMode) {
      ch.on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'practice_rooms',
          filter: `id=eq.${roomId}`,
        },
        (payload) => {
          const rec = payload.new as DbRecord | undefined;
          if (rec) {
            const rawStatus = String(rec.status || 'closed');
            const status: PracticeRoom['status'] =
              rawStatus === 'open' || rawStatus === 'draft' ? rawStatus : 'closed';
            entry.callbacks?.onRoomStatusChanged?.(
              String(rec.id || roomId),
              String(rec.room_code || ''),
              status
            );
          }
        }
      );
    }

    entry.ch = ch;
    this.roomCtrlChannels.set(roomId, entry);

    ch.subscribe((status) => {
      entry.ready = status === 'SUBSCRIBED';
      if (entry.ready && entry.queue.length > 0) {
        while (entry.queue.length > 0) {
          const msg = entry.queue.shift();
          if (msg) {
            ch.send({ type: 'broadcast', event: 'sparkle_ctrl', payload: msg }).catch(() => {});
          }
        }
      }
    });
    return entry;
  }

  private ensureStudentLiveChannel(
    roomId: string,
    studentId: string,
    role: 'student' | 'teacher',
    isStudentMode: boolean,
    onLiveEvent?: (eventType: string, payload: Record<string, unknown>) => void
  ) {
    const client = this.getSupabaseClient(undefined, isStudentMode);
    if (!client || !roomId || !studentId) return null;
    const key = `${roomId}__${studentId}`;
    const existing = this.studentLiveChannels.get(key);
    if (existing) return existing;

    const ch = client
      .channel(`sparkle-stu-live-${key}`, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'sparkle_live' }, ({ payload }) => {
        const msg = payload as { eventType?: string; payload?: Record<string, unknown> } | undefined;
        if (msg?.eventType) {
          if (role === 'teacher') {
            const p = msg.payload || {};
            const hasImage = Boolean(p.iframeSnapshotUrl || p.canvasDataUrl);
            const hasPhoto = Boolean(p.photoDataUrl);
            const cat = hasImage ? 'frame' : hasPhoto ? 'photo' : 'signal';
            dailyBandwidthGuard.recordTraffic(
              cat,
              dailyBandwidthGuard.estimatePayloadBytes(p, false),
              true
            );
          }
          onLiveEvent?.(msg.eventType, msg.payload || {});
        }
      });

    const entry = {
      ch,
      roomId,
      studentId,
      ready: false,
      pendingLatest: null as Record<string, unknown> | null,
    };
    this.studentLiveChannels.set(key, entry);

    ch.subscribe((status) => {
      entry.ready = status === 'SUBSCRIBED';
      if (entry.ready && entry.pendingLatest) {
        const latest = entry.pendingLatest;
        entry.pendingLatest = null;
        ch.send({ type: 'broadcast', event: 'sparkle_live', payload: latest }).catch(() => {});
      }
      if (entry.ready && role === 'teacher') {
        this.sendRoomCtrlBroadcast(roomId, 'TEACHER_SYNC_REQUEST', {
          roomId,
          studentId,
          ts: Date.now(),
        });
      }
    });
    return entry;
  }

  attachTeacherToRoom(
    roomId: string,
    participants: Participant[],
    onLiveEvent?: (eventType: string, payload: Record<string, unknown>) => void
  ): void {
    const client = this.getSupabaseClient();
    if (!client || !roomId) return;
    if (this.activeTeacherRoomId && this.activeTeacherRoomId !== roomId) {
      this.detachTeacherFromRoom();
    }
    this.activeTeacherRoomId = roomId;
    this.getOrJoinRoomCtrlChannel(roomId, false, {
      onBroadcastEvent: onLiveEvent,
    });
    participants
      .filter((p) => p.roomId === roomId && p.status !== 'removed')
      .forEach((p) => {
        this.ensureStudentLiveChannel(roomId, p.studentId, 'teacher', false, onLiveEvent);
      });
    this.sendRoomCtrlBroadcast(roomId, 'TEACHER_WATCH_ROOM', {
      roomId,
      active: true,
      ts: Date.now(),
    });
    this.sendRoomCtrlBroadcast(roomId, 'TEACHER_SYNC_REQUEST', {
      roomId,
      ts: Date.now(),
    });
    this.broadcast({ type: 'teacher_sync_request', roomId });
  }

  ensureTeacherSubscribedToParticipant(
    roomId: string,
    studentId: string,
    onLiveEvent?: (eventType: string, payload: Record<string, unknown>) => void
  ): void {
    if (!roomId || !studentId || this.activeTeacherRoomId !== roomId) return;
    this.ensureStudentLiveChannel(roomId, studentId, 'teacher', false, onLiveEvent);
  }

  requestRoomSync(roomId: string): void {
    if (!roomId) return;
    this.sendRoomCtrlBroadcast(roomId, 'TEACHER_SYNC_REQUEST', {
      roomId,
      ts: Date.now(),
    });
    this.broadcast({ type: 'teacher_sync_request', roomId });
  }

  clearTeacherLiveChannelsForRoom(roomId: string): void {
    const client = this.getSupabaseClient();
    if (!client || !roomId) return;
    for (const [k, entry] of this.studentLiveChannels.entries()) {
      if (entry.roomId === roomId) {
        try {
          void client.removeChannel(entry.ch);
        } catch {
          // Ignore
        }
        this.studentLiveChannels.delete(k);
      }
    }
  }

  detachTeacherFromRoom(): void {
    const client = this.getSupabaseClient();
    const oldRoomId = this.activeTeacherRoomId;
    this.activeTeacherRoomId = null;
    if (!oldRoomId || !client) return;

    this.sendRoomCtrlBroadcast(oldRoomId, 'TEACHER_WATCH_ROOM', {
      roomId: oldRoomId,
      active: false,
    });

    for (const [k, entry] of this.studentLiveChannels.entries()) {
      if (entry.roomId === oldRoomId) {
        try {
          void client.removeChannel(entry.ch);
        } catch {
          // Ignore
        }
        this.studentLiveChannels.delete(k);
      }
    }
    const ctrlEntry = this.roomCtrlChannels.get(oldRoomId);
    if (ctrlEntry) {
      try {
        void client.removeChannel(ctrlEntry.ch);
      } catch {
        // Ignore
      }
      this.roomCtrlChannels.delete(oldRoomId);
    }
  }

  attachStudentToRoom(
    roomId: string,
    studentId: string | null,
    callbacks: RoomCtrlCallbacks
  ): void {
    const client = this.getSupabaseClient(undefined, true);
    if (!client || !roomId) return;
    this.getOrJoinRoomCtrlChannel(roomId, true, callbacks);
    if (studentId) {
      this.ensureStudentLiveChannel(
        roomId,
        studentId,
        'student',
        true,
        callbacks.onBroadcastEvent
      );
    }
  }

  detachStudentFromRoom(roomId: string, studentId: string | null): void {
    const client = this.getSupabaseClient(undefined, true);
    if (!client) return;
    const ctrlEntry = this.roomCtrlChannels.get(roomId);
    if (ctrlEntry) {
      try {
        void client.removeChannel(ctrlEntry.ch);
      } catch {
        // Ignore
      }
      this.roomCtrlChannels.delete(roomId);
    }
    if (studentId) {
      const key = `${roomId}__${studentId}`;
      const stuEntry = this.studentLiveChannels.get(key);
      if (stuEntry) {
        try {
          void client.removeChannel(stuEntry.ch);
        } catch {
          // Ignore
        }
        this.studentLiveChannels.delete(key);
      }
    }
  }

  sendRoomCtrlBroadcast(
    roomId: string,
    eventType: string,
    payload: Record<string, unknown>,
    isStudentMode = false
  ): void {
    const msg = { eventType, payload, ts: Date.now() };
    const entry = this.getOrJoinRoomCtrlChannel(roomId, isStudentMode);
    if (!entry) return;
    dailyBandwidthGuard.recordTraffic(
      'signal',
      dailyBandwidthGuard.estimatePayloadBytes(payload, false),
      true
    );
    if (entry.ready) {
      entry.ch.send({ type: 'broadcast', event: 'sparkle_ctrl', payload: msg }).catch(() => {});
    } else {
      entry.queue.push(msg);
      if (entry.queue.length > 15) entry.queue.shift();
    }
  }

  sendTeacherFocusStudent(roomId: string, studentId: string | null): void {
    if (!roomId) return;
    const payload = { roomId, studentId, ts: Date.now() };
    this.broadcast({ type: 'teacher_focus_student', roomId, payload });
    this.sendRoomCtrlBroadcast(roomId, 'TEACHER_FOCUS_STUDENT', payload, false);
  }

  sendRoomEconomyMode(roomId: string, economyMode: boolean): void {
    if (!roomId) return;
    const payload = { roomId, economyMode, ts: Date.now() };
    this.broadcast({ type: 'room_economy_mode', roomId, payload });
    this.sendRoomCtrlBroadcast(roomId, 'ROOM_ECONOMY_MODE', payload, false);
  }

  sendWebRtcSignal(msg: WebRtcSignalMessage, isStudentMode = false): void {
    if (!msg.roomId) return;
    this.broadcast({ type: 'webrtc_signal', roomId: msg.roomId, payload: msg });
    this.sendRoomCtrlBroadcast(
      msg.roomId,
      'WEBRTC_SIGNAL',
      msg as unknown as Record<string, unknown>,
      isStudentMode
    );
  }

  sendStudentLiveProgress(
    roomId: string,
    studentId: string,
    payload: Record<string, unknown>,
    isStudentMode = true
  ): void {
    const msg = { eventType: 'STUDENT_LIVE_PROGRESS', payload, ts: Date.now() };
    // Instant same-browser tab relay (works even in preview / offline, 0 Supabase data)
    this.broadcast({
      type: 'student_live_progress',
      roomId,
      payload,
    });
    const entry = this.ensureStudentLiveChannel(roomId, studentId, 'student', isStudentMode);
    if (!entry) return;
    const hasImage = Boolean(payload.iframeSnapshotUrl || payload.canvasDataUrl);
    const hasPhoto = Boolean(payload.photoDataUrl);
    const cat = hasImage ? 'frame' : hasPhoto ? 'photo' : 'signal';
    dailyBandwidthGuard.recordTraffic(
      cat,
      dailyBandwidthGuard.estimatePayloadBytes(payload, false),
      true
    );
    if (entry.ready) {
      entry.ch.send({ type: 'broadcast', event: 'sparkle_live', payload: msg }).catch(() => {});
    } else {
      entry.pendingLatest = msg;
    }
  }

  sendParticipantJoined(
    roomId: string,
    participant: Participant,
    isStudentMode = true
  ): void {
    if (!roomId || !participant) return;
    this.broadcast({
      type: 'participant_joined',
      roomId,
      payload: participant,
    });
    this.sendRoomCtrlBroadcast(
      roomId,
      'PARTICIPANT_JOINED',
      {
        roomId,
        participant,
        ts: Date.now(),
      },
      isStudentMode
    );
  }

  sendSubmissionAdded(
    roomId: string,
    submission: Submission,
    isStudentMode = true
  ): void {
    if (!roomId || !submission) return;
    this.broadcast({
      type: 'submission_added',
      roomId,
      payload: submission,
    });
    this.sendRoomCtrlBroadcast(
      roomId,
      'SUBMISSION_ADDED',
      {
        roomId,
        submission,
        ts: Date.now(),
      },
      isStudentMode
    );
  }

  sendRoomStatusChanged(payload: {
    roomId: string;
    roomCode: string;
    previousRoomCode?: string;
    status: PracticeRoom['status'];
    reason?: 'manual' | 'auto_15m' | 'rotated';
    teacherId?: string;
    teacherName?: string;
    openedAt?: string | null;
    autoCloseAt?: string | null;
  }): void {
    const wire = { ...payload, ts: Date.now() };
    this.broadcast({
      type: 'room_status_changed',
      roomId: payload.roomId,
      payload: wire,
    });
    this.broadcastAdminEvent('ROOM_STATUS_CHANGED', wire);
  }

  broadcastAdminEvent(eventType: string, payload: Record<string, unknown>): void {
    const msg = { eventType, payload, ts: Date.now() };
    if (eventType === 'DATA_SYNC') {
      this.broadcast({ type: 'data_sync', payload });
    }
    if (this.adminChannel && this.adminChannelReady) {
      this.adminChannel
        .send({ type: 'broadcast', event: 'sparkle_event', payload: msg })
        .catch(() => {});
    } else {
      this.adminBroadcastQueue.push(msg);
      if (this.adminBroadcastQueue.length > 20) {
        this.adminBroadcastQueue.shift();
      }
    }
    if (payload?.roomId && eventType !== 'DATA_SYNC') {
      this.sendRoomCtrlBroadcast(String(payload.roomId), eventType, payload, false);
    }
    if (eventType === 'DATA_SYNC' && payload?.table === 'exercises' && this.activeTeacherRoomId) {
      this.sendRoomCtrlBroadcast(this.activeTeacherRoomId, 'DATA_SYNC_EXERCISES', {
        roomId: this.activeTeacherRoomId,
      });
    }
  }
}

export const realtimeService = new SparkleRealtimeService();
