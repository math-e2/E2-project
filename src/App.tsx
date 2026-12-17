import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LessonWorkspace } from './components/LessonWorkspace';
import { LibraryPage } from './components/LibraryPage';
import { OverviewPage } from './components/OverviewPage';
import { OfflineIndicator } from './components/PWAControls';
import { StudentRoomPage } from './components/StudentRoomPage';
import { TeacherLoginScreen } from './components/TeacherLoginScreen';
import {
  PreviewModal,
  SettingsModal,
  ToastContainer,
  UploadModal,
  WeeklyLessonsModal,
  WeeklyScheduleModal,
} from './components/SystemModals';
import { TopBar } from './components/TopBar';
import { LessonsPage, TopicsPage } from './components/TopicsAndLessons';
import {
  BUILTIN_QUESTIONS_BY_TOPIC,
  detectMaterialFormat,
  extractBaseRoomKey,
  getBaseRoomKey,
  getLessonById,
  normalizeMaterialInputUrl,
  resolveRuntimeUrl,
} from './data/sparkleCurriculum';
import {
  ROOM_AUTO_CLOSE_MS,
  RoomCloseReason,
  clearClosedRoomCode,
  generateUniqueRoomCode,
  isParticipantInActiveSession,
  isRoomAutoExpired,
  markRoomCodeClosed,
} from './utils/roomSession';
import {
  SupabaseSyncBundle,
  clearAllFileBlobs,
  clearAuthState,
  deleteFileBlob,
  getFileBlob,
  loadAccounts,
  loadAppState,
  loadSupabaseConfig,
  loadWeeklyLessons,
  loadWeeklySchedule,
  realtimeService,
  saveAccounts,
  saveAppState,
  saveFileBlob,
  saveSupabaseConfig,
  saveWeeklyLessons,
  saveWeeklySchedule,
} from './services/storageService';
import {
  extractCourseIdsFromSchedule,
  mergeClassInItemsIntoSchedule,
  syncScheduleFromClassIn,
} from './services/classInService';
import {
  ActiveTab,
  AppState,
  ExerciseItem,
  HomeworkMeta,
  Lesson,
  MaterialItem,
  MaterialType,
  Participant,
  PracticeRoom,
  Submission,
  SubmissionAnswerData,
  SupabaseConfig,
  ToastMessage,
  UserAccount,
  WeeklyScheduleMap,
} from './types';

function detectInitialStudentRoomCode(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('student_room') === '1' || params.get('code')) {
      return (params.get('code') || '').trim().toUpperCase();
    }
  } catch {
    // Ignore
  }
  return null;
}

interface SeededClassInSchedule {
  localFlag: string;
  remoteFlag: string;
  days: number[];
  className: string;
  time: string;
  teacher: string;
  courseId: string;
  url: string;
}

const SEEDED_CLASSIN_SCHEDULES: SeededClassInSchedule[] = [
  {
    localFlag: 'sparkle_classin_c6a3_local_seeded_v1',
    remoteFlag: 'sparkle_classin_c6a3_remote_seeded_v1',
    days: [2, 4], // Thứ 3 & Thứ 5
    className: 'C6.A3',
    time: '18:30 – 19:45',
    teacher: 'Cô Tràng',
    courseId: '316827215',
    url: 'https://www.classin.com/s/a/?cid=316827215',
  },
  {
    localFlag: 'sparkle_classin_c6e_local_seeded_v1',
    remoteFlag: 'sparkle_classin_c6e_remote_seeded_v1',
    days: [2, 4], // Thứ 3 & Thứ 5
    className: 'C6.E',
    time: '18:30 – 19:45',
    teacher: 'Thầy Đức',
    courseId: '316827489',
    url: 'https://www.classin.com/s/a/?cid=316827489',
  },
  {
    localFlag: 'sparkle_classin_c6j_local_seeded_v1',
    remoteFlag: 'sparkle_classin_c6j_remote_seeded_v1',
    days: [2, 4], // Thứ 3 & Thứ 5
    className: 'C6.J',
    time: '20:00 – 21:15',
    teacher: 'Thầy Đức',
    courseId: '316827607',
    url: 'https://www.classin.com/s/a/?cid=316827607',
  },
  {
    localFlag: 'sparkle_classin_c6d_local_seeded_v1',
    remoteFlag: 'sparkle_classin_c6d_remote_seeded_v1',
    days: [3, 5], // Thứ 4 & Thứ 6
    className: 'C6.D',
    time: '18:30 – 19:45',
    teacher: 'Thầy Trung',
    courseId: '316827965',
    url: 'https://www.classin.com/s/a/?cid=316827965',
  },
  {
    localFlag: 'sparkle_classin_c6a_local_seeded_v1',
    remoteFlag: 'sparkle_classin_c6a_remote_seeded_v1',
    days: [3, 5], // Thứ 4 & Thứ 6
    className: 'C6.A',
    time: '20:00 – 21:15',
    teacher: 'Thầy Long',
    courseId: '316827757',
    url: 'https://www.classin.com/s/a/?cid=316827757',
  },
  {
    localFlag: 'sparkle_classin_c6f_local_seeded_v1',
    remoteFlag: 'sparkle_classin_c6f_remote_seeded_v1',
    days: [3, 5], // Thứ 4 & Thứ 6
    className: 'C6.F',
    time: '20:00 – 21:15',
    teacher: 'Cô Thảo',
    courseId: '316828133',
    url: 'https://www.classin.com/s/a/?cid=316828133',
  },
  {
    localFlag: 'sparkle_classin_c6g_local_seeded_v1',
    remoteFlag: 'sparkle_classin_c6g_remote_seeded_v1',
    days: [6, 0], // Thứ 7 & Chủ nhật
    className: 'C6.G',
    time: '14:00 – 15:15',
    teacher: 'Cô Tràng',
    courseId: '316828433',
    url: 'https://www.classin.com/s/a/?cid=316828433',
  },
  {
    localFlag: 'sparkle_classin_c6a2_local_seeded_v1',
    remoteFlag: 'sparkle_classin_c6a2_remote_seeded_v1',
    days: [6, 0], // Thứ 7 & Chủ nhật
    className: 'C6.A2',
    time: '15:30 – 16:45',
    teacher: 'Cô Tràng',
    courseId: '316828621',
    url: 'https://www.classin.com/s/a/?cid=316828621',
  },
];

function applyPendingClassInSeeds(
  map: WeeklyScheduleMap,
  scope: 'local' | 'remote'
): {
  next: WeeklyScheduleMap;
  changed: boolean;
} {
  let changed = false;
  const next: WeeklyScheduleMap = { ...map };

  for (const seed of SEEDED_CLASSIN_SCHEDULES) {
    const flagKey = scope === 'local' ? seed.localFlag : seed.remoteFlag;
    try {
      if (localStorage.getItem(flagKey) === '1') continue;
    } catch {
      continue;
    }

    const targetClassUpper = seed.className.trim().toUpperCase();
    for (const day of seed.days) {
      const existing = Array.isArray(next[day]) ? [...next[day]] : [];
      const matchIdx = existing.findIndex((slot) => {
        const hasId =
          slot.classInCourseId === seed.courseId ||
          (slot.classInUrl || '').includes(seed.courseId);
        const hasClass = slot.classes.some((c) => c.trim().toUpperCase() === targetClassUpper);
        return hasId || hasClass;
      });

      if (matchIdx >= 0) {
        const current = existing[matchIdx];
        if (!current.classInCourseId || !current.classInUrl || !current.teacher) {
          existing[matchIdx] = {
            ...current,
            teacher: current.teacher || seed.teacher,
            classInCourseId: current.classInCourseId || seed.courseId,
            classInUrl: current.classInUrl || seed.url,
          };
          next[day] = existing;
          changed = true;
        }
      } else {
        next[day] = [
          {
            time: seed.time,
            classes: [seed.className],
            teacher: seed.teacher,
            classInCourseId: seed.courseId,
            classInUrl: seed.url,
          },
          ...existing,
        ];
        changed = true;
      }
    }

    try {
      localStorage.setItem(flagKey, '1');
    } catch {
      // Ignore storage errors
    }
  }

  return { next, changed };
}

const EMPTY_UNAUTH_ACCOUNT: UserAccount = {
  id: '',
  name: '',
  initials: '',
  role: 'teacher',
  status: 'inactive',
};

