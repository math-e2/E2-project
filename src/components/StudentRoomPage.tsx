import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  DoorOpen,
  Eraser,
  ExternalLink,
  Gamepad2,
  Loader2,
  Lock,
  MonitorOff,
  MonitorUp,
  PenTool,
  Send,
  Sparkles,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import {
  getBaseRoomKey,
  getLessonById,
  resolveRuntimeUrl,
} from '../data/sparkleCurriculum';
import { getFileBlob, realtimeService } from '../services/storageService';
import { dailyBandwidthGuard } from '../utils/bandwidthGuard';
import {
  captureIframeDetailed,
  captureIframeToDataUrl,
  compressPhotoFileToWebp,
  encodeCanvasCompressed,
  extractIframeLiveFields,
  isCanvasBlank,
  loadHtmlAsSameOriginSrcDoc,
} from '../utils/iframeCapture';
import {
  RoomCloseReason,
  formatCountdownMmSs,
  getClosedRoomCodeRecord,
  getRoomRemainingMs,
  isRoomAutoExpired,
  markRoomCodeClosed,
} from '../utils/roomSession';
import { StudentWebRtcBroadcaster } from '../utils/webrtcScreenShare';
import {
  AppState,
  ExerciseItem,
  Participant,
  PracticeRoom,
  Submission,
  SubmissionAnswerData,
  UserAccount,
} from '../types';

interface StudentRoomPageProps {
  roomCode: string;
  appState: AppState;
  accounts?: UserAccount[];
  onJoinRoom: (room: PracticeRoom, studentName: string) => Participant;
  onSubmitAnswer: (
    roomId: string,
    studentId: string,
    exerciseId: string,
    payload: SubmissionAnswerData,
    autoScore: number | null
  ) => void;
  onUpdateCanvasPreview: (participantId: string, canvasDataUrl: string) => void;
  onSyncRemoteRoom?: (room: PracticeRoom, exercises: ExerciseItem[]) => void;
  onSwitchRoomCode?: (nextCode: string) => void;
  onExitStudentMode: () => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

function extractRoomCodeFromInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (/^https?:\/\//i.test(trimmed) || trimmed.includes('?')) {
      const parsed = new URL(trimmed, window.location.origin);
      const fromParam = parsed.searchParams.get('code');
      if (fromParam) return fromParam.trim().toUpperCase();
    }
  } catch {
    // Fallback to raw code
  }
  return trimmed.toUpperCase();
}

const GRID_CAPTURE_INTERVAL_MS = 25_000;
const ZOOM_CAPTURE_INTERVAL_MS = 5_000;
const MIN_GRID_IMAGE_GAP_MS = 15_000;
const MIN_ZOOM_IMAGE_GAP_MS = 4_000;
const LIGHTWEIGHT_STATUS_POLL_MS = 45_000;

