import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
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
  RefreshCw,
  Sparkles,
  Trash2,
  Trophy,
  UserX,
  Users,
} from 'lucide-react';
import {
  buildStudentRoomUrl,
  getFormatBadgeMeta,
  normalizeMaterialInputUrl,
  resolveMaterialUrl,
} from '../data/sparkleCurriculum';
import { ExerciseItem, Lesson, Participant, PracticeRoom, Submission, UserAccount } from '../types';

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
  const [zoomStudent, setZoomStudent] = useState<Participant | null>(null);
  const [gameTitle, setGameTitle] = useState('');
  const [gameUrl, setGameUrl] = useState('');
  const [gameMode, setGameMode] = useState<'game_embed' | 'game_newtab'>('game_embed');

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
    <div className="space-y-5 text-[#0C2332]">
      {/* Top Room Control Banner */}
      <section className="bg-[#FFF8EB] rounded-3xl border-2 border-[#071E12] p-5 sm:p-6 shadow-[5px_5px_0px_#071E12] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFD233] border border-[#071E12] text-xs font-extrabold">
                {isGameRoom ? (
                  <Gamepad2 className="w-3.5 h-3.5 text-[#D9480F]" />
                ) : (
                  <Users className="w-3.5 h-3.5 text-[#0F2942]" />
                )}
                <span>{isGameRoom ? 'Bonus Game Room' : `Practice Room ${roomNumber}`}</span>
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full border text-xs font-extrabold ${
                  room.status === 'open'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-400'
                    : 'bg-rose-100 text-rose-800 border-rose-400'
                }`}
              >
                {room.status === 'open' ? '● Đang mở' : '● Đã đóng'}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#0F2942]">{lesson.fullTitle}</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && onChangeRoomTeacher && (
              <select
                value={room.teacherId}
                onChange={(e) => onChangeRoomTeacher(e.target.value)}
                title="Chọn phòng của giáo viên"
                className="px-3 py-2 rounded-xl bg-white border-2 border-[#071E12] text-xs font-extrabold text-[#0F2942] outline-none"
              >
                {assignableTeachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    GV: {t.name}
                  </option>
                ))}
              </select>
            )}

            <div className="px-3.5 py-2 rounded-xl bg-white border-2 border-[#071E12] font-mono text-sm font-extrabold text-[#FF6B00] flex items-center gap-2">
              <span>{room.roomCode || 'CHƯA CÓ MÃ'}</span>
              <button
                type="button"
                onClick={() => onRegenerateCode(room.id)}
                title="Đổi mã phòng mới"
                className="p-1 rounded-lg hover:bg-slate-100 text-[#0C2332] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => onToggleStatus(room.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-xs font-extrabold cursor-pointer ${
                room.status === 'open'
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-xs font-extrabold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Phát link cho HS</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenStudentPreview(room.roomCode)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E6F2FA] hover:bg-[#FFD233] text-[#0C2332] border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-xs font-extrabold cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Xem góc nhìn HS</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#071E12]/10 text-xs">
          <label className="inline-flex items-center gap-2 font-bold cursor-pointer select-none">
            <input
              type="checkbox"
              checked={room.allowRejoin}
              onChange={() => onToggleAllowRejoin(room.id)}
              className="w-4 h-4 accent-[#FF6B00]"
            />
            <span>Cho phép học sinh vào lại bằng tên cũ</span>
          </label>
          <div className="font-mono text-[11px] text-[#3E4C59] truncate max-w-md">
            Link HS: {studentUrl}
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
            className="pt-3 border-t border-[#071E12]/10 grid grid-cols-1 md:grid-cols-12 gap-2"
          >
            <input
              type="text"
              value={gameTitle}
              onChange={(e) => setGameTitle(e.target.value)}
              placeholder="Tên trò chơi (tùy chọn)"
              className="md:col-span-3 px-3 py-2 rounded-xl border-2 border-[#071E12] bg-white text-xs outline-none"
            />
            <input
              type="text"
              required
              value={gameUrl}
              onChange={(e) => setGameUrl(e.target.value)}
              placeholder="Dán link trò chơi (Wordwall, Quizizz, /Game...html)..."
              className="md:col-span-5 px-3 py-2 rounded-xl border-2 border-[#071E12] bg-white text-xs font-mono outline-none"
            />
            <select
              value={gameMode}
              onChange={(e) => setGameMode(e.target.value as 'game_embed' | 'game_newtab')}
              className="md:col-span-2 px-3 py-2 rounded-xl border-2 border-[#071E12] bg-white text-xs font-bold outline-none"
            >
              <option value="game_embed">Nhúng trực tiếp</option>
              <option value="game_newtab">Mở tab mới</option>
            </select>
            <button
              type="submit"
              className="md:col-span-2 inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nhúng & Phát</span>
            </button>
          </form>
        )}
      </section>

      {/* Sub-Navigation Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveSubTab('dashboard')}
          className={`px-4 py-2 rounded-xl border-2 border-[#071E12] text-xs font-extrabold cursor-pointer ${
            activeSubTab === 'dashboard'
              ? 'bg-[#0F2942] text-white shadow-[2px_2px_0px_#071E12]'
              : 'bg-[#FFF8EB] text-[#0C2332] hover:bg-[#FFD233]'
          }`}
        >
          {isGameRoom
            ? `Quan sát chơi (${participants.length})`
            : `Theo dõi học sinh (${participants.length})`}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('exercises')}
          className={`px-4 py-2 rounded-xl border-2 border-[#071E12] text-xs font-extrabold cursor-pointer ${
            activeSubTab === 'exercises'
              ? 'bg-[#0F2942] text-white shadow-[2px_2px_0px_#071E12]'
              : 'bg-[#FFF8EB] text-[#0C2332] hover:bg-[#FFD233]'
          }`}
        >
          {isGameRoom ? `Trò chơi trong phòng (${exercises.length})` : `Bài tập trong phòng (${exercises.length})`}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('leaderboard')}
          className={`px-4 py-2 rounded-xl border-2 border-[#071E12] text-xs font-extrabold cursor-pointer ${
            activeSubTab === 'leaderboard'
              ? 'bg-[#0F2942] text-white shadow-[2px_2px_0px_#071E12]'
              : 'bg-[#FFF8EB] text-[#0C2332] hover:bg-[#FFD233]'
          }`}
        >
          {isGameRoom ? 'Bảng điểm trò chơi' : 'Bảng điểm phòng'}
        </button>
      </div>

      {/* Dashboard Tab */}
      {activeSubTab === 'dashboard' && (
        <section className="bg-[#FFF8EB] rounded-3xl border-2 border-[#071E12] p-5 sm:p-6 shadow-[5px_5px_0px_#071E12] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[#0F2942]">
                {isGameRoom
                  ? `Quan sát học sinh chơi trực tiếp (${participants.length} HS)`
                  : `Danh sách học sinh trong phòng (${participants.length})`}
              </h3>
              <p className="text-xs text-[#3E4C59] mt-0.5">
                {isGameRoom
                  ? 'Cộng điểm thưởng nhanh và theo dõi trạng thái học sinh.'
                  : 'Theo dõi bài làm trực tiếp (bảng con, ảnh chụp, thao tác HTML), chấm điểm và phản hồi.'}
              </p>
            </div>

            <div className="inline-flex items-center bg-[#E6F2FA] border-2 border-[#071E12] p-1 rounded-xl text-xs font-bold">
              {([1, 2, 3] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setCols(n)}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    cols === n
                      ? 'bg-[#0F2942] text-[#FFF8EB]'
                      : 'text-[#0C2332] hover:bg-white/70'
                  }`}
                >
                  {n === 1 ? '1 cột lớn' : `${n} cột`}
                </button>
              ))}
            </div>
          </div>

          {room.status === 'closed' ? (
            <div className="rounded-2xl border-2 border-dashed border-rose-400 bg-rose-50/80 p-8 text-center space-y-1.5">
              <div className="text-sm font-extrabold text-rose-800">
                {isGameRoom ? 'Phòng trò chơi đã đóng' : 'Phòng luyện tập đã đóng'}
              </div>
              <p className="text-xs text-[#3E4C59]">
                Mở lại phòng ở thanh điều khiển phía trên hoặc xem tổng kết tại tab Bảng điểm.
              </p>
            </div>
          ) : participants.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#071E12]/40 bg-[#E6F2FA]/60 p-8 text-center text-xs sm:text-sm text-[#3E4C59] space-y-3">
              <div>
                Chưa có học sinh nào tham gia phòng này. Nhấn{' '}
                <strong className="text-[#0C2332]">Phát link cho HS</strong> hoặc bấm{' '}
                <strong className="text-[#0C2332]">Xem góc nhìn HS</strong> để thử nghiệm ngay.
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
                const canvasPreview =
                  p.latestPhotoUrl ||
                  p.latestCanvasUrl ||
                  latestSub?.answerData.photoDataUrl ||
                  latestSub?.answerData.canvasDataUrl ||
                  '';
                const answerText =
                  latestSub?.answerData.textAnswer || latestSub?.answerData.text || '';
                const liveFieldEntries = p.liveFields ? Object.entries(p.liveFields) : [];

                return (
                  <div
                    key={p.id}
                    className="rounded-2xl bg-white border-2 border-[#071E12] p-4 shadow-[3px_3px_0px_#071E12] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-extrabold text-[#0F2942] flex items-center gap-1.5">
                          <span>{p.studentName}</span>
                          {p.screenStatus === 'sharing' && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px]">
                              Live
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-bold text-[#3E4C59]">
                          Hoạt động: {new Date(p.lastSeenAt).toLocaleTimeString('vi-VN')}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-lg bg-[#FFD233] border border-[#071E12] font-mono text-xs font-extrabold">
                          {totalPoints} đ
                        </span>
                        <button
                          type="button"
                          onClick={() => setZoomStudent(p)}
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

                    {canvasPreview && (
                      <div
                        onClick={() => setZoomStudent(p)}
                        className="rounded-xl border border-[#071E12]/20 bg-slate-50 overflow-hidden cursor-pointer"
                      >
                        <img
                          src={canvasPreview}
                          alt={`Bảng làm bài của ${p.studentName}`}
                          className="w-full max-h-48 object-contain bg-white"
                        />
                      </div>
                    )}

                    {liveFieldEntries.length > 0 && (
                      <div className="rounded-xl bg-[#FFF8EB] border border-[#071E12]/15 p-2.5 space-y-1 text-[11px]">
                        <div className="font-extrabold text-[#D9480F]">Dữ liệu làm bài trực tiếp:</div>
                        {liveFieldEntries.slice(0, 4).map(([k, v]) => (
                          <div key={k} className="truncate text-[#0C2332]">
                            <span className="font-bold">{k}:</span> {v}
                          </div>
                        ))}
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
                const resolvedHref = resolveMaterialUrl(ex.url);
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
      {zoomStudent && (
        <div
          onClick={() => setZoomStudent(null)}
          className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-5 shadow-[6px_6px_0px_#071E12] space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-extrabold text-[#D9480F]">QUAN SÁT HỌC SINH</div>
                <h4 className="text-lg font-extrabold text-[#0F2942]">{zoomStudent.studentName}</h4>
              </div>
              <button
                type="button"
                onClick={() => setZoomStudent(null)}
                className="px-3 py-1.5 rounded-xl bg-white border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
              >
                Đóng
              </button>
            </div>
            {(zoomStudent.latestPhotoUrl || zoomStudent.latestCanvasUrl) && (
              <div className="rounded-2xl border-2 border-[#071E12] bg-white overflow-hidden">
                <img
                  src={zoomStudent.latestPhotoUrl || zoomStudent.latestCanvasUrl}
                  alt={zoomStudent.studentName}
                  className="w-full max-h-[60vh] object-contain"
                />
              </div>
            )}
            {zoomStudent.liveActivity && zoomStudent.liveActivity.length > 0 && (
              <div className="rounded-2xl bg-white border-2 border-[#071E12] p-3 space-y-1 text-xs">
                <div className="font-extrabold text-[#0F2942]">Nhật ký thao tác:</div>
                {zoomStudent.liveActivity.slice(0, 8).map((act, i) => (
                  <div key={i} className="text-[#3E4C59]">
                    • {act.label}{' '}
                    {act.time ? `(${new Date(act.time).toLocaleTimeString('vi-VN')})` : ''}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
