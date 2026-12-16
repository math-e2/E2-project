import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FilePlus,
  Gamepad2,
  Lock,
  LockOpen,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import {
  buildStudentRoomUrl,
  getFormatBadgeMeta,
  normalizeMaterialInputUrl,
  resolveRuntimeUrl,
} from '../data/sparkleCurriculum';
import { realtimeService } from '../services/storageService';
import { dailyBandwidthGuard } from '../utils/bandwidthGuard';
import { formatCountdownMmSs, getRoomRemainingMs } from '../utils/roomSession';
import { TeacherWebRtcReceiverPool } from '../utils/webrtcScreenShare';
import { ExerciseItem, Lesson, Participant, PracticeRoom, Submission, UserAccount } from '../types';
import { BandwidthMonitorButton } from './BandwidthMonitor';

const WebRtcVideo: React.FC<{ stream: MediaStream; className?: string }> = ({
  stream,
  className,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.srcObject = stream;
    return () => {
      el.srcObject = null;
    };
  }, [stream]);

  return <video ref={videoRef} autoPlay playsInline muted className={className} />;
};

interface PracticeRoomConsoleProps {
  lesson: Lesson;
  roomNumber: number;
  room: PracticeRoom;
  exercises: ExerciseItem[];
  participants: Participant[];
  submissions: Submission[];
  accounts: UserAccount[];
  currentAccount: UserAccount;
  onChangeRoomTeacher?: (teacherId: string) => void;
  onToggleStatus: (roomId: string) => void;
  onExtendTimer?: (roomId: string) => void;
  onToggleAllowRejoin: (roomId: string) => void;
  onRegenerateCode: (roomId: string) => void;
  onAddExercise: (roomId: string) => void;
  onAddBuiltinQuiz: () => void;
  onAddQuickGameToRoom?: (
    room: PracticeRoom,
    title: string,
    url: string,
    mode: 'game_embed' | 'game_newtab'
  ) => void;
  onActivateGame?: (roomId: string, exerciseId: string) => void;
  onDeleteExercise?: (exerciseId: string, roomId: string) => void;
  onUpdateGrade: (submissionId: string, score: number, feedback: string) => void;
  onAwardBonus: (roomId: string, studentId: string, delta: number) => void;
  onRemoveParticipant: (participantId: string) => void;
  onOpenStudentPreview: (code: string) => void;
  onRequestSyncStudents?: (roomId: string) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const PracticeRoomConsole: React.FC<PracticeRoomConsoleProps> = ({
  lesson,
  roomNumber,
  room,
  exercises,
  participants,
  submissions,
  accounts,
  currentAccount,
  onChangeRoomTeacher,
  onToggleStatus,
  onExtendTimer,
  onToggleAllowRejoin,
  onRegenerateCode,
  onAddExercise,
  onAddBuiltinQuiz,
  onAddQuickGameToRoom,
  onActivateGame,
  onDeleteExercise,
  onUpdateGrade,
  onAwardBonus,
  onRemoveParticipant,
  onOpenStudentPreview,
  onRequestSyncStudents,
  onToast,
}) => {
  const isGameRoom = roomNumber === 5;
  const isAdmin = currentAccount.role === 'admin';
  const [activeSubTab, setActiveSubTab] = useState<'dashboard' | 'exercises' | 'leaderboard'>(
    'dashboard'
  );
  const [cols, setCols] = useState<1 | 2 | 3>(2);
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [zoomStudentId, setZoomStudentId] = useState<string | null>(null);
  const [gameTitle, setGameTitle] = useState('');
  const [gameUrl, setGameUrl] = useState('');
  const [gameMode, setGameMode] = useState<'game_embed' | 'game_newtab'>('game_embed');
  const [webrtcStreams, setWebrtcStreams] = useState<Record<string, MediaStream>>({});
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const lastBroadcastEconomyRef = useRef<boolean | null>(null);

  useEffect(() => {
    if (room.status !== 'open') return;
    setNowTick(Date.now());
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [room.status, room.openedAt, room.autoCloseAt]);

  const remainingMs = getRoomRemainingMs(room, nowTick);
  const isExpiringSoon = room.status === 'open' && remainingMs > 0 && remainingMs <= 2 * 60 * 1000;
  const ownerTeacherName =
    room.teacherName ||
    accounts.find((a) => a.id === room.teacherId)?.name ||
    currentAccount.name;

  const zoomStudent = useMemo(
    () => (zoomStudentId ? participants.find((p) => p.id === zoomStudentId) || null : null),
    [participants, zoomStudentId]
  );

  // WebRTC P2P receiver pool scoped strictly to the currently active room (0 Supabase data)
  useEffect(() => {
    const pool = new TeacherWebRtcReceiverPool(
      (msg) => realtimeService.sendWebRtcSignal(msg, false),
      (streams) => setWebrtcStreams(streams)
    );
    const unsub = realtimeService.subscribeWebRtcSignals((msg) => {
      if (msg.roomId === room.id && msg.from === 'student') {
        void pool.handleStudentSignal(msg);
      }
    });
    return () => {
      unsub();
      pool.disposeAll();
      setWebrtcStreams({});
    };
  }, [room.id]);

  // Notify students when teacher opens/closes Zoom modal so ONLY the zoomed student upgrades to 880x540 (4s)
  useEffect(() => {
    realtimeService.sendTeacherFocusStudent(room.id, zoomStudent?.studentId || null);
    return () => {
      if (zoomStudent?.studentId) {
        realtimeService.sendTeacherFocusStudent(room.id, null);
      }
    };
  }, [room.id, zoomStudent?.studentId]);

  // Automatically switch room into Economy Mode when daily usage crosses 85% threshold
  useEffect(() => {
    lastBroadcastEconomyRef.current = null;
    return dailyBandwidthGuard.subscribe((snap) => {
      if (lastBroadcastEconomyRef.current !== snap.economyMode) {
        lastBroadcastEconomyRef.current = snap.economyMode;
        realtimeService.sendRoomEconomyMode(room.id, snap.economyMode);
      }
    });
  }, [room.id]);

  const studentUrl = useMemo(() => buildStudentRoomUrl(room.roomCode), [room.roomCode]);

  const handleCopyStudentLink = async () => {
    try {
      await navigator.clipboard.writeText(studentUrl);
      onToast(`Đã sao chép link phòng ${room.roomCode}!`, 'success');
    } catch {
      onToast(`Mã phòng: ${room.roomCode}`, 'info');
    }
  };

  const leaderboardRows = useMemo(() => {
    return participants
      .map((p) => {
        const stuSubs = submissions.filter((s) => s.studentId === p.studentId);
        const subScore = stuSubs.reduce((sum, s) => {
          const val =
            typeof s.teacherScore === 'number'
              ? s.teacherScore
              : typeof s.autoScore === 'number'
              ? s.autoScore
              : 0;
          return sum + val;
        }, 0);
        const total = subScore + (p.bonusPoints || 0);
        return {
          participant: p,
          submissionCount: stuSubs.length,
          totalScore: total,
        };
      })
      .sort((a, b) => b.totalScore - a.totalScore);
  }, [participants, submissions]);

  const handleExportCsv = () => {
    const header = 'STT,Họ tên,Trạng thái,Số bài nộp,Điểm thưởng,Tổng điểm\n';
    const body = leaderboardRows
      .map(
        (r, i) =>
          `${i + 1},"${r.participant.studentName.replace(/"/g, '""')}",${
            r.participant.status
          },${r.submissionCount},${r.participant.bonusPoints || 0},${r.totalScore}`
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bang-diem-${room.roomCode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Đã xuất bảng điểm CSV!', 'success');
  };

  const assignableTeachers = accounts.filter((a) => a.status !== 'locked');

  return (
    <div className="space-y-5 pb-16 text-[#222220]">
      {/* Top Room Control Banner */}
      <section className="bg-[#FAF7F3] rounded-3xl border border-[#E6DDD3] p-5 sm:p-6 shadow-[0_6px_24px_rgba(38,32,26,0.05)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FCE9D6] border border-[#F3A85B]/45 text-xs font-bold text-[#9A3C09]">
                {isGameRoom ? (
                  <Gamepad2 className="w-3.5 h-3.5 text-[#C24E0E]" />
                ) : (
                  <Users className="w-3.5 h-3.5 text-[#C24E0E]" />
                )}
                <span>{isGameRoom ? 'Bonus Game Room' : `Practice Room ${roomNumber}`}</span>
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full border text-xs font-semibold ${
                  room.status === 'open'
                    ? 'bg-[#EEF3EB] text-[#355A34] border-[#355A34]/25'
                    : 'bg-rose-50 text-[#B91C1C] border-rose-200'
                }`}
              >
                {room.status === 'open' ? '● Đang mở' : '● Đã đóng'}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#6E665E]">
                <UserCheck className="w-3.5 h-3.5 text-[#C24E0E]" />
                <span>GV: <span className="text-[#222220]">{ownerTeacherName}</span></span>
              </span>
              {room.status === 'open' && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-mono font-semibold tabular-nums ${
                    isExpiringSoon
                      ? 'bg-[#FCE9D6] text-[#9A3C09] border-[#C24E0E]/45 animate-pulse'
                      : 'bg-white text-[#222220] border-[#E6DDD3]'
                  }`}
                  title="Phòng sẽ tự động đóng sau 15 phút để đảm bảo an toàn phiên học"
                >
                  <Clock className="w-3.5 h-3.5 text-[#C24E0E]" />
                  <span>Tự đóng sau {formatCountdownMmSs(remainingMs)}</span>
                </span>
              )}
              {room.status === 'open' && onExtendTimer && (
                <button
                  type="button"
                  onClick={() => onExtendTimer(room.id)}
                  title="Đặt lại bộ đếm tự đóng thêm 15 phút"
                  className="px-2.5 py-0.5 rounded-lg bg-white hover:bg-[#FCE9D6] border border-[#DDD4C9] text-[11px] font-semibold text-[#9A3C09] transition-colors cursor-pointer"
                >
                  +15p
                </button>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#222220]">{lesson.fullTitle}</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && onChangeRoomTeacher && (
              <select
                value={room.teacherId}
                onChange={(e) => onChangeRoomTeacher(e.target.value)}
                title="Chọn phòng của giáo viên"
                className="px-3 py-2 rounded-xl bg-white border border-[#DDD4C9] text-xs font-semibold text-[#222220] outline-none focus:border-[#C24E0E]"
              >
                {assignableTeachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    GV: {t.name}
                  </option>
                ))}
              </select>
            )}

