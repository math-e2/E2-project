import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  FileText,
  Grid,
  Layers,
  List,
  Search,
  Sparkles,
} from 'lucide-react';
import { ALL_LESSONS, TOPICS } from '../data/sparkleCurriculum';
import { MaterialItem, PracticeRoom, UserAccount } from '../types';
import { isRoomAutoExpired } from '../utils/roomSession';

interface TopicsPageProps {
  materials: MaterialItem[];
  onSelectTopicLessons: (topicId: string) => void;
  onOpenLesson: (lessonId: string) => void;
}

export const TopicsPage: React.FC<TopicsPageProps> = ({
  materials,
  onSelectTopicLessons,
  onOpenLesson,
}) => {
  return (
    <div className="space-y-6 pb-20 md:pb-10">
      <section className="bg-[#FFF8EB] rounded-3xl border-2 border-[#071E12] p-5 sm:p-7 shadow-[5px_5px_0px_#071E12] text-[#0C2332]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFD233] border-2 border-[#071E12] text-xs font-extrabold">
              <Layers className="w-3.5 h-3.5" />
              <span>7 Chủ đề trọng tâm · Toán 6 SPARKLE</span>
            </div>
            <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-[#0F2942]">
              Chương trình giảng dạy (Bài 47 – Bài 94)
            </h1>
            <p className="mt-1 text-sm text-[#3E4C59]">
              Nhấn trực tiếp vào từng bài hoặc xem toàn bộ các bài thuộc mỗi chủ đề.
            </p>
          </div>
          <div className="px-4 py-2.5 rounded-2xl bg-[#E6F2FA] border-2 border-[#071E12] text-xs font-extrabold">
            Tổng cộng: <span className="font-mono text-sm text-[#D9480F]">48 bài học</span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {TOPICS.map((topic, idx) => {
          const topicLessonIds = new Set(topic.lessons.map((l) => `lesson-${l.num}`));
          const materialCount = materials.filter((m) => topicLessonIds.has(m.lessonId)).length;
          return (
            <div
              key={topic.id}
              className="bg-[#FFF8EB] rounded-3xl border-2 border-[#071E12] p-5 shadow-[5px_5px_0px_#071E12] text-[#0C2332] flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-xl bg-[#0F2942] text-white border-2 border-[#071E12] text-xs font-extrabold">
                      {topic.code}
                    </span>
                    <span className="px-2.5 py-1 rounded-xl bg-[#FFD233] border border-[#071E12] text-xs font-extrabold">
                      Bài {topic.lessons[0].num}–{topic.lessons[topic.lessons.length - 1].num}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-[#3E4C59] font-mono">
                    {topic.lessons.length} bài · {materialCount} học liệu
                  </span>
                </div>

                <div>
                  <h2 className="text-lg font-extrabold text-[#0F2942]">
                    {idx + 1}. {topic.title}
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-[#3E4C59] leading-relaxed">
                    {topic.shortDesc}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {topic.lessons.map((l) => (
                    <button
                      key={l.num}
                      type="button"
                      onClick={() => onOpenLesson(`lesson-${l.num}`)}
                      title={`Bài ${l.num}: ${l.title}`}
                      className="px-2.5 py-1 rounded-xl bg-white hover:bg-[#FF6B00] hover:text-white border border-[#071E12] text-xs font-bold text-[#0C2332] transition-colors cursor-pointer"
                    >
                      Bài {l.num}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t-2 border-[#071E12]/10 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectTopicLessons(topic.id)}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0F2942] hover:text-[#FF6B00] cursor-pointer"
                >
                  <span>Xem chi tiết {topic.lessons.length} bài</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLesson(`lesson-${topic.lessons[0].num}`)}
                  className="px-3.5 py-1.5 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-xs font-extrabold cursor-pointer"
                >
                  Mở Bài {topic.lessons[0].num}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface LessonsPageProps {
  selectedTopicFilter: string;
  onChangeTopicFilter: (topicId: string) => void;
  materials: MaterialItem[];
  practiceRooms: Record<string, PracticeRoom>;
  currentAccount?: UserAccount;
  onOpenLesson: (lessonId: string) => void;
}

export const LessonsPage: React.FC<LessonsPageProps> = ({
  selectedTopicFilter,
  onChangeTopicFilter,
  materials,
  practiceRooms,
  currentAccount,
  onOpenLesson,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ALL_LESSONS.filter((lesson) => {
      if (selectedTopicFilter !== 'all' && lesson.topicId !== selectedTopicFilter) {
        return false;
      }
      if (!q) return true;
      return (
        lesson.fullTitle.toLowerCase().includes(q) ||
        lesson.topicTitle.toLowerCase().includes(q) ||
        String(lesson.num).includes(q)
      );
    });
  }, [selectedTopicFilter, searchQuery]);

  return (
    <div className="space-y-5 pb-20 md:pb-10">
      <section className="bg-[#FFF8EB] rounded-3xl border-2 border-[#071E12] p-5 sm:p-6 shadow-[5px_5px_0px_#071E12] text-[#0C2332] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2942] flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#FF6B00]" />
              <span>Danh sách 48 Bài học Toán 6</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#3E4C59] mt-0.5">
              Chọn bài học để mở không gian giảng dạy UDSC 1–4, Practice Room và Game Room.
            </p>
          </div>

          <div className="inline-flex items-center bg-[#E6F2FA] border-2 border-[#071E12] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                viewMode === 'grid' ? 'bg-[#0F2942] text-white' : 'text-[#0C2332]'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Lưới</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                viewMode === 'list' ? 'bg-[#0F2942] text-white' : 'text-[#0C2332]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Danh sách</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-7 relative flex items-center">
            <Search className="w-4 h-4 text-[#3E4C59] absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm bài theo số bài (47–94) hoặc tên bài..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border-2 border-[#071E12] bg-white text-sm font-semibold text-[#0C2332] outline-none focus:bg-[#E6F2FA]/30"
            />
          </div>
          <div className="md:col-span-5">
            <select
              value={selectedTopicFilter}
              onChange={(e) => onChangeTopicFilter(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#071E12] bg-white text-sm font-bold text-[#0C2332] outline-none cursor-pointer"
            >
              <option value="all">Tất cả 7 chủ đề (48 bài)</option>
              {TOPICS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code}: {t.title}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {filteredLessons.length === 0 ? (
        <div className="bg-[#FFF8EB] rounded-3xl border-2 border-[#071E12] p-10 text-center text-sm font-bold text-[#3E4C59]">
          Không tìm thấy bài học nào phù hợp với bộ lọc hiện tại.
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredLessons.map((lesson) => {
            const matCount = materials.filter((m) => m.lessonId === lesson.id).length;
            const openRooms = Object.values(practiceRooms).filter(
              (r) =>
                r.lessonId === lesson.id &&
                r.status === 'open' &&
                !isRoomAutoExpired(r) &&
                (!currentAccount ||
                  currentAccount.role === 'admin' ||
                  r.teacherId === currentAccount.id)
            ).length;
            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => onOpenLesson(lesson.id)}
                className="text-left bg-[#FFF8EB] hover:bg-white rounded-3xl border-2 border-[#071E12] p-4 shadow-[4px_4px_0px_#071E12] hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#FFD233] border border-[#071E12] text-xs font-extrabold text-[#0C2332]">
                      Bài {lesson.num}
                    </span>
                    <span className="text-[11px] font-bold text-[#3E4C59] truncate">
                      {lesson.topicCode}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#0F2942] leading-snug">
                    {lesson.title}
                  </h3>
                </div>

                <div className="pt-2.5 border-t border-[#071E12]/15 flex items-center justify-between gap-2 text-[11px] font-bold text-[#3E4C59]">
                  <span className="inline-flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-[#0F2942]" />
                    {matCount} học liệu
                  </span>
                  {openRooms > 0 ? (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300">
                      {openRooms} phòng đang mở
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#FF6B00]">
                      <Sparkles className="w-3 h-3" /> UDSC 1–4
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="bg-[#FFF8EB] rounded-3xl border-2 border-[#071E12] divide-y-2 divide-[#071E12]/10 overflow-hidden shadow-[5px_5px_0px_#071E12]">
          {filteredLessons.map((lesson) => {
            const matCount = materials.filter((m) => m.lessonId === lesson.id).length;
            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => onOpenLesson(lesson.id)}
                className="w-full text-left px-5 py-3.5 hover:bg-white flex items-center justify-between gap-4 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="px-2.5 py-1 rounded-xl bg-[#FFD233] border border-[#071E12] font-mono text-xs font-extrabold text-[#0C2332] shrink-0">
                    Bài {lesson.num}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[#0F2942] truncate">
                      {lesson.title}
                    </div>
                    <div className="text-xs text-[#3E4C59] truncate">
                      {lesson.topicCode} · {lesson.topicTitle}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="hidden sm:inline text-xs font-bold text-[#3E4C59]">
                    {matCount} học liệu
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#FF6B00]" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
