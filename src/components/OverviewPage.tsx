import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Copy,
  DoorOpen,
  Edit3,
  Eye,
  Radio,
  RefreshCw,
  Search,
  Sliders,
} from 'lucide-react';
import {
  ALL_LESSONS,
  buildStudentRoomUrl,
  getLessonById,
} from '../data/sparkleCurriculum';
import {
  formatCountdownMmSs,
  getRoomRemainingMs,
  isParticipantInActiveSession,
  isRoomAutoExpired,
} from '../utils/roomSession';
import { ActiveTab, AppState, UserAccount, WeeklyScheduleMap } from '../types';
import { WeeklyCalendar } from './WeeklyCalendar';

interface OverviewPageProps {
  currentAccount: UserAccount;
  accounts: UserAccount[];
  weeklyLessons: number[];
  schedules: WeeklyScheduleMap;
  appState: AppState;
  onOpenLesson: (lessonId: string, initialRoomNumber?: number, roomTeacherId?: string) => void;
  onSelectTab: (tab: ActiveTab) => void;
  onEditWeeklyLessons: () => void;
  onEditSchedule: () => void;
  onJoinStudentRoomCode: (code: string) => void;
  onRefreshRooms: () => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  currentAccount,
  accounts,
  weeklyLessons,
  schedules,
  appState,
  onOpenLesson,
  onSelectTab: _onSelectTab,
  onEditWeeklyLessons,
  onEditSchedule,
  onJoinStudentRoomCode,
  onRefreshRooms,
  onToast,
}) => {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const isAdmin = currentAccount.role === 'admin';

  const matchedLessons = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return ALL_LESSONS.filter(
      (l) =>
        l.fullTitle.toLowerCase().includes(q) ||
        l.topicTitle.toLowerCase().includes(q) ||
        String(l.num).includes(q)
    );
  }, [query]);

  const openRoomsList = useMemo(
    () =>
      Object.values(appState.practiceRooms).filter((r) => {
        if (r.status !== 'open' || isRoomAutoExpired(r)) return false;
        if (!isAdmin && r.teacherId !== currentAccount.id) return false;
        return true;
      }),
    [appState.practiceRooms, currentAccount.id, isAdmin]
  );

  const handleJoinRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCodeInput.trim().toUpperCase();
    if (!cleaned) return;
    onJoinStudentRoomCode(cleaned);
  };

  const handleRefresh = () => {
    setRefreshing(true);
    onRefreshRooms();
    window.setTimeout(() => setRefreshing(false), 400);
  };

  const handleCopyRoomLink = async (code: string) => {
    try {
      await navigator.clipboard.writeText(buildStudentRoomUrl(code));
      onToast(`Đã sao chép link phòng ${code}!`, 'success');
    } catch {
      onToast(`Mã phòng: ${code}`, 'info');
    }
  };

  return (
    <div className="space-y-6 pb-20 md:pb-10">
      {/* Main Hero Card */}
      <section className="bg-[#FFF8EB] rounded-3xl border-2 border-[#071E12] p-5 sm:p-8 shadow-[6px_6px_0px_#071E12] text-[#0C2332]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left Hero */}
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <img
                src="/assets/aistudio/image_f21c014b.png"
                alt="Everest Education"
                className="h-10 sm:h-12 w-auto object-contain"
              />
              <span className="h-7 sm:h-9 w-[2px] bg-[#071E12]/30" aria-hidden="true" />
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F2942]">
                Toán 6
              </h1>
            </div>

            {/* Instant Search */}
            <div className="relative max-w-xl">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-[#3E4C59] absolute left-4 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm nhanh bài học (vd: Bài 50, phân số, tìm x, đối xứng...)"
                  className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white border-2 border-[#071E12] shadow-[3px_3px_0px_#071E12] text-sm font-semibold text-[#0C2332] outline-none focus:bg-[#E6F2FA]/40 transition-colors"
                />
              </div>

              {searchFocused && query.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border-2 border-[#071E12] shadow-xl z-30 max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {matchedLessons.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 text-center">
                      Không tìm thấy bài học nào phù hợp.
                    </div>
                  ) : (
                    matchedLessons.slice(0, 8).map((lesson) => (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => {
                          setSearchFocused(false);
                          setQuery('');
                          onOpenLesson(lesson.id);
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-orange-50 flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#0C2332] truncate">
                            {lesson.fullTitle}
                          </div>
                          <div className="text-xs text-[#3E4C59] truncate">
                            {lesson.topicCode} · {lesson.topicTitle}
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#FF6B00] shrink-0" />
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Weekly Lessons */}
            <div className="pt-1 space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#D9480F]">
                  Bài học trong tuần
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={onEditWeeklyLessons}
                    title="Chỉnh sửa danh sách bài học trong tuần"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#E6F2FA] hover:bg-[#FFD233] text-[#0C2332] border border-[#071E12] text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Chỉnh sửa</span>
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5">
                {weeklyLessons.map((num) => {
                  const lesson = getLessonById(`lesson-${num}`);
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => onOpenLesson(`lesson-${num}`)}
                      title={lesson?.fullTitle || `Bài ${num}`}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] shadow-[3px_3px_0px_#071E12] active:translate-x-[1px] active:translate-y-[1px] text-xs sm:text-sm font-extrabold transition-all cursor-pointer"
                    >
                      <span>Bài {num}</span>
                      {lesson && (
                        <span className="hidden sm:inline font-semibold text-orange-50 max-w-[180px] truncate">
                          · {lesson.title}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Hero Illustration */}
          <div className="lg:col-span-5 flex justify-center items-center">
            <img
              src="/assets/aistudio/image_ce5f64d1.png"
              alt="Nhân vật Toán 6 Everest"
              className="w-full max-w-[440px] h-auto object-contain select-none drop-shadow-[0_10px_18px_rgba(7,30,18,0.12)]"
            />
          </div>
        </div>
      </section>

      {/* Open Practice Rooms Section (matching reference screenshot) */}
      <section className="bg-[#FFF8EB] rounded-3xl border-2 border-[#071E12] p-5 sm:p-6 shadow-[5px_5px_0px_#071E12] text-[#0C2332] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFD233] border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5 text-[#0C2332]" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#0F2942]">
                Phòng luyện tập đang mở ({openRoomsList.length})
              </h2>
              <p className="text-xs text-[#3E4C59]">
                Giám sát trực tiếp hoặc sao chép link nhanh gửi cho học sinh.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleJoinRoomSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value)}
                placeholder="Nhập mã phòng HS..."
                className="w-36 sm:w-44 px-3 py-1.5 rounded-xl border-2 border-[#071E12] bg-white text-xs font-mono font-bold uppercase text-[#0C2332] outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0F2942] hover:bg-[#163A5C] text-white border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
              >
                <DoorOpen className="w-3.5 h-3.5 text-[#FFD233]" />
                <span>Vào</span>
              </button>
            </form>

            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#FFD233] border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-xs font-extrabold text-[#0C2332] transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {openRoomsList.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-slate-400/80 bg-[#F3F8FC] px-5 py-7 text-center text-xs sm:text-sm text-[#3E4C59]">
            Hiện chưa có phòng luyện tập nào đang mở. Mở một bài học bất kỳ để tạo và phát link
            phòng luyện tập.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {openRoomsList.map((room) => {
              const lesson = getLessonById(room.lessonId);
              const ownerName =
                room.teacherName ||
                accounts.find((a) => a.id === room.teacherId)?.name ||
                'Giáo viên';
              const remainingMs = getRoomRemainingMs(room);
              const count = appState.participants.filter(
                (p) => p.roomId === room.id && isParticipantInActiveSession(p, room)
              ).length;
              return (
                <div
                  key={room.id}
                  className="rounded-2xl bg-white border-2 border-[#071E12] p-4 shadow-[3px_3px_0px_#071E12] flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#FFD233] border border-[#071E12] font-mono text-xs font-extrabold">
                        {room.roomCode}
                      </span>
                      <span className="text-[11px] font-bold text-emerald-700">
                        ● {count} học sinh
                      </span>
                    </div>
                    <div className="text-sm font-extrabold text-[#0F2942] truncate">
                      {lesson?.fullTitle || room.lessonId}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-semibold text-[#3E4C59]">
                      <span>
                        {room.roomNumber === 5 ? 'Bonus Game Room' : `Practice Room ${room.roomNumber}`}
                      </span>
                      <span className="font-mono text-[11px] font-extrabold text-[#D9480F]">
                        Tự đóng {formatCountdownMmSs(remainingMs)}
                      </span>
                    </div>
                    <div className="text-[11px] font-extrabold text-[#0F2942] bg-[#E6F2FA] border border-[#071E12]/20 rounded-lg px-2 py-0.5 inline-block">
                      GV: {ownerName}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onOpenLesson(room.lessonId, room.roomNumber, room.teacherId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#0F2942] text-white text-xs font-extrabold cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5 text-[#FFD233]" />
                      <span>Quản lý</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyRoomLink(room.roomCode)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#E6F2FA] hover:bg-[#FFD233] border border-[#071E12] text-xs font-extrabold cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Link HS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onJoinStudentRoomCode(room.roomCode)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#FFD233] border border-[#071E12] text-xs font-extrabold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#FF6B00]" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Weekly Calendar & Today's Classes (matching reference screenshot) */}
      <WeeklyCalendar
        schedules={schedules}
        isAdmin={isAdmin}
        onEditSchedule={onEditSchedule}
      />
    </div>
  );
};
