import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  DoorOpen,
  Eraser,
  ExternalLink,
  Gamepad2,
  Loader2,
  Maximize2,
  Minimize2,
  PenTool,
  Send,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  getBaseRoomKey,
  getLessonById,
  resolveMaterialUrl,
} from '../data/sparkleCurriculum';
import { getFileBlob, realtimeService } from '../services/storageService';
import {
  AppState,
  ExerciseItem,
  Participant,
  PracticeRoom,
  Submission,
  SubmissionAnswerData,
} from '../types';

interface StudentRoomPageProps {
  roomCode: string;
  appState: AppState;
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
  onExitStudentMode: () => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Ảnh không hợp lệ'));
      img.onload = () => {
        const maxDim = 1000;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const StudentRoomPage: React.FC<StudentRoomPageProps> = ({
  roomCode,
  appState,
  onJoinRoom,
  onSubmitAnswer,
  onUpdateCanvasPreview,
  onSyncRemoteRoom,
  onExitStudentMode,
  onToast,
}) => {
  const normalizedCode = roomCode.trim().toUpperCase();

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
  const [loadingRoom, setLoadingRoom] = useState<boolean>(!localRoom && Boolean(normalizedCode));

  const room = remoteRoom || localRoom;
  const lesson = getLessonById(room?.lessonId);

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
  const [fullscreenExercise, setFullscreenExercise] = useState(false);
  const [resolvedExerciseUrl, setResolvedExerciseUrl] = useState<string>('');
  const [removedByTeacher, setRemovedByTeacher] = useState(false);

  // Drawing canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const isDrawingRef = useRef(false);
  const autoSubmittedExerciseIdsRef = useRef<Set<string>>(new Set());
  const [penColor, setPenColor] = useState('#0F2942');

  const activeParticipant = useMemo(
    () =>
      activeParticipantId
        ? appState.participants.find((p) => p.id === activeParticipantId) || null
        : null,
    [activeParticipantId, appState.participants]
  );

  // Initial Supabase scoped fetch for Student Mode cross-device access
  useEffect(() => {
    let cancelled = false;
    async function loadRoomFromServer() {
      if (!normalizedCode) {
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
  }, [normalizedCode, localRoom?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Restore student session from sessionStorage if valid
  useEffect(() => {
    if (!room || activeParticipantId) return;
    try {
      const savedRaw = sessionStorage.getItem(`sparkle_stu_${normalizedCode}`);
      if (!savedRaw) return;
      const saved = JSON.parse(savedRaw) as { studentName?: string; participantId?: string };
      if (saved.participantId) {
        const found = appState.participants.find(
          (p) => p.id === saved.participantId && p.roomId === room.id && p.status !== 'removed'
        );
        if (found) {
          setActiveParticipantId(found.id);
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
  }, [room, normalizedCode, activeParticipantId, appState.participants, onJoinRoom]);

  const currentExercise: ExerciseItem | null = useMemo(() => {
    if (exercises.length === 0) return null;
    if (selectedExerciseId) {
      return exercises.find((e) => e.id === selectedExerciseId) || exercises[0];
    }
    return exercises[0];
  }, [exercises, selectedExerciseId]);

  useEffect(() => {
    let revokeUrl: string | null = null;
    async function resolve() {
      if (!currentExercise) {
        setResolvedExerciseUrl('');
        return;
      }
      if (currentExercise.sourceType === 'file' && currentExercise.blobKey) {
        const blob = await getFileBlob(currentExercise.blobKey);
        if (blob) {
          const obj = URL.createObjectURL(blob);
          revokeUrl = obj;
          setResolvedExerciseUrl(obj);
          return;
        }
      }
      setResolvedExerciseUrl(resolveMaterialUrl(currentExercise.url || ''));
    }
    void resolve();
    return () => {
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [currentExercise]);

  const studentSubmissions: Submission[] = useMemo(() => {
    if (!room || !activeParticipant) return [];
    return appState.submissions.filter(
      (s) => s.roomId === room.id && s.studentId === activeParticipant.studentId
    );
  }, [appState.submissions, activeParticipant, room]);

  // Attach Student Realtime Channel (Room Control + Live Student Channel) & 30s fallback polling
  useEffect(() => {
    if (!room) return;
    const stuId = activeParticipant?.studentId || null;

    realtimeService.attachStudentToRoom(room.id, stuId, {
      onRoomStatusChanged: (_roomId, _code, nextStatus) => {
        setRemoteRoom((prev) => (prev ? { ...prev, status: nextStatus } : { ...room, status: nextStatus }));
        if (nextStatus === 'closed') {
          onToast('Giáo viên đã đóng phòng luyện tập.', 'info');
        } else if (nextStatus === 'open') {
          onToast('Phòng luyện tập đã được mở lại!', 'success');
        }
      },
      onBroadcastEvent: (eventType, payload) => {
        if (eventType === 'ROOM_STATUS_CHANGED' && payload?.status) {
          const st = payload.status as PracticeRoom['status'];
          setRemoteRoom((prev) => (prev ? { ...prev, status: st } : { ...room, status: st }));
          if (st === 'closed') {
            onToast('Giáo viên đã đóng phòng luyện tập.', 'info');
          }
        } else if (
          eventType === 'STUDENT_REMOVED' &&
          stuId &&
          String(payload?.studentId || '') === stuId
        ) {
          setRemovedByTeacher(true);
          try {
            sessionStorage.removeItem(`sparkle_stu_${normalizedCode}`);
          } catch {
            // Ignore
          }
          onToast('Giáo viên đã mời em rời khỏi phòng.', 'error');
        } else if (eventType === 'DATA_SYNC_EXERCISES') {
          void realtimeService.fetchExercisesForRoom(room.id, true).then((exs) => {
            setRemoteExercises(exs);
            onSyncRemoteRoom?.(room, exs);
          });
        } else if (
          eventType === 'TEACHER_GRADED' &&
          stuId &&
          String(payload?.studentId || '') === stuId
        ) {
          onToast(`Giáo viên vừa chấm bài: ${payload.score} điểm!`, 'success');
        } else if (eventType === 'TEACHER_SYNC_REQUEST' && stuId && activeParticipant) {
          const canvasDataUrl = canvasRef.current
            ? canvasRef.current.toDataURL('image/png')
            : undefined;
          realtimeService.sendStudentLiveProgress(
            room.id,
            stuId,
            {
              studentId: stuId,
              studentName: activeParticipant.studentName,
              canvasDataUrl,
              photoDataUrl: photoDataUrl || undefined,
              textAnswer: textAnswer.trim(),
              liveActivity: 'sync_snapshot',
            },
            true
          );
        }
      },
    });

    const pollId = window.setInterval(() => {
      void realtimeService.fetchRoomByCode(normalizedCode, true).then((latest) => {
        if (latest) {
          setRemoteRoom(latest);
        }
      });
    }, 30000);

    return () => {
      window.clearInterval(pollId);
      realtimeService.detachStudentFromRoom(room.id, stuId);
    };
  }, [room?.id, activeParticipant?.studentId, normalizedCode]); // eslint-disable-line react-hooks/exhaustive-deps

  const submitInteractiveScore = useCallback(
    (score: number, noteText: string, source = 'iframe') => {
      if (!room || !activeParticipant) return;
      const targetExId = currentExercise?.id || `general-${room.id}`;
      const canvasDataUrl = canvasRef.current ? canvasRef.current.toDataURL('image/png') : undefined;
      onSubmitAnswer(
        room.id,
        activeParticipant.studentId,
        targetExId,
        {
          text: noteText || textAnswer.trim() || `Hoàn thành bài tập (${score}đ)`,
          textAnswer: noteText || textAnswer.trim() || `Hoàn thành bài tập (${score}đ)`,
          canvasDataUrl,
          photoDataUrl: photoDataUrl || undefined,
          quizAnswers,
          source,
        },
        score
      );
      onToast(`Đã tự động ghi nhận kết quả: ${score} điểm!`, 'success');
    },
    [
      activeParticipant,
      currentExercise?.id,
      onSubmitAnswer,
      onToast,
      photoDataUrl,
      quizAnswers,
      room,
      textAnswer,
    ]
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
          submitInteractiveScore(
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

  // Lightweight same-origin iframe DOM completion detection (matching legacy SPARKLE HTML)
  useEffect(() => {
    if (!room || !activeParticipant || !currentExercise || !resolvedExerciseUrl) return;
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
          submitInteractiveScore(parsedScore, `Hoàn thành bài tập (${parsedScore}đ)`, 'dom_detect');
        }
      } catch {
        // Cross-origin iframe cannot be inspected; relies on postMessage
      }
    }, 2500);

    return () => window.clearInterval(timer);
  }, [room, activeParticipant, currentExercise, resolvedExerciseUrl, submitInteractiveScore]);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!room) return;
    if (room.status === 'closed') {
      onToast('Phòng luyện tập hiện đang đóng.', 'error');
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
    if (canvasRef.current && activeParticipant) {
      onUpdateCanvasPreview(activeParticipant.id, canvasRef.current.toDataURL('image/png'));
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
      const compressed = await compressImageFile(file);
      setPhotoDataUrl(compressed);
      realtimeService.sendStudentLiveProgress(
        room.id,
        activeParticipant.studentId,
        {
          studentId: activeParticipant.studentId,
          studentName: activeParticipant.studentName,
          photoDataUrl: compressed,
          liveActivity: 'photo_uploaded',
        },
        true
      );
      onToast('Đã tải ảnh bài làm! Nhấn Nộp bài để gửi chính thức.', 'success');
    } catch {
      onToast('Không thể nén ảnh đã chọn.', 'error');
    }
  };

  const handleFinalSubmit = () => {
    if (!room || !activeParticipant) return;
    if (room.status === 'closed') {
      onToast('Phòng đã đóng, không thể nộp thêm bài.', 'error');
      return;
    }
    const targetExerciseId = currentExercise?.id || `general-${room.id}`;
    const canvasDataUrl = canvasRef.current ? canvasRef.current.toDataURL('image/png') : undefined;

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
        photoDataUrl: photoDataUrl || undefined,
        quizAnswers,
      },
      autoScore
    );
    onToast('Đã nộp bài thành công cho giáo viên!', 'success');
  };

  if (loadingRoom && !room) {
    return (
      <div className="min-h-screen bg-[#0B2B1E] flex items-center justify-center p-4">
        <div className="bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-8 shadow-[6px_6px_0px_#071E12] text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#FF6B00] mx-auto" />
          <div className="text-sm font-extrabold text-[#0F2942]">
            Đang tìm phòng học {normalizedCode}...
          </div>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen bg-[#0B2B1E] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-6 shadow-[6px_6px_0px_#071E12] text-center space-y-4">
          <div className="inline-block px-3 py-1 rounded-full bg-rose-100 border border-rose-300 text-xs font-extrabold text-rose-800">
            MÃ PHÒNG: {normalizedCode || 'TRỐNG'}
          </div>
          <h1 className="text-xl font-extrabold text-[#0F2942]">Không tìm thấy phòng học</h1>
          <p className="text-xs sm:text-sm text-[#3E4C59]">
            Mã phòng <strong>{normalizedCode}</strong> chưa được mở hoặc đã đóng. Hãy kiểm tra lại
            mã phòng từ giáo viên.
          </p>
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

  if (!activeParticipant || activeParticipant.status === 'removed' || removedByTeacher) {
    return (
      <div className="min-h-screen bg-[#0B2B1E] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-6 sm:p-7 shadow-[6px_6px_0px_#071E12] space-y-5">
          <div className="flex items-center justify-between">
            <span className="inline-block px-3 py-1 rounded-full bg-[#FFD233] border border-[#071E12] text-xs font-extrabold text-[#0C2332]">
              MÃ PHÒNG: {room.roomCode}
            </span>
            <button
              type="button"
              onClick={onExitStudentMode}
              className="text-xs font-bold text-[#3E4C59] hover:text-[#0C2332] cursor-pointer"
            >
              Thoát
            </button>
          </div>

          <div className="space-y-1">
            <h1 className="text-xl font-extrabold text-[#0F2942]">
              {isGameRoom ? 'Tham gia Phòng Trò Chơi' : 'Tham gia Phòng Luyện Tập'}
            </h1>
            {lesson && <p className="text-xs font-bold text-[#D9480F]">{lesson.fullTitle}</p>}
          </div>

          {room.status === 'closed' ? (
            <div className="rounded-2xl bg-rose-50 border-2 border-rose-300 p-4 text-center space-y-2">
              <div className="text-sm font-extrabold text-rose-800">Phòng hiện đang đóng</div>
              <p className="text-xs text-rose-700">
                Vui lòng chờ giáo viên mở lại phòng để tham gia.
              </p>
            </div>
          ) : (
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
          )}
        </div>
      </div>
    );
  }

  // Dedicated Full-Area Game Room UI (Room 5)
  if (isGameRoom) {
    return (
      <div className="min-h-screen bg-[#0B2B1E] text-[#FFF8EB] pb-10">
        <header className="bg-[#0F2942] border-b-2 border-[#071E12] px-4 py-3 sticky top-0 z-30">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="px-2.5 py-1 rounded-xl bg-[#FFD233] text-[#0C2332] border border-[#071E12] font-mono text-xs font-extrabold">
                GAME · {room.roomCode}
              </span>
              <div className="min-w-0">
                <div className="text-xs text-[#FFD233] font-bold truncate">
                  {lesson?.fullTitle || 'Bonus Game Room'}
                </div>
                <div className="text-sm font-extrabold truncate">
                  Người chơi: {activeParticipant.studentName}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500 text-white text-xs font-extrabold">
                <Trophy className="w-3.5 h-3.5" />+{activeParticipant.bonusPoints || 0} thưởng
              </span>
              <button
                type="button"
                onClick={onExitStudentMode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
              >
                <DoorOpen className="w-3.5 h-3.5" />
                <span>Rời phòng</span>
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-4">
          {exercises.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {exercises.map((g, idx) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedExerciseId(g.id)}
                  className={`px-3.5 py-2 rounded-xl border-2 border-[#071E12] text-xs font-extrabold cursor-pointer ${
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
            <div className="bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-10 text-center space-y-2 shadow-[5px_5px_0px_#071E12]">
              <Gamepad2 className="w-10 h-10 text-[#FF6B00] mx-auto" />
              <div className="text-base font-extrabold text-[#0F2942]">
                Đang chờ giáo viên phát trò chơi
              </div>
              <p className="text-xs text-[#3E4C59]">
                Trò chơi sẽ tự động hiển thị ngay khi thầy/cô bật game cho lớp!
              </p>
            </div>
          ) : currentExercise.format === 'game_newtab' && resolvedExerciseUrl ? (
            <div className="bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-10 text-center space-y-4 shadow-[5px_5px_0px_#071E12]">
              <Gamepad2 className="w-12 h-12 text-[#FF6B00] mx-auto" />
              <h2 className="text-xl font-extrabold text-[#0F2942]">{currentExercise.title}</h2>
              <p className="text-xs sm:text-sm text-[#3E4C59]">
                Nhấn nút bên dưới để mở trò chơi trên tab mới và thi đua cùng cả lớp!
              </p>
              <a
                href={resolvedExerciseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] shadow-[4px_4px_0px_#071E12] text-sm font-extrabold"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Chơi ngay trên tab mới</span>
              </a>
            </div>
          ) : (
            <div className="bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-4 shadow-[5px_5px_0px_#071E12] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#0F2942] flex items-center gap-2">
                  <Gamepad2 className="w-5 h-5 text-[#FF6B00]" />
                  <span>{currentExercise.title}</span>
                </h2>
                {resolvedExerciseUrl && (
                  <a
                    href={resolvedExerciseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#E6F2FA] border border-[#071E12] text-xs font-extrabold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Mở tab mới</span>
                  </a>
                )}
              </div>
              {resolvedExerciseUrl && (
                <iframe
                  ref={iframeRef}
                  src={resolvedExerciseUrl}
                  title={currentExercise.title}
                  allow="fullscreen; autoplay"
                  className="w-full h-[68vh] rounded-2xl border-2 border-[#071E12] bg-white"
                />
              )}
            </div>
          )}
        </main>
      </div>
    );
  }

  const latestSub =
    studentSubmissions.length > 0 ? studentSubmissions[studentSubmissions.length - 1] : null;

  return (
    <div className="min-h-screen bg-[#0B2B1E] text-[#FFF8EB] pb-10">
      {/* Student Header */}
      <header className="bg-[#0F2942] border-b-2 border-[#071E12] px-4 py-3 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="px-2.5 py-1 rounded-xl bg-[#FFD233] text-[#0C2332] border border-[#071E12] font-mono text-xs font-extrabold">
              {room.roomCode}
            </span>
            <div className="min-w-0">
              <div className="text-xs text-[#FFD233] font-bold truncate">
                {lesson?.fullTitle || 'Phòng luyện tập Toán 6'}
              </div>
              <div className="text-sm font-extrabold truncate">
                Học sinh: {activeParticipant.studentName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {(activeParticipant.bonusPoints || 0) > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500 text-white text-xs font-extrabold">
                <Trophy className="w-3.5 h-3.5" />+{activeParticipant.bonusPoints} thưởng
              </span>
            )}
            <button
              type="button"
              onClick={onExitStudentMode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
            >
              <DoorOpen className="w-3.5 h-3.5" />
              <span>Rời phòng</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Exercise Viewer */}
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
              Giáo viên chưa giao bài tập đính kèm trong phòng. Em có thể viết, vẽ hoặc chụp ảnh bài
              giải ở bảng con bên cạnh để gửi cho thầy/cô!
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
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#0F2942]">{currentExercise.title}</h3>
                <div className="flex items-center gap-2">
                  {resolvedExerciseUrl && (
                    <>
                      <a
                        href={resolvedExerciseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E6F2FA] border border-[#071E12] text-xs font-extrabold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Mở tab</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setFullscreenExercise((v) => !v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F2942] text-white text-xs font-extrabold cursor-pointer"
                      >
                        {fullscreenExercise ? (
                          <Minimize2 className="w-3.5 h-3.5" />
                        ) : (
                          <Maximize2 className="w-3.5 h-3.5" />
                        )}
                        <span>{fullscreenExercise ? 'Thu nhỏ' : 'Phóng to'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {resolvedExerciseUrl && (
                <div
                  className={`${
                    fullscreenExercise
                      ? 'fixed inset-3 z-[100] bg-white rounded-2xl border-2 border-[#071E12] p-2 flex flex-col'
                      : 'h-[420px] rounded-2xl border-2 border-[#071E12] overflow-hidden bg-white'
                  }`}
                >
                  {fullscreenExercise && (
                    <div className="flex justify-end pb-2">
                      <button
                        type="button"
                        onClick={() => setFullscreenExercise(false)}
                        className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
                      >
                        Đóng phóng to
                      </button>
                    </div>
                  )}
                  <iframe
                    ref={iframeRef}
                    src={resolvedExerciseUrl}
                    title={currentExercise.title}
                    allow="fullscreen; autoplay"
                    className="w-full h-full border-0 bg-white rounded-xl"
                  />
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: Student Scratchpad, Photo Upload & Submission */}
        <section className="lg:col-span-5 bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-5 shadow-[5px_5px_0px_#071E12] space-y-4">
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
            onClick={handleFinalSubmit}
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
        </section>
      </main>
    </div>
  );
};
