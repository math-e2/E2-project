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
  onSyncClassIn?: () => Promise<void>;
  syncingClassIn?: boolean;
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
  onSyncClassIn,
  syncingClassIn,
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
      <section className="bg-[#FAF7F3] rounded-3xl border border-[#E6DDD3] p-6 sm:p-8 shadow-[0_8px_28px_rgba(38,32,26,0.05)] text-[#222220]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left Hero */}
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <img
                src="/assets/aistudio/image_f21c014b.png"
                alt="Everest Education"
                className="h-10 sm:h-11 w-auto object-contain"
              />
              <span className="h-7 sm:h-8 w-px bg-[#DDD4C9]" aria-hidden="true" />
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#222220]">
                Toán 6
              </h1>
            </div>

            {/* Instant Search — moodboard pill search bar */}
            <div className="relative max-w-xl">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-[#6E665E] absolute left-4 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm nhanh bài học (vd: Bài 50, phân số, tìm x, đối xứng...)"
                  className="w-full pl-11 pr-5 py-3 rounded-full bg-white border border-[#E6DDD3] shadow-[0_4px_16px_rgba(38,32,26,0.06)] text-sm font-medium text-[#222220] placeholder:text-[#9A9086] outline-none focus:border-[#C24E0E] focus:ring-2 focus:ring-[#C24E0E]/15 transition-all"
                />
              </div>

              {searchFocused && query.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-[#E6DDD3] shadow-[0_12px_32px_rgba(38,32,26,0.12)] z-30 max-h-72 overflow-y-auto divide-y divide-[#F0E8DF]">
                  {matchedLessons.length === 0 ? (
                    <div className="p-4 text-xs text-[#6E665E] text-center">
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
                        className="w-full text-left px-4 py-3 hover:bg-[#FAF7F3] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#222220] truncate">
                            {lesson.fullTitle}
                          </div>
                          <div className="text-xs text-[#6E665E] truncate">
                            {lesson.topicCode} · {lesson.topicTitle}
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#C24E0E] shrink-0" />
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Weekly Lessons */}
            <div className="pt-1 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C24E0E]">
                  Bài học trong tuần
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={onEditWeeklyLessons}
                    title="Chỉnh sửa danh sách bài học trong tuần"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-white hover:bg-[#F4EEE7] text-[#222220] border border-[#DDD4C9] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3 text-[#C24E0E]" />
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
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white shadow-[0_6px_18px_rgba(194,78,14,0.22)] active:scale-[0.99] text-xs sm:text-sm font-semibold transition-all cursor-pointer"
                    >
                      <span>Bài {num}</span>
                      {lesson && (
                        <span className="hidden sm:inline font-normal text-[#FCE9D6] max-w-[180px] truncate">
                          · {lesson.title}
                        </span>
                      )}
                      <ArrowRight className="w-3.5 h-3.5 text-[#FCE9D6] shrink-0" />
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
              className="w-full max-w-[420px] h-auto object-contain select-none drop-shadow-[0_14px_24px_rgba(38,32,26,0.10)]"
            />
          </div>
        </div>
      </section>

      {/* Open Practice Rooms Section */}
      <section className="bg-[#FAF7F3] rounded-3xl border border-[#E6DDD3] p-5 sm:p-6 shadow-[0_6px_24px_rgba(38,32,26,0.05)] text-[#222220] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FCE9D6] border border-[#F3A85B]/45 flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5 text-[#C24E0E]" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#222220] tabular-nums">
                Phòng luyện tập đang mở ({openRoomsList.length})
              </h2>
              <p className="text-xs text-[#6E665E]">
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
                className="w-36 sm:w-44 px-3 py-1.5 rounded-xl border border-[#DDD4C9] bg-white text-xs font-mono font-semibold uppercase text-[#222220] placeholder:text-[#9A9086] outline-none focus:border-[#C24E0E] transition-colors"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#222220] hover:bg-[#3A3733] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <DoorOpen className="w-3.5 h-3.5 text-[#F3A85B]" />
                <span>Vào</span>
              </button>
            </form>

            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#F4EEE7] border border-[#DDD4C9] text-xs font-semibold text-[#222220] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#6E665E] ${refreshing ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {openRoomsList.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DDD4C9] bg-[#F4EEE7]/70 px-5 py-7 text-center text-xs sm:text-sm text-[#6E665E]">
            Hiện chưa có phòng luyện tập nào đang mở. Mở một bài học bất kỳ để tạo và phát link
            phòng luyện tập.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
                  className="rounded-2xl bg-white border border-[#E6DDD3] p-4 shadow-[0_3px_12px_rgba(38,32,26,0.04)] flex flex-col justify-between gap-3 hover:border-[#DDD4C9] transition-colors"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#FCE9D6] text-[#9A3C09] font-mono text-xs font-bold">
                        {room.roomCode}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#355A34] tabular-nums">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#355A34]" />
                        {count} học sinh
                      </span>
                    </div>
                    <div className="text-sm font-bold text-[#222220] truncate">
                      {lesson?.fullTitle || room.lessonId}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-medium text-[#6E665E]">
                      <span>
                        {room.roomNumber === 5 ? 'Bonus Game Room' : `Practice Room ${room.roomNumber}`}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[#C24E0E] tabular-nums">
                        Tự đóng {formatCountdownMmSs(remainingMs)}
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-[#6E665E] pt-0.5">
                      GV: <span className="text-[#222220]">{ownerName}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[#F0E8DF]">
                    <button
                      type="button"
                      onClick={() => onOpenLesson(room.lessonId, room.roomNumber, room.teacherId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Quản lý</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyRoomLink(room.roomCode)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FAF7F3] hover:bg-[#F4EEE7] border border-[#DDD4C9] text-xs font-semibold text-[#222220] transition-colors cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 text-[#6E665E]" />
                      <span>Link HS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onJoinStudentRoomCode(room.roomCode)}
                      title="Xem góc nhìn học sinh"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#FCE9D6] border border-[#DDD4C9] text-xs font-semibold text-[#C24E0E] transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Weekly Calendar & Today's Classes */}
      <WeeklyCalendar
        schedules={schedules}
        isAdmin={isAdmin}
        onEditSchedule={onEditSchedule}
        onSyncClassIn={onSyncClassIn}
        syncingClassIn={syncingClassIn}
        onToast={onToast}
      />
    </div>
  );
};
