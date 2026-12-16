import React, { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ALL_LESSONS,
  TOPICS,
  getFormatBadgeMeta,
  getLessonById,
  getMaterialTypeLabel,
  resolveMaterialUrl,
} from '../data/sparkleCurriculum';
import { MaterialItem } from '../types';

interface LibraryPageProps {
  materials: MaterialItem[];
  onOpenUpload: () => void;
  onPreviewMaterial: (mat: MaterialItem) => void;
  onDownloadMaterial: (mat: MaterialItem) => void;
  onDeleteMaterial: (matId: string) => void;
  onOpenLesson: (lessonId: string) => void;
}

export const LibraryPage: React.FC<LibraryPageProps> = ({
  materials,
  onOpenUpload,
  onPreviewMaterial,
  onDownloadMaterial,
  onDeleteMaterial,
  onOpenLesson,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [topicFilter, setTopicFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return materials.filter((m) => {
      const lesson = getLessonById(m.lessonId);
      if (topicFilter !== 'all' && lesson?.topicId !== topicFilter) return false;
      if (typeFilter !== 'all' && m.materialType !== typeFilter) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        (lesson?.fullTitle.toLowerCase().includes(q) ?? false)
      );
    });
  }, [materials, searchQuery, topicFilter, typeFilter]);

  return (
    <div className="space-y-5 pb-20 md:pb-10">
      <section className="bg-[#FAF7F3] rounded-3xl border border-[#E6DDD3] p-5 sm:p-6 shadow-[0_6px_24px_rgba(38,32,26,0.05)] text-[#222220] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#222220] flex items-center gap-2">
              <FolderOpen className="w-5 h-5 text-[#C24E0E]" />
              <span>Thư viện Học liệu</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#6E665E] mt-0.5">
              Quản lý tập trung toàn bộ slide, bài giảng HTML, PDF, BTVN và trò chơi đã lưu cho{' '}
              {ALL_LESSONS.length} bài học.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white shadow-[0_6px_18px_rgba(194,78,14,0.22)] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            <span>Tải học liệu mới</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative flex items-center">
            <Search className="w-4 h-4 text-[#9A9086] absolute left-4 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên tài liệu hoặc bài học..."
              className="w-full pl-10 pr-4 py-2.5 rounded-full border border-[#DDD4C9] bg-white text-sm font-medium text-[#222220] placeholder:text-[#9A9086] outline-none focus:border-[#C24E0E] transition-colors"
            />
          </div>

          <div className="md:col-span-4">
            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD4C9] bg-white text-sm font-semibold text-[#222220] outline-none focus:border-[#C24E0E] cursor-pointer"
            >
              <option value="all">Tất cả chủ đề</option>
              {TOPICS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code}: {t.title}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD4C9] bg-white text-sm font-semibold text-[#222220] outline-none focus:border-[#C24E0E] cursor-pointer"
            >
              <option value="all">Mọi loại học liệu</option>
              <option value="lecture">Bài giảng / UDSC</option>
              <option value="homework">Bài tập về nhà</option>
              <option value="game">Game Room</option>
            </select>
          </div>
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="bg-[#FAF7F3] rounded-3xl border border-[#E6DDD3] p-10 text-center space-y-2 text-[#222220] shadow-[0_6px_24px_rgba(38,32,26,0.05)]">
          <FileText className="w-10 h-10 text-[#C1B7AC] mx-auto" />
          <div className="text-base font-bold">Chưa có học liệu nào trong thư viện</div>
          <p className="text-xs text-[#6E665E]">
            Nhấn <strong className="text-[#222220]">Tải học liệu mới</strong> để thêm file HTML, PDF, PowerPoint hoặc link bài
            giảng. Tất cả file tải lên được lưu trữ ngoại tuyến bằng IndexedDB.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((mat) => {
            const lesson = getLessonById(mat.lessonId);
            const fmt = getFormatBadgeMeta(mat.format);
            return (
              <div
                key={mat.id}
                className="bg-[#FAF7F3] rounded-3xl border border-[#E6DDD3] p-5 shadow-[0_4px_16px_rgba(38,32,26,0.04)] text-[#222220] flex flex-col justify-between gap-3 hover:bg-white transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${fmt.badge}`}
                    >
                      {fmt.iconText}
                    </span>
                    <span className="text-[11px] font-medium text-[#6E665E]">
                      {getMaterialTypeLabel(mat.materialType)}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#222220] break-words">
                    {mat.title}
                  </h3>
                  {lesson && (
                    <button
                      type="button"
                      onClick={() => onOpenLesson(lesson.id)}
                      className="text-xs font-semibold text-[#C24E0E] hover:underline text-left cursor-pointer"
                    >
                      {lesson.fullTitle}
                    </button>
                  )}
                </div>

                <div className="pt-3 border-t border-[#E6DDD3] flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onPreviewMaterial(mat)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#222220] hover:bg-[#3A3733] text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Xem</span>
                  </button>
                  {mat.url && (
                    <a
                      href={resolveMaterialUrl(mat.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F4EEE7] border border-[#DDD4C9] text-xs font-semibold text-[#222220] transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#6E665E]" />
                    </a>
                  )}
                  {mat.sourceType === 'file' && (
                    <button
                      type="button"
                      onClick={() => onDownloadMaterial(mat)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F4EEE7] border border-[#DDD4C9] text-xs font-semibold text-[#222220] transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#6E665E]" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteMaterial(mat.id)}
                    className="ml-auto p-1.5 rounded-xl text-[#B91C1C] hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
