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
      <section className="bg-[#FAF7F3] rounded-3xl border border-[#E6DDD3] p-6 sm:p-7 shadow-[0_6px_24px_rgba(38,32,26,0.05)] text-[#222220]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#C24E0E]">
              <Layers className="w-3.5 h-3.5" />
              <span>7 Chủ đề trọng tâm · Toán 6</span>
            </div>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-[#222220]">
              Chương trình giảng dạy (Bài 47 – Bài 94)
            </h1>
            <p className="mt-1 text-sm text-[#6E665E]">
              Nhấn trực tiếp vào từng bài hoặc xem toàn bộ các bài thuộc mỗi chủ đề.
            </p>
          </div>
          <div className="px-4 py-2.5 rounded-2xl bg-[#F4EEE7] border border-[#E6DDD3] text-xs font-semibold text-[#6E665E]">
            Tổng cộng: <span className="font-mono text-sm font-bold text-[#C24E0E] tabular-nums">48 bài học</span>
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
              className="bg-[#FAF7F3] rounded-3xl border border-[#E6DDD3] p-5 sm:p-6 shadow-[0_6px_20px_rgba(38,32,26,0.04)] text-[#222220] flex flex-col justify-between gap-4 hover:border-[#DDD4C9] transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#222220] text-white font-bold">
                      {topic.code}
                    </span>
                    <span className="text-[#6E665E] font-medium">
                      Bài {topic.lessons[0].num}–{topic.lessons[topic.lessons.length - 1].num}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-[#6E665E] font-mono tabular-nums">
                    {topic.lessons.length} bài · {materialCount} học liệu
                  </span>
                </div>

                <div>
                  <h2 className="text-lg font-extrabold text-[#222220]">
                    {idx + 1}. {topic.title}
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-[#6E665E] leading-relaxed">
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
                      className="px-2.5 py-1 rounded-xl bg-white hover:bg-[#C24E0E] hover:text-white hover:border-[#C24E0E] border border-[#E6DDD3] text-xs font-semibold text-[#222220] transition-colors cursor-pointer tabular-nums"
                    >
                      Bài {l.num}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3.5 border-t border-[#E6DDD3] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectTopicLessons(topic.id)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E665E] hover:text-[#C24E0E] transition-colors cursor-pointer"
                >
                  <span>Xem chi tiết {topic.lessons.length} bài</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLesson(`lesson-${topic.lessons[0].num}`)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white shadow-[0_4px_12px_rgba(194,78,14,0.20)] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>Mở Bài {topic.lessons[0].num}</span>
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
      <section className="bg-[#FAF7F3] rounded-3xl border border-[#E6DDD3] p-5 sm:p-6 shadow-[0_6px_24px_rgba(38,32,26,0.05)] text-[#222220] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#222220] flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#C24E0E]" />
              <span>Danh sách 48 Bài học Toán 6</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#6E665E] mt-0.5">
              Chọn bài học để mở không gian giảng dạy UDSC 1–4, Practice Room và Game Room.
            </p>
          </div>

          <div className="inline-flex items-center bg-[#F4EEE7] border border-[#E6DDD3] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[#222220] text-white shadow-sm'
                  : 'text-[#6E665E] hover:text-[#222220]'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Lưới</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#222220] text-white shadow-sm'
                  : 'text-[#6E665E] hover:text-[#222220]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Danh sách</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-7 relative flex items-center">
            <Search className="w-4 h-4 text-[#9A9086] absolute left-4 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm bài theo số bài (47–94) hoặc tên bài..."
              className="w-full pl-10 pr-4 py-2.5 rounded-full border border-[#DDD4C9] bg-white text-sm font-medium text-[#222220] placeholder:text-[#9A9086] outline-none focus:border-[#C24E0E] transition-colors"
            />
          </div>
          <div className="md:col-span-5">
            <select
              value={selectedTopicFilter}
              onChange={(e) => onChangeTopicFilter(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD4C9] bg-white text-sm font-semibold text-[#222220] outline-none focus:border-[#C24E0E] cursor-pointer"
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
        <div className="bg-[#FAF7F3] rounded-3xl border border-[#E6DDD3] p-10 text-center text-sm font-medium text-[#6E665E]">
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
                className="text-left bg-[#FAF7F3] hover:bg-white rounded-3xl border border-[#E6DDD3] hover:border-[#C24E0E]/40 p-5 shadow-[0_4px_16px_rgba(38,32,26,0.04)] hover:shadow-[0_8px_24px_rgba(38,32,26,0.08)] hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#FCE9D6] text-xs font-bold text-[#9A3C09] tabular-nums">
                      Bài {lesson.num}
                    </span>
                    <span className="text-[11px] font-semibold text-[#9A9086] truncate">
                      {lesson.topicCode}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-[#222220] leading-snug">
                    {lesson.title}
                  </h3>
                </div>

                <div className="pt-2.5 border-t border-[#E6DDD3] flex items-center justify-between gap-2 text-[11px] font-semibold text-[#6E665E]">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <FileText className="w-3.5 h-3.5 text-[#9A9086]" />
                    {matCount} học liệu
                  </span>
                  {openRooms > 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#EEF3EB] text-[#355A34] border border-[#355A34]/20 tabular-nums">
                      {openRooms} phòng đang mở
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#C24E0E]">
                      <Sparkles className="w-3 h-3" /> UDSC 1–4
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="bg-[#FAF7F3] rounded-3xl border border-[#E6DDD3] divide-y divide-[#EDE4DA] overflow-hidden shadow-[0_6px_24px_rgba(38,32,26,0.05)]">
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
                  <span className="px-2.5 py-1 rounded-xl bg-[#FCE9D6] font-mono text-xs font-bold text-[#9A3C09] shrink-0 tabular-nums">
                    Bài {lesson.num}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#222220] truncate">
                      {lesson.title}
                    </div>
                    <div className="text-xs text-[#6E665E] truncate">
                      {lesson.topicCode} · {lesson.topicTitle}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="hidden sm:inline text-xs font-medium text-[#6E665E] tabular-nums">
                    {matCount} học liệu
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#C24E0E]" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