export default function App() {
  const [appState, setAppState] = useState<AppState>(() => loadAppState());
  const [accounts, setAccounts] = useState<UserAccount[]>(() => loadAccounts());
  const [verifiedAccount, setVerifiedAccount] = useState<UserAccount | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(
    () => detectInitialStudentRoomCode() === null
  );
  const [supabaseSessionEmail, setSupabaseSessionEmail] = useState<string | null>(null);
  const [weeklyLessons, setWeeklyLessons] = useState<number[]>(() => loadWeeklyLessons());
  const [schedules, setSchedules] = useState<WeeklyScheduleMap>(() => {
    const initial = loadWeeklySchedule();
    const { next, changed } = applyPendingClassInSeeds(initial, 'local');
    if (changed) {
      saveWeeklySchedule(next);
      return next;
    }
    return initial;
  });
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(() => loadSupabaseConfig());

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [selectedTopicFilter, setSelectedTopicFilter] = useState<string>('all');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [initialRoomNumber, setInitialRoomNumber] = useState<number | null>(null);
  const [initialRoomTeacherId, setInitialRoomTeacherId] = useState<string | null>(null);
  const [studentRoomCode, setStudentRoomCode] = useState<string | null>(() =>
    detectInitialStudentRoomCode()
  );

  // Keep studentRoomCode synchronized with browser navigation / new links on the same machine
  const navigateToStudentRoomCode = useCallback((rawCode: string | null) => {
    const cleaned = rawCode ? rawCode.trim().toUpperCase() : null;
    setStudentRoomCode(cleaned);
    try {
      const url = new URL(window.location.href);
      if (cleaned) {
        url.searchParams.set('student_room', '1');
        url.searchParams.set('code', cleaned);
      } else {
        url.searchParams.delete('student_room');
        url.searchParams.delete('code');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setStudentRoomCode(detectInitialStudentRoomCode());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Modals
  const [uploadModalState, setUploadModalState] = useState<{
    open: boolean;
    mode: 'material' | 'exercise';
    lessonId: string;
    sectionKey: string;
    materialType: MaterialType;
    roomId?: string;
  }>({
    open: false,
    mode: 'material',
    lessonId: 'lesson-50',
    sectionKey: 'udsc1_intro',
    materialType: 'lecture',
  });
  const [previewMaterial, setPreviewMaterial] = useState<MaterialItem | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [weeklyLessonsModalOpen, setWeeklyLessonsModalOpen] = useState(false);
  const [weeklyScheduleModalOpen, setWeeklyScheduleModalOpen] = useState(false);
  const [syncingClassIn, setSyncingClassIn] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const participantsRef = useRef<Participant[]>(appState.participants);
  useEffect(() => {
    participantsRef.current = appState.participants;
  }, [appState.participants]);

  const practiceRoomsRef = useRef<Record<string, PracticeRoom>>(appState.practiceRooms);
  useEffect(() => {
    practiceRoomsRef.current = appState.practiceRooms;
  }, [appState.practiceRooms]);

  const isStudentModeRef = useRef<boolean>(studentRoomCode !== null);
  isStudentModeRef.current = studentRoomCode !== null;

  const addToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const currentAccount = useMemo(
    () => verifiedAccount || EMPTY_UNAUTH_ACCOUNT,
    [verifiedAccount]
  );

  const activeLesson = useMemo(() => getLessonById(activeLessonId), [activeLessonId]);

  const updateAppState = useCallback(
    (updater: (prev: AppState) => AppState, broadcastSync = true) => {
      setAppState((prev) => {
        const next = updater(prev);
        // Student tabs must NEVER overwrite teacher's shared localStorage or broadcast full state_sync
        if (!isStudentModeRef.current) {
          saveAppState(next);
          if (broadcastSync) {
            realtimeService.broadcast({ type: 'state_sync', payload: next });
          }
        }
        return next;
      });
    },
    []
  );

  const applySupabaseBundle = useCallback(
    (bundle: SupabaseSyncBundle) => {
      if (bundle.accounts && bundle.accounts.length > 0) {
        setAccounts(bundle.accounts);
        saveAccounts(bundle.accounts);
      }
      if (bundle.schedules) {
        setSchedules(bundle.schedules);
        saveWeeklySchedule(bundle.schedules);
      }
      if (bundle.weeklyLessons && bundle.weeklyLessons.length > 0) {
        setWeeklyLessons(bundle.weeklyLessons);
        saveWeeklyLessons(bundle.weeklyLessons);
      }
      updateAppState(
        (prev) => ({
          ...prev,
          materials: bundle.materials ?? prev.materials,
          homeworkMeta: bundle.homeworkMeta
            ? { ...prev.homeworkMeta, ...bundle.homeworkMeta }
            : prev.homeworkMeta,
          exercises: bundle.exercises ?? prev.exercises,
          practiceRooms: bundle.practiceRooms ?? prev.practiceRooms,
          participants: bundle.participants ?? prev.participants,
          submissions: bundle.submissions ?? prev.submissions,
        }),
        false
      );
    },
    [updateAppState]
  );

  const upsertIncomingParticipant = useCallback(
    (incoming: Participant) => {
      if (!incoming || !incoming.id || !incoming.roomId) return;
      let accepted = false;
      updateAppState((prev) => {
        const targetRoom = prev.practiceRooms[incoming.roomId];
        if (targetRoom && !isParticipantInActiveSession(incoming, targetRoom)) {
          return prev;
        }
        accepted = true;
        const idx = prev.participants.findIndex(
          (p) =>
            p.id === incoming.id ||
            (p.roomId === incoming.roomId && p.studentId === incoming.studentId)
        );
        if (idx === -1) {
          return { ...prev, participants: [...prev.participants, incoming] };
        }
        const existing = prev.participants[idx];
        const merged: Participant = {
          ...existing,
          ...incoming,
          latestIframeUrl: incoming.latestIframeUrl || existing.latestIframeUrl,
          latestCanvasUrl: incoming.latestCanvasUrl || existing.latestCanvasUrl,
          latestPhotoUrl: incoming.latestPhotoUrl || existing.latestPhotoUrl,
          liveFields: incoming.liveFields || existing.liveFields,
          liveExerciseTitle: incoming.liveExerciseTitle || existing.liveExerciseTitle,
          screenStatus: incoming.screenStatus || existing.screenStatus,
          bonusPoints: existing.bonusPoints || incoming.bonusPoints || 0,
        };
        return {
          ...prev,
          participants: prev.participants.map((p, i) => (i === idx ? merged : p)),
        };
      }, false);

      if (accepted && !isStudentModeRef.current) {
        realtimeService.ensureTeacherSubscribedToParticipant(
          incoming.roomId,
          incoming.studentId,
          handleLiveStudentBroadcastRef.current
        );
      }
    },
    [updateAppState]
  );

  const handleLiveStudentBroadcastRef = useRef<
    (eventType: string, payload: Record<string, unknown>) => void
  >(() => {});

  const applyDataSyncPayload = useCallback(
    (payload: Record<string, unknown>) => {
      const table = String(payload?.table || '');
      const action = String(payload?.action || '');
      if (table === 'lesson_materials') {
        if (action === 'delete' && payload?.id) {
          const delId = String(payload.id);
          updateAppState(
            (prev) => ({
              ...prev,
              materials: prev.materials.filter((m) => m.id !== delId),
            }),
            false
          );
        } else if (action === 'upsert' && payload?.item && typeof payload.item === 'object') {
          const item = payload.item as MaterialItem;
          if (!item.id) return;
          updateAppState((prev) => {
            const exists = prev.materials.some((m) => m.id === item.id);
            return {
              ...prev,
              materials: exists
                ? prev.materials.map((m) => (m.id === item.id ? item : m))
                : [item, ...prev.materials],
            };
          }, false);
        }
      } else if (table === 'exercises') {
        if (action === 'delete' && payload?.id) {
          const delId = String(payload.id);
          updateAppState(
            (prev) => ({
              ...prev,
              exercises: prev.exercises.filter((e) => e.id !== delId),
            }),
            false
          );
        } else if (action === 'upsert' && payload?.item && typeof payload.item === 'object') {
          const item = payload.item as ExerciseItem;
          if (!item.id) return;
          const toFront = Boolean(payload.toFront);
          updateAppState((prev) => {
            const exists = prev.exercises.some((e) => e.id === item.id);
            if (toFront) {
              return {
                ...prev,
                exercises: [item, ...prev.exercises.filter((e) => e.id !== item.id)],
              };
            }
            return {
              ...prev,
              exercises: exists
                ? prev.exercises.map((e) => (e.id === item.id ? item : e))
                : [...prev.exercises, item],
            };
          }, false);
        }
      } else if (table === 'homework_meta' && payload?.lessonId && payload?.meta) {
        const lid = String(payload.lessonId);
        const meta = payload.meta as HomeworkMeta;
        updateAppState(
          (prev) => ({
            ...prev,
            homeworkMeta: {
              ...prev.homeworkMeta,
              [lid]: meta,
            },
          }),
          false
        );
      } else if (table === 'weekly_lessons' && Array.isArray(payload?.weeklyLessons)) {
        const nums = (payload.weeklyLessons as unknown[])
          .map((n) => Number(n))
          .filter((n) => Number.isInteger(n) && n > 0);
        if (nums.length > 0) {
          setWeeklyLessons(nums);
          saveWeeklyLessons(nums);
        }
      } else if (table === 'weekly_schedules' && payload?.schedules) {
        const remoteSched = payload.schedules as WeeklyScheduleMap;
        setSchedules(remoteSched);
        saveWeeklySchedule(remoteSched);
      }
    },
    [updateAppState]
  );

  const handleLiveStudentBroadcast = useCallback(
    (eventType: string, payload: Record<string, unknown>) => {
      if (eventType === 'DATA_SYNC') {
        applyDataSyncPayload(payload);
        return;
      }

      if (eventType === 'PARTICIPANT_JOINED' && payload?.participant) {
        upsertIncomingParticipant(payload.participant as Participant);
        return;
      }

      if (eventType === 'SUBMISSION_ADDED' && payload?.submission) {
        const sub = payload.submission as Submission;
        if (sub?.id) {
          updateAppState((prev) => {
            const exists = prev.submissions.some((s) => s.id === sub.id);
            return {
              ...prev,
              submissions: exists
                ? prev.submissions.map((s) => (s.id === sub.id ? sub : s))
                : [...prev.submissions, sub],
            };
          }, false);
        }
        return;
      }

      if (eventType !== 'STUDENT_LIVE_PROGRESS') return;
      const stuId = String(payload.studentId || '');
      if (!stuId) return;
      const payloadRoomId = typeof payload.roomId === 'string' ? payload.roomId : '';
      const payloadRoomCode =
        typeof payload.roomCode === 'string' ? payload.roomCode.trim().toUpperCase() : '';
      const incomingFields =
        payload.liveFields && typeof payload.liveFields === 'object'
          ? (payload.liveFields as Record<string, string>)
          : null;
      const incomingText = typeof payload.textAnswer === 'string' ? payload.textAnswer.trim() : '';

      let autoSubscribedRoomId = '';
      updateAppState(
        (prev) => {
          const matchedRoom = payloadRoomId ? prev.practiceRooms[payloadRoomId] : undefined;
          if (matchedRoom) {
            if (matchedRoom.status === 'closed') return prev;
            if (
              payloadRoomCode &&
              matchedRoom.roomCode &&
              payloadRoomCode !== matchedRoom.roomCode.toUpperCase()
            ) {
              return prev;
            }
          }

          const existingIdx = prev.participants.findIndex(
            (p) => p.studentId === stuId && (!payloadRoomId || p.roomId === payloadRoomId)
          );

          // Auto-register student if they sent a live frame for the current open room before DB sync caught up
          if (existingIdx === -1) {
            if (!payloadRoomId || !matchedRoom || matchedRoom.status !== 'open') return prev;
            const autoName =
              typeof payload.studentName === 'string' && payload.studentName.trim()
                ? payload.studentName.trim()
                : 'Học sinh';
            const nowIso = new Date().toISOString();
            const created: Participant = {
              id: `${payloadRoomId}__${stuId}`,
              roomId: payloadRoomId,
              studentId: stuId,
              studentName: autoName,
              sessionTokenHash: matchedRoom.roomCode || payloadRoomCode || 'session_ok',
              status: 'active',
              joinedAt: nowIso,
              lastSeenAt: nowIso,
              bonusPoints: 0,
              screenStatus:
                typeof payload.screenStatus === 'string' && payload.screenStatus
                  ? payload.screenStatus
                  : 'sharing',
              liveExerciseTitle:
                typeof payload.exerciseTitle === 'string' ? payload.exerciseTitle : undefined,
              latestIframeUrl:
                typeof payload.iframeSnapshotUrl === 'string'
                  ? payload.iframeSnapshotUrl
                  : undefined,
              latestCanvasUrl:
                typeof payload.canvasDataUrl === 'string' ? payload.canvasDataUrl : undefined,
              latestPhotoUrl:
                typeof payload.photoDataUrl === 'string' ? payload.photoDataUrl : undefined,
              liveFields: incomingFields || (incomingText ? { 'Đáp án tự luận': incomingText } : undefined),
            };
            autoSubscribedRoomId = payloadRoomId;
            return {
              ...prev,
              participants: [...prev.participants, created],
            };
          }

          return {
            ...prev,
            participants: prev.participants.map((p, idx) => {
              if (idx !== existingIdx) return p;
              const incomingActivity = Array.isArray(payload.liveActivity)
                ? (payload.liveActivity as Participant['liveActivity'])
                : typeof payload.liveActivity === 'string' && payload.liveActivity
                ? [
                    ...(p.liveActivity || []).slice(-6),
                    {
                      type: payload.liveActivity,
                      label: payload.liveActivity,
                      time: new Date().toLocaleTimeString('vi-VN'),
                    },
                  ]
                : p.liveActivity;

              let nextLiveFields = p.liveFields;
              if (incomingFields) {
                nextLiveFields = { ...incomingFields };
                if (incomingText) {
                  nextLiveFields['Đáp án tự luận'] = incomingText;
                }
              } else if (incomingText) {
                nextLiveFields = { ...(p.liveFields || {}), 'Đáp án tự luận': incomingText };
              }

              return {
                ...p,
                lastSeenAt: new Date().toISOString(),
                screenStatus:
                  typeof payload.screenStatus === 'string' && payload.screenStatus
                    ? payload.screenStatus
                    : p.screenStatus || 'sharing',
                liveExerciseTitle:
                  typeof payload.exerciseTitle === 'string' && payload.exerciseTitle
                    ? payload.exerciseTitle
                    : p.liveExerciseTitle,
                latestIframeUrl:
                  typeof payload.iframeSnapshotUrl === 'string' && payload.iframeSnapshotUrl
                    ? payload.iframeSnapshotUrl
                    : p.latestIframeUrl,
                latestCanvasUrl:
                  typeof payload.canvasDataUrl === 'string' && payload.canvasDataUrl
                    ? payload.canvasDataUrl
                    : p.latestCanvasUrl,
                latestPhotoUrl:
                  typeof payload.photoDataUrl === 'string' && payload.photoDataUrl
                    ? payload.photoDataUrl
                    : p.latestPhotoUrl,
                liveActivity: incomingActivity,
                liveFields: nextLiveFields,
              };
            }),
          };
        },
        false
      );

      if (autoSubscribedRoomId && !isStudentModeRef.current) {
        realtimeService.ensureTeacherSubscribedToParticipant(
          autoSubscribedRoomId,
          stuId,
          handleLiveStudentBroadcastRef.current
        );
      }
    },
    [applyDataSyncPayload, updateAppState, upsertIncomingParticipant]
  );

  handleLiveStudentBroadcastRef.current = handleLiveStudentBroadcast;

  // Same-browser tab sync via BroadcastChannel (state + live student HTML progress + joins)
  useEffect(() => {
    const unsub = realtimeService.subscribe((event) => {
      if (event.type === 'state_sync' && event.payload) {
        const remote = event.payload as AppState;
        setAppState((prev) => {
          // Preserve volatile live screenshots when another teacher tab pushes slimmed state
          const mergedParticipants = remote.participants.map((rp) => {
            const local = prev.participants.find((lp) => lp.id === rp.id);
            if (!local) return rp;
            return {
              ...rp,
              latestIframeUrl: rp.latestIframeUrl || local.latestIframeUrl,
              latestCanvasUrl: rp.latestCanvasUrl || local.latestCanvasUrl,
              latestPhotoUrl: rp.latestPhotoUrl || local.latestPhotoUrl,
              liveFields: rp.liveFields || local.liveFields,
              screenStatus: rp.screenStatus || local.screenStatus,
            };
          });
          const merged = { ...remote, participants: mergedParticipants };
          if (!isStudentModeRef.current) {
            saveAppState(merged);
          }
          return merged;
        });
      } else if (event.type === 'participant_joined' && event.payload) {
        upsertIncomingParticipant(event.payload as Participant);
      } else if (event.type === 'submission_added' && event.payload) {
        const sub = event.payload as Submission;
        if (sub?.id) {
          updateAppState((prev) => {
            const exists = prev.submissions.some((s) => s.id === sub.id);
            return {
              ...prev,
              submissions: exists
                ? prev.submissions.map((s) => (s.id === sub.id ? sub : s))
                : [...prev.submissions, sub],
            };
          }, false);
        }
      } else if (event.type === 'data_sync' && event.payload) {
        applyDataSyncPayload(event.payload as Record<string, unknown>);
      } else if (event.type === 'student_live_progress' && event.payload) {
        handleLiveStudentBroadcast(
          'STUDENT_LIVE_PROGRESS',
          event.payload as Record<string, unknown>
        );
      } else if (event.type === 'room_status_changed' && event.payload) {
        const p = event.payload as {
          roomId?: string;
          roomCode?: string;
          previousRoomCode?: string;
          status?: PracticeRoom['status'];
          reason?: RoomCloseReason;
          teacherId?: string;
          teacherName?: string;
          openedAt?: string | null;
          autoCloseAt?: string | null;
        };
        if (p.previousRoomCode) {
          markRoomCodeClosed(p.previousRoomCode, 'rotated', {
            roomId: p.roomId,
            teacherId: p.teacherId,
            teacherName: p.teacherName,
            replacedByCode: p.roomCode,
          });
        }
        if (p.status === 'closed' && p.roomCode) {
          markRoomCodeClosed(p.roomCode, p.reason || 'manual', {
            roomId: p.roomId,
            teacherId: p.teacherId,
            teacherName: p.teacherName,
          });
        }
        if (p.roomId) {
          const shouldClearOldParts =
            p.status === 'closed' || Boolean(p.previousRoomCode) || p.reason === 'rotated';
          updateAppState((prev) => {
            const existing = prev.practiceRooms[p.roomId!];
            if (!existing) return prev;
            const nextRoom: PracticeRoom = {
              ...existing,
              status: p.status || existing.status,
              roomCode: p.roomCode || existing.roomCode,
              openedAt: p.openedAt !== undefined ? p.openedAt : existing.openedAt,
              autoCloseAt: p.autoCloseAt !== undefined ? p.autoCloseAt : existing.autoCloseAt,
              closedAt: p.status === 'closed' ? new Date().toISOString() : null,
            };
            return {
              ...prev,
              practiceRooms: {
                ...prev.practiceRooms,
                [p.roomId!]: nextRoom,
              },
              participants: shouldClearOldParts
                ? prev.participants.filter((part) => part.roomId !== p.roomId)
                : prev.participants,
            };
          }, false);
        }
      }
    });
    return unsub;
  }, [applyDataSyncPayload, handleLiveStudentBroadcast, updateAppState, upsertIncomingParticipant]);

  // Strict Supabase Auth Session Restore & Auth State Listener (No localStorage bypass)
  useEffect(() => {
    if (studentRoomCode !== null) {
      setAuthChecking(false);
      return;
    }
    let cancelled = false;
    setAuthChecking(true);
    clearAuthState();

    async function verifySession() {
      try {
        const sessionProf = await realtimeService.getSupabaseSessionProfile();
        if (cancelled) return;
        if (sessionProf) {
          setVerifiedAccount(sessionProf.account);
          setSupabaseSessionEmail(sessionProf.email || null);
          setAccounts((prev) => {
            const exists = prev.some((a) => a.id === sessionProf.account.id);
            const next = exists
              ? prev.map((a) => (a.id === sessionProf.account.id ? sessionProf.account : a))
              : [sessionProf.account, ...prev];
            saveAccounts(next);
            return next;
          });
        } else {
          setVerifiedAccount(null);
          setSupabaseSessionEmail(null);
        }
      } finally {
        if (!cancelled) setAuthChecking(false);
      }
    }

    void verifySession();

    const unsubAuth = realtimeService.subscribeSupabaseAuthChange({
      onSignedOut: () => {
        if (cancelled) return;
        setVerifiedAccount(null);
        setSupabaseSessionEmail(null);
        setSettingsOpen(false);
        setActiveLessonId(null);
        setActiveTab('overview');
      },
      onSignedIn: (sessionProf) => {
        if (cancelled) return;
        setVerifiedAccount(sessionProf.account);
        setSupabaseSessionEmail(sessionProf.email || null);
        setAccounts((prev) => {
          const exists = prev.some((a) => a.id === sessionProf.account.id);
          const next = exists
            ? prev.map((a) => (a.id === sessionProf.account.id ? sessionProf.account : a))
            : [sessionProf.account, ...prev];
          saveAccounts(next);
          return next;
        });
      },
    });

    return () => {
      cancelled = true;
      unsubAuth();
    };
  }, [studentRoomCode]);

  // Full Supabase Sync & Global Admin Realtime (ONLY after teacher/admin session is verified)
  useEffect(() => {
    if (studentRoomCode !== null || !verifiedAccount) return;
    let cancelled = false;

    async function syncAuthenticatedWorkspace() {
      const bundle = await realtimeService.syncFromSupabase(true, accounts);
      if (cancelled || !bundle) return;
      if (bundle.accounts) {
        const selfRow = bundle.accounts.find((a) => a.id === verifiedAccount?.id);
        if (selfRow && selfRow.status === 'locked') {
          await realtimeService.signOutSupabase();
          if (!cancelled) {
            setVerifiedAccount(null);
            setSupabaseSessionEmail(null);
            addToast('Tài khoản của bạn đã bị khóa bởi Quản trị viên.', 'error');
          }
          return;
        }
      }
      applySupabaseBundle(bundle);

      // One-time seed of configured ClassIn classes (C6.A3 Cô Tràng, C6.E Thầy Đức) into existing schedules
      const baseSched = bundle.schedules ?? loadWeeklySchedule();
      const { next: seededSched, changed: seededChanged } = applyPendingClassInSeeds(
        baseSched,
        'remote'
      );
      if (seededChanged) {
        setSchedules(seededSched);
        saveWeeklySchedule(seededSched);
        if (verifiedAccount?.role === 'admin') {
          void realtimeService.saveWeeklyScheduleToSupabase(seededSched, verifiedAccount.id);
        }
      }

      // Auto-backfill Admin's local configuration if Supabase doesn't have it yet
      // (ensures previously edited weekly lessons/schedules immediately reach all teachers)
      if (verifiedAccount?.role === 'admin') {
        if (!bundle.weeklyLessons) {
          const localWeekly = loadWeeklyLessons();
          if (localWeekly.length > 0) {
            void realtimeService.saveWeeklyLessonsToSupabase(localWeekly);
          }
        }
        if (!bundle.schedules) {
          const localSched = loadWeeklySchedule();
          if (Object.values(localSched).some((slots) => slots.length > 0)) {
            void realtimeService.saveWeeklyScheduleToSupabase(localSched, verifiedAccount.id);
          }
        }
        if (!bundle.homeworkMeta) {
          const localHw = loadAppState().homeworkMeta;
          if (localHw && Object.keys(localHw).length > 0) {
            void realtimeService.saveHomeworkMetaToSupabase(localHw);
          }
        }
      }
    }

    void syncAuthenticatedWorkspace();

    const unsubAdmin = realtimeService.subscribeAdminSync({
      onPracticeRoomChange: (eventType, row, oldId) => {
        updateAppState((prev) => {
          const nextRooms = { ...prev.practiceRooms };
          if (eventType === 'DELETE' && oldId) {
            delete nextRooms[oldId];
          } else if (row) {
            nextRooms[row.id] = row;
          }
          return { ...prev, practiceRooms: nextRooms };
        }, false);
      },
      onParticipantChange: (eventType, row, oldId) => {
        updateAppState((prev) => {
          if (eventType === 'DELETE' && oldId) {
            return {
              ...prev,
              participants: prev.participants.filter((p) => p.id !== oldId),
            };
          }
          if (!row) return prev;
          const targetRoom = prev.practiceRooms[row.roomId];
          if (targetRoom && !isParticipantInActiveSession(row, targetRoom)) {
            return {
              ...prev,
              participants: prev.participants.filter((p) => p.id !== row.id),
            };
          }
          realtimeService.ensureTeacherSubscribedToParticipant(
            row.roomId,
            row.studentId,
            handleLiveStudentBroadcast
          );
          const idx = prev.participants.findIndex((p) => p.id === row.id);
          if (idx === -1) {
            return { ...prev, participants: [...prev.participants, row] };
          }
          const merged = {
            ...prev.participants[idx],
            ...row,
            latestIframeUrl: prev.participants[idx].latestIframeUrl,
            latestCanvasUrl: prev.participants[idx].latestCanvasUrl,
            latestPhotoUrl: prev.participants[idx].latestPhotoUrl,
            liveFields: prev.participants[idx].liveFields,
            liveExerciseTitle: prev.participants[idx].liveExerciseTitle,
            screenStatus: prev.participants[idx].screenStatus,
            bonusPoints: prev.participants[idx].bonusPoints || row.bonusPoints || 0,
          };
          return {
            ...prev,
            participants: prev.participants.map((p, i) => (i === idx ? merged : p)),
          };
        }, false);
      },
      onSubmissionChange: (eventType, row, oldId) => {
        updateAppState((prev) => {
          if (eventType === 'DELETE' && oldId) {
            return {
              ...prev,
              submissions: prev.submissions.filter((s) => s.id !== oldId),
            };
          }
          if (!row) return prev;
          const exists = prev.submissions.some((s) => s.id === row.id);
          return {
            ...prev,
            submissions: exists
              ? prev.submissions.map((s) => (s.id === row.id ? row : s))
              : [...prev.submissions, row],
          };
        }, false);
      },
      onExerciseChange: (eventType, row, oldId) => {
        updateAppState((prev) => {
          if (eventType === 'DELETE' && oldId) {
            return { ...prev, exercises: prev.exercises.filter((e) => e.id !== oldId) };
          }
          if (!row) return prev;
          const exists = prev.exercises.some((e) => e.id === row.id);
          return {
            ...prev,
            exercises: exists
              ? prev.exercises.map((e) => (e.id === row.id ? row : e))
              : [...prev.exercises, row],
          };
        }, false);
      },
      onMaterialChange: (eventType, row, oldId) => {
        updateAppState((prev) => {
          if (eventType === 'DELETE' && oldId) {
            return { ...prev, materials: prev.materials.filter((m) => m.id !== oldId) };
          }
          if (!row) return prev;
          const exists = prev.materials.some((m) => m.id === row.id);
          return {
            ...prev,
            materials: exists
              ? prev.materials.map((m) => (m.id === row.id ? row : m))
              : [row, ...prev.materials],
          };
        }, false);
      },
      onWeeklyLessonsChange: (nums) => {
        if (nums.length > 0) {
          setWeeklyLessons(nums);
          saveWeeklyLessons(nums);
        }
      },
      onHomeworkMetaChange: (metaMap) => {
        updateAppState(
          (prev) => ({
            ...prev,
            homeworkMeta: { ...prev.homeworkMeta, ...metaMap },
          }),
          false
        );
      },
      onScheduleChange: () => {
        void realtimeService.loadWeeklyScheduleFromSupabase().then((remoteSched) => {
          if (remoteSched) {
            setSchedules(remoteSched);
            saveWeeklySchedule(remoteSched);
          }
        });
      },
      onBroadcastEvent: handleLiveStudentBroadcast,
    });

    return () => {
      cancelled = true;
      unsubAdmin();
    };
  }, [studentRoomCode, verifiedAccount?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lightweight curriculum sync (lesson_materials + exercises + weeklyLessons + schedules) so teachers always see Admin edits
  const syncCurriculumContent = useCallback(
    async (force = false) => {
      if (isStudentModeRef.current || !verifiedAccount) return;
      const fresh = await realtimeService.syncCurriculumContentFromSupabase(force);
      if (!fresh) return;
      if (fresh.weeklyLessons && fresh.weeklyLessons.length > 0) {
        setWeeklyLessons(fresh.weeklyLessons);
        saveWeeklyLessons(fresh.weeklyLessons);
      }
      if (fresh.schedules) {
        setSchedules(fresh.schedules);
        saveWeeklySchedule(fresh.schedules);
      }
      updateAppState(
        (prev) => ({
          ...prev,
          materials: fresh.materials ?? prev.materials,
          homeworkMeta: fresh.homeworkMeta
            ? { ...prev.homeworkMeta, ...fresh.homeworkMeta }
            : prev.homeworkMeta,
          exercises: fresh.exercises ?? prev.exercises,
        }),
        false
      );
    },
    [updateAppState, verifiedAccount]
  );

  // Sync latest Admin materials/exercises/weeklyLessons when opening a lesson, switching tabs, returning to the tab, or periodically
  useEffect(() => {
    if (studentRoomCode !== null || !verifiedAccount) return;
    void syncCurriculumContent(false);
  }, [activeLessonId, activeTab, studentRoomCode, verifiedAccount, syncCurriculumContent]);

  useEffect(() => {
    if (studentRoomCode !== null || !verifiedAccount) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncCurriculumContent(false);
      }
    };
    const onFocus = () => {
      void syncCurriculumContent(false);
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncCurriculumContent(false);
      }
    }, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(intervalId);
    };
  }, [studentRoomCode, verifiedAccount, syncCurriculumContent]);

  const syncRoomParticipantsFromServer = useCallback(
    (roomId: string) => {
      const currentRoom = practiceRoomsRef.current[roomId];
      const openedMs = currentRoom?.openedAt ? Date.parse(currentRoom.openedAt) : NaN;
      const sinceIso = Number.isFinite(openedMs)
        ? new Date(openedMs - 60_000).toISOString()
        : undefined;

      void realtimeService.syncSingleRoomData(roomId, sinceIso).then((res) => {
        if (!res) return;
        updateAppState((prev) => {
          const targetRoom = prev.practiceRooms[roomId];
          const othersParts = prev.participants.filter((p) => p.roomId !== roomId);
          const validRemoteParts = res.participants.filter((rp) =>
            isParticipantInActiveSession(rp, targetRoom)
          );
          const mergedById = new Map<string, Participant>();

          // Preserve active local participants for the current roomCode that may still be flushing to DB
          prev.participants
            .filter((lp) => lp.roomId === roomId && isParticipantInActiveSession(lp, targetRoom))
            .forEach((lp) => mergedById.set(lp.id, lp));

          validRemoteParts.forEach((rp) => {
            const localP = mergedById.get(rp.id);
            realtimeService.ensureTeacherSubscribedToParticipant(
              roomId,
              rp.studentId,
              handleLiveStudentBroadcast
            );
            mergedById.set(
              rp.id,
              localP
                ? {
                    ...rp,
                    latestIframeUrl: localP.latestIframeUrl || rp.latestIframeUrl,
                    latestCanvasUrl: localP.latestCanvasUrl || rp.latestCanvasUrl,
                    latestPhotoUrl: localP.latestPhotoUrl || rp.latestPhotoUrl,
                    liveFields: localP.liveFields || rp.liveFields,
                    liveExerciseTitle: localP.liveExerciseTitle || rp.liveExerciseTitle,
                    screenStatus: localP.screenStatus || rp.screenStatus,
                    bonusPoints: localP.bonusPoints || rp.bonusPoints || 0,
                  }
                : rp
            );
          });

          const othersSubs = prev.submissions.filter((s) => s.roomId !== roomId);
          const roomSubMap = new Map<string, Submission>();
          if (sinceIso) {
            prev.submissions
              .filter((s) => s.roomId === roomId)
              .forEach((s) => roomSubMap.set(s.id, s));
          }
          res.submissions.forEach((s) => roomSubMap.set(s.id, s));

          return {
            ...prev,
            participants: [...othersParts, ...Array.from(mergedById.values())],
            submissions: [...othersSubs, ...Array.from(roomSubMap.values())],
          };
        }, false);
      });
    },
    [handleLiveStudentBroadcast, updateAppState]
  );

  const activeRoomPollRef = useRef<number | null>(null);

  const handleAttachRoomRealtime = useCallback(
    (roomId: string) => {
      syncRoomParticipantsFromServer(roomId);
      realtimeService.attachTeacherToRoom(
        roomId,
        participantsRef.current,
        handleLiveStudentBroadcast
      );
      if (activeRoomPollRef.current !== null) {
        window.clearInterval(activeRoomPollRef.current);
      }
      activeRoomPollRef.current = window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          syncRoomParticipantsFromServer(roomId);
        }
      }, 45_000);
    },
    [handleLiveStudentBroadcast, syncRoomParticipantsFromServer]
  );

  const handleDetachRoomRealtime = useCallback(() => {
    if (activeRoomPollRef.current !== null) {
      window.clearInterval(activeRoomPollRef.current);
      activeRoomPollRef.current = null;
    }
    realtimeService.detachTeacherFromRoom();
  }, []);

  const handleRequestSyncStudents = useCallback(
    (roomId: string) => {
      syncRoomParticipantsFromServer(roomId);
      participantsRef.current
        .filter((p) => p.roomId === roomId && p.status !== 'removed')
        .forEach((p) => {
          realtimeService.ensureTeacherSubscribedToParticipant(
            roomId,
            p.studentId,
            handleLiveStudentBroadcast
          );
        });
      realtimeService.requestRoomSync(roomId);
      addToast('Đã đồng bộ danh sách & màn hình bài làm học sinh!', 'info');
    },
    [addToast, handleLiveStudentBroadcast, syncRoomParticipantsFromServer]
  );

  // Material Handlers
  const handleSaveMaterial = async (payload: {
    lessonId: string;
    sectionKey: string;
    materialType: MaterialType;
    title: string;
    file?: File | null;
    url?: string;
  }) => {
    const cleanSection = payload.sectionKey || 'lesson_intro';
    const id = `mat_sec_${cleanSection}__${Date.now().toString(36)}${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    let blobKey: string | null = null;
    let resolvedUrl = payload.url ? normalizeMaterialInputUrl(payload.url) : '';
    let format = detectMaterialFormat(payload.file?.name || resolvedUrl || payload.title);

    if (payload.file) {
      blobKey = `blob-${id}`;
      await saveFileBlob(blobKey, payload.file);
      const uploadedUrl = await realtimeService.uploadToSupabaseStorage(
        payload.file,
        `${payload.lessonId}/${id}-${payload.file.name}`
      );
      if (uploadedUrl) {
        resolvedUrl = uploadedUrl;
      }
      format = detectMaterialFormat(payload.file.name);
    }

    const newMat: MaterialItem = {
      id,
      lessonId: payload.lessonId,
      sectionKey: cleanSection,
      materialType: payload.materialType,
      title: payload.title,
      format,
      sourceType: payload.file ? 'file' : 'link',
      blobKey,
      url: resolvedUrl,
      updatedAt: new Date().toISOString(),
    };

    updateAppState((prev) => ({
      ...prev,
      materials: [newMat, ...prev.materials],
    }));
    const syncRes = await realtimeService.upsertMaterial(newMat);
    void realtimeService.logActivity(
      currentAccount.id,
      currentAccount.name,
      currentAccount.role,
      'upload_material',
      'lesson_materials',
      newMat.id,
      { lessonId: payload.lessonId, title: newMat.title }
    );
    if (syncRes.error) {
      addToast(
        `Đã lưu trên máy nhưng chưa đồng bộ được lên máy chủ (${syncRes.error}). Hãy kiểm tra đăng nhập Admin Supabase!`,
        'error'
      );
    } else {
      addToast(`Đã lưu & đồng bộ học liệu "${newMat.title}" cho tất cả giáo viên!`, 'success');
    }
  };

  const handleAddQuickGameLink = (
    lessonId: string,
    sectionKey: string,
    title: string,
    url: string,
    mode: 'game_embed' | 'game_newtab'
  ) => {
    const normalized = normalizeMaterialInputUrl(url);
    if (sectionKey === 'btvn_bonus') {
      const baseRoomId = getBaseRoomKey(lessonId, 5);
      const newEx: ExerciseItem = {
        id: `game_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
        roomId: baseRoomId,
        title,
        url: normalized,
        format: mode,
        answerKey: '',
        maxScore: 10,
        sourceType: 'link',
        updatedAt: new Date().toISOString(),
      };
      updateAppState((prev) => ({
        ...prev,
        exercises: [newEx, ...prev.exercises],
      }));
      void realtimeService.upsertExercise(newEx, true).then((res) => {
        if (res.error) {
          addToast(`Lưu trên máy OK nhưng lỗi đồng bộ máy chủ: ${res.error}`, 'error');
        }
      });
      addToast(`Đã lưu trò chơi "${title}" vào Game Room`, 'success');
      return;
    }

    const id = `mat_sec_${sectionKey}__${Date.now().toString(36)}${Math.random()
      .toString(36)
      .slice(2, 5)}`;
    const newMat: MaterialItem = {
      id,
      lessonId,
      sectionKey,
      materialType: 'lecture',
      title,
      format: mode,
      sourceType: mode,
      url: normalized,
      updatedAt: new Date().toISOString(),
    };
    updateAppState((prev) => ({
      ...prev,
      materials: [newMat, ...prev.materials],
    }));
    void realtimeService.upsertMaterial(newMat).then((res) => {
      if (res.error) {
        addToast(`Lưu trên máy OK nhưng lỗi đồng bộ máy chủ: ${res.error}`, 'error');
      }
    });
    addToast(`Đã thêm trò chơi "${title}"`, 'success');
  };

  const handleAddQuickGameToRoom = (
    room: PracticeRoom,
    title: string,
    url: string,
    mode: 'game_embed' | 'game_newtab'
  ) => {
    const normalized = normalizeMaterialInputUrl(url);
    const newEx: ExerciseItem = {
      id: `game_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      roomId: extractBaseRoomKey(room.id),
      title,
      url: normalized,
      format: mode,
      answerKey: '',
      maxScore: 10,
      sourceType: 'link',
      updatedAt: new Date().toISOString(),
    };
    updateAppState((prev) => ({
      ...prev,
      exercises: [newEx, ...prev.exercises],
    }));
    void realtimeService.upsertExercise(newEx, true).then((res) => {
      if (res.error) {
        addToast(`Lưu trên máy OK nhưng lỗi đồng bộ máy chủ: ${res.error}`, 'error');
      }
    });
    realtimeService.sendRoomCtrlBroadcast(room.id, 'DATA_SYNC_EXERCISES', { roomId: room.id });
    addToast(`Đã thêm game "${title}" vào phòng!`, 'success');
  };

  const handleActivateGame = (roomId: string, exerciseId: string) => {
    const target = appState.exercises.find((e) => e.id === exerciseId);
    if (!target) return;
    const activated: ExerciseItem = { ...target, updatedAt: new Date().toISOString() };
    updateAppState((prev) => ({
      ...prev,
      exercises: [activated, ...prev.exercises.filter((e) => e.id !== exerciseId)],
    }));
    void realtimeService.upsertExercise(activated, true).then((res) => {
      if (res.error) {
        addToast(`Lỗi đồng bộ máy chủ: ${res.error}`, 'error');
      }
    });
    realtimeService.sendRoomCtrlBroadcast(roomId, 'DATA_SYNC_EXERCISES', { roomId });
    addToast('Đã phát trò chơi cho học sinh!', 'success');
  };

  const handleDeleteExercise = (exerciseId: string, roomId: string) => {
    updateAppState((prev) => ({
      ...prev,
      exercises: prev.exercises.filter((e) => e.id !== exerciseId),
    }));
    void realtimeService.deleteExerciseFromSupabase(exerciseId, roomId).then((res) => {
      if (res.error) {
        addToast(`Đã xóa trên máy nhưng lỗi đồng bộ máy chủ: ${res.error}`, 'error');
      }
    });
    addToast('Đã xóa bài tập / trò chơi khỏi phòng.', 'info');
  };

  const handleUpdateExercise = (updated: ExerciseItem) => {
    const normalizedUrl = updated.url ? normalizeMaterialInputUrl(updated.url) : '';
    const keepSpecialFormat =
      updated.format === 'quiz' ||
      updated.format === 'game_embed' ||
      updated.format === 'game_newtab';
    const nextFormat = keepSpecialFormat
      ? updated.format
      : detectMaterialFormat(normalizedUrl || updated.title);
    const nextEx: ExerciseItem = {
      ...updated,
      roomId: extractBaseRoomKey(updated.roomId),
      url: normalizedUrl,
      format: nextFormat,
      updatedAt: new Date().toISOString(),
    };
    updateAppState((prev) => ({
      ...prev,
      exercises: prev.exercises.map((e) => (e.id === nextEx.id ? nextEx : e)),
    }));
    void realtimeService.upsertExercise(nextEx).then((res) => {
      if (res.error) {
        addToast(
          `Đã sửa trên máy nhưng chưa đồng bộ lên máy chủ (${res.error}). Hãy kiểm tra đăng nhập Admin!`,
          'error'
        );
      } else {
        addToast(`Đã cập nhật & đồng bộ "${nextEx.title}" cho giáo viên!`, 'success');
      }
    });
    realtimeService.sendRoomCtrlBroadcast(nextEx.roomId, 'DATA_SYNC_EXERCISES', {
      roomId: nextEx.roomId,
    });
  };

  const handleUpdateMaterial = (updated: MaterialItem) => {
    const normalizedUrl = updated.url ? normalizeMaterialInputUrl(updated.url) : '';
    const keepSpecialFormat =
      updated.format === 'game_embed' || updated.format === 'game_newtab';
    const nextFormat = keepSpecialFormat
      ? updated.format
      : detectMaterialFormat(normalizedUrl || updated.title);
    const nextMat: MaterialItem = {
      ...updated,
      url: normalizedUrl,
      format: nextFormat,
      updatedAt: new Date().toISOString(),
    };
    updateAppState((prev) => ({
      ...prev,
      materials: prev.materials.map((m) => (m.id === nextMat.id ? nextMat : m)),
    }));
    void realtimeService.upsertMaterial(nextMat).then((res) => {
      if (res.error) {
        addToast(
          `Đã sửa trên máy nhưng chưa đồng bộ lên máy chủ (${res.error}). Hãy kiểm tra đăng nhập Admin!`,
          'error'
        );
      } else {
        addToast(`Đã cập nhật & đồng bộ học liệu "${nextMat.title}" cho giáo viên!`, 'success');
      }
    });
    void realtimeService.logActivity(
      currentAccount.id,
      currentAccount.name,
      currentAccount.role,
      'update_material',
      'lesson_materials',
      nextMat.id,
      { title: nextMat.title }
    );
  };

  const handleDownloadMaterial = async (mat: MaterialItem) => {
    if (mat.blobKey) {
      const blob = await getFileBlob(mat.blobKey);
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = mat.title || 'tai-lieu-sparkle';
        a.click();
        URL.revokeObjectURL(url);
        return;
      }
    }
    if (mat.url) {
      const a = document.createElement('a');
      a.href = resolveRuntimeUrl(mat.url);
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  const handleDeleteMaterial = (matId: string) => {
    const target = appState.materials.find((m) => m.id === matId);
    if (target?.blobKey) {
      void deleteFileBlob(target.blobKey);
    }
    updateAppState((prev) => ({
      ...prev,
      materials: prev.materials.filter((m) => m.id !== matId),
    }));
    void realtimeService.deleteMaterialFromSupabase(matId).then((res) => {
      if (res.error) {
        addToast(`Đã xóa trên máy nhưng lỗi đồng bộ máy chủ: ${res.error}`, 'error');
      }
    });
    void realtimeService.logActivity(
      currentAccount.id,
      currentAccount.name,
      currentAccount.role,
      'delete_material',
      'lesson_materials',
      matId
    );
    addToast('Đã xóa học liệu', 'info');
  };

  const handleSaveHomeworkMeta = (lessonId: string, meta: HomeworkMeta) => {
    const nextMetaMap: Record<string, HomeworkMeta> = {
      ...appState.homeworkMeta,
      [lessonId]: meta,
    };
    updateAppState((prev) => ({
      ...prev,
      homeworkMeta: {
        ...prev.homeworkMeta,
        [lessonId]: meta,
      },
    }));
    realtimeService.broadcastAdminEvent('DATA_SYNC', {
      action: 'upsert',
      table: 'homework_meta',
      lessonId,
      meta,
      ts: Date.now(),
    });
    void realtimeService.saveHomeworkMetaToSupabase(nextMetaMap).then((res) => {
      if (res.error) {
        addToast(`Đã lưu trên máy nhưng lỗi đồng bộ máy chủ: ${res.error}`, 'error');
      } else {
        addToast('Đã lưu & đồng bộ dặn dò Bài tập về nhà!', 'success');
      }
    });
  };

  const resolveTeacherName = useCallback(
    (teacherId: string): string => {
      const acc = accounts.find((a) => a.id === teacherId);
      return acc?.name || (teacherId === currentAccount.id ? currentAccount.name : 'Giáo viên');
    },
    [accounts, currentAccount.id, currentAccount.name]
  );

  const closeRoomWithReason = useCallback(
    (roomId: string, reason: 'manual' | 'auto_15m') => {
      let closedRoom: PracticeRoom | null = null;
      const nowIso = new Date().toISOString();
      updateAppState((prev) => {
        const room = prev.practiceRooms[roomId];
        if (!room || room.status === 'closed') return prev;
        const ownerName = resolveTeacherName(room.teacherId);
        closedRoom = {
          ...room,
          teacherName: room.teacherName || ownerName,
          status: 'closed',
          closedAt: nowIso,
          autoCloseAt: null,
        };
        return {
          ...prev,
          practiceRooms: {
            ...prev.practiceRooms,
            [roomId]: closedRoom,
          },
          // Clear previous session students from the closed room immediately
          participants: prev.participants.filter((p) => p.roomId !== roomId),
        };
      });

      if (closedRoom) {
        const rm = closedRoom as PracticeRoom;
        const ownerName = rm.teacherName || resolveTeacherName(rm.teacherId);
        markRoomCodeClosed(rm.roomCode, reason, {
          roomId: rm.id,
          teacherId: rm.teacherId,
          teacherName: ownerName,
        });
        void realtimeService.upsertPracticeRoom(rm);
        void realtimeService.clearRoomParticipantsInSupabase(rm.id);
        realtimeService.sendRoomStatusChanged({
          roomId: rm.id,
          roomCode: rm.roomCode,
          status: 'closed',
          reason,
          teacherId: rm.teacherId,
          teacherName: ownerName,
          openedAt: rm.openedAt,
          autoCloseAt: null,
        });
        void realtimeService.logActivity(
          currentAccount.id,
          currentAccount.name,
          currentAccount.role,
          reason === 'auto_15m' ? 'auto_close_room_15m' : 'close_room',
          'practice_rooms',
          rm.id,
          { roomCode: rm.roomCode, reason }
        );
        if (reason === 'auto_15m') {
          addToast(`Phòng ${rm.roomCode} đã tự động đóng sau 15 phút.`, 'info');
        } else {
          addToast(
            `Đã đóng phòng ${rm.roomCode}. Học sinh không còn truy cập được bằng link cũ.`,
            'info'
          );
        }
      }
    },
    [addToast, currentAccount.id, currentAccount.name, currentAccount.role, resolveTeacherName, updateAppState]
  );

  // Automatic 15-minute room closer (scoped by teacher, or all rooms for Admin)
  useEffect(() => {
    if (studentRoomCode !== null) return;
    const checkExpiredRooms = () => {
      const now = Date.now();
      const rooms = Object.values(appState.practiceRooms);
      for (const rm of rooms) {
        if (rm.status !== 'open') continue;
        if (currentAccount.role !== 'admin' && rm.teacherId !== currentAccount.id) continue;
        if (isRoomAutoExpired(rm, now)) {
          closeRoomWithReason(rm.id, 'auto_15m');
        }
      }
    };
    checkExpiredRooms();
    const timer = window.setInterval(checkExpiredRooms, 5000);
    return () => window.clearInterval(timer);
  }, [
    appState.practiceRooms,
    closeRoomWithReason,
    currentAccount.id,
    currentAccount.role,
    studentRoomCode,
  ]);

  // Practice Room Handlers (Strictly isolated per teacher to avoid mix-ups)
  const ensureRoomOpen = useCallback(
    (lessonId: string, roomNumber: number, teacherIdOverride?: string): PracticeRoom => {
      const targetTeacherId =
        currentAccount.role === 'admin' && teacherIdOverride
          ? teacherIdOverride
          : currentAccount.id;
      const teacherName = resolveTeacherName(targetTeacherId);
      const roomId = `${lessonId}__r${roomNumber}__${targetTeacherId}`;
      const existing = appState.practiceRooms[roomId];
      const existingCodes = Object.values(appState.practiceRooms).map((r) => r.roomCode);
      const lesson = getLessonById(lessonId);
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const autoCloseIso = new Date(nowMs + ROOM_AUTO_CLOSE_MS).toISOString();

      if (existing) {
        const expired = isRoomAutoExpired(existing, nowMs);
        if (existing.status !== 'open' || expired) {
          const prevCode = existing.roomCode;
          const nextCode = generateUniqueRoomCode(lesson?.num || 50, roomNumber, [
            ...existingCodes,
            prevCode,
          ]);
          if (prevCode) {
            markRoomCodeClosed(prevCode, expired ? 'auto_15m' : 'rotated', {
              roomId,
              teacherId: targetTeacherId,
              teacherName,
              replacedByCode: nextCode,
            });
          }
          clearClosedRoomCode(nextCode);
          const updated: PracticeRoom = {
            ...existing,
            teacherId: targetTeacherId,
            teacherName,
            roomCode: nextCode,
            status: 'open',
            openedAt: nowIso,
            closedAt: null,
            autoCloseAt: autoCloseIso,
          };
          updateAppState((prev) => ({
            ...prev,
            practiceRooms: { ...prev.practiceRooms, [roomId]: updated },
            participants: prev.participants.filter((p) => p.roomId !== roomId),
          }));
          void realtimeService.upsertPracticeRoom(updated);
          void realtimeService.clearRoomParticipantsInSupabase(updated.id);
          realtimeService.sendRoomStatusChanged({
            roomId: updated.id,
            roomCode: updated.roomCode,
            previousRoomCode: prevCode,
            status: 'open',
            reason: 'rotated',
            teacherId: targetTeacherId,
            teacherName,
            openedAt: nowIso,
            autoCloseAt: autoCloseIso,
          });
          return updated;
        }
        if (!existing.autoCloseAt || !existing.teacherName) {
          const normalized: PracticeRoom = {
            ...existing,
            teacherName,
            openedAt: existing.openedAt || nowIso,
            autoCloseAt:
              existing.autoCloseAt ||
              new Date(
                (existing.openedAt ? Date.parse(existing.openedAt) : nowMs) + ROOM_AUTO_CLOSE_MS
              ).toISOString(),
          };
          updateAppState((prev) => ({
            ...prev,
            practiceRooms: { ...prev.practiceRooms, [roomId]: normalized },
          }));
          return normalized;
        }
        return existing;
      }

      const freshCode = generateUniqueRoomCode(lesson?.num || 50, roomNumber, existingCodes);
      clearClosedRoomCode(freshCode);
      const created: PracticeRoom = {
        id: roomId,
        lessonId,
        roomNumber,
        teacherId: targetTeacherId,
        teacherName,
        roomCode: freshCode,
        status: 'open',
        allowRejoin: true,
        createdAt: nowIso,
        openedAt: nowIso,
        closedAt: null,
        autoCloseAt: autoCloseIso,
      };
      updateAppState((prev) => ({
        ...prev,
        practiceRooms: { ...prev.practiceRooms, [roomId]: created },
      }));
      void realtimeService.upsertPracticeRoom(created);
      return created;
    },
    [
      appState.practiceRooms,
      currentAccount.id,
      currentAccount.role,
      resolveTeacherName,
      updateAppState,
    ]
  );

  const handleToggleRoomStatus = (roomId: string) => {
    const existing = appState.practiceRooms[roomId];
    if (!existing) return;

    if (existing.status === 'open') {
      closeRoomWithReason(roomId, 'manual');
      return;
    }

    // Reopening a closed room ALWAYS issues a brand-new room code & fresh 15-minute timer
    // so old links on the same or other devices can never re-enter the old room!
    const lesson = getLessonById(existing.lessonId);
    const existingCodes = Object.values(appState.practiceRooms).map((r) => r.roomCode);
    const prevCode = existing.roomCode;
    const newCode = generateUniqueRoomCode(lesson?.num || 50, existing.roomNumber, [
      ...existingCodes,
      prevCode,
    ]);
    const ownerName = existing.teacherName || resolveTeacherName(existing.teacherId);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const autoCloseIso = new Date(nowMs + ROOM_AUTO_CLOSE_MS).toISOString();

    if (prevCode) {
      markRoomCodeClosed(prevCode, 'rotated', {
        roomId: existing.id,
        teacherId: existing.teacherId,
        teacherName: ownerName,
        replacedByCode: newCode,
      });
    }
    clearClosedRoomCode(newCode);

    const reopened: PracticeRoom = {
      ...existing,
      teacherName: ownerName,
      roomCode: newCode,
      status: 'open',
      openedAt: nowIso,
      closedAt: null,
      autoCloseAt: autoCloseIso,
    };

    updateAppState((prev) => ({
      ...prev,
      practiceRooms: {
        ...prev.practiceRooms,
        [roomId]: reopened,
      },
      // Fresh session starts with 0 old participants
      participants: prev.participants.filter((p) => p.roomId !== roomId),
    }));
    void realtimeService.upsertPracticeRoom(reopened);
    void realtimeService.clearRoomParticipantsInSupabase(reopened.id);
    realtimeService.sendRoomStatusChanged({
      roomId: reopened.id,
      roomCode: reopened.roomCode,
      previousRoomCode: prevCode,
      status: 'open',
      reason: 'rotated',
      teacherId: reopened.teacherId,
      teacherName: ownerName,
      openedAt: nowIso,
      autoCloseAt: autoCloseIso,
    });
    void realtimeService.logActivity(
      currentAccount.id,
      currentAccount.name,
      currentAccount.role,
      'open_room',
      'practice_rooms',
      reopened.id,
      { roomCode: newCode, previousRoomCode: prevCode }
    );
    addToast(`Đã mở phòng mới (${newCode}) — tự đóng sau 15 phút!`, 'success');
  };

  const handleExtendRoomTimer = (roomId: string) => {
    const existing = appState.practiceRooms[roomId];
    if (!existing || existing.status !== 'open') return;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const autoCloseIso = new Date(nowMs + ROOM_AUTO_CLOSE_MS).toISOString();
    const ownerName = existing.teacherName || resolveTeacherName(existing.teacherId);
    const extended: PracticeRoom = {
      ...existing,
      teacherName: ownerName,
      openedAt: nowIso,
      autoCloseAt: autoCloseIso,
    };
    updateAppState((prev) => ({
      ...prev,
      practiceRooms: {
        ...prev.practiceRooms,
        [roomId]: extended,
      },
    }));
    void realtimeService.upsertPracticeRoom(extended);
    realtimeService.sendRoomStatusChanged({
      roomId: extended.id,
      roomCode: extended.roomCode,
      status: 'open',
      teacherId: extended.teacherId,
      teacherName: ownerName,
      openedAt: nowIso,
      autoCloseAt: autoCloseIso,
    });
    addToast(`Đã gia hạn phòng ${extended.roomCode} thêm 15 phút!`, 'success');
  };

  const handleToggleAllowRejoin = (roomId: string) => {
    let updatedRoom: PracticeRoom | null = null;
    updateAppState((prev) => {
      const room = prev.practiceRooms[roomId];
      if (!room) return prev;
      updatedRoom = { ...room, allowRejoin: !room.allowRejoin };
      return {
        ...prev,
        practiceRooms: {
          ...prev.practiceRooms,
          [roomId]: updatedRoom,
        },
      };
    });
    if (updatedRoom) {
      void realtimeService.upsertPracticeRoom(updatedRoom);
    }
  };

  const handleRegenerateRoomCode = (roomId: string) => {
    const existing = appState.practiceRooms[roomId];
    if (!existing) return;
    const lesson = getLessonById(existing.lessonId);
    const prevCode = existing.roomCode;
    const existingCodes = Object.values(appState.practiceRooms).map((r) => r.roomCode);
    const newCode = generateUniqueRoomCode(lesson?.num || 50, existing.roomNumber, [
      ...existingCodes,
      prevCode,
    ]);
    const ownerName = existing.teacherName || resolveTeacherName(existing.teacherId);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const autoCloseIso =
      existing.status === 'open' ? new Date(nowMs + ROOM_AUTO_CLOSE_MS).toISOString() : null;

    if (prevCode) {
      markRoomCodeClosed(prevCode, 'rotated', {
        roomId: existing.id,
        teacherId: existing.teacherId,
        teacherName: ownerName,
        replacedByCode: newCode,
      });
    }
    clearClosedRoomCode(newCode);

    const updatedRoom: PracticeRoom = {
      ...existing,
      teacherName: ownerName,
      roomCode: newCode,
      openedAt: existing.status === 'open' ? nowIso : existing.openedAt,
      autoCloseAt: autoCloseIso,
    };
    updateAppState((prev) => ({
      ...prev,
      practiceRooms: {
        ...prev.practiceRooms,
        [roomId]: updatedRoom,
      },
      participants: prev.participants.filter((p) => p.roomId !== roomId),
    }));
    void realtimeService.upsertPracticeRoom(updatedRoom);
    void realtimeService.clearRoomParticipantsInSupabase(updatedRoom.id);
    realtimeService.sendRoomStatusChanged({
      roomId: updatedRoom.id,
      roomCode: updatedRoom.roomCode,
      previousRoomCode: prevCode,
      status: updatedRoom.status,
      reason: 'rotated',
      teacherId: updatedRoom.teacherId,
      teacherName: ownerName,
      openedAt: updatedRoom.openedAt,
      autoCloseAt: updatedRoom.autoCloseAt,
    });
    addToast(`Đã tạo mã phòng mới (${newCode}). Link cũ đã bị vô hiệu hóa!`, 'success');
  };

  const handleSaveExercise = async (payload: {
    title: string;
    file?: File | null;
    url?: string;
    answerKey: string;
    maxScore: number;
  }) => {
    const roomId = uploadModalState.roomId;
    if (!roomId) return;
    const id = `ex-${Date.now()}`;
    let blobKey: string | null = null;
    let url = payload.url ? normalizeMaterialInputUrl(payload.url) : '';
    let format = detectMaterialFormat(payload.file?.name || url || payload.title);

    if (payload.file) {
      blobKey = `blob-${id}`;
      await saveFileBlob(blobKey, payload.file);
      const uploadedUrl = await realtimeService.uploadToSupabaseStorage(
        payload.file,
        `exercises/${roomId}/${id}-${payload.file.name}`
      );
      if (uploadedUrl) {
        url = uploadedUrl;
      }
      format = detectMaterialFormat(payload.file.name);
    }

    const newEx: ExerciseItem = {
      id,
      roomId: extractBaseRoomKey(roomId),
      title: payload.title,
      url,
      format,
      answerKey: payload.answerKey,
      maxScore: payload.maxScore,
      sourceType: payload.file ? 'file' : 'link',
      blobKey,
      updatedAt: new Date().toISOString(),
    };

    updateAppState((prev) => ({
      ...prev,
      exercises: [...prev.exercises, newEx],
    }));
    const syncRes = await realtimeService.upsertExercise(newEx);
    realtimeService.sendRoomCtrlBroadcast(roomId, 'DATA_SYNC_EXERCISES', { roomId });
    if (syncRes.error) {
      addToast(`Đã thêm bài tập trên máy nhưng lỗi đồng bộ máy chủ: ${syncRes.error}`, 'error');
    } else {
      addToast(`Đã thêm & đồng bộ bài tập "${newEx.title}"!`, 'success');
    }
  };

  const handleAddBuiltinQuizExercise = (roomId: string, lesson: Lesson) => {
    const questions =
      BUILTIN_QUESTIONS_BY_TOPIC[lesson.topicId] || BUILTIN_QUESTIONS_BY_TOPIC['topic-2'];
    const newEx: ExerciseItem = {
      id: `quiz-${Date.now()}`,
      roomId: extractBaseRoomKey(roomId),
      title: `Trắc nghiệm nhanh — ${lesson.fullTitle}`,
      url: '',
      format: 'quiz',
      answerKey: '',
      maxScore: 10,
      sourceType: 'builtin',
      questions,
      updatedAt: new Date().toISOString(),
    };
    updateAppState((prev) => ({
      ...prev,
      exercises: [...prev.exercises, newEx],
    }));
    void realtimeService.upsertExercise(newEx).then((res) => {
      if (res.error) {
        addToast(`Lỗi đồng bộ bộ câu hỏi lên máy chủ: ${res.error}`, 'error');
      }
    });
    realtimeService.sendRoomCtrlBroadcast(roomId, 'DATA_SYNC_EXERCISES', { roomId });
    addToast('Đã thêm bộ câu hỏi Toán 6 vào phòng!', 'success');
  };

  // Student Room Handlers
  const handleStudentJoinRoom = useCallback(
    (room: PracticeRoom, studentName: string): Participant => {
      const cleanName = studentName.trim();
      const sessionCode = (room.roomCode || 'session_ok').trim().toUpperCase();
      const existing = appState.participants.find(
        (p) =>
          p.roomId === room.id &&
          p.studentName.toLowerCase() === cleanName.toLowerCase() &&
          p.status !== 'removed' &&
          (p.sessionTokenHash || '').trim().toUpperCase() === sessionCode
      );
      if (existing && room.allowRejoin) {
        const refreshed: Participant = {
          ...existing,
          sessionTokenHash: sessionCode,
          lastSeenAt: new Date().toISOString(),
        };
        realtimeService.sendParticipantJoined(room.id, refreshed, true);
        void realtimeService.upsertParticipant(refreshed, true);
        return refreshed;
      }

      const studentId = `stu-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const participant: Participant = {
        id: `${room.id}__${studentId}`,
        roomId: room.id,
        studentId,
        studentName: cleanName,
        sessionTokenHash: sessionCode,
        status: 'active',
        joinedAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
        bonusPoints: 0,
      };

      updateAppState(
        (prev) => ({
          ...prev,
          participants: [...prev.participants, participant],
        }),
        false
      );
      realtimeService.sendParticipantJoined(room.id, participant, true);
      void realtimeService.upsertParticipant(participant, true);
      return participant;
    },
    [appState.participants, updateAppState]
  );

  const handleStudentSubmitAnswer = useCallback(
    (
      roomId: string,
      studentId: string,
      exerciseId: string,
      answerData: SubmissionAnswerData,
      autoScore: number | null
    ) => {
      const sub: Submission = {
        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        roomId,
        studentId,
        exerciseId,
        answerData,
        autoScore,
        teacherScore: null,
        teacherFeedback: '',
        submittedAt: new Date().toISOString(),
        status: 'submitted',
      };
      const currentPart =
        participantsRef.current.find((p) => p.roomId === roomId && p.studentId === studentId) ||
        null;
      const updatedParticipant: Participant | null = currentPart
        ? {
            ...currentPart,
            status: 'submitted',
            lastSeenAt: new Date().toISOString(),
            latestIframeUrl: answerData.iframeSnapshotUrl || currentPart.latestIframeUrl,
            latestCanvasUrl: answerData.canvasDataUrl || currentPart.latestCanvasUrl,
            latestPhotoUrl: answerData.photoDataUrl || currentPart.latestPhotoUrl,
            liveFields: answerData.liveFields || currentPart.liveFields,
          }
        : null;
      updateAppState(
        (prev) => {
          const nextParts = prev.participants.map((p) => {
            if (p.roomId === roomId && p.studentId === studentId) {
              return {
                ...p,
                status: 'submitted' as const,
                lastSeenAt: new Date().toISOString(),
                latestIframeUrl: answerData.iframeSnapshotUrl || p.latestIframeUrl,
                latestCanvasUrl: answerData.canvasDataUrl || p.latestCanvasUrl,
                latestPhotoUrl: answerData.photoDataUrl || p.latestPhotoUrl,
                liveFields: answerData.liveFields || p.liveFields,
              };
            }
            return p;
          });
          return {
            ...prev,
            submissions: [...prev.submissions, sub],
            participants: nextParts,
          };
        },
        false
      );
      realtimeService.sendSubmissionAdded(roomId, sub, true);
      void realtimeService.upsertSubmission(sub, true);
      if (updatedParticipant) {
        void realtimeService.upsertParticipant(updatedParticipant, true);
      }
      realtimeService.sendStudentLiveProgress(
        roomId,
        studentId,
        {
          roomId,
          roomCode: updatedParticipant?.sessionTokenHash || undefined,
          studentId,
          studentName: updatedParticipant?.studentName || undefined,
          iframeSnapshotUrl: answerData.iframeSnapshotUrl,
          canvasDataUrl: answerData.canvasDataUrl,
          photoDataUrl: answerData.photoDataUrl,
          liveFields: answerData.liveFields,
          textAnswer: answerData.textAnswer || answerData.text,
          liveActivity: 'Đã nộp bài',
        },
        true
      );
    },
    [updateAppState]
  );

  const handleUpdateCanvasPreview = useCallback(
    (participantId: string, canvasDataUrl: string) => {
      const target = participantsRef.current.find((p) => p.id === participantId);
      updateAppState(
        (prev) => ({
          ...prev,
          participants: prev.participants.map((p) =>
            p.id === participantId
              ? { ...p, latestCanvasUrl: canvasDataUrl, lastSeenAt: new Date().toISOString() }
              : p
          ),
        }),
        false
      );
      if (target) {
        realtimeService.sendStudentLiveProgress(
          target.roomId,
          target.studentId,
          {
            roomId: target.roomId,
            roomCode: target.sessionTokenHash || undefined,
            studentId: target.studentId,
            studentName: target.studentName,
            canvasDataUrl,
            liveActivity: 'drawing',
          },
          true
        );
      }
    },
    [updateAppState]
  );

  const handleSyncRemoteRoom = useCallback(
    (remoteRoom: PracticeRoom, remoteExercises: ExerciseItem[]) => {
      updateAppState((prev) => {
        const existingMap = new Map(prev.exercises.map((e) => [e.id, e]));
        remoteExercises.forEach((e) => existingMap.set(e.id, e));
        return {
          ...prev,
          practiceRooms: {
            ...prev.practiceRooms,
            [remoteRoom.id]: remoteRoom,
          },
          exercises: Array.from(existingMap.values()),
        };
      }, false);
    },
    [updateAppState]
  );

  const handleUpdateSubmissionGrade = (
    submissionId: string,
    score: number,
    feedback: string
  ) => {
    let gradedSub: Submission | null = null;
    updateAppState((prev) => {
      const target = prev.submissions.find((s) => s.id === submissionId);
      return {
        ...prev,
        submissions: prev.submissions.map((s) => {
          if (s.id === submissionId) {
            gradedSub = {
              ...s,
              teacherScore: score,
              teacherFeedback: feedback,
              gradedAt: new Date().toISOString(),
              gradedBy: currentAccount.id,
              status: 'graded',
            };
            return gradedSub;
          }
          return s;
        }),
        participants: prev.participants.map((p) =>
          target && p.roomId === target.roomId && p.studentId === target.studentId
            ? { ...p, status: 'graded' }
            : p
        ),
      };
    });
    if (gradedSub) {
      const s = gradedSub as Submission;
      void realtimeService.upsertSubmission(s, false);
      realtimeService.broadcastAdminEvent('TEACHER_GRADED', {
        roomId: s.roomId,
        studentId: s.studentId,
        submissionId: s.id,
        score,
        feedback,
      });
    }
    addToast('Đã chấm điểm và gửi nhận xét cho học sinh!', 'success');
  };

  const handleAwardBonusPoints = (roomId: string, studentId: string, delta: number) => {
    let nextBonus = delta;
    updateAppState((prev) => ({
      ...prev,
      participants: prev.participants.map((p) => {
        if (p.roomId === roomId && p.studentId === studentId) {
          nextBonus = (p.bonusPoints || 0) + delta;
          return { ...p, bonusPoints: nextBonus };
        }
        return p;
      }),
    }));
    realtimeService.broadcastAdminEvent('BONUS_UPDATED', {
      roomId,
      studentId,
      bonusPoints: nextBonus,
    });
    addToast(`Đã cộng +${delta} điểm thưởng!`, 'success');
  };

  const handleRemoveParticipant = (participantId: string) => {
    let targetPart: Participant | null = null;
    const removedAt = new Date().toISOString();
    updateAppState((prev) => ({
      ...prev,
      participants: prev.participants.map((p) => {
        if (p.id === participantId) {
          targetPart = p;
          return { ...p, status: 'removed', removedAt };
        }
        return p;
      }),
    }));
    void realtimeService.updateParticipantInSupabase(participantId, {
      status: 'removed',
      removed_at: removedAt,
    });
    if (targetPart) {
      const p = targetPart as Participant;
      realtimeService.sendRoomCtrlBroadcast(p.roomId, 'STUDENT_REMOVED', {
        roomId: p.roomId,
        studentId: p.studentId,
      });
    }
    addToast('Đã mời học sinh khỏi phòng.', 'info');
  };

  // Account & Settings Handlers (Strict Email/Password Auth Only)
  const handleSupabaseLogin = async (
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await realtimeService.signInWithSupabaseEmail(email, password);
    if (!res.ok || !res.account) {
      return { ok: false, error: res.error || 'Email hoặc mật khẩu không chính xác.' };
    }
    setSupabaseSessionEmail(res.email || email.trim().toLowerCase());
    setAccounts((prev) => {
      const exists = prev.some((a) => a.id === res.account!.id);
      const next = exists
        ? prev.map((a) => (a.id === res.account!.id ? res.account! : a))
        : [res.account!, ...prev];
      saveAccounts(next);
      return next;
    });
    setActiveLessonId(null);
    setActiveTab('overview');
    setSettingsOpen(false);
    setVerifiedAccount(res.account);
    addToast(`Xin chào ${res.account.name}!`, 'success');
    return { ok: true };
  };

  const handleSupabaseLogout = async () => {
    await realtimeService.signOutSupabase();
    setVerifiedAccount(null);
    setSupabaseSessionEmail(null);
    setSettingsOpen(false);
    setActiveLessonId(null);
    setInitialRoomNumber(null);
    setInitialRoomTeacherId(null);
    setActiveTab('overview');
    addToast('Đã đăng xuất khỏi tài khoản.', 'info');
  };

  const handleExportBackup = () => {
    const data = {
      exportedAt: new Date().toISOString(),
      weeklyLessons,
      schedules,
      appState,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sparkle-toan6-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addToast('Đã tải xuống bản sao lưu JSON!', 'success');
  };

  // Render Student Room if active (keyed by studentRoomCode so new links/rooms mount completely fresh!)
  if (studentRoomCode !== null) {
    return (
      <>
        <StudentRoomPage
          key={studentRoomCode}
          roomCode={studentRoomCode}
          appState={appState}
          accounts={accounts}
          onJoinRoom={handleStudentJoinRoom}
          onSubmitAnswer={handleStudentSubmitAnswer}
          onUpdateCanvasPreview={handleUpdateCanvasPreview}
          onSyncRemoteRoom={handleSyncRemoteRoom}
          onSwitchRoomCode={(nextCode) => navigateToStudentRoomCode(nextCode)}
          onExitStudentMode={() => navigateToStudentRoomCode(null)}
          onToast={addToast}
        />
        <OfflineIndicator />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  // Require verified Email & Password login before showing Teacher / Admin workspace
  if (!verifiedAccount) {
    return (
      <>
        <TeacherLoginScreen
          checkingSession={authChecking}
          onLogin={handleSupabaseLogin}
          onJoinStudentRoomCode={(code) => navigateToStudentRoomCode(code)}
        />
        <OfflineIndicator />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7E8C6] text-[#222220] flex flex-col">
      <TopBar
        activeTab={activeTab}
        hasActiveLesson={!!activeLesson}
        onSelectTab={(tab) => {
          setActiveLessonId(null);
          setActiveTab(tab);
        }}
        currentAccount={currentAccount}
        isAuthenticated={true}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenLogin={() => setSettingsOpen(true)}
        onLogout={() => {
          void handleSupabaseLogout();
        }}
      />

      <main
        className={`flex-1 w-full mx-auto ${
          activeLesson ? 'max-w-none px-1.5 sm:px-3 pt-1' : 'max-w-7xl px-3 sm:px-6 pt-5 sm:pt-7'
        }`}
      >
        {activeLesson ? (
          <LessonWorkspace
            lesson={activeLesson}
            initialRoomNumber={initialRoomNumber}
            initialRoomTeacherId={initialRoomTeacherId}
            appState={appState}
            accounts={accounts}
            currentAccount={currentAccount}
            onBack={() => {
              setActiveLessonId(null);
              setInitialRoomNumber(null);
              setInitialRoomTeacherId(null);
            }}
            onSelectLesson={(lessonId) => {
              setInitialRoomNumber(null);
              setInitialRoomTeacherId(null);
              setActiveLessonId(lessonId);
            }}
            onOpenUploadMaterial={(lessonId, sectionKey, materialType) =>
              setUploadModalState({
                open: true,
                mode: 'material',
                lessonId,
                sectionKey,
                materialType,
              })
            }
            onAddQuickGameLink={handleAddQuickGameLink}
            onAddQuickGameToRoom={handleAddQuickGameToRoom}
            onActivateGame={handleActivateGame}
            onUpdateExercise={handleUpdateExercise}
            onDeleteExercise={handleDeleteExercise}
            onPreviewMaterial={(mat) => setPreviewMaterial(mat)}
            onDownloadMaterial={(mat) => void handleDownloadMaterial(mat)}
            onUpdateMaterial={handleUpdateMaterial}
            onDeleteMaterial={handleDeleteMaterial}
            onSaveHomeworkMeta={handleSaveHomeworkMeta}
            onEnsureRoomOpen={ensureRoomOpen}
            onToggleRoomStatus={handleToggleRoomStatus}
            onExtendRoomTimer={handleExtendRoomTimer}
            onToggleAllowRejoin={handleToggleAllowRejoin}
            onRegenerateRoomCode={handleRegenerateRoomCode}
            onAddExercise={(roomId) =>
              setUploadModalState({
                open: true,
                mode: 'exercise',
                lessonId: activeLesson.id,
                sectionKey: 'practice',
                materialType: 'exercise',
                roomId,
              })
            }
            onAddBuiltinQuizExercise={handleAddBuiltinQuizExercise}
            onUpdateSubmissionGrade={handleUpdateSubmissionGrade}
            onAwardBonusPoints={handleAwardBonusPoints}
            onRemoveParticipant={handleRemoveParticipant}
            onOpenStudentRoomPreview={(code) => navigateToStudentRoomCode(code)}
            onAttachRoomRealtime={handleAttachRoomRealtime}
            onDetachRoomRealtime={handleDetachRoomRealtime}
            onRequestSyncStudents={handleRequestSyncStudents}
            onRefreshContent={async () => {
              await syncCurriculumContent(true);
              addToast('Đã cập nhật nội dung bài học mới nhất!', 'success');
            }}
            onToast={addToast}
          />
        ) : activeTab === 'overview' ? (
          <OverviewPage
            currentAccount={currentAccount}
            accounts={accounts}
            weeklyLessons={weeklyLessons}
            schedules={schedules}
            appState={appState}
            onOpenLesson={(lessonId, roomNum, roomTeacherId) => {
              setInitialRoomNumber(roomNum ?? null);
              setInitialRoomTeacherId(roomTeacherId ?? null);
              setActiveLessonId(lessonId);
            }}
            onSelectTab={(tab) => {
              setActiveLessonId(null);
              setInitialRoomNumber(null);
              setInitialRoomTeacherId(null);
              setActiveTab(tab);
            }}
            onEditWeeklyLessons={() => setWeeklyLessonsModalOpen(true)}
            onEditSchedule={() => setWeeklyScheduleModalOpen(true)}
            syncingClassIn={syncingClassIn}
            onSyncClassIn={async () => {
              setSyncingClassIn(true);
              try {
                const courseIds = extractCourseIdsFromSchedule(schedules);
                const res = await syncScheduleFromClassIn(courseIds);
                if (res.ok && res.items) {
                  if (res.items.length === 0) {
                    addToast('Đã kết nối ClassIn Open API nhưng chưa có tiết học mới.', 'info');
                    return;
                  }
                  const merged = mergeClassInItemsIntoSchedule(schedules, res.items);
                  setSchedules(merged);
                  saveWeeklySchedule(merged);
                  const dbRes = await realtimeService.saveWeeklyScheduleToSupabase(
                    merged,
                    currentAccount.id
                  );
                  if (dbRes.error) {
                    addToast(
                      `Đã đồng bộ ${res.items.length} ca từ ClassIn (lỗi lưu máy chủ: ${dbRes.error}).`,
                      'info'
                    );
                  } else {
                    addToast(
                      `Đã đồng bộ ${res.items.length} ca học từ ClassIn & phát cho tất cả giáo viên!`,
                      'success'
                    );
                  }
                } else {
                  addToast(res.error || 'Chưa thể đồng bộ ClassIn Open API.', 'info');
                  if (res.needsSetup) {
                    setWeeklyScheduleModalOpen(true);
                  }
                }
              } finally {
                setSyncingClassIn(false);
              }
            }}
            onJoinStudentRoomCode={(code) => navigateToStudentRoomCode(code)}
            onRefreshRooms={() => {
              setAppState(loadAppState());
              void realtimeService.syncFromSupabase(true, accounts).then((bundle) => {
                if (bundle) {
                  applySupabaseBundle(bundle);
                  addToast('Đã đồng bộ dữ liệu trực tuyến từ Supabase!', 'success');
                } else {
                  addToast('Đã làm mới dữ liệu cục bộ.', 'info');
                }
              });
            }}
            onToast={addToast}
          />
        ) : activeTab === 'topics' ? (
          <TopicsPage
            materials={appState.materials}
            onSelectTopicLessons={(topicId) => {
              setSelectedTopicFilter(topicId);
              setActiveTab('lessons');
            }}
            onOpenLesson={(lessonId) => setActiveLessonId(lessonId)}
          />
        ) : activeTab === 'lessons' ? (
          <LessonsPage
            selectedTopicFilter={selectedTopicFilter}
            onChangeTopicFilter={setSelectedTopicFilter}
            materials={appState.materials}
            practiceRooms={appState.practiceRooms}
            currentAccount={currentAccount}
            onOpenLesson={(lessonId) => setActiveLessonId(lessonId)}
          />
        ) : (
          <LibraryPage
            materials={appState.materials}
            onOpenUpload={() =>
              setUploadModalState({
                open: true,
                mode: 'material',
                lessonId: 'lesson-50',
                sectionKey: 'udsc1_intro',
                materialType: 'lecture',
              })
            }
            onPreviewMaterial={(mat) => setPreviewMaterial(mat)}
            onDownloadMaterial={(mat) => void handleDownloadMaterial(mat)}
            onDeleteMaterial={handleDeleteMaterial}
            onOpenLesson={(lessonId) => setActiveLessonId(lessonId)}
          />
        )}
      </main>

      {/* System Modals */}
      <UploadModal
        open={uploadModalState.open}
        mode={uploadModalState.mode}
        defaultLessonId={uploadModalState.lessonId}
        defaultSectionKey={uploadModalState.sectionKey}
        defaultMaterialType={uploadModalState.materialType}
        onClose={() => setUploadModalState((prev) => ({ ...prev, open: false }))}
        onSubmitMaterial={handleSaveMaterial}
        onSubmitExercise={handleSaveExercise}
      />

      <PreviewModal material={previewMaterial} onClose={() => setPreviewMaterial(null)} />

      <SettingsModal
        open={settingsOpen}
        currentAccount={currentAccount}
        supabaseConfig={supabaseConfig}
        supabaseSessionEmail={supabaseSessionEmail}
        onClose={() => setSettingsOpen(false)}
        onSupabaseLogout={handleSupabaseLogout}
        onSaveSupabaseConfig={(cfg) => {
          setSupabaseConfig(cfg);
          saveSupabaseConfig(cfg);
          addToast('Đã lưu cấu hình Supabase!', 'success');
        }}
        onTestSupabase={async (cfg) => {
          const res = await realtimeService.testSupabaseConnection(cfg);
          addToast(res.message, res.ok ? 'success' : 'info');
        }}
        onExportBackup={handleExportBackup}
        onClearLocalCache={async () => {
          await clearAllFileBlobs();
          addToast('Đã dọn dẹp bộ nhớ tệp cục bộ IndexedDB.', 'info');
        }}
        onToast={addToast}
      />

      <WeeklyLessonsModal
        open={weeklyLessonsModalOpen}
        weeklyLessons={weeklyLessons}
        onClose={() => setWeeklyLessonsModalOpen(false)}
        onSave={(nums) => {
          setWeeklyLessons(nums);
          saveWeeklyLessons(nums);
          void realtimeService.saveWeeklyLessonsToSupabase(nums).then((res) => {
            if (res.error) {
              addToast(
                `Đã lưu trên máy nhưng chưa đồng bộ được lên máy chủ (${res.error}). Hãy kiểm tra đăng nhập Admin!`,
                'error'
              );
            } else {
              addToast('Đã cập nhật & đồng bộ Bài học trong tuần cho tất cả giáo viên!', 'success');
            }
          });
        }}
      />

      <WeeklyScheduleModal
        open={weeklyScheduleModalOpen}
        schedules={schedules}
        onClose={() => setWeeklyScheduleModalOpen(false)}
        onToast={addToast}
        onSave={(next) => {
          setSchedules(next);
          saveWeeklySchedule(next);
          void realtimeService.saveWeeklyScheduleToSupabase(next, currentAccount.id).then((res) => {
            if (res.error) {
              addToast(
                `Đã lưu lịch trên máy nhưng lỗi đồng bộ máy chủ (${res.error}).`,
                'error'
              );
            } else {
              addToast('Đã cập nhật & đồng bộ Lịch dạy tuần cho tất cả giáo viên!', 'success');
            }
          });
        }}
      />

      <OfflineIndicator />
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
