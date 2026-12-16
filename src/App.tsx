import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LessonWorkspace } from './components/LessonWorkspace';
import { LibraryPage } from './components/LibraryPage';
import { OverviewPage } from './components/OverviewPage';
import { OfflineIndicator } from './components/PWAControls';
import { StudentRoomPage } from './components/StudentRoomPage';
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
  generateRoomCode,
  getBaseRoomKey,
  getLessonById,
  normalizeMaterialInputUrl,
} from './data/sparkleCurriculum';
import {
  SupabaseSyncBundle,
  clearAllFileBlobs,
  deleteFileBlob,
  getFileBlob,
  loadAccounts,
  loadAppState,
  loadAuthState,
  loadSupabaseConfig,
  loadWeeklyLessons,
  loadWeeklySchedule,
  realtimeService,
  saveAccounts,
  saveAppState,
  saveAuthState,
  saveFileBlob,
  saveSupabaseConfig,
  saveWeeklyLessons,
  saveWeeklySchedule,
} from './services/storageService';
import {
  ActiveTab,
  AppState,
  AuthState,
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

export default function App() {
  const [appState, setAppState] = useState<AppState>(() => loadAppState());
  const [accounts, setAccounts] = useState<UserAccount[]>(() => loadAccounts());
  const [auth, setAuth] = useState<AuthState>(() => loadAuthState());
  const [supabaseSessionEmail, setSupabaseSessionEmail] = useState<string | null>(null);
  const [weeklyLessons, setWeeklyLessons] = useState<number[]>(() => loadWeeklyLessons());
  const [schedules, setSchedules] = useState<WeeklyScheduleMap>(() => loadWeeklySchedule());
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(() => loadSupabaseConfig());

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [selectedTopicFilter, setSelectedTopicFilter] = useState<string>('all');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [initialRoomNumber, setInitialRoomNumber] = useState<number | null>(null);
  const [studentRoomCode, setStudentRoomCode] = useState<string | null>(() =>
    detectInitialStudentRoomCode()
  );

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
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const participantsRef = useRef<Participant[]>(appState.participants);
  useEffect(() => {
    participantsRef.current = appState.participants;
  }, [appState.participants]);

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
    () => accounts.find((a) => a.id === auth.teacherId) || accounts[0],
    [accounts, auth.teacherId]
  );

  const activeLesson = useMemo(() => getLessonById(activeLessonId), [activeLessonId]);

  const updateAppState = useCallback(
    (updater: (prev: AppState) => AppState, broadcastSync = true) => {
      setAppState((prev) => {
        const next = updater(prev);
        saveAppState(next);
        if (broadcastSync) {
          realtimeService.broadcast({ type: 'state_sync', payload: next });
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
      updateAppState(
        (prev) => ({
          ...prev,
          materials: bundle.materials ?? prev.materials,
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

  const handleLiveStudentBroadcast = useCallback(
    (eventType: string, payload: Record<string, unknown>) => {
      if (eventType !== 'STUDENT_LIVE_PROGRESS') return;
      const stuId = String(payload.studentId || '');
      if (!stuId) return;
      updateAppState(
        (prev) => ({
          ...prev,
          participants: prev.participants.map((p) => {
            if (p.studentId !== stuId) return p;
            const incomingActivity = Array.isArray(payload.liveActivity)
              ? (payload.liveActivity as Participant['liveActivity'])
              : typeof payload.liveActivity === 'string' && payload.liveActivity
              ? [
                  ...(p.liveActivity || []).slice(-4),
                  {
                    type: payload.liveActivity,
                    label: payload.liveActivity,
                    time: new Date().toLocaleTimeString('vi-VN'),
                  },
                ]
              : p.liveActivity;
            return {
              ...p,
              lastSeenAt: new Date().toISOString(),
              latestCanvasUrl:
                typeof payload.canvasDataUrl === 'string' && payload.canvasDataUrl
                  ? payload.canvasDataUrl
                  : p.latestCanvasUrl,
              latestPhotoUrl:
                typeof payload.photoDataUrl === 'string' && payload.photoDataUrl
                  ? payload.photoDataUrl
                  : p.latestPhotoUrl,
              liveActivity: incomingActivity,
              liveFields:
                typeof payload.textAnswer === 'string'
                  ? { ...(p.liveFields || {}), textAnswer: payload.textAnswer }
                  : p.liveFields,
            };
          }),
        }),
        false
      );
    },
    [updateAppState]
  );

  // Same-browser tab sync via BroadcastChannel
  useEffect(() => {
    const unsub = realtimeService.subscribe((event) => {
      if (event.type === 'state_sync' && event.payload) {
        const remote = event.payload as AppState;
        setAppState(remote);
        saveAppState(remote);
      }
    });
    return unsub;
  }, []);

  // Supabase Session Restore, Full Sync & Global Admin Realtime
  useEffect(() => {
    if (studentRoomCode !== null) return;
    let cancelled = false;

    async function bootstrapSupabase() {
      const sessionProf = await realtimeService.getSupabaseSessionProfile();
      if (!cancelled && sessionProf) {
        setSupabaseSessionEmail(sessionProf.email || null);
        setAccounts((prev) => {
          const exists = prev.some((a) => a.id === sessionProf.account.id);
          const next = exists
            ? prev.map((a) => (a.id === sessionProf.account.id ? sessionProf.account : a))
            : [sessionProf.account, ...prev];
          saveAccounts(next);
          return next;
        });
        const nextAuth: AuthState = {
          teacherId: sessionProf.account.id,
          authenticated: true,
          isSupabaseSession: true,
        };
        setAuth(nextAuth);
        saveAuthState(nextAuth);
      }

      const bundle = await realtimeService.syncFromSupabase(true, accounts);
      if (!cancelled && bundle) {
        applySupabaseBundle(bundle);
      }
    }

    void bootstrapSupabase();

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
          const idx = prev.participants.findIndex((p) => p.id === row.id);
          if (idx === -1) {
            return { ...prev, participants: [...prev.participants, row] };
          }
          const merged = {
            ...prev.participants[idx],
            ...row,
            latestCanvasUrl: prev.participants[idx].latestCanvasUrl,
            latestPhotoUrl: prev.participants[idx].latestPhotoUrl,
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
  }, [studentRoomCode]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAttachRoomRealtime = useCallback(
    (roomId: string) => {
      void realtimeService.syncSingleRoomData(roomId).then((res) => {
        if (!res) return;
        updateAppState((prev) => {
          const othersParts = prev.participants.filter((p) => p.roomId !== roomId);
          const mergedParts = res.participants.map((rp) => {
            const localP = prev.participants.find((lp) => lp.id === rp.id);
            return localP
              ? {
                  ...rp,
                  latestCanvasUrl: localP.latestCanvasUrl || rp.latestCanvasUrl,
                  latestPhotoUrl: localP.latestPhotoUrl || rp.latestPhotoUrl,
                  bonusPoints: localP.bonusPoints || rp.bonusPoints || 0,
                }
              : rp;
          });
          const othersSubs = prev.submissions.filter((s) => s.roomId !== roomId);
          return {
            ...prev,
            participants: [...othersParts, ...mergedParts],
            submissions: [...othersSubs, ...res.submissions],
          };
        }, false);
      });
      realtimeService.attachTeacherToRoom(
        roomId,
        participantsRef.current,
        handleLiveStudentBroadcast
      );
    },
    [handleLiveStudentBroadcast, updateAppState]
  );

  const handleDetachRoomRealtime = useCallback(() => {
    realtimeService.detachTeacherFromRoom();
  }, []);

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
    void realtimeService.upsertMaterial(newMat);
    void realtimeService.logActivity(
      currentAccount.id,
      currentAccount.name,
      currentAccount.role,
      'upload_material',
      'lesson_materials',
      newMat.id,
      { lessonId: payload.lessonId, title: newMat.title }
    );
    addToast(`Đã lưu học liệu "${newMat.title}"`, 'success');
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
      void realtimeService.upsertExercise(newEx, true);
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
    void realtimeService.upsertMaterial(newMat);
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
    void realtimeService.upsertExercise(newEx, true);
    realtimeService.sendRoomCtrlBroadcast(room.id, 'DATA_SYNC_EXERCISES', { roomId: room.id });
    addToast(`Đã thêm game "${title}" vào phòng!`, 'success');
  };

  const handleActivateGame = (roomId: string, exerciseId: string) => {
    let activated: ExerciseItem | null = null;
    updateAppState((prev) => {
      const target = prev.exercises.find((e) => e.id === exerciseId);
      if (!target) return prev;
      activated = { ...target, updatedAt: new Date().toISOString() };
      return {
        ...prev,
        exercises: [activated, ...prev.exercises.filter((e) => e.id !== exerciseId)],
      };
    });
    if (activated) {
      void realtimeService.upsertExercise(activated, true);
      realtimeService.sendRoomCtrlBroadcast(roomId, 'DATA_SYNC_EXERCISES', { roomId });
      addToast('Đã phát trò chơi cho học sinh!', 'success');
    }
  };

  const handleDeleteExercise = (exerciseId: string, roomId: string) => {
    updateAppState((prev) => ({
      ...prev,
      exercises: prev.exercises.filter((e) => e.id !== exerciseId),
    }));
    void realtimeService.deleteExerciseFromSupabase(exerciseId, roomId);
    addToast('Đã xóa bài tập / trò chơi khỏi phòng.', 'info');
  };

  const handleUpdateExercise = (updated: ExerciseItem) => {
    const nextEx: ExerciseItem = {
      ...updated,
      url: updated.url ? normalizeMaterialInputUrl(updated.url) : '',
      updatedAt: new Date().toISOString(),
    };
    updateAppState((prev) => ({
      ...prev,
      exercises: prev.exercises.map((e) => (e.id === nextEx.id ? nextEx : e)),
    }));
    void realtimeService.upsertExercise(nextEx);
    realtimeService.sendRoomCtrlBroadcast(nextEx.roomId, 'DATA_SYNC_EXERCISES', {
      roomId: nextEx.roomId,
    });
    addToast(`Đã cập nhật "${nextEx.title}"!`, 'success');
  };

  const handleUpdateMaterial = (updated: MaterialItem) => {
    const nextMat: MaterialItem = {
      ...updated,
      url: updated.url ? normalizeMaterialInputUrl(updated.url) : '',
      updatedAt: new Date().toISOString(),
    };
    updateAppState((prev) => ({
      ...prev,
      materials: prev.materials.map((m) => (m.id === nextMat.id ? nextMat : m)),
    }));
    void realtimeService.upsertMaterial(nextMat);
    void realtimeService.logActivity(
      currentAccount.id,
      currentAccount.name,
      currentAccount.role,
      'update_material',
      'lesson_materials',
      nextMat.id,
      { title: nextMat.title }
    );
    addToast(`Đã cập nhật học liệu "${nextMat.title}"!`, 'success');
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
      a.href = mat.url;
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
    void realtimeService.deleteMaterialFromSupabase(matId);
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
    updateAppState((prev) => ({
      ...prev,
      homeworkMeta: {
        ...prev.homeworkMeta,
        [lessonId]: meta,
      },
    }));
    addToast('Đã lưu dặn dò Bài tập về nhà!', 'success');
  };

  // Practice Room Handlers
  const ensureRoomOpen = useCallback(
    (lessonId: string, roomNumber: number, teacherIdOverride?: string): PracticeRoom => {
      const targetTeacherId = teacherIdOverride || currentAccount.id;
      const roomId = `${lessonId}__r${roomNumber}__${targetTeacherId}`;
      const existing = appState.practiceRooms[roomId];
      if (existing) {
        if (existing.status !== 'open') {
          const updated: PracticeRoom = {
            ...existing,
            status: 'open',
            openedAt: new Date().toISOString(),
          };
          updateAppState((prev) => ({
            ...prev,
            practiceRooms: { ...prev.practiceRooms, [roomId]: updated },
          }));
          void realtimeService.upsertPracticeRoom(updated);
          return updated;
        }
        return existing;
      }

      const lesson = getLessonById(lessonId);
      const created: PracticeRoom = {
        id: roomId,
        lessonId,
        roomNumber,
        teacherId: targetTeacherId,
        roomCode: generateRoomCode(lesson?.num || 50, roomNumber),
        status: 'open',
        allowRejoin: true,
        createdAt: new Date().toISOString(),
        openedAt: new Date().toISOString(),
      };
      updateAppState((prev) => ({
        ...prev,
        practiceRooms: { ...prev.practiceRooms, [roomId]: created },
      }));
      void realtimeService.upsertPracticeRoom(created);
      return created;
    },
    [appState.practiceRooms, currentAccount.id, updateAppState]
  );

  const handleToggleRoomStatus = (roomId: string) => {
    let updatedRoom: PracticeRoom | null = null;
    updateAppState((prev) => {
      const room = prev.practiceRooms[roomId];
      if (!room) return prev;
      const nextStatus: PracticeRoom['status'] = room.status === 'open' ? 'closed' : 'open';
      updatedRoom = {
        ...room,
        status: nextStatus,
        openedAt: nextStatus === 'open' ? new Date().toISOString() : room.openedAt,
        closedAt: nextStatus === 'closed' ? new Date().toISOString() : room.closedAt,
      };
      return {
        ...prev,
        practiceRooms: {
          ...prev.practiceRooms,
          [roomId]: updatedRoom,
        },
      };
    });
    if (updatedRoom) {
      const rm = updatedRoom as PracticeRoom;
      void realtimeService.upsertPracticeRoom(rm);
      realtimeService.broadcastAdminEvent('ROOM_STATUS_CHANGED', {
        roomId: rm.id,
        roomCode: rm.roomCode,
        status: rm.status,
      });
      void realtimeService.logActivity(
        currentAccount.id,
        currentAccount.name,
        currentAccount.role,
        rm.status === 'open' ? 'open_room' : 'close_room',
        'practice_rooms',
        rm.id
      );
    }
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
    let updatedRoom: PracticeRoom | null = null;
    updateAppState((prev) => {
      const room = prev.practiceRooms[roomId];
      if (!room) return prev;
      const lesson = getLessonById(room.lessonId);
      updatedRoom = {
        ...room,
        roomCode: generateRoomCode(lesson?.num || 50, room.roomNumber),
      };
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
    addToast('Đã tạo mã phòng mới!', 'success');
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
    void realtimeService.upsertExercise(newEx);
    realtimeService.sendRoomCtrlBroadcast(roomId, 'DATA_SYNC_EXERCISES', { roomId });
    addToast(`Đã thêm bài tập "${newEx.title}"`, 'success');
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
    void realtimeService.upsertExercise(newEx);
    realtimeService.sendRoomCtrlBroadcast(roomId, 'DATA_SYNC_EXERCISES', { roomId });
    addToast('Đã thêm bộ câu hỏi Toán 6 vào phòng!', 'success');
  };

  // Student Room Handlers
  const handleStudentJoinRoom = useCallback(
    (room: PracticeRoom, studentName: string): Participant => {
      const cleanName = studentName.trim();
      const existing = appState.participants.find(
        (p) =>
          p.roomId === room.id &&
          p.studentName.toLowerCase() === cleanName.toLowerCase() &&
          p.status !== 'removed'
      );
      if (existing && room.allowRejoin) {
        void realtimeService.upsertParticipant(
          { ...existing, lastSeenAt: new Date().toISOString() },
          true
        );
        return existing;
      }

      const studentId = `stu-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const participant: Participant = {
        id: `${room.id}__${studentId}`,
        roomId: room.id,
        studentId,
        studentName: cleanName,
        sessionTokenHash: 'session_ok',
        status: 'active',
        joinedAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
        bonusPoints: 0,
      };

      updateAppState((prev) => ({
        ...prev,
        participants: [...prev.participants, participant],
      }));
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
      let updatedParticipant: Participant | null = null;
      updateAppState((prev) => {
        const nextParts = prev.participants.map((p) => {
          if (p.roomId === roomId && p.studentId === studentId) {
            updatedParticipant = {
              ...p,
              status: 'submitted',
              lastSeenAt: new Date().toISOString(),
              latestCanvasUrl: answerData.canvasDataUrl || p.latestCanvasUrl,
              latestPhotoUrl: answerData.photoDataUrl || p.latestPhotoUrl,
            };
            return updatedParticipant;
          }
          return p;
        });
        return {
          ...prev,
          submissions: [...prev.submissions, sub],
          participants: nextParts,
        };
      });
      void realtimeService.upsertSubmission(sub, true);
      if (updatedParticipant) {
        void realtimeService.upsertParticipant(updatedParticipant, true);
      }
      realtimeService.sendStudentLiveProgress(
        roomId,
        studentId,
        {
          studentId,
          canvasDataUrl: answerData.canvasDataUrl,
          photoDataUrl: answerData.photoDataUrl,
          textAnswer: answerData.textAnswer || answerData.text,
          liveActivity: 'submitted',
        },
        true
      );
    },
    [updateAppState]
  );

  const handleUpdateCanvasPreview = useCallback(
    (participantId: string, canvasDataUrl: string) => {
      let target: Participant | undefined;
      updateAppState((prev) => ({
        ...prev,
        participants: prev.participants.map((p) => {
          if (p.id === participantId) {
            target = p;
            return { ...p, latestCanvasUrl: canvasDataUrl, lastSeenAt: new Date().toISOString() };
          }
          return p;
        }),
      }));
      if (target) {
        realtimeService.sendStudentLiveProgress(
          target.roomId,
          target.studentId,
          {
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

  // Account & Settings Handlers
  const handleSwitchAccount = (accountId: string) => {
    const nextAuth: AuthState = { teacherId: accountId, authenticated: true };
    setAuth(nextAuth);
    saveAuthState(nextAuth);
    const chosen = accounts.find((a) => a.id === accountId);
    if (chosen && chosen.role !== 'admin' && activeTab === 'library') {
      setActiveTab('overview');
    }
    addToast(`Đã chuyển sang tài khoản ${chosen?.name || accountId}`, 'success');
  };

  const handleSupabaseLogin = async (email: string, password: string) => {
    const res = await realtimeService.signInWithSupabaseEmail(email, password);
    if (!res.ok || !res.account) {
      addToast(res.error || 'Đăng nhập Supabase thất bại.', 'error');
      return;
    }
    setSupabaseSessionEmail(res.email || email);
    setAccounts((prev) => {
      const exists = prev.some((a) => a.id === res.account!.id);
      const next = exists
        ? prev.map((a) => (a.id === res.account!.id ? res.account! : a))
        : [res.account!, ...prev];
      saveAccounts(next);
      return next;
    });
    const nextAuth: AuthState = {
      teacherId: res.account.id,
      authenticated: true,
      isSupabaseSession: true,
    };
    setAuth(nextAuth);
    saveAuthState(nextAuth);
    addToast(`Đã đăng nhập Supabase: ${res.account.name}`, 'success');

    const bundle = await realtimeService.syncFromSupabase(true, accounts);
    if (bundle) applySupabaseBundle(bundle);
  };

  const handleSupabaseLogout = async () => {
    await realtimeService.signOutSupabase();
    setSupabaseSessionEmail(null);
    const fallbackAuth: AuthState = { teacherId: accounts[0]?.id || 'admin_sparkle', authenticated: true };
    setAuth(fallbackAuth);
    saveAuthState(fallbackAuth);
    addToast('Đã đăng xuất phiên Supabase.', 'info');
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

  // Render Student Room if active
  if (studentRoomCode !== null) {
    return (
      <>
        <StudentRoomPage
          roomCode={studentRoomCode}
          appState={appState}
          onJoinRoom={handleStudentJoinRoom}
          onSubmitAnswer={handleStudentSubmitAnswer}
          onUpdateCanvasPreview={handleUpdateCanvasPreview}
          onSyncRemoteRoom={handleSyncRemoteRoom}
          onExitStudentMode={() => {
            setStudentRoomCode(null);
            try {
              const url = new URL(window.location.href);
              url.searchParams.delete('student_room');
              url.searchParams.delete('code');
              window.history.replaceState({}, '', url.toString());
            } catch {
              // Ignore
            }
          }}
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

  return (
    <div className="min-h-screen bg-[#0B2B1E] text-[#FFF8EB] flex flex-col">
      <TopBar
        activeTab={activeTab}
        hasActiveLesson={!!activeLesson}
        onSelectTab={(tab) => {
          setActiveLessonId(null);
          setActiveTab(tab);
        }}
        currentAccount={currentAccount}
        isAuthenticated={auth.authenticated}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenLogin={() => setSettingsOpen(true)}
        onLogout={() => {
          const next = { teacherId: auth.teacherId, authenticated: false };
          setAuth(next);
          saveAuthState(next);
          addToast('Đã đăng xuất phiên làm việc.', 'info');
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
            appState={appState}
            accounts={accounts}
            currentAccount={currentAccount}
            onBack={() => {
              setActiveLessonId(null);
              setInitialRoomNumber(null);
            }}
            onSelectLesson={(lessonId) => {
              setInitialRoomNumber(null);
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
            onOpenStudentRoomPreview={(code) => setStudentRoomCode(code)}
            onAttachRoomRealtime={handleAttachRoomRealtime}
            onDetachRoomRealtime={handleDetachRoomRealtime}
            onToast={addToast}
          />
        ) : activeTab === 'overview' ? (
          <OverviewPage
            currentAccount={currentAccount}
            weeklyLessons={weeklyLessons}
            schedules={schedules}
            appState={appState}
            onOpenLesson={(lessonId, roomNum) => {
              setInitialRoomNumber(roomNum ?? null);
              setActiveLessonId(lessonId);
            }}
            onSelectTab={(tab) => {
              setActiveLessonId(null);
              setInitialRoomNumber(null);
              setActiveTab(tab);
            }}
            onEditWeeklyLessons={() => setWeeklyLessonsModalOpen(true)}
            onEditSchedule={() => setWeeklyScheduleModalOpen(true)}
            onJoinStudentRoomCode={(code) => setStudentRoomCode(code)}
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
        accounts={accounts}
        currentAccount={currentAccount}
        supabaseConfig={supabaseConfig}
        supabaseSessionEmail={supabaseSessionEmail}
        onClose={() => setSettingsOpen(false)}
        onSwitchAccount={handleSwitchAccount}
        onSupabaseLogin={handleSupabaseLogin}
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
          addToast('Đã cập nhật danh sách Bài học trong tuần!', 'success');
        }}
      />

      <WeeklyScheduleModal
        open={weeklyScheduleModalOpen}
        schedules={schedules}
        onClose={() => setWeeklyScheduleModalOpen(false)}
        onSave={(next) => {
          setSchedules(next);
          saveWeeklySchedule(next);
          void realtimeService.saveWeeklyScheduleToSupabase(next, currentAccount.id);
          addToast('Đã cập nhật Lịch dạy tuần!', 'success');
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