            <div className="px-3.5 py-2 rounded-xl bg-white border border-[#DDD4C9] font-mono text-sm font-bold text-[#C24E0E] flex items-center gap-2">
              <span>{room.roomCode || 'CHƯA CÓ MÃ'}</span>
              <button
                type="button"
                onClick={() => onRegenerateCode(room.id)}
                title="Đổi mã phòng mới"
                className="p-1 rounded-lg hover:bg-[#F4EEE7] text-[#6E665E] hover:text-[#222220] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => onToggleStatus(room.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                room.status === 'open'
                  ? 'bg-[#B91C1C] hover:bg-[#991B1B] text-white shadow-[0_4px_12px_rgba(185,28,28,0.20)]'
                  : 'bg-[#355A34] hover:bg-[#2A4929] text-white shadow-[0_4px_12px_rgba(53,90,52,0.20)]'
              }`}
            >
              {room.status === 'open' ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>Đóng phòng</span>
                </>
              ) : (
                <>
                  <LockOpen className="w-3.5 h-3.5" />
                  <span>Mở phòng</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleCopyStudentLink()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white shadow-[0_6px_18px_rgba(194,78,14,0.22)] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Phát link cho HS</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenStudentPreview(room.roomCode)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#F4EEE7] text-[#222220] border border-[#DDD4C9] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5 text-[#6E665E]" />
              <span>Xem góc nhìn HS</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E6DDD3] text-xs">
          <label className="inline-flex items-center gap-2 font-medium text-[#222220] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={room.allowRejoin}
              onChange={() => onToggleAllowRejoin(room.id)}
              className="w-4 h-4 accent-[#C24E0E]"
            />
            <span>Cho phép học sinh vào lại bằng tên cũ</span>
          </label>
          <div className="font-mono text-[11px] text-[#6E665E] truncate max-w-md">
            {room.status === 'closed'
              ? 'Mở lại phòng sẽ tự cấp mã & link mới (link cũ vô hiệu hóa).'
              : `Link HS: ${studentUrl}`}
          </div>
        </div>

        {isAdmin && isGameRoom && onAddQuickGameToRoom && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!gameUrl.trim()) {
                onToast('Vui lòng nhập đường dẫn trò chơi.', 'error');
                return;
              }
              const clean = normalizeMaterialInputUrl(gameUrl.trim());
              onAddQuickGameToRoom(
                room,
                gameTitle.trim() || `Trò chơi Bài ${lesson.num}`,
                clean,
                gameMode
              );
              setGameTitle('');
              setGameUrl('');
            }}
            className="pt-3 border-t border-[#E6DDD3] grid grid-cols-1 md:grid-cols-12 gap-2"
          >
            <input
              type="text"
              value={gameTitle}
              onChange={(e) => setGameTitle(e.target.value)}
              placeholder="Tên trò chơi (tùy chọn)"
              className="md:col-span-3 px-3 py-2 rounded-xl border border-[#DDD4C9] bg-white text-xs outline-none focus:border-[#C24E0E]"
            />
            <input
              type="text"
              required
              value={gameUrl}
              onChange={(e) => setGameUrl(e.target.value)}
              placeholder="Dán link trò chơi (Wordwall, Quizizz, /Game...html)..."
              className="md:col-span-5 px-3 py-2 rounded-xl border border-[#DDD4C9] bg-white text-xs font-mono outline-none focus:border-[#C24E0E]"
            />
            <select
              value={gameMode}
              onChange={(e) => setGameMode(e.target.value as 'game_embed' | 'game_newtab')}
              className="md:col-span-2 px-3 py-2 rounded-xl border border-[#DDD4C9] bg-white text-xs font-semibold outline-none focus:border-[#C24E0E]"
            >
              <option value="game_embed">Nhúng trực tiếp</option>
              <option value="game_newtab">Mở tab mới</option>
            </select>
            <button
              type="submit"
              className="md:col-span-2 inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nhúng & Phát</span>
            </button>
          </form>
        )}
      </section>

      {/* Sub-Navigation Underline Tabs */}
      <div className="bg-[#FAF7F3] rounded-2xl border border-[#E6DDD3] px-4 shadow-[0_4px_14px_rgba(38,32,26,0.04)] flex flex-wrap items-center gap-6">
        <button
          type="button"
          onClick={() => setActiveSubTab('dashboard')}
          className={`relative py-3 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            activeSubTab === 'dashboard'
              ? 'text-[#C24E0E]'
              : 'text-[#6E665E] hover:text-[#222220]'
          }`}
        >
          {isGameRoom
            ? `Quan sát chơi (${participants.length})`
            : `Theo dõi học sinh (${participants.length})`}
          {activeSubTab === 'dashboard' && (
            <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-[#C24E0E]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('exercises')}
          className={`relative py-3 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            activeSubTab === 'exercises'
              ? 'text-[#C24E0E]'
              : 'text-[#6E665E] hover:text-[#222220]'
          }`}
        >
          {isGameRoom ? `Trò chơi trong phòng (${exercises.length})` : `Bài tập trong phòng (${exercises.length})`}
          {activeSubTab === 'exercises' && (
            <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-[#C24E0E]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('leaderboard')}
          className={`relative py-3 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            activeSubTab === 'leaderboard'
              ? 'text-[#C24E0E]'
              : 'text-[#6E665E] hover:text-[#222220]'
          }`}
        >
          {isGameRoom ? 'Bảng điểm trò chơi' : 'Bảng điểm phòng'}
          {activeSubTab === 'leaderboard' && (
            <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-[#C24E0E]" />
          )}
        </button>
      </div>

      {/* Dashboard Tab */}
      {activeSubTab === 'dashboard' && (
        <section className="bg-[#FAF7F3] rounded-3xl border border-[#E6DDD3] p-5 sm:p-6 shadow-[0_6px_24px_rgba(38,32,26,0.05)] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[#222220] tabular-nums">
                {isGameRoom
                  ? `Quan sát học sinh chơi trực tiếp (${participants.length} HS)`
                  : `Danh sách học sinh trong phòng (${participants.length})`}
              </h3>
              <p className="text-xs text-[#6E665E] mt-0.5">
                {isGameRoom
                  ? 'Cộng điểm thưởng nhanh và theo dõi trạng thái học sinh.'
                  : 'Theo dõi bài làm trực tiếp (bảng con, ảnh chụp, thao tác HTML), chấm điểm và phản hồi.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <BandwidthMonitorButton
                  variant="room"
                  canOpen={true}
                  onEconomyModeChange={(eco) => realtimeService.sendRoomEconomyMode(room.id, eco)}
                />
              )}

              {onRequestSyncStudents && (
                <button
                  type="button"
                  onClick={() => onRequestSyncStudents(room.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F4EEE7] border border-[#DDD4C9] text-xs font-semibold text-[#222220] transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#C24E0E]" />
                  <span>Cập nhật màn hình HS</span>
                </button>
              )}

              <div className="inline-flex items-center bg-[#F4EEE7] border border-[#E6DDD3] p-1 rounded-xl text-xs font-semibold">
                {([1, 2, 3] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCols(n)}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                      cols === n
                        ? 'bg-[#222220] text-white shadow-sm'
                        : 'text-[#6E665E] hover:text-[#222220]'
                    }`}
                  >
                    {n === 1 ? '1 cột lớn' : `${n} cột`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {room.status === 'closed' ? (
            <div className="rounded-2xl border border-dashed border-rose-300 bg-rose-50/70 p-8 text-center space-y-1.5">
              <div className="text-sm font-bold text-[#B91C1C]">
                {isGameRoom ? 'Phòng trò chơi đã đóng' : 'Phòng luyện tập đã đóng'}
              </div>
              <p className="text-xs text-[#6E665E]">
                Mở lại phòng ở thanh điều khiển phía trên hoặc xem tổng kết tại tab Bảng điểm.
              </p>
            </div>
          ) : participants.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DDD4C9] bg-[#F4EEE7]/65 p-8 text-center text-xs sm:text-sm text-[#6E665E] space-y-3">
              <div>
                Chưa có học sinh nào tham gia phòng này. Nhấn{' '}
                <strong className="text-[#222220]">Phát link cho HS</strong> hoặc bấm{' '}
                <strong className="text-[#222220]">Xem góc nhìn HS</strong> để thử nghiệm ngay.
              </div>
            </div>
          ) : (
            <div
              className={`grid gap-5 ${
                cols === 1
                  ? 'grid-cols-1 max-w-4xl mx-auto'
                  : cols === 2
                  ? 'grid-cols-1 lg:grid-cols-2'
                  : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {participants.map((p) => {
                const stuSubs = submissions.filter((s) => s.studentId === p.studentId);
                const latestSub = stuSubs[stuSubs.length - 1] || null;
                const totalPoints =
                  stuSubs.reduce(
                    (sum, s) =>
                      sum +
                      (typeof s.teacherScore === 'number'
                        ? s.teacherScore
                        : typeof s.autoScore === 'number'
                        ? s.autoScore
                        : 0),
                    0
                  ) + (p.bonusPoints || 0);
                const htmlScreenPreview =
                  p.latestIframeUrl || latestSub?.answerData.iframeSnapshotUrl || '';
                const secondaryPreview =
                  p.latestPhotoUrl ||
                  p.latestCanvasUrl ||
                  latestSub?.answerData.photoDataUrl ||
                  latestSub?.answerData.canvasDataUrl ||
                  '';
                const primaryPreview = htmlScreenPreview || secondaryPreview;
                const answerText =
                  latestSub?.answerData.textAnswer || latestSub?.answerData.text || '';
                const mergedLiveFields = {
                  ...(latestSub?.answerData.liveFields || {}),
                  ...(p.liveFields || {}),
                };
                const liveFieldEntries = Object.entries(mergedLiveFields).filter(
                  ([, v]) => String(v || '').trim().length > 0
                );

                const webrtcStream = webrtcStreams[p.studentId];

                return (
                  <div
                    key={p.id}
                    className="rounded-2xl bg-white border border-[#E6DDD3] p-4 shadow-[0_4px_16px_rgba(38,32,26,0.04)] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-extrabold text-[#0F2942] flex items-center gap-1.5 flex-wrap">
                          <span>{p.studentName}</span>
                          {webrtcStream ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-600 text-white border border-emerald-800 text-[10px] font-extrabold">
                              <Radio className="w-3 h-3" />
                              WebRTC P2P · 0 Data
                            </span>
                          ) : p.screenStatus === 'economy' ? (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold">
                              Tiết kiệm Data
                            </span>
                          ) : (
                            (p.screenStatus === 'sharing' || Boolean(htmlScreenPreview)) && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-extrabold">
                                Live HTML
                              </span>
                            )
                          )}
                        </div>
                        <div className="text-[11px] font-bold text-[#3E4C59]">
                          Hoạt động: {new Date(p.lastSeenAt).toLocaleTimeString('vi-VN')}
                          {p.liveExerciseTitle ? ` · ${p.liveExerciseTitle}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-lg bg-[#FFD233] border border-[#071E12] font-mono text-xs font-extrabold">
                          {totalPoints} đ
                        </span>
                        <button
                          type="button"
                          onClick={() => setZoomStudentId(p.id)}
                          title="Phóng to quan sát học sinh"
                          className="p-1.5 rounded-lg text-[#0F2942] hover:bg-[#E6F2FA] cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveParticipant(p.id)}
                          title="Mời ra khỏi phòng"
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <UserX className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {webrtcStream ? (
                      <div
                        onClick={() => setZoomStudentId(p.id)}
                        className="rounded-xl border border-emerald-600/40 bg-slate-950 overflow-hidden cursor-pointer group"
                      >
                        <div className="px-2.5 py-1 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between text-[10px] font-extrabold text-emerald-900">
                          <span>Luồng màn hình WebRTC P2P (0 tốn Data)</span>
                          <span className="text-[#D9480F] group-hover:underline">Phóng to</span>
                        </div>
                        <div
                          className={`w-full bg-slate-950 flex items-center justify-center ${
                            cols === 1 ? 'aspect-[16/9] max-h-[440px]' : 'aspect-[16/10]'
                          }`}
                        >
                          <WebRtcVideo
                            stream={webrtcStream}
                            className="w-full h-full object-contain bg-slate-950"
                          />
                        </div>
                      </div>
                    ) : (
                      primaryPreview && (
                        <div
                          onClick={() => setZoomStudentId(p.id)}
                          className="rounded-xl border border-[#071E12]/25 bg-slate-100 overflow-hidden cursor-pointer group"
                        >
                          <div className="px-2.5 py-1 bg-[#E6F2FA] border-b border-[#071E12]/15 flex items-center justify-between text-[10px] font-extrabold text-[#0F2942]">
                            <span>
                              {htmlScreenPreview
                                ? 'Màn hình bài tập HTML trực tiếp'
                                : 'Bảng con / Ảnh bài làm'}
                            </span>
                            <span className="text-[#D9480F] group-hover:underline">Phóng to</span>
                          </div>
                          <div
                            className={`w-full bg-slate-100 flex items-center justify-center ${
                              cols === 1 ? 'aspect-[16/9] max-h-[440px]' : 'aspect-[16/10]'
                            }`}
                          >
                            <img
                              src={primaryPreview}
                              alt={`Bài làm của ${p.studentName}`}
                              decoding="async"
                              loading="lazy"
                              className="w-full h-full object-contain bg-white"
                            />
                          </div>
                        </div>
                      )
                    )}

                    {liveFieldEntries.length > 0 && (
                      <div className="rounded-xl bg-[#FFF8EB] border-2 border-[#071E12]/20 p-2.5 space-y-1.5 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-[#D9480F]">
                            Bài làm trực tiếp trên HTML ({liveFieldEntries.length} mục)
                          </span>
                          {liveFieldEntries.length > 6 && (
                            <button
                              type="button"
                              onClick={() => setZoomStudentId(p.id)}
                              className="text-[10px] font-extrabold text-[#0F2942] hover:underline cursor-pointer"
                            >
                              Xem tất cả
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {liveFieldEntries.slice(0, 6).map(([k, v]) => (
                            <div
                              key={k}
                              className="rounded-lg bg-white border border-[#071E12]/15 px-2 py-1 text-[#0C2332] truncate"
                              title={`${k}: ${v}`}
                            >
                              <span className="font-bold text-[#0F2942]">{k}:</span>{' '}
                              <span className="font-mono font-semibold text-emerald-800">{v}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {latestSub ? (
                      <div className="rounded-xl bg-[#E6F2FA]/60 border border-[#071E12]/20 p-3 space-y-2">
                        {answerText && (
                          <div className="text-xs text-[#0C2332]">
                            <strong>Trả lời:</strong> {answerText}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            step="0.5"
                            value={
                              scoreDrafts[latestSub.id] ??
                              String(latestSub.teacherScore ?? latestSub.autoScore ?? '')
                            }
                            onChange={(e) =>
                              setScoreDrafts((prev) => ({
                                ...prev,
                                [latestSub.id]: e.target.value,
                              }))
                            }
                            placeholder="Điểm"
                            className="w-20 px-2 py-1 rounded-lg border border-[#071E12] bg-white text-xs font-mono font-bold"
                          />
                          <input
                            type="text"
                            value={feedbackDrafts[latestSub.id] ?? latestSub.teacherFeedback}
                            onChange={(e) =>
                              setFeedbackDrafts((prev) => ({
                                ...prev,
                                [latestSub.id]: e.target.value,
                              }))
                            }
                            placeholder="Nhận xét nhanh..."
                            className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-[#071E12] bg-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const rawScore = Number(
                                scoreDrafts[latestSub.id] ??
                                  latestSub.teacherScore ??
                                  latestSub.autoScore ??
                                  10
                              );
                              const fb =
                                feedbackDrafts[latestSub.id] ?? latestSub.teacherFeedback ?? '';
                              onUpdateGrade(
                                latestSub.id,
                                Number.isFinite(rawScore) ? rawScore : 0,
                                fb
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Chấm</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-[#3E4C59] italic">
                        Học sinh chưa nộp bài giải.
                      </div>
                    )}

                    {/* Quick Game Bonus Points */}
                    <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                      <span className="text-[11px] font-bold text-[#3E4C59]">
                        Điểm thưởng nhanh:
                      </span>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 5, 10].map((pts) => (
                          <button
                            key={pts}
                            type="button"
                            onClick={() => onAwardBonus(room.id, p.studentId, pts)}
                            className="px-2 py-0.5 rounded-lg bg-[#FFD233] hover:bg-[#FFE066] border border-[#071E12] text-[11px] font-extrabold cursor-pointer"
                          >
                            +{pts}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Exercises Tab */}
      {activeSubTab === 'exercises' && (
        <section className="bg-[#FFF8EB] rounded-3xl border-2 border-[#071E12] p-5 sm:p-6 shadow-[5px_5px_0px_#071E12] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[#0F2942]">
                {isGameRoom
                  ? `Danh sách trò chơi trong phòng (${exercises.length})`
                  : `Danh sách bài tập trong phòng (${exercises.length})`}
              </h3>
              <p className="text-xs text-[#3E4C59]">
                Thêm bài tập từ file HTML/PDF/ảnh, link ngoài hoặc bộ câu hỏi Toán 6 dựng sẵn.
              </p>
            </div>
            {isAdmin && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onAddBuiltinQuiz}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFD233] hover:bg-[#FFE066] text-[#0C2332] border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-xs font-extrabold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#D9480F]" />
                  <span>Thêm Bộ câu hỏi Toán 6 sẵn có</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddExercise(room.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-xs font-extrabold cursor-pointer"
                >
                  <FilePlus className="w-3.5 h-3.5" />
                  <span>Tải lên / Dán link bài tập</span>
                </button>
              </div>
            )}
          </div>

          {exercises.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#071E12]/30 bg-white/70 p-8 text-center text-xs sm:text-sm text-[#3E4C59]">
              Phòng chưa có bài tập nào. Nhấn <strong>Thêm Bộ câu hỏi Toán 6 sẵn có</strong> hoặc{' '}
              <strong>Tải lên / Dán link bài tập</strong> để giao bài cho học sinh!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {exercises.map((ex, idx) => {
                const badge = getFormatBadgeMeta(ex.format);
                const resolvedHref = resolveRuntimeUrl(ex.url);
                return (
                  <div
                    key={ex.id}
                    className="rounded-2xl bg-white border-2 border-[#071E12] p-4 shadow-[3px_3px_0px_#071E12] flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${badge.badge}`}
                        >
                          {badge.iconText}
                        </span>
                        {isGameRoom && idx === 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 border border-emerald-300 text-[10px] font-extrabold text-emerald-800">
                            Đang phát
                          </span>
                        )}
                        <span className="text-[11px] font-mono font-bold text-[#3E4C59]">
                          Tối đa {ex.maxScore} điểm
                        </span>
                      </div>
                      <h4 className="text-sm font-extrabold text-[#0F2942] break-words">
                        {ex.title}
                      </h4>
                      {ex.url && (
                        <div className="text-[11px] font-mono text-[#3E4C59] truncate">
                          {ex.url}
                        </div>
                      )}
                      {ex.answerKey && (
                        <div className="text-xs text-emerald-700 font-bold">
                          Đáp án mẫu: {ex.answerKey}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isGameRoom && idx > 0 && onActivateGame && (
                        <button
                          type="button"
                          onClick={() => onActivateGame(room.id, ex.id)}
                          title="Phát trò chơi này cho học sinh"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-extrabold cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          <span>Phát</span>
                        </button>
                      )}
                      {resolvedHref && (
                        <a
                          href={resolvedHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Mở trong tab mới"
                          className="p-2 rounded-xl bg-[#E6F2FA] border border-[#071E12] text-[#0C2332]"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      {isAdmin && onDeleteExercise && (
                        <button
                          type="button"
                          onClick={() => onDeleteExercise(ex.id, ex.roomId)}
                          title="Xóa"
                          className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Leaderboard Tab */}
      {activeSubTab === 'leaderboard' && (
        <section className="bg-[#FFF8EB] rounded-3xl border-2 border-[#071E12] p-5 sm:p-6 shadow-[5px_5px_0px_#071E12] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#FF6B00]" />
              <h3 className="text-base font-extrabold text-[#0F2942]">
                {isGameRoom ? 'Bảng xếp hạng Trò chơi' : 'Bảng điểm Practice Room'}
              </h3>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2942] hover:bg-[#163A5C] text-white border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất CSV</span>
            </button>
          </div>

          {leaderboardRows.length === 0 ? (
            <div className="text-center py-8 text-xs sm:text-sm text-[#3E4C59]">
              Chưa có dữ liệu bảng điểm.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border-2 border-[#071E12] bg-white">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#E6F2FA] border-b-2 border-[#071E12] text-[#0F2942]">
                  <tr>
                    <th className="px-4 py-3 font-extrabold">Hạng</th>
                    <th className="px-4 py-3 font-extrabold">Học sinh</th>
                    <th className="px-4 py-3 font-extrabold">Bài nộp</th>
                    <th className="px-4 py-3 font-extrabold">Điểm thưởng</th>
                    <th className="px-4 py-3 font-extrabold text-right">Tổng điểm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leaderboardRows.map((row, idx) => (
                    <tr key={row.participant.id} className="hover:bg-[#FFF8EB]/60">
                      <td className="px-4 py-3 font-mono font-extrabold">
                        {idx === 0 ? (
                          <span className="inline-flex items-center gap-1 text-[#D9480F]">
                            <Award className="w-4 h-4" /> #1
                          </span>
                        ) : (
                          `#${idx + 1}`
                        )}
                      </td>
                      <td className="px-4 py-3 font-extrabold text-[#0F2942]">
                        {row.participant.studentName}
                      </td>
                      <td className="px-4 py-3 font-mono">{row.submissionCount}</td>
                      <td className="px-4 py-3 font-mono text-[#FF6B00] font-bold">
                        +{row.participant.bonusPoints || 0}
                      </td>
                      <td className="px-4 py-3 font-mono font-extrabold text-right text-emerald-700">
                        {row.totalScore}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Zoom Student Monitor Modal */}
      {zoomStudent && (() => {
        const zoomSubs = submissions.filter((s) => s.studentId === zoomStudent.studentId);
        const zoomLatestSub = zoomSubs[zoomSubs.length - 1] || null;
        const zoomHtmlShot =
          zoomStudent.latestIframeUrl || zoomLatestSub?.answerData.iframeSnapshotUrl || '';
        const zoomSecondaryShot =
          zoomStudent.latestPhotoUrl ||
          zoomStudent.latestCanvasUrl ||
          zoomLatestSub?.answerData.photoDataUrl ||
          zoomLatestSub?.answerData.canvasDataUrl ||
          '';
        const zoomFields = Object.entries({
          ...(zoomLatestSub?.answerData.liveFields || {}),
          ...(zoomStudent.liveFields || {}),
        }).filter(([, v]) => String(v || '').trim().length > 0);
        const zoomWebRtcStream = webrtcStreams[zoomStudent.studentId];

        return (
          <div
            onClick={() => setZoomStudentId(null)}
            className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-5 shadow-[6px_6px_0px_#071E12] space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-extrabold text-[#D9480F]">
                    QUAN SÁT HỌC SINH TRỰC TIẾP ·{' '}
                    {zoomWebRtcStream ? 'WebRTC P2P (0 Data)' : 'Phóng to 800×490 WebP (5s/lần)'}
                  </div>
                  <h4 className="text-lg font-extrabold text-[#0F2942]">
                    {zoomStudent.studentName}
                    {zoomStudent.liveExerciseTitle ? ` — ${zoomStudent.liveExerciseTitle}` : ''}
                  </h4>
                </div>
                <div className="flex items-center gap-2">
                  {onRequestSyncStudents && (
                    <button
                      type="button"
                      onClick={() => onRequestSyncStudents(room.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#E6F2FA] hover:bg-[#FFD233] border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Chụp lại ngay</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setZoomStudentId(null)}
                    className="px-3 py-1.5 rounded-xl bg-white border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </div>

              {zoomWebRtcStream ? (
                <div className="rounded-2xl border-2 border-emerald-700 bg-slate-950 overflow-hidden">
                  <div className="px-3 py-1.5 bg-emerald-50 border-b border-emerald-200 text-xs font-extrabold text-emerald-900">
                    Màn hình trực tiếp WebRTC P2P (tối đa 1280×720 · 450 kbps · 0 tốn Data Supabase)
                  </div>
                  <WebRtcVideo
                    stream={zoomWebRtcStream}
                    className="w-full max-h-[60vh] object-contain bg-slate-950"
                  />
                </div>
              ) : (
                zoomHtmlShot && (
                  <div className="rounded-2xl border-2 border-[#071E12] bg-white overflow-hidden">
                    <div className="px-3 py-1.5 bg-[#E6F2FA] border-b border-[#071E12]/20 text-xs font-extrabold text-[#0F2942]">
                      Màn hình bài tập HTML trực tiếp (Chế độ Phóng to 800×490 WebP · 5s/lần)
                    </div>
                    <img
                      src={zoomHtmlShot}
                      alt={`Màn hình HTML của ${zoomStudent.studentName}`}
                      decoding="async"
                      className="w-full max-h-[58vh] object-contain bg-white"
                    />
                  </div>
                )
              )}

              {zoomFields.length > 0 && (
                <div className="rounded-2xl bg-white border-2 border-[#071E12] p-3.5 space-y-2 text-xs">
                  <div className="font-extrabold text-[#D9480F]">
                    Bài làm trực tiếp trên HTML ({zoomFields.length} ô / lựa chọn)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {zoomFields.map(([k, v]) => (
                      <div
                        key={k}
                        className="rounded-xl bg-[#FFF8EB] border border-[#071E12]/20 px-3 py-2"
                      >
                        <div className="text-[11px] font-bold text-[#3E4C59]">{k}</div>
                        <div className="font-mono text-xs font-extrabold text-[#0F2942] break-words mt-0.5">
                          {v}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {zoomSecondaryShot && zoomSecondaryShot !== zoomHtmlShot && (
                <div className="rounded-2xl border-2 border-[#071E12] bg-white overflow-hidden">
                  <div className="px-3 py-1.5 bg-[#FFF8EB] border-b border-[#071E12]/20 text-xs font-extrabold text-[#0F2942]">
                    Bảng con / Ảnh giấy nháp học sinh gửi
                  </div>
                  <img
                    src={zoomSecondaryShot}
                    alt={`Bảng con của ${zoomStudent.studentName}`}
                    decoding="async"
                    className="w-full max-h-[45vh] object-contain bg-white"
                  />
                </div>
              )}

              {zoomStudent.liveActivity && zoomStudent.liveActivity.length > 0 && (
                <div className="rounded-2xl bg-white border-2 border-[#071E12] p-3 space-y-1 text-xs">
                  <div className="font-extrabold text-[#0F2942]">Nhật ký thao tác:</div>
                  {zoomStudent.liveActivity.slice(0, 8).map((act, i) => (
                    <div key={i} className="text-[#3E4C59]">
                      • {act.label} {act.time ? `(${act.time})` : ''}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