export const StudentRoomPage: React.FC<StudentRoomPageProps> = ({
  roomCode,
  appState,
  accounts = [],
  onJoinRoom,
  onSubmitAnswer,
  onUpdateCanvasPreview,
  onSyncRemoteRoom,
  onSwitchRoomCode,
  onExitStudentMode,
  onToast,
}) => {
  const normalizedCode = roomCode.trim().toUpperCase();
  const initialClosedRec = useMemo(
    () => getClosedRoomCodeRecord(normalizedCode),
    [normalizedCode]
  );

  const localRoom = useMemo(
    () =>
      Object.values(appState.practiceRooms).find(
        (r) => r.roomCode.toUpperCase() === normalizedCode
      ) || null,
    [appState.practiceRooms, normalizedCode]
  );

  const [remoteRoom, setRemoteRoom] = useState<PracticeRoom | null>(null);
  const [remoteExercises, setRemoteExercises] = useState<ExerciseItem[] | null>(null);
  const [fallbackMaterialExercises, setFallbackMaterialExercises] = useState<ExerciseItem[]>([]);
  const [loadingRoom, setLoadingRoom] = useState<boolean>(
    !localRoom && !initialClosedRec && Boolean(normalizedCode)
  );
  const [closedLockState, setClosedLockState] = useState<{
    reason: RoomCloseReason;
    teacherName?: string;
  } | null>(() =>
    initialClosedRec
      ? { reason: initialClosedRec.reason, teacherName: initialClosedRec.teacherName }
      : null
  );
  const [newRoomCodeInput, setNewRoomCodeInput] = useState('');
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const room = remoteRoom || localRoom;
  const lesson = getLessonById(room?.lessonId);
  const roomOwnerName =
    room?.teacherName ||
    accounts.find((a) => a.id === room?.teacherId)?.name ||
    closedLockState?.teacherName ||
    '';

  const exercises = useMemo(() => {
    if (!room) return [];
    const baseKey = getBaseRoomKey(room.lessonId, room.roomNumber);
    const localList = appState.exercises.filter(
      (e) => e.roomId === room.id || e.roomId === baseKey
    );
    const combined = new Map<string, ExerciseItem>();
    (remoteExercises || []).forEach((e) => combined.set(e.id, e));
    localList.forEach((e) => {
      if (!combined.has(e.id)) combined.set(e.id, e);
    });
    const list = Array.from(combined.values());
    if (list.length > 0) return list;
    if (room.roomNumber !== 5 && fallbackMaterialExercises.length > 0) {
      return fallbackMaterialExercises;
    }
    return [];
  }, [appState.exercises, fallbackMaterialExercises, remoteExercises, room]);

  const [studentName, setStudentName] = useState('');
  const [activeParticipantId, setActiveParticipantId] = useState<string | null>(null);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  const [textAnswer, setTextAnswer] = useState('');
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [showSubmitDrawer, setShowSubmitDrawer] = useState(false);
  const [resolvedExerciseUrl, setResolvedExerciseUrl] = useState<string>('');
  const [exerciseSrcDoc, setExerciseSrcDoc] = useState<string | null>(null);
  const [loadingExerciseHtml, setLoadingExerciseHtml] = useState(false);
  const [removedByTeacher, setRemovedByTeacher] = useState(false);
  const [isZoomedByTeacher, setIsZoomedByTeacher] = useState(false);
  const [roomEconomyMode, setRoomEconomyMode] = useState<boolean>(() =>
    dailyBandwidthGuard.isEconomyMode()
  );
  const [webrtcSharing, setWebrtcSharing] = useState(false);

  // Drawing canvas, live HTML capture, WebRTC & stable refs (prevent Realtime teardown on keystrokes)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const isDrawingRef = useRef(false);
  const autoSubmittedExerciseIdsRef = useRef<Set<string>>(new Set());
  const captureBusyRef = useRef(false);
  const debounceCaptureTimerRef = useRef<number | null>(null);
  const latestIframeSnapshotRef = useRef<string>('');
  const latestLiveFieldsRef = useRef<Record<string, string>>({});
  const lastFrameFingerprintRef = useRef<string>('');
  const lastFieldsSignatureRef = useRef<string>('');
  const lastImageFrameSentAtRef = useRef<number>(0);
  const teacherWatchingRef = useRef<boolean>(true);
  const iframeDomCleanupRef = useRef<(() => void) | null>(null);
  const broadcasterRef = useRef<StudentWebRtcBroadcaster | null>(null);
  const [penColor, setPenColor] = useState('#0F2942');

  const activeParticipant = useMemo(
    () =>
      activeParticipantId
        ? appState.participants.find((p) => p.id === activeParticipantId) || null
        : null,
    [activeParticipantId, appState.participants]
  );

  const triggerRoomLockedOut = useCallback(
    (reason: RoomCloseReason, teacherName?: string, silent = false) => {
      broadcasterRef.current?.stop(true);
      broadcasterRef.current = null;
      setWebrtcSharing(false);
      if (debounceCaptureTimerRef.current) {
        window.clearTimeout(debounceCaptureTimerRef.current);
        debounceCaptureTimerRef.current = null;
      }
      const resolvedOwner =
        teacherName ||
        roomRef.current?.teacherName ||
        accounts.find((a) => a.id === roomRef.current?.teacherId)?.name;

      markRoomCodeClosed(normalizedCode, reason, {
        roomId: roomRef.current?.id,
        teacherId: roomRef.current?.teacherId,
        teacherName: resolvedOwner,
      });
      setClosedLockState((prev) => prev || { reason, teacherName: resolvedOwner });
      setActiveParticipantId(null);

      if (!silent) {
        if (reason === 'auto_15m') {
          onToastRef.current('Phòng học đã tự động đóng sau 15 phút.', 'info');
        } else if (reason === 'rotated') {
          onToastRef.current(
            'Giáo viên đã tạo link/mã phòng mới. Liên kết cũ không còn hiệu lực.',
            'info'
          );
        } else {
          onToastRef.current('Giáo viên đã đóng phòng học này.', 'info');
        }
      }
    },
    [accounts, normalizedCode]
  );

  // Live 1-second student countdown + independent 15-minute auto-close enforcement
  useEffect(() => {
    if (!room || room.status !== 'open' || closedLockState) return;
    const checkNow = () => {
      const now = Date.now();
      setNowTick(now);
      if (isRoomAutoExpired(room, now)) {
        triggerRoomLockedOut('auto_15m', roomOwnerName);
      }
    };
    checkNow();
    const id = window.setInterval(checkNow, 1000);
    return () => window.clearInterval(id);
  }, [closedLockState, room, roomOwnerName, triggerRoomLockedOut]);

  // Immediately lock out if room status becomes closed or room code was rotated
  useEffect(() => {
    if (!room || closedLockState) return;
    if (room.roomCode && room.roomCode.toUpperCase() !== normalizedCode) {
      triggerRoomLockedOut('rotated', roomOwnerName);
    } else if (room.status === 'closed') {
      triggerRoomLockedOut('manual', roomOwnerName);
    } else if (isRoomAutoExpired(room)) {
      triggerRoomLockedOut('auto_15m', roomOwnerName);
    }
  }, [closedLockState, normalizedCode, room, roomOwnerName, triggerRoomLockedOut]);

  // Same-device BroadcastChannel listener: instant lockout when teacher closes or rotates room in another tab
  useEffect(() => {
    return realtimeService.subscribe((ev) => {
      if (ev.type !== 'room_status_changed' || !ev.payload) return;
      const p = ev.payload as {
        roomId?: string;
        roomCode?: string;
        previousRoomCode?: string;
        status?: PracticeRoom['status'];
        reason?: RoomCloseReason;
        teacherName?: string;
        openedAt?: string | null;
        autoCloseAt?: string | null;
      };
      const curRoom = roomRef.current;
      const prevCodeUpper = (p.previousRoomCode || '').toUpperCase();
      const nextCodeUpper = (p.roomCode || '').toUpperCase();
      const sameRoom = Boolean(curRoom && p.roomId && curRoom.id === p.roomId);

      if (prevCodeUpper && prevCodeUpper === normalizedCode) {
        triggerRoomLockedOut('rotated', p.teacherName);
        return;
      }
      if (sameRoom && nextCodeUpper && nextCodeUpper !== normalizedCode) {
        triggerRoomLockedOut('rotated', p.teacherName);
        return;
      }
      if ((sameRoom || nextCodeUpper === normalizedCode) && p.status === 'closed') {
        triggerRoomLockedOut(p.reason || 'manual', p.teacherName);
        return;
      }
      if (sameRoom && p.status === 'open' && (p.openedAt || p.autoCloseAt)) {
        setRemoteRoom((prev) => {
          const base = prev || curRoom;
          if (!base) return prev;
          return {
            ...base,
            openedAt: p.openedAt ?? base.openedAt,
            autoCloseAt: p.autoCloseAt ?? base.autoCloseAt,
          };
        });
      }
    });
  }, [normalizedCode, triggerRoomLockedOut]);

  // Initial Supabase scoped fetch for Student Mode cross-device access
  useEffect(() => {
    let cancelled = false;
    async function loadRoomFromServer() {
      if (!normalizedCode) {
        setLoadingRoom(false);
        return;
      }
      if (initialClosedRec) {
        setLoadingRoom(false);
        return;
      }
      if (!localRoom) setLoadingRoom(true);
      try {
        const fetchedRoom = await realtimeService.fetchRoomByCode(normalizedCode, true);
        if (cancelled) return;
        const targetRoom = fetchedRoom || localRoom;
        if (fetchedRoom) {
          setRemoteRoom(fetchedRoom);
          if (fetchedRoom.status === 'closed') {
            triggerRoomLockedOut('manual', fetchedRoom.teacherName, true);
            return;
          }
          if (isRoomAutoExpired(fetchedRoom)) {
            triggerRoomLockedOut('auto_15m', fetchedRoom.teacherName, true);
            return;
          }
        }
        if (targetRoom) {
          const exs = await realtimeService.fetchExercisesForRoom(targetRoom.id, true);
          if (cancelled) return;
          setRemoteExercises(exs);
          onSyncRemoteRoom?.(targetRoom, exs);

          if (exs.length === 0 && targetRoom.roomNumber !== 5) {
            const mats = await realtimeService.fetchMaterialsForLesson(targetRoom.lessonId, true);
            if (!cancelled && mats.length > 0) {
              setFallbackMaterialExercises(
                mats
                  .filter((m) => Boolean(m.url))
                  .slice(0, 6)
                  .map((m) => ({
                    id: `mat-ex-${m.id}`,
                    roomId: targetRoom.id,
                    title: m.title,
                    url: m.url,
                    format: m.format,
                    answerKey: '',
                    maxScore: 10,
                    sourceType: 'builtin',
                    updatedAt: m.updatedAt,
                  }))
              );
            }
          }
        }
      } finally {
        if (!cancelled) setLoadingRoom(false);
      }
    }
    void loadRoomFromServer();
    return () => {
      cancelled = true;
    };
  }, [normalizedCode, localRoom?.id, initialClosedRec]); // eslint-disable-line react-hooks/exhaustive-deps

  // Restore student session from sessionStorage ONLY if this room code is genuinely open and not expired
  useEffect(() => {
    if (
      !room ||
      activeParticipantId ||
      closedLockState ||
      room.status !== 'open' ||
      room.roomCode.toUpperCase() !== normalizedCode ||
      isRoomAutoExpired(room)
    ) {
      return;
    }
    try {
      const savedRaw = sessionStorage.getItem(`sparkle_stu_${normalizedCode}`);
      if (!savedRaw) return;
      const saved = JSON.parse(savedRaw) as { studentName?: string; participantId?: string };
      if (saved.participantId) {
        const found = appState.participants.find(
          (p) =>
            p.id === saved.participantId &&
            p.roomId === room.id &&
            p.status !== 'removed' &&
            (p.sessionTokenHash || '').trim().toUpperCase() === normalizedCode
        );
        if (found) {
          setActiveParticipantId(found.id);
          realtimeService.sendParticipantJoined(room.id, found, true);
          return;
        }
      }
      if (saved.studentName && room.status === 'open') {
        const joined = onJoinRoom(room, saved.studentName);
        setActiveParticipantId(joined.id);
      }
    } catch {
      // Ignore session restore errors
    }
  }, [room, normalizedCode, activeParticipantId, closedLockState, appState.participants, onJoinRoom]);

  const currentExercise: ExerciseItem | null = useMemo(() => {
    if (exercises.length === 0) return null;
    if (selectedExerciseId) {
      return exercises.find((e) => e.id === selectedExerciseId) || exercises[0];
    }
    return exercises[0];
  }, [exercises, selectedExerciseId]);

  useEffect(() => {
    let revokeUrl: string | null = null;
    let cancelled = false;
    const abortCtrl = new AbortController();

    async function resolve() {
      if (!currentExercise) {
        setResolvedExerciseUrl('');
        setExerciseSrcDoc(null);
        setLoadingExerciseHtml(false);
        return;
      }

      setExerciseSrcDoc(null);

      // Local uploaded file in IndexedDB
      if (currentExercise.sourceType === 'file' && currentExercise.blobKey) {
        const blob = await getFileBlob(currentExercise.blobKey);
        if (blob && !cancelled) {
          if (currentExercise.format === 'html') {
            const rawHtml = await blob.text();
            if (!cancelled) {
              setExerciseSrcDoc(rawHtml);
              setResolvedExerciseUrl('');
              setLoadingExerciseHtml(false);
            }
            return;
          }
          const obj = URL.createObjectURL(blob);
          revokeUrl = obj;
          setResolvedExerciseUrl(obj);
          setLoadingExerciseHtml(false);
          return;
        }
      }

      // Resolve legacy Supabase paths (/49ex1.html, /48room1.html, /50ex1.html...) to https://math-e2.github.io/home/...
      const runtimeUrl = resolveRuntimeUrl(currentExercise.url || '');
      if (cancelled) return;
      setResolvedExerciseUrl(runtimeUrl);

      if (!runtimeUrl || currentExercise.format === 'game_newtab' || currentExercise.format === 'quiz') {
        setLoadingExerciseHtml(false);
        return;
      }

      // Fetch CORS-enabled HTML (e.g. math-e2.github.io) and load via srcDoc + <base href> for same-origin live capture
      setLoadingExerciseHtml(true);
      const srcDoc = await loadHtmlAsSameOriginSrcDoc(
        runtimeUrl,
        currentExercise.format,
        abortCtrl.signal
      );
      if (!cancelled) {
        setExerciseSrcDoc(srcDoc);
        setLoadingExerciseHtml(false);
      }
    }

    void resolve();
    return () => {
      cancelled = true;
      abortCtrl.abort();
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [currentExercise]);

  const studentSubmissions: Submission[] = useMemo(() => {
    if (!room || !activeParticipant) return [];
    return appState.submissions.filter(
      (s) => s.roomId === room.id && s.studentId === activeParticipant.studentId
    );
  }, [appState.submissions, activeParticipant, room]);

  // Synchronously mirror volatile values into refs so Realtime channels & timers NEVER reset when typing
  const roomRef = useRef(room);
  roomRef.current = room;
  const activeParticipantRef = useRef(activeParticipant);
  activeParticipantRef.current = activeParticipant;
  const exercisesRef = useRef(exercises);
  exercisesRef.current = exercises;
  const activeExIdRef = useRef(currentExercise?.id || '');
  activeExIdRef.current = currentExercise?.id || '';
  const activeExTitleRef = useRef(currentExercise?.title || '');
  activeExTitleRef.current = currentExercise?.title || '';
  const textAnswerRef = useRef(textAnswer);
  textAnswerRef.current = textAnswer;
  const quizAnswersRef = useRef(quizAnswers);
  quizAnswersRef.current = quizAnswers;
  const photoDataUrlRef = useRef(photoDataUrl);
  photoDataUrlRef.current = photoDataUrl;
  const isZoomedRef = useRef(isZoomedByTeacher);
  isZoomedRef.current = isZoomedByTeacher;
  const economyModeRef = useRef(roomEconomyMode);
  economyModeRef.current = roomEconomyMode;
  const webrtcActiveRef = useRef(webrtcSharing);
  webrtcActiveRef.current = webrtcSharing;
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;
  const onSyncRemoteRoomRef = useRef(onSyncRemoteRoom);
  onSyncRemoteRoomRef.current = onSyncRemoteRoom;

  // Keep local economy mode synchronized with DailyBandwidthGuard 85% threshold
  useEffect(() => {
    return dailyBandwidthGuard.subscribe((snap) => {
      if (snap.economyMode) {
        setRoomEconomyMode(true);
      }
    });
  }, []);

  // Capture current HTML iframe via modern-screenshot (WebP-first, JPEG fallback),
  // skip duplicate/hidden/WebRTC/economy frames, and keep liveFields & scores synced
  const captureAndBroadcastLiveProgress = useCallback(
    async (activityLabel = 'Đang làm bài trên HTML', options?: { forceFrame?: boolean }) => {
      const curRoom = roomRef.current;
      const curPart = activeParticipantRef.current;
      if (!curRoom || !curPart) return;
      if (!options?.forceFrame && document.visibilityState !== 'visible') return;
      if (captureBusyRef.current) return;
      captureBusyRef.current = true;

      try {
        const liveFields = extractIframeLiveFields(iframeRef.current);
        const curText = textAnswerRef.current.trim();
        if (curText) {
          liveFields['Đáp án tự luận'] = curText;
        }
        const curQuiz = quizAnswersRef.current;
        if (Object.keys(curQuiz).length > 0) {
          Object.entries(curQuiz).forEach(([, ans], idx) => {
            if (ans && ans.trim()) {
              liveFields[`Câu trắc nghiệm ${idx + 1}`] = ans.trim();
            }
          });
        }
        latestLiveFieldsRef.current = liveFields;
        const fieldsSig = JSON.stringify(liveFields);
        const fieldsChanged = fieldsSig !== lastFieldsSignatureRef.current;

        const basePayload: Record<string, unknown> = {
          roomId: curRoom.id,
          roomCode: curRoom.roomCode,
          studentId: curPart.studentId,
          studentName: curPart.studentName,
          exerciseId: activeExIdRef.current,
          exerciseTitle: activeExTitleRef.current,
          screenStatus: webrtcActiveRef.current ? 'webrtc' : 'sharing',
          liveFields,
          textAnswer: curText,
          liveActivity: activityLabel,
          updatedAt: new Date().toISOString(),
        };

        // 1. WebRTC P2P active -> 0 Supabase image bandwidth; only sync lightweight liveFields when changed
        if (webrtcActiveRef.current) {
          dailyBandwidthGuard.recordSkippedFrame('webrtc');
          if (fieldsChanged || options?.forceFrame) {
            lastFieldsSignatureRef.current = fieldsSig;
            realtimeService.sendStudentLiveProgress(curRoom.id, curPart.studentId, basePayload, true);
          }
          return;
        }

        // 2. Economy mode (>=80% daily cap/messages or teacher toggle) -> pause preview images, still sync answers/fields
        const isEconomy = economyModeRef.current || !dailyBandwidthGuard.canSendPreviewFrame();
        if (isEconomy) {
          if (fieldsChanged || options?.forceFrame) {
            lastFieldsSignatureRef.current = fieldsSig;
            realtimeService.sendStudentLiveProgress(
              curRoom.id,
              curPart.studentId,
              { ...basePayload, screenStatus: 'economy' },
              true
            );
          }
          return;
        }

        // 2b. Pause heavy image frames if teacher left the room or within minimum frame gap (still sync liveFields immediately)
        const nowMs = Date.now();
        const minImageGapMs = isZoomedRef.current ? MIN_ZOOM_IMAGE_GAP_MS : MIN_GRID_IMAGE_GAP_MS;
        const skipHeavyImage =
          !options?.forceFrame &&
          (!teacherWatchingRef.current || nowMs - lastImageFrameSentAtRef.current < minImageGapMs);

        if (skipHeavyImage) {
          if (fieldsChanged) {
            lastFieldsSignatureRef.current = fieldsSig;
            realtimeService.sendStudentLiveProgress(
              curRoom.id,
              curPart.studentId,
              basePayload,
              true
            );
          }
          return;
        }

        // 3. Adaptive WebP capture: Grid 380x236 (<=12.5KB) vs Zoom 800x490 (<=32KB)
        const tier = isZoomedRef.current ? 'zoom' : 'grid';
        const captured = await captureIframeDetailed(iframeRef.current, tier);
        const scratchCanvas = canvasRef.current;
        const compressedScratch =
          scratchCanvas && !isCanvasBlank(scratchCanvas)
            ? encodeCanvasCompressed(scratchCanvas, 'grid')?.dataUrl
            : undefined;

        const isDuplicateFrame =
          !options?.forceFrame &&
          Boolean(captured?.fingerprint) &&
          captured?.fingerprint === lastFrameFingerprintRef.current &&
          !compressedScratch;

        if (isDuplicateFrame) {
          dailyBandwidthGuard.recordSkippedFrame('duplicate');
          if (!fieldsChanged) return;
          lastFieldsSignatureRef.current = fieldsSig;
          realtimeService.sendStudentLiveProgress(curRoom.id, curPart.studentId, basePayload, true);
          return;
        }

        if (captured?.dataUrl) {
          latestIframeSnapshotRef.current = captured.dataUrl;
          lastFrameFingerprintRef.current = captured.fingerprint;
        }
        if (captured?.dataUrl || compressedScratch) {
          lastImageFrameSentAtRef.current = Date.now();
        }
        lastFieldsSignatureRef.current = fieldsSig;

        realtimeService.sendStudentLiveProgress(
          curRoom.id,
          curPart.studentId,
          {
            ...basePayload,
            iframeSnapshotUrl: captured?.dataUrl || undefined,
            canvasDataUrl: compressedScratch,
          },
          true
        );
      } finally {
        captureBusyRef.current = false;
      }
    },
    []
  );

  const scheduleDebouncedLiveCapture = useCallback(
    (activityLabel: string, delayMs = 2200) => {
      if (debounceCaptureTimerRef.current !== null) {
        window.clearTimeout(debounceCaptureTimerRef.current);
      }
      debounceCaptureTimerRef.current = window.setTimeout(() => {
        debounceCaptureTimerRef.current = null;
        void captureAndBroadcastLiveProgress(activityLabel);
      }, delayMs);
    },
    [captureAndBroadcastLiveProgress]
  );

  const attachIframeListeners = useCallback(() => {
    if (iframeDomCleanupRef.current) {
      iframeDomCleanupRef.current();
      iframeDomCleanupRef.current = null;
    }
    const frame = iframeRef.current;
    if (!frame) return;

    // Reset frame fingerprint when a new HTML exercise finishes loading
    lastFrameFingerprintRef.current = '';

    try {
      const doc = frame.contentDocument || frame.contentWindow?.document;
      if (!doc) return;

      const onInput = () => scheduleDebouncedLiveCapture('Nhập đáp án trên HTML', 2400);
      const onChange = () => scheduleDebouncedLiveCapture('Chọn đáp án trên HTML', 1800);
      const onPointerUp = () => scheduleDebouncedLiveCapture('Thao tác / Vẽ trên HTML', 2400);

      doc.addEventListener('input', onInput, true);
      doc.addEventListener('change', onChange, true);
      doc.addEventListener('pointerup', onPointerUp, true);

      iframeDomCleanupRef.current = () => {
        try {
          doc.removeEventListener('input', onInput, true);
          doc.removeEventListener('change', onChange, true);
          doc.removeEventListener('pointerup', onPointerUp, true);
        } catch {
          // Document already detached
        }
      };

      // Initial snapshot right after HTML finishes rendering
      scheduleDebouncedLiveCapture('Đã mở bài tập HTML', 1100);
    } catch {
      // Cross-origin fallback (non-CORS site)
    }
  }, [scheduleDebouncedLiveCapture]);

  useEffect(() => {
    return () => {
      if (debounceCaptureTimerRef.current !== null) {
        window.clearTimeout(debounceCaptureTimerRef.current);
      }
      if (iframeDomCleanupRef.current) {
        iframeDomCleanupRef.current();
      }
      if (broadcasterRef.current) {
        broadcasterRef.current.stop(true);
        broadcasterRef.current = null;
      }
    };
  }, []);

  // Adaptive periodic screen sync: 25s in Grid mode, 5s ONLY when teacher zooms in on this student
  useEffect(() => {
    if (!room?.id || !activeParticipant?.studentId) return;
    if (isZoomedByTeacher) {
      // Immediately send a sharp 800x490 frame when teacher opens Zoom modal
      void captureAndBroadcastLiveProgress('Giáo viên phóng to quan sát', { forceFrame: true });
    }
    const intervalMs = isZoomedByTeacher ? ZOOM_CAPTURE_INTERVAL_MS : GRID_CAPTURE_INTERVAL_MS;
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void captureAndBroadcastLiveProgress(
          isZoomedByTeacher ? 'Cập nhật chế độ phóng to' : 'Cập nhật màn hình định kỳ'
        );
      }
    }, intervalMs);
    return () => window.clearInterval(intervalId);
  }, [room?.id, activeParticipant?.studentId, isZoomedByTeacher, captureAndBroadcastLiveProgress]);

  // Same-browser BroadcastChannel listener for teacher focus, economy mode, and manual sync
  useEffect(() => {
    if (!room?.id || !activeParticipant?.studentId) return;
    const roomId = room.id;
    const stuId = activeParticipant.studentId;
    return realtimeService.subscribe((ev) => {
      if (ev.roomId && ev.roomId !== roomId) return;
      if (ev.type === 'teacher_sync_request') {
        if (broadcasterRef.current?.isActive()) {
          void broadcasterRef.current.createOffer();
        } else {
          void captureAndBroadcastLiveProgress('Đồng bộ theo yêu cầu GV', { forceFrame: true });
        }
      } else if (ev.type === 'teacher_focus_student' && ev.payload) {
        const targetId = (ev.payload as { studentId?: string | null }).studentId || null;
        setIsZoomedByTeacher(targetId === stuId);
      } else if (ev.type === 'room_economy_mode' && ev.payload) {
        const eco = Boolean((ev.payload as { economyMode?: boolean }).economyMode);
        setRoomEconomyMode(eco || dailyBandwidthGuard.isEconomyMode());
      }
    });
  }, [room?.id, activeParticipant?.studentId, captureAndBroadcastLiveProgress]);

  // WebRTC P2P signaling listener for this student
  useEffect(() => {
    if (!room?.id || !activeParticipant?.studentId) return;
    const roomId = room.id;
    const stuId = activeParticipant.studentId;
    return realtimeService.subscribeWebRtcSignals((msg) => {
      if (msg.roomId === roomId && msg.studentId === stuId && msg.from === 'teacher') {
        void broadcasterRef.current?.handleTeacherSignal(msg);
      }
    });
  }, [room?.id, activeParticipant?.studentId]);

  const handleToggleWebRtcShare = async () => {
    const curRoom = roomRef.current;
    const curPart = activeParticipantRef.current;
    if (!curRoom || !curPart) return;

    if (broadcasterRef.current?.isActive()) {
      broadcasterRef.current.stop(true);
      broadcasterRef.current = null;
      setWebrtcSharing(false);
      onToast('Đã dừng chia sẻ màn hình WebRTC P2P.', 'info');
      return;
    }

    try {
      const broadcaster = new StudentWebRtcBroadcaster(
        curRoom.id,
        curPart.studentId,
        (signal) => realtimeService.sendWebRtcSignal(signal, true),
        () => {
          broadcasterRef.current = null;
          setWebrtcSharing(false);
          onToastRef.current('Đã kết thúc chia sẻ màn hình P2P.', 'info');
        }
      );
      await broadcaster.start();
      broadcasterRef.current = broadcaster;
      setWebrtcSharing(true);
      onToast('Đang chia sẻ màn hình trực tiếp WebRTC P2P (0 tốn dung lượng Supabase)!', 'success');
    } catch (err) {
      setWebrtcSharing(false);
      onToast(
        err instanceof Error
          ? err.message
          : 'Không thể bật chia sẻ màn hình. Em hãy chọn cửa sổ cần chia sẻ nhé.',
        'error'
      );
    }
  };

  // Attach Student Realtime Channel (Room Control + Live Student Channel) & 60s lightweight status poll.
  // Dependencies are strictly [room?.id, activeParticipant?.studentId, normalizedCode] so typing NEVER disconnects!
  useEffect(() => {
    const roomId = room?.id;
    if (!roomId) return;
    const stuId = activeParticipant?.studentId || null;

    realtimeService.attachStudentToRoom(roomId, stuId, {
      onRoomStatusChanged: (_roomId, nextCode, nextStatus) => {
        const upperNext = (nextCode || '').trim().toUpperCase();
        if (upperNext && upperNext !== normalizedCode) {
          triggerRoomLockedOut('rotated');
          return;
        }
        setRemoteRoom((prev) =>
          prev
            ? { ...prev, status: nextStatus }
            : roomRef.current
            ? { ...roomRef.current, status: nextStatus }
            : null
        );
        if (nextStatus === 'closed') {
          triggerRoomLockedOut('manual');
        }
      },
      onBroadcastEvent: (eventType, payload) => {
        if (eventType === 'ROOM_STATUS_CHANGED') {
          const st = payload?.status as PracticeRoom['status'] | undefined;
          const prevCode = String(payload?.previousRoomCode || '').toUpperCase();
          const nextCode = String(payload?.roomCode || '').toUpperCase();
          const reason = (payload?.reason as RoomCloseReason | undefined) || 'manual';
          const tName = payload?.teacherName ? String(payload.teacherName) : undefined;

          if (
            (prevCode && prevCode === normalizedCode) ||
            (nextCode && nextCode !== normalizedCode)
          ) {
            triggerRoomLockedOut('rotated', tName);
            return;
          }
          if (st === 'closed') {
            triggerRoomLockedOut(reason, tName);
            return;
          }
          if (st === 'open') {
            setRemoteRoom((prev) => {
              const base = prev || roomRef.current;
              if (!base) return prev;
              return {
                ...base,
                status: 'open',
                openedAt:
                  typeof payload?.openedAt === 'string' ? payload.openedAt : base.openedAt,
                autoCloseAt:
                  typeof payload?.autoCloseAt === 'string'
                    ? payload.autoCloseAt
                    : base.autoCloseAt,
              };
            });
          }
        } else if (
          eventType === 'STUDENT_REMOVED' &&
          stuId &&
          String(payload?.studentId || '') === stuId
        ) {
          broadcasterRef.current?.stop(true);
          broadcasterRef.current = null;
          setWebrtcSharing(false);
          setRemovedByTeacher(true);
          try {
            sessionStorage.removeItem(`sparkle_stu_${normalizedCode}`);
          } catch {
            // Ignore
          }
          onToastRef.current('Giáo viên đã mời em rời khỏi phòng.', 'error');
        } else if (eventType === 'DATA_SYNC_EXERCISES') {
          void realtimeService.fetchExercisesForRoom(roomId, true).then((exs) => {
            setRemoteExercises(exs);
            if (roomRef.current) {
              onSyncRemoteRoomRef.current?.(roomRef.current, exs);
            }
          });
        } else if (
          eventType === 'TEACHER_GRADED' &&
          stuId &&
          String(payload?.studentId || '') === stuId
        ) {
          onToastRef.current(`Giáo viên vừa chấm bài: ${payload.score} điểm!`, 'success');
        } else if (eventType === 'TEACHER_FOCUS_STUDENT' && stuId) {
          const focusedId = payload?.studentId ? String(payload.studentId) : null;
          setIsZoomedByTeacher(focusedId === stuId);
        } else if (eventType === 'ROOM_ECONOMY_MODE') {
          const eco = Boolean(payload?.economyMode);
          setRoomEconomyMode(eco || dailyBandwidthGuard.isEconomyMode());
        } else if (eventType === 'TEACHER_WATCH_ROOM') {
          const watching = payload?.active !== false;
          teacherWatchingRef.current = watching;
          if (watching && stuId && activeParticipantRef.current) {
            if (broadcasterRef.current?.isActive()) {
              void broadcasterRef.current.createOffer();
            } else {
              void captureAndBroadcastLiveProgress('Đồng bộ màn hình cho GV', { forceFrame: true });
            }
          }
        } else if (
          eventType === 'TEACHER_SYNC_REQUEST' &&
          stuId &&
          activeParticipantRef.current
        ) {
          teacherWatchingRef.current = true;
          if (broadcasterRef.current?.isActive()) {
            void broadcasterRef.current.createOffer();
          } else {
            void captureAndBroadcastLiveProgress('Đồng bộ màn hình cho GV', { forceFrame: true });
          }
        }
      },
    });

    // Lightweight 45s fallback poll (status, allow_rejoin, room_code, opened_at)
    const pollId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void realtimeService.fetchRoomStatusLightweight(roomId, true).then((latest) => {
        if (!latest) return;
        const latestCodeUpper = (latest.roomCode || '').trim().toUpperCase();
        if (latestCodeUpper && latestCodeUpper !== normalizedCode) {
          triggerRoomLockedOut('rotated');
          return;
        }
        if (latest.status === 'closed') {
          triggerRoomLockedOut('manual');
          return;
        }
        setRemoteRoom((prev) => {
          const base = prev || roomRef.current;
          if (!base) return prev;
          const openedMs = latest.openedAt ? Date.parse(latest.openedAt) : NaN;
          const computedAutoClose = Number.isFinite(openedMs)
            ? new Date(openedMs + 15 * 60 * 1000).toISOString()
            : base.autoCloseAt;
          const updated: PracticeRoom = {
            ...base,
            status: latest.status,
            allowRejoin: latest.allowRejoin,
            roomCode: latest.roomCode || base.roomCode,
            openedAt: latest.openedAt ?? base.openedAt,
            closedAt: latest.closedAt ?? base.closedAt,
            autoCloseAt: computedAutoClose,
          };
          if (isRoomAutoExpired(updated)) {
            triggerRoomLockedOut('auto_15m');
          }
          return updated;
        });
      });
    }, LIGHTWEIGHT_STATUS_POLL_MS);

    return () => {
      window.clearInterval(pollId);
      realtimeService.detachStudentFromRoom(roomId, stuId);
    };
  }, [
    room?.id,
    activeParticipant?.studentId,
    normalizedCode,
    captureAndBroadcastLiveProgress,
    triggerRoomLockedOut,
  ]);

  const submitInteractiveScore = useCallback(
    async (score: number, noteText: string, source = 'iframe') => {
      const curRoom = roomRef.current;
      const curPart = activeParticipantRef.current;
      if (!curRoom || !curPart) return;
      const targetExId = activeExIdRef.current || `general-${curRoom.id}`;
      const liveFields = extractIframeLiveFields(iframeRef.current);
      const iframeSnapshotUrl =
        (await captureIframeToDataUrl(iframeRef.current, 'grid')) ||
        latestIframeSnapshotRef.current ||
        undefined;
      const scratchCanvas = canvasRef.current;
      const canvasDataUrl =
        scratchCanvas && !isCanvasBlank(scratchCanvas)
          ? encodeCanvasCompressed(scratchCanvas, 'grid')?.dataUrl
          : undefined;
      const curText = textAnswerRef.current.trim();

      onSubmitAnswer(
        curRoom.id,
        curPart.studentId,
        targetExId,
        {
          text: noteText || curText || `Hoàn thành bài tập (${score}đ)`,
          textAnswer: noteText || curText || `Hoàn thành bài tập (${score}đ)`,
          canvasDataUrl,
          iframeSnapshotUrl,
          liveFields: Object.keys(liveFields).length > 0 ? liveFields : latestLiveFieldsRef.current,
          photoDataUrl: photoDataUrlRef.current || undefined,
          quizAnswers: quizAnswersRef.current,
          source,
        },
        score
      );
      onToastRef.current(`Đã tự động ghi nhận kết quả: ${score} điểm!`, 'success');
    },
    [onSubmitAnswer]
  );

  // Listen for SPARKLE_SCORE / SPARKLE_COMPLETE postMessage from embedded interactive HTML
  useEffect(() => {
    const handleMessage = (ev: MessageEvent) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      const msg = ev.data as {
        type?: string;
        score?: number | string;
        maxScore?: number;
        summary?: string;
      };
      if (msg.type === 'SPARKLE_SCORE' || msg.type === 'SPARKLE_COMPLETE') {
        const rawScore = Number(msg.score);
        if (!Number.isNaN(rawScore)) {
          const scaled =
            msg.maxScore && msg.maxScore !== 10 && msg.maxScore > 0
              ? Math.round((rawScore / msg.maxScore) * 10 * 10) / 10
              : Math.round(rawScore * 10) / 10;
          void submitInteractiveScore(
            scaled,
            msg.summary || `Điểm tự động: ${scaled}/10`,
            'postMessage'
          );
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [submitInteractiveScore]);

  // Lightweight same-origin iframe DOM completion detection (works for srcDoc HTML exercises too)
  useEffect(() => {
    if (!room || !activeParticipant || !currentExercise || (!resolvedExerciseUrl && !exerciseSrcDoc)) {
      return;
    }
    const exId = currentExercise.id;
    const timer = window.setInterval(() => {
      if (autoSubmittedExerciseIdsRef.current.has(exId)) return;
      const frame = iframeRef.current;
      if (!frame) return;
      try {
        const doc = frame.contentDocument || frame.contentWindow?.document;
        const bodyText = doc?.body?.innerText || '';
        if (!bodyText) return;
        const finished =
          bodyText.includes('HOÀN TẤT PHIÊN LUYỆN TẬP') ||
          bodyText.includes('Chúc mừng bạn đã hoàn thành');
        if (finished) {
          autoSubmittedExerciseIdsRef.current.add(exId);
          const match = bodyText.match(/(\d+(?:[.,]\d+)?)\s*\/\s*10|(\d+)\s*%/);
          let parsedScore = currentExercise.maxScore || 10;
          if (match) {
            if (match[1]) parsedScore = parseFloat(match[1].replace(',', '.'));
            else if (match[2]) parsedScore = Math.round((parseFloat(match[2]) / 100) * 10 * 10) / 10;
          }
          void submitInteractiveScore(parsedScore, `Hoàn thành bài tập (${parsedScore}đ)`, 'dom_detect');
        }
      } catch {
        // Cross-origin iframe cannot be inspected; relies on postMessage
      }
    }, 2500);

    return () => window.clearInterval(timer);
  }, [room, activeParticipant, currentExercise, resolvedExerciseUrl, exerciseSrcDoc, submitInteractiveScore]);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!room) return;
    if (room.status === 'closed' || isRoomAutoExpired(room)) {
      triggerRoomLockedOut(isRoomAutoExpired(room) ? 'auto_15m' : 'manual', roomOwnerName);
      return;
    }
    const cleaned = studentName.trim();
    if (!cleaned) {
      onToast('Em hãy nhập họ và tên nhé!', 'error');
      return;
    }
    setRemovedByTeacher(false);
    const p = onJoinRoom(room, cleaned);
    setActiveParticipantId(p.id);
    try {
      sessionStorage.setItem(
        `sparkle_stu_${normalizedCode}`,
        JSON.stringify({ participantId: p.id, studentId: p.studentId, studentName: p.studentName })
      );
    } catch {
      // Ignore
    }
    onToast(`Chào mừng ${p.studentName} đã vào phòng!`, 'success');
  };

  // Canvas helpers
  const startDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
  };

  const moveDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDrawing = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (canvasRef.current && activeParticipant && !economyModeRef.current && !webrtcActiveRef.current) {
      const encoded = encodeCanvasCompressed(canvasRef.current, 'grid');
      if (encoded?.dataUrl) {
        onUpdateCanvasPreview(activeParticipant.id, encoded.dataUrl);
      }
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !room || !activeParticipant) return;
    try {
      const compressed = await compressPhotoFileToWebp(file, 720);
      setPhotoDataUrl(compressed);
      realtimeService.sendStudentLiveProgress(
        room.id,
        activeParticipant.studentId,
        {
          roomId: room.id,
          roomCode: room.roomCode,
          studentId: activeParticipant.studentId,
          studentName: activeParticipant.studentName,
          photoDataUrl: compressed,
          liveActivity: 'photo_uploaded',
        },
        true
      );
      onToast('Đã nén ảnh 720px WebP! Nhấn Nộp bài để gửi chính thức.', 'success');
    } catch {
      onToast('Không thể nén ảnh đã chọn.', 'error');
    }
  };

  const handleFinalSubmit = async () => {
    if (!room || !activeParticipant) return;
    if (room.status === 'closed') {
      onToast('Phòng đã đóng, không thể nộp thêm bài.', 'error');
      return;
    }
    const targetExerciseId = currentExercise?.id || `general-${room.id}`;
    const liveFields = extractIframeLiveFields(iframeRef.current);
    const iframeSnapshotUrl =
      (await captureIframeToDataUrl(iframeRef.current, 'grid')) ||
      latestIframeSnapshotRef.current ||
      undefined;
    const scratchCanvas = canvasRef.current;
    const canvasDataUrl =
      scratchCanvas && !isCanvasBlank(scratchCanvas)
        ? encodeCanvasCompressed(scratchCanvas, 'grid')?.dataUrl
        : undefined;

    let autoScore: number | null = null;
    if (currentExercise?.format === 'quiz' && currentExercise.questions?.length) {
      let correct = 0;
      currentExercise.questions.forEach((q) => {
        const userAns = (quizAnswers[q.id] || '').trim().toLowerCase();
        if (userAns && userAns === q.correctAnswer.trim().toLowerCase()) {
          correct++;
        }
      });
      autoScore =
        Math.round(
          (correct / currentExercise.questions.length) * (currentExercise.maxScore || 10) * 10
        ) / 10;
    } else if (currentExercise?.answerKey && textAnswer.trim()) {
      autoScore =
        textAnswer.trim().toLowerCase() === currentExercise.answerKey.trim().toLowerCase()
          ? currentExercise.maxScore || 10
          : 0;
    }

    onSubmitAnswer(
      room.id,
      activeParticipant.studentId,
      targetExerciseId,
      {
        text: textAnswer.trim(),
        textAnswer: textAnswer.trim(),
        canvasDataUrl,
        iframeSnapshotUrl,
        liveFields: Object.keys(liveFields).length > 0 ? liveFields : latestLiveFieldsRef.current,
        photoDataUrl: photoDataUrl || undefined,
        quizAnswers,
      },
      autoScore
    );
    onToast('Đã nộp bài thành công cho giáo viên!', 'success');
  };

  const handleSwitchNewRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const extracted = extractRoomCodeFromInput(newRoomCodeInput);
    if (!extracted) {
      onToast('Em hãy nhập mã phòng mới hoặc dán đường dẫn mới từ giáo viên.', 'error');
      return;
    }
    if (extracted === normalizedCode) {
      onToast('Đây là mã phòng cũ đã đóng. Hãy dùng mã phòng mới từ giáo viên nhé!', 'error');
      return;
    }
    if (onSwitchRoomCode) {
      onSwitchRoomCode(extracted);
    } else {
      const url = new URL(window.location.href);
      url.searchParams.set('student_room', '1');
      url.searchParams.set('code', extracted);
      window.location.href = url.toString();
    }
  };

  if (loadingRoom && !room && !closedLockState) {
    return (
      <div className="min-h-screen bg-[#F7E8C6] flex items-center justify-center p-4">
        <div className="bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-8 shadow-[6px_6px_0px_#071E12] text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#FF6B00] mx-auto" />
          <div className="text-sm font-extrabold text-[#0F2942]">
            Đang tìm phòng học {normalizedCode}...
          </div>
        </div>
      </div>
    );
  }

  // Immediate full-screen lockout whenever room is closed, expired (15m), or link rotated
  const isBlockedClosed = Boolean(
    closedLockState ||
      (room &&
        (room.status === 'closed' ||
          isRoomAutoExpired(room, nowTick) ||
          (room.roomCode && room.roomCode.toUpperCase() !== normalizedCode)))
  );

  if (isBlockedClosed) {
    const reason: RoomCloseReason =
      closedLockState?.reason ||
      (room && room.roomCode.toUpperCase() !== normalizedCode
        ? 'rotated'
        : room && isRoomAutoExpired(room, nowTick)
        ? 'auto_15m'
        : 'manual');

    const headline =
      reason === 'auto_15m'
        ? 'Phòng học đã tự động đóng sau 15 phút'
        : reason === 'rotated'
        ? 'Đường dẫn cũ đã hết hiệu lực'
        : 'Giáo viên đã đóng phòng học';

    const detail =
      reason === 'auto_15m'
        ? 'Phiên học 15 phút của phòng này đã kết thúc và hệ thống đã tự động đóng phòng. Em không còn truy cập được bằng đường dẫn cũ nữa.'
        : reason === 'rotated'
        ? 'Giáo viên đã mở phiên phòng mới với đường dẫn và mã mới. Hãy nhấn vào link mới hoặc nhập mã phòng mới bên dưới để tham gia!'
        : 'Giáo viên đã đóng phòng luyện tập này nên em không còn truy cập được bằng đường dẫn cũ nữa. Khi thầy/cô mở phòng mới, em hãy dùng link hoặc mã phòng mới nhé!';

    return (
      <div className="min-h-screen bg-[#F7E8C6] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-6 sm:p-7 shadow-[6px_6px_0px_#071E12] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 border border-rose-300 text-xs font-extrabold text-rose-800">
              <Lock className="w-3.5 h-3.5" />
              <span>MÃ CŨ: {normalizedCode || 'ĐÃ ĐÓNG'}</span>
            </span>
            {roomOwnerName && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E6F2FA] border border-[#071E12]/20 text-[11px] font-extrabold text-[#0F2942]">
                <UserCheck className="w-3 h-3 text-[#FF6B00]" />
                <span>GV: {roomOwnerName}</span>
              </span>
            )}
          </div>

          <div className="space-y-2 text-center">
            <div className="w-14 h-14 rounded-2xl bg-rose-100 border-2 border-rose-400 flex items-center justify-center mx-auto">
              <Lock className="w-7 h-7 text-rose-700" />
            </div>
            <h1 className="text-xl font-extrabold text-[#0F2942]">{headline}</h1>
            <p className="text-xs sm:text-sm text-[#3E4C59] leading-relaxed">{detail}</p>
          </div>

          <form
            onSubmit={handleSwitchNewRoomSubmit}
            className="rounded-2xl bg-white border-2 border-[#071E12] p-3.5 space-y-2.5"
          >
            <label className="block text-xs font-extrabold text-[#0F2942]">
              Vào phòng mới (nhập mã mới hoặc dán link mới):
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newRoomCodeInput}
                onChange={(e) => setNewRoomCodeInput(e.target.value)}
                placeholder="VD: B49R1-XXXX hoặc dán link..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border-2 border-[#071E12] bg-[#FFF8EB] text-xs font-mono font-bold outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] text-xs font-extrabold cursor-pointer shrink-0"
              >
                <span>Vào mới</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>

          <button
            type="button"
            onClick={onExitStudentMode}
            className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-[#0F2942] hover:bg-[#163A5C] text-white text-xs font-extrabold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại Trang chủ Toán 6</span>
          </button>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen bg-[#F7E8C6] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-6 shadow-[6px_6px_0px_#071E12] text-center space-y-4">
          <div className="inline-block px-3 py-1 rounded-full bg-rose-100 border border-rose-300 text-xs font-extrabold text-rose-800">
            MÃ PHÒNG: {normalizedCode || 'TRỐNG'}
          </div>
          <h1 className="text-xl font-extrabold text-[#0F2942]">
            Phòng học không tồn tại hoặc đã đóng
          </h1>
          <p className="text-xs sm:text-sm text-[#3E4C59]">
            Đường dẫn hoặc mã phòng <strong>{normalizedCode}</strong> đã hết hiệu lực hoặc giáo viên
            đã cấp mã phòng mới. Em hãy nhập mã mới hoặc dán link mới bên dưới!
          </p>
          <form onSubmit={handleSwitchNewRoomSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={newRoomCodeInput}
              onChange={(e) => setNewRoomCodeInput(e.target.value)}
              placeholder="Nhập mã phòng mới..."
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border-2 border-[#071E12] bg-white text-xs font-mono font-bold outline-none"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
            >
              Vào phòng
            </button>
          </form>
          <button
            type="button"
            onClick={onExitStudentMode}
            className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-[#0F2942] hover:bg-[#163A5C] text-white text-sm font-extrabold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại Trang chủ Toán 6</span>
          </button>
        </div>
      </div>
    );
  }

  const isGameRoom = room.roomNumber === 5;
  const studentRemainingMs = getRoomRemainingMs(room, nowTick);

  if (!activeParticipant || activeParticipant.status === 'removed' || removedByTeacher) {
    return (
      <div className="min-h-screen bg-[#F7E8C6] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-6 sm:p-7 shadow-[6px_6px_0px_#071E12] space-y-5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-block px-3 py-1 rounded-full bg-[#FFD233] border border-[#071E12] text-xs font-extrabold text-[#0C2332]">
              MÃ PHÒNG: {room.roomCode}
            </span>
            <div className="flex items-center gap-2">
              {studentRemainingMs > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#071E12]/25 font-mono text-[11px] font-extrabold text-[#D9480F]">
                  <Clock className="w-3 h-3" />
                  <span>{formatCountdownMmSs(studentRemainingMs)}</span>
                </span>
              )}
              <button
                type="button"
                onClick={onExitStudentMode}
                className="text-xs font-bold text-[#3E4C59] hover:text-[#0C2332] cursor-pointer"
              >
                Thoát
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl font-extrabold text-[#0F2942]">
              {isGameRoom ? 'Tham gia Phòng Trò Chơi' : 'Tham gia Phòng Luyện Tập'}
            </h1>
            {lesson && <p className="text-xs font-bold text-[#D9480F]">{lesson.fullTitle}</p>}
            {roomOwnerName && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#E6F2FA] border border-[#071E12]/20 text-xs font-extrabold text-[#0F2942]">
                <UserCheck className="w-3.5 h-3.5 text-[#FF6B00]" />
                <span>Giáo viên phụ trách: {roomOwnerName}</span>
              </div>
            )}
          </div>

          <form onSubmit={handleJoinSubmit} className="space-y-4">
            <input
              type="text"
              required
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="Nhập họ và tên của em..."
              className="w-full px-4 py-3 rounded-xl border-2 border-[#071E12] bg-white text-sm font-semibold outline-none focus:bg-[#E6F2FA]/30"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] shadow-[3px_3px_0px_#071E12] text-sm font-extrabold cursor-pointer"
            >
              {isGameRoom ? 'Vào phòng chơi ngay' : 'Vào phòng ngay'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Dedicated Full-Area Game Room UI (Room 5)
  if (isGameRoom) {
    return (
      <div className="min-h-screen bg-[#F7E8C6] text-[#222220] pb-10">
        <header className="bg-[#0F2942] text-[#FFF8EB] border-b-2 border-[#071E12] px-4 py-3 sticky top-0 z-30">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="px-2.5 py-1 rounded-xl bg-[#FFD233] text-[#0C2332] border border-[#071E12] font-mono text-xs font-extrabold">
                GAME · {room.roomCode}
              </span>
              <div className="min-w-0">
                <div className="text-xs text-[#FFD233] font-bold truncate">
                  {lesson?.fullTitle || 'Bonus Game Room'}
                  {roomOwnerName ? ` · GV: ${roomOwnerName}` : ''}
                </div>
                <div className="text-sm font-extrabold truncate">
                  Người chơi: {activeParticipant.studentName}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {studentRemainingMs > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 border border-white/20 font-mono text-xs font-extrabold text-[#FFD233]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{formatCountdownMmSs(studentRemainingMs)}</span>
                </span>
              )}
              <button
                type="button"
                onClick={() => void handleToggleWebRtcShare()}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#071E12] text-xs font-extrabold cursor-pointer ${
                  webrtcSharing
                    ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                    : 'bg-white/15 hover:bg-[#FFD233] hover:text-[#0C2332] text-white'
                }`}
              >
                {webrtcSharing ? (
                  <>
                    <MonitorOff className="w-3.5 h-3.5" />
                    <span>Đang phát P2P · Dừng</span>
                  </>
                ) : (
                  <>
                    <MonitorUp className="w-3.5 h-3.5" />
                    <span>Chia sẻ P2P (0 Data)</span>
                  </>
                )}
              </button>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500 text-white text-xs font-extrabold">
                <Trophy className="w-3.5 h-3.5" />+{activeParticipant.bonusPoints || 0} thưởng
              </span>
              <button
                type="button"
                onClick={() => {
                  broadcasterRef.current?.stop(true);
                  broadcasterRef.current = null;
                  setWebrtcSharing(false);
                  onExitStudentMode();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
              >
                <DoorOpen className="w-3.5 h-3.5" />
                <span>Rời phòng</span>
              </button>
            </div>
          </div>
        </header>

        <main className="w-full">
          {exercises.length > 1 && (
            <div className="px-4 py-2 bg-[#F7E8C6] border-b border-[#E6DDD3] flex flex-wrap gap-2">
              {exercises.map((g, idx) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedExerciseId(g.id)}
                  className={`px-3 py-1.5 rounded-xl border-2 border-[#071E12] text-xs font-extrabold cursor-pointer ${
                    currentExercise?.id === g.id
                      ? 'bg-[#FFD233] text-[#0C2332]'
                      : 'bg-[#FFF8EB] text-[#0F2942] hover:bg-white'
                  }`}
                >
                  Game {idx + 1}: {g.title}
                </button>
              ))}
            </div>
          )}

          {!currentExercise ? (
            <div className="max-w-3xl mx-auto p-6">
              <div className="bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-10 text-center space-y-2 shadow-[5px_5px_0px_#071E12]">
                <Gamepad2 className="w-10 h-10 text-[#FF6B00] mx-auto" />
                <div className="text-base font-extrabold text-[#0F2942]">
                  Đang chờ giáo viên phát trò chơi
                </div>
                <p className="text-xs text-[#3E4C59]">
                  Trò chơi sẽ tự động hiển thị ngay khi thầy/cô bật game cho lớp!
                </p>
              </div>
            </div>
          ) : currentExercise.format === 'game_newtab' && resolvedExerciseUrl ? (
            <div className="max-w-3xl mx-auto p-6">
              <div className="bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-10 text-center space-y-4 shadow-[5px_5px_0px_#071E12]">
                <Gamepad2 className="w-12 h-12 text-[#FF6B00] mx-auto" />
                <h2 className="text-xl font-extrabold text-[#0F2942]">{currentExercise.title}</h2>
                <p className="text-xs sm:text-sm text-[#3E4C59]">
                  Nhấn nút bên dưới để mở trò chơi và thi đua cùng cả lớp!
                </p>
                <a
                  href={resolvedExerciseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] shadow-[4px_4px_0px_#071E12] text-sm font-extrabold"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Chơi ngay</span>
                </a>
              </div>
            </div>
          ) : loadingExerciseHtml ? (
            <div className="w-full h-[calc(100vh-3.75rem)] bg-white flex flex-col items-center justify-center gap-2 text-xs font-extrabold text-[#0F2942]">
              <Loader2 className="w-7 h-7 animate-spin text-[#FF6B00]" />
              <span>Đang tải trò chơi...</span>
            </div>
          ) : (
            (exerciseSrcDoc || resolvedExerciseUrl) && (
              <iframe
                ref={iframeRef}
                key={`${currentExercise.id}-${exerciseSrcDoc ? 'srcdoc' : resolvedExerciseUrl}`}
                src={exerciseSrcDoc ? undefined : resolvedExerciseUrl}
                srcDoc={exerciseSrcDoc || undefined}
                onLoad={attachIframeListeners}
                title={currentExercise.title}
                allow="fullscreen; autoplay"
                className={`w-full border-0 bg-white block ${
                  exercises.length > 1 ? 'h-[calc(100vh-6.75rem)]' : 'h-[calc(100vh-3.75rem)]'
                }`}
              />
            )
          )}
        </main>
      </div>
    );
  }

  const latestSub =
    studentSubmissions.length > 0 ? studentSubmissions[studentSubmissions.length - 1] : null;

  const isDirectExerciseStage = Boolean(
    currentExercise &&
      currentExercise.format !== 'quiz' &&
      currentExercise.format !== 'game_newtab'
  );

  const scratchpadPanelContent = (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-base font-extrabold text-[#0F2942] flex items-center gap-2">
          <PenTool className="w-4 h-4 text-[#FF6B00]" />
          <span>Bảng con & Nộp bài</span>
        </h2>
        <div className="flex items-center gap-1.5">
          {['#0F2942', '#D9480F', '#059669'].map((col) => (
            <button
              key={col}
              type="button"
              onClick={() => setPenColor(col)}
              aria-label="Chọn màu bút"
              className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                penColor === col ? 'border-[#071E12] scale-110' : 'border-transparent'
              }`}
              style={{ backgroundColor: col }}
            />
          ))}
          <button
            type="button"
            onClick={clearCanvas}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#071E12] text-[11px] font-extrabold cursor-pointer"
          >
            <Eraser className="w-3 h-3" />
            <span>Xóa bảng</span>
          </button>
          {isDirectExerciseStage && (
            <button
              type="button"
              onClick={() => setShowSubmitDrawer(false)}
              title="Đóng bảng con"
              className="p-1.5 rounded-lg bg-white hover:bg-rose-50 border border-[#071E12] text-[#0C2332] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={560}
        height={280}
        onPointerDown={startDrawing}
        onPointerMove={moveDrawing}
        onPointerUp={endDrawing}
        onPointerLeave={endDrawing}
        className="w-full h-52 rounded-2xl border-2 border-[#071E12] bg-white touch-none cursor-crosshair"
      />

      {/* Photo Capture / Upload */}
      <div className="space-y-2">
        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E6F2FA] hover:bg-[#FFD233] border border-[#071E12] text-xs font-extrabold cursor-pointer">
          <Camera className="w-3.5 h-3.5 text-[#0F2942]" />
          <span>Chụp / Tải ảnh bài làm (giấy nháp)</span>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => void handlePhotoUpload(e)}
            className="hidden"
          />
        </label>
        {photoDataUrl && (
          <div className="relative rounded-xl border-2 border-[#071E12] overflow-hidden bg-white p-1.5">
            <img
              src={photoDataUrl}
              alt="Ảnh bài làm"
              className="w-full max-h-36 object-contain rounded-lg"
            />
            <button
              type="button"
              onClick={() => setPhotoDataUrl('')}
              className="mt-1 text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
            >
              Gỡ ảnh
            </button>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <label className="block text-xs font-extrabold text-[#0F2942]">
          Đáp án / Lời giải ngắn của em:
        </label>
        <textarea
          rows={2}
          value={textAnswer}
          onChange={(e) => setTextAnswer(e.target.value)}
          placeholder="Nhập đáp số hoặc trình bày ngắn (vd: x = 12)..."
          className="w-full px-3 py-2 rounded-xl border-2 border-[#071E12] bg-white text-sm outline-none"
        />
      </div>

      <button
        type="button"
        onClick={() => void handleFinalSubmit()}
        className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] shadow-[3px_3px_0px_#071E12] text-sm font-extrabold cursor-pointer"
      >
        <Send className="w-4 h-4" />
        <span>Nộp bài cho Giáo viên</span>
      </button>

      {/* Latest Graded Feedback */}
      {latestSub && (
        <div className="rounded-2xl bg-[#E6F2FA] border-2 border-[#071E12] p-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-extrabold text-[#0F2942]">
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <CheckCircle2 className="w-4 h-4" /> Bài đã nộp gần nhất
            </span>
            <span className="font-mono text-sm text-[#D9480F]">
              {latestSub.teacherScore ?? latestSub.autoScore ?? 'Chờ chấm'} đ
            </span>
          </div>
          {(latestSub.answerData.textAnswer || latestSub.answerData.text) && (
            <div className="text-xs text-[#0C2332]">
              <strong>Bài làm:</strong>{' '}
              {latestSub.answerData.textAnswer || latestSub.answerData.text}
            </div>
          )}
          {latestSub.teacherFeedback && (
            <div className="text-xs text-[#0C2332]">
              <strong>Nhận xét của thầy/cô:</strong> {latestSub.teacherFeedback}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div
      className={`min-h-screen bg-[#F7E8C6] text-[#222220] ${
        isDirectExerciseStage ? 'flex flex-col h-screen overflow-hidden' : 'pb-10'
      }`}
    >
      {/* Slim Student Header */}
      <header className="bg-[#0F2942] text-[#FFF8EB] border-b-2 border-[#071E12] px-3 sm:px-4 py-2 sticky top-0 z-30 shrink-0">
        <div
          className={`${
            isDirectExerciseStage ? 'w-full' : 'max-w-6xl mx-auto'
          } flex flex-wrap items-center justify-between gap-2`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2.5 py-1 rounded-xl bg-[#FFD233] text-[#0C2332] border border-[#071E12] font-mono text-xs font-extrabold shrink-0">
              {room.roomCode}
            </span>
            <div className="min-w-0">
              <div className="text-[11px] text-[#FFD233] font-bold truncate">
                {lesson?.fullTitle || 'Phòng luyện tập Toán 6'}
                {roomOwnerName ? ` · GV: ${roomOwnerName}` : ''}
              </div>
              <div className="text-xs sm:text-sm font-extrabold truncate">
                HS: {activeParticipant.studentName}
              </div>
            </div>
            {isDirectExerciseStage && exercises.length > 1 && (
              <select
                value={currentExercise?.id || ''}
                onChange={(e) => setSelectedExerciseId(e.target.value)}
                className="ml-1 px-2.5 py-1 rounded-xl border border-[#071E12] bg-[#FFF8EB] text-[#0C2332] text-xs font-extrabold max-w-[200px]"
              >
                {exercises.map((ex, i) => (
                  <option key={ex.id} value={ex.id}>
                    Bài {i + 1}: {ex.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {studentRemainingMs > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 border border-white/20 font-mono text-xs font-extrabold text-[#FFD233]">
                <Clock className="w-3.5 h-3.5" />
                <span>{formatCountdownMmSs(studentRemainingMs)}</span>
              </span>
            )}
            {roomEconomyMode && !webrtcSharing && (
              <span className="px-2 py-1 rounded-xl bg-amber-400 text-[#0C2332] border border-[#071E12] text-[11px] font-extrabold">
                Tiết kiệm Data
              </span>
            )}
            {isDirectExerciseStage && (
              <button
                type="button"
                onClick={() => setShowSubmitDrawer((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border border-[#071E12] text-xs font-extrabold cursor-pointer"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Bảng con & Nộp bài</span>
                {latestSub && <CheckCircle2 className="w-3.5 h-3.5 text-[#FFD233]" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleToggleWebRtcShare()}
              title="Chia sẻ màn hình trực tiếp WebRTC P2P tới giáo viên (không tốn dung lượng Supabase)"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#071E12] text-xs font-extrabold cursor-pointer ${
                webrtcSharing
                  ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                  : 'bg-white/15 hover:bg-[#FFD233] hover:text-[#0C2332] text-white'
              }`}
            >
              {webrtcSharing ? (
                <>
                  <MonitorOff className="w-3.5 h-3.5" />
                  <span>Đang phát P2P · Dừng</span>
                </>
              ) : (
                <>
                  <MonitorUp className="w-3.5 h-3.5" />
                  <span>Chia sẻ P2P (0 Data)</span>
                </>
              )}
            </button>
            {(activeParticipant.bonusPoints || 0) > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500 text-white text-xs font-extrabold">
                <Trophy className="w-3.5 h-3.5" />+{activeParticipant.bonusPoints} thưởng
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                broadcasterRef.current?.stop(true);
                broadcasterRef.current = null;
                setWebrtcSharing(false);
                onExitStudentMode();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
            >
              <DoorOpen className="w-3.5 h-3.5" />
              <span>Rời phòng</span>
            </button>
          </div>
        </div>
      </header>

      {isDirectExerciseStage && currentExercise ? (
        <>
          {/* Direct Full-Viewport Interactive Exercise Stage — zero intermediate steps */}
          <main className="flex-1 w-full min-h-0 relative bg-white">
            {loadingExerciseHtml ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-xs font-extrabold text-[#0F2942] bg-[#FFF8EB]">
                <Loader2 className="w-7 h-7 animate-spin text-[#FF6B00]" />
                <span>Đang tải bài tập tương tác...</span>
              </div>
            ) : (
              (exerciseSrcDoc || resolvedExerciseUrl) && (
                <iframe
                  ref={iframeRef}
                  key={`${currentExercise.id}-${exerciseSrcDoc ? 'srcdoc' : resolvedExerciseUrl}`}
                  src={exerciseSrcDoc ? undefined : resolvedExerciseUrl}
                  srcDoc={exerciseSrcDoc || undefined}
                  onLoad={attachIframeListeners}
                  title={currentExercise.title}
                  allow="fullscreen; autoplay"
                  className="w-full h-full border-0 bg-white block"
                />
              )
            )}
          </main>

          {/* Slide-over Scratchpad & Submission Drawer (kept mounted so canvas drawings persist) */}
          {showSubmitDrawer && (
            <div
              onClick={() => setShowSubmitDrawer(false)}
              className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-[1px]"
            />
          )}
          <aside
            className={`fixed inset-y-0 right-0 z-50 w-full max-w-md bg-[#FFF8EB] text-[#0C2332] border-l-2 border-[#071E12] shadow-[-6px_0_28px_rgba(7,30,18,0.45)] p-5 overflow-y-auto transition-transform duration-200 ${
              showSubmitDrawer ? 'translate-x-0' : 'translate-x-full pointer-events-none'
            }`}
          >
            {scratchpadPanelContent}
          </aside>
        </>
      ) : (
        <main className="max-w-6xl mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Built-in Quiz / Empty Prompt / External-Only Link */}
          <section className="lg:col-span-7 bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-5 shadow-[5px_5px_0px_#071E12] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-[#0F2942] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FF6B00]" />
                <span>Đề bài tập ({exercises.length})</span>
              </h2>
              {exercises.length > 1 && (
                <select
                  value={currentExercise?.id || ''}
                  onChange={(e) => setSelectedExerciseId(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border-2 border-[#071E12] bg-white text-xs font-bold"
                >
                  {exercises.map((ex, i) => (
                    <option key={ex.id} value={ex.id}>
                      Bài {i + 1}: {ex.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {!currentExercise ? (
              <div className="rounded-2xl border-2 border-dashed border-[#071E12]/30 bg-white p-8 text-center text-xs sm:text-sm text-[#3E4C59]">
                Giáo viên chưa giao bài tập đính kèm trong phòng. Em có thể viết, vẽ hoặc chụp ảnh
                bài giải ở bảng con bên cạnh để gửi cho thầy/cô!
              </div>
            ) : currentExercise.format === 'quiz' && currentExercise.questions ? (
              <div className="space-y-4">
                {currentExercise.questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="rounded-2xl bg-white border-2 border-[#071E12] p-4 space-y-2.5"
                  >
                    <div className="text-xs font-extrabold text-[#D9480F]">Câu {idx + 1}</div>
                    <div className="text-sm font-bold text-[#0F2942]">{q.prompt}</div>
                    {q.type === 'choice' && q.options ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                            className={`text-left px-3 py-2 rounded-xl border-2 text-xs font-bold cursor-pointer ${
                              quizAnswers[q.id] === opt
                                ? 'bg-[#FFD233] border-[#071E12] text-[#0C2332]'
                                : 'bg-[#FFF8EB] border-[#071E12]/20 hover:border-[#071E12]'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={quizAnswers[q.id] || ''}
                        onChange={(e) =>
                          setQuizAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Nhập đáp án của em..."
                        className="w-full px-3 py-2 rounded-xl border-2 border-[#071E12] bg-[#FFF8EB] text-sm font-mono font-bold outline-none"
                      />
                    )}
                  </div>
                ))}
              </div>
            ) : (
              resolvedExerciseUrl && (
                <div className="rounded-2xl bg-white border-2 border-[#071E12] p-8 text-center space-y-4">
                  <h3 className="text-base font-extrabold text-[#0F2942]">
                    {currentExercise.title}
                  </h3>
                  <a
                    href={resolvedExerciseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] text-sm font-extrabold"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Mở bài tập ngay</span>
                  </a>
                </div>
              )
            )}
          </section>

          {/* Right: Inline Student Scratchpad, Photo Upload & Submission */}
          <section className="lg:col-span-5 bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-5 shadow-[5px_5px_0px_#071E12]">
            {scratchpadPanelContent}
          </section>
        </main>
      )}
    </div>
  );
};
