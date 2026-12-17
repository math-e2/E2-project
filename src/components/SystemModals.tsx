import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  Database,
  Download,
  ExternalLink,
  History,
  KeyRound,
  Link2,
  Lock,
  LockOpen,
  LogOut,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { ALL_LESSONS, resolveMaterialUrl } from '../data/sparkleCurriculum';
import {
  ClassInStatus,
  buildClassInInviteUrl,
  extractCourseIdsFromSchedule,
  getClassInApiStatus,
  mergeClassInItemsIntoSchedule,
  parseClassInInput,
  syncScheduleFromClassIn,
} from '../services/classInService';
import {
  GAME_ROOM_SQL_PATCH,
  SUPABASE_MIGRATION_SQL,
  SUPABASE_PROFILES_SYNC_SQL,
  getFileBlob,
  realtimeService,
} from '../services/storageService';
import {
  ActivityLogItem,
  MaterialItem,
  MaterialType,
  ScheduleSlot,
  SupabaseConfig,
  SupabaseTeacherRow,
  ToastMessage,
  UserAccount,
  WeeklyScheduleMap,
} from '../types';

export const ToastContainer: React.FC<{
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-20 md:bottom-5 right-4 z-[130] space-y-2.5 max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#FAF7F3] border border-[#E6DDD3] shadow-[0_12px_32px_rgba(38,32,26,0.12)] text-xs font-semibold text-[#222220] animate-fade-slide-up"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                t.type === 'error'
                  ? 'bg-rose-100 text-rose-700'
                  : t.type === 'info'
                  ? 'bg-[#FCE9D6] text-[#C24E0E]'
                  : 'bg-[#DFE7DB] text-[#355A34]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <span className="leading-snug">{t.message}</span>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="p-1 rounded-lg text-[#9A9086] hover:text-[#222220] hover:bg-[#F4EEE7] cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

interface UploadModalProps {
  open: boolean;
  mode: 'material' | 'exercise';
  defaultLessonId: string;
  defaultSectionKey: string;
  defaultMaterialType: MaterialType;
  onClose: () => void;
  onSubmitMaterial: (payload: {
    lessonId: string;
    sectionKey: string;
    materialType: MaterialType;
    title: string;
    file?: File | null;
    url?: string;
  }) => Promise<void>;
  onSubmitExercise: (payload: {
    title: string;
    file?: File | null;
    url?: string;
    answerKey: string;
    maxScore: number;
  }) => Promise<void>;
}

export const UploadModal: React.FC<UploadModalProps> = ({
  open,
  mode,
  defaultLessonId,
  defaultSectionKey,
  defaultMaterialType,
  onClose,
  onSubmitMaterial,
  onSubmitExercise,
}) => {
  const [lessonId, setLessonId] = useState(defaultLessonId);
  const [materialType, setMaterialType] = useState<MaterialType>(defaultMaterialType);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [answerKey, setAnswerKey] = useState('');
  const [maxScore, setMaxScore] = useState('10');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setLessonId(defaultLessonId);
    setMaterialType(defaultMaterialType);
    setTitle('');
    setUrl('');
    setFile(null);
    setAnswerKey('');
    setMaxScore('10');
  }, [open, defaultLessonId, defaultMaterialType]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'material') {
        await onSubmitMaterial({
          lessonId,
          sectionKey: defaultSectionKey,
          materialType,
          title: title.trim() || file?.name || 'Học liệu mới',
          file,
          url: url.trim(),
        });
      } else {
        await onSubmitExercise({
          title: title.trim() || file?.name || 'Bài tập luyện tập',
          file,
          url: url.trim(),
          answerKey: answerKey.trim(),
          maxScore: Number(maxScore) || 10,
        });
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] bg-[#222220]/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#FAF7F3] text-[#222220] rounded-3xl border border-[#E6DDD3] p-6 shadow-[0_18px_48px_rgba(38,32,26,0.16)] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-[#222220] flex items-center gap-2">
            <Upload className="w-5 h-5 text-[#C24E0E]" />
            <span>
              {mode === 'material' ? 'Thêm học liệu mới' : 'Thêm bài tập vào Practice Room'}
            </span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white border border-[#E6DDD3] text-[#6E665E] hover:text-[#222220] hover:bg-[#F4EEE7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          {mode === 'material' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#222220] mb-1">Bài học</label>
                <select
                  value={lessonId}
                  onChange={(e) => setLessonId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD4C9] bg-white text-xs font-semibold outline-none focus:border-[#C24E0E]"
                >
                  {ALL_LESSONS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.fullTitle}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#222220] mb-1">Loại học liệu</label>
                <select
                  value={materialType}
                  onChange={(e) => setMaterialType(e.target.value as MaterialType)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD4C9] bg-white text-xs font-semibold outline-none focus:border-[#C24E0E]"
                >
                  <option value="lecture">Bài giảng / UDSC</option>
                  <option value="homework">Bài tập về nhà</option>
                  <option value="game">Game Room</option>
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#222220] mb-1">Tiêu đề</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Slide UDSC 1 - Tìm x có dấu ngoặc"
              className="w-full px-3 py-2 rounded-xl border border-[#DDD4C9] bg-white text-sm outline-none focus:border-[#C24E0E]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#222220] mb-1">
              Tải tệp từ máy (HTML, PDF, Ảnh, PPTX, Word — lưu offline IndexedDB)
            </label>
            <input
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full px-3 py-2 rounded-xl border border-[#DDD4C9] bg-white text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#222220] mb-1">
              Hoặc dán đường dẫn URL (Google Slides, Wordwall, HTML...)
            </label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-xl border border-[#DDD4C9] bg-white text-xs font-mono outline-none focus:border-[#C24E0E]"
            />
          </div>

          {mode === 'exercise' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#222220] mb-1">
                  Đáp án tự chấm (tùy chọn)
                </label>
                <input
                  type="text"
                  value={answerKey}
                  onChange={(e) => setAnswerKey(e.target.value)}
                  placeholder="vd: 12"
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD4C9] bg-white text-xs font-mono outline-none focus:border-[#C24E0E]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#222220] mb-1">Thang điểm</label>
                <input
                  type="number"
                  value={maxScore}
                  onChange={(e) => setMaxScore(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD4C9] bg-white text-xs font-mono outline-none focus:border-[#C24E0E]"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white shadow-[0_6px_18px_rgba(194,78,14,0.22)] text-sm font-semibold cursor-pointer disabled:opacity-60 transition-colors"
          >
            {submitting ? 'Đang lưu...' : 'Lưu học liệu'}
          </button>
        </form>
      </div>
    </div>
  );
};

export const PreviewModal: React.FC<{
  material: MaterialItem | null;
  onClose: () => void;
}> = ({ material, onClose }) => {
  const [fullscreen, setFullscreen] = useState(false);
  const [resolvedUrl, setResolvedUrl] = useState('');
  const [textHtml, setTextHtml] = useState<string | null>(null);

  useEffect(() => {
    let revoke: string | null = null;
    async function load() {
      if (!material) return;
      if (material.htmlContent) {
        setTextHtml(material.htmlContent);
        setResolvedUrl('');
        return;
      }
      setTextHtml(null);
      if (material.sourceType === 'file' && material.blobKey) {
        const blob = await getFileBlob(material.blobKey);
        if (blob) {
          if (material.format === 'html') {
            setTextHtml(await blob.text());
            setResolvedUrl('');
            return;
          }
          const url = URL.createObjectURL(blob);
          revoke = url;
          setResolvedUrl(url);
          return;
        }
      }
      setResolvedUrl(resolveMaterialUrl(material.url || ''));
    }
    void load();
    return () => {
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [material]);

  if (!material) return null;

  return (
    <div className="fixed inset-0 z-[115] bg-[#222220]/65 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5">
      <div
        className={`bg-white rounded-3xl border border-[#E6DDD3] shadow-2xl flex flex-col overflow-hidden ${
          fullscreen ? 'w-full h-full' : 'w-full max-w-6xl h-[88vh]'
        }`}
      >
        <div className="bg-[#FAF7F3] text-[#222220] border-b border-[#E6DDD3] px-4 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="font-bold text-sm truncate">{material.title}</div>
          <div className="flex items-center gap-2 shrink-0">
            {resolvedUrl && (
              <a
                href={resolvedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white hover:bg-[#FCE9D6] border border-[#E6DDD3] text-xs font-semibold text-[#222220] hover:text-[#C24E0E] transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Mở tab mới</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setFullscreen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#F4EEE7] border border-[#E6DDD3] text-xs font-semibold text-[#222220] cursor-pointer"
            >
              {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white text-xs font-semibold cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-slate-100">
          {textHtml ? (
            <iframe
              srcDoc={textHtml}
              title={material.title}
              className="w-full h-full border-0 bg-white"
            />
          ) : material.format === 'image' && resolvedUrl ? (
            <div className="w-full h-full flex items-center justify-center p-4">
              <img
                src={resolvedUrl}
                alt={material.title}
                className="max-w-full max-h-full object-contain rounded-xl shadow"
              />
            </div>
          ) : resolvedUrl ? (
            <iframe
              src={resolvedUrl}
              title={material.title}
              className="w-full h-full border-0 bg-white"
              allow="fullscreen; autoplay"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-sm text-slate-600 p-6">
              Không có nội dung xem trước cho học liệu này.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const SettingsModal: React.FC<{
  open: boolean;
  currentAccount: UserAccount;
  supabaseConfig: SupabaseConfig;
  supabaseSessionEmail?: string | null;
  onClose: () => void;
  onSupabaseLogout?: () => Promise<void>;
  onSaveSupabaseConfig: (cfg: SupabaseConfig) => void;
  onTestSupabase: (cfg: SupabaseConfig) => Promise<void>;
  onExportBackup: () => void;
  onClearLocalCache: () => Promise<void>;
  onToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({
  open,
  currentAccount,
  supabaseConfig,
  supabaseSessionEmail,
  onClose,
  onSupabaseLogout,
  onSaveSupabaseConfig,
  onTestSupabase,
  onExportBackup,
  onClearLocalCache,
  onToast,
}) => {
  const [url, setUrl] = useState(supabaseConfig.url);
  const [anonKey, setAnonKey] = useState(supabaseConfig.anonKey);
  const [bucket, setBucket] = useState(supabaseConfig.bucket);
  const [testing, setTesting] = useState(false);

  // Admin RBAC Panel
  const [adminSection, setAdminSection] = useState<'general' | 'teachers' | 'logs'>('general');
  const [teacherRows, setTeacherRows] = useState<SupabaseTeacherRow[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);
  const [loadingAdminData, setLoadingAdminData] = useState(false);

  // Create teacher inline form
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'teacher' | 'admin'>('teacher');
  const [creatingTeacher, setCreatingTeacher] = useState(false);
  const [busyTeacherId, setBusyTeacherId] = useState<string | null>(null);
  const [teacherFeedback, setTeacherFeedback] = useState<{
    type: 'success' | 'error' | 'warning';
    message: string;
    showSqlHelper?: boolean;
  } | null>(null);
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setUrl(supabaseConfig.url);
    setAnonKey(supabaseConfig.anonKey);
    setBucket(supabaseConfig.bucket);
  }, [supabaseConfig, open]);

  const loadAdminLists = async () => {
    setLoadingAdminData(true);
    try {
      const [tRes, lRes] = await Promise.all([
        realtimeService.fetchTeachersList(),
        realtimeService.fetchActivityLogs(40),
      ]);
      if (!tRes.error) {
        setTeacherRows(tRes.rows);
      } else if (tRes.rows.length > 0) {
        setTeacherRows(tRes.rows);
      }
      if (!lRes.error) {
        setActivityLogs(lRes.rows);
      }
    } finally {
      setLoadingAdminData(false);
    }
  };

  useEffect(() => {
    if (open && currentAccount.role === 'admin' && adminSection !== 'general') {
      void loadAdminLists();
    }
  }, [open, currentAccount.role, adminSection]);

  if (!open) return null;

  const handleCopySql = async (sqlText: string, label: string) => {
    try {
      await navigator.clipboard.writeText(sqlText);
      onToast?.(`Đã sao chép ${label}!`, 'success');
    } catch {
      onToast?.('Trình duyệt không cho phép sao chép tự động.', 'error');
    }
  };

  const handleCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingTeacher) return;
    const trimmedName = newName.trim();
    const trimmedEmail = newEmail.trim().toLowerCase();
    if (!trimmedName || !trimmedEmail || !newPassword) {
      setTeacherFeedback({ type: 'error', message: 'Vui lòng nhập đầy đủ họ tên, email và mật khẩu.' });
      return;
    }
    if (newPassword.length < 6) {
      setTeacherFeedback({ type: 'error', message: 'Mật khẩu ban đầu phải có tối thiểu 6 ký tự.' });
      return;
    }

    setCreatingTeacher(true);
    setTeacherFeedback(null);
    try {
      const res = await realtimeService.createTeacherAccount({
        fullName: trimmedName,
        email: trimmedEmail,
        password: newPassword,
        role: newRole,
        actorId: currentAccount.id,
        actorName: currentAccount.name,
      });

      if (res.ok) {
        setNewEmail('');
        setNewName('');
        setNewPassword('');
        if (res.createdRow) {
          setTeacherRows((prev) => {
            const exists = prev.some(
              (r) =>
                r.id === res.createdRow!.id ||
                (r.email && r.email.toLowerCase() === res.createdRow!.email.toLowerCase())
            );
            return exists ? prev : [...prev, res.createdRow!];
          });
        }
        if (res.profileSaved) {
          setTeacherFeedback({
            type: 'success',
            message: `Đã tạo và lưu tài khoản ${trimmedName} (${trimmedEmail}) lên Supabase! Giáo viên có thể đăng nhập ngay.`,
          });
          onToast?.(`Đã tạo tài khoản ${trimmedName}!`, 'success');
        } else {
          setTeacherFeedback({
            type: 'warning',
            message: `Đã tạo tài khoản đăng nhập ${trimmedName} (${trimmedEmail}) trên Supabase Auth & phân quyền thành công (giáo viên đăng nhập được ngay). Tuy nhiên bảng profiles đang khóa quyền ghi từ trình duyệt (${res.profileError || 'RLS'}) — hãy chạy SQL đồng bộ bên dưới trong Supabase SQL Editor để hiện đủ danh sách lâu dài.`,
            showSqlHelper: true,
          });
          onToast?.(`Đã tạo tài khoản ${trimmedName} trên Supabase Auth!`, 'success');
        }
        await loadAdminLists();
        if (res.createdRow) {
          setTeacherRows((prev) => {
            const exists = prev.some(
              (r) =>
                r.id === res.createdRow!.id ||
                (r.email && r.email.toLowerCase() === res.createdRow!.email.toLowerCase())
            );
            return exists ? prev : [...prev, res.createdRow!];
          });
        }
      } else {
        const msg = res.error || 'Không thể tạo tài khoản giáo viên.';
        setTeacherFeedback({ type: 'error', message: msg });
        onToast?.(msg, 'error');
      }
    } finally {
      setCreatingTeacher(false);
    }
  };

  const handleResetTeacherPassword = async (row: SupabaseTeacherRow) => {
    const nextPwd = resetPasswordVal.trim();
    if (nextPwd.length < 6) {
      setTeacherFeedback({ type: 'error', message: 'Mật khẩu mới phải có tối thiểu 6 ký tự.' });
      return;
    }
    setBusyTeacherId(row.id);
    setTeacherFeedback(null);
    try {
      const res = await realtimeService.resetTeacherPassword(row, nextPwd);
      if (res.ok) {
        onToast?.(`Đã đặt lại mật khẩu cho ${row.full_name}.`, 'success');
        setTeacherFeedback({ type: 'success', message: `Đã cập nhật mật khẩu mới cho ${row.full_name}.` });
        setResetTargetId(null);
        setResetPasswordVal('');
      } else {
        const msg = res.error || 'Lỗi đổi mật khẩu.';
        setTeacherFeedback({ type: 'error', message: msg });
        onToast?.(msg, 'error');
      }
    } finally {
      setBusyTeacherId(null);
    }
  };

  const handleToggleLockTeacher = async (row: SupabaseTeacherRow) => {
    setBusyTeacherId(row.id);
    setTeacherFeedback(null);
    try {
      const res = await realtimeService.toggleTeacherLock(row);
      if (res.ok) {
        onToast?.('Đã cập nhật trạng thái tài khoản.', 'success');
        setTeacherRows((prev) =>
          prev.map((item) =>
            item.id === row.id ? { ...item, status: res.nextStatus || item.status } : item
          )
        );
        void loadAdminLists();
      } else {
        const msg = res.error || 'Lỗi cập nhật trạng thái.';
        setTeacherFeedback({ type: 'error', message: msg });
        onToast?.(msg, 'error');
      }
    } finally {
      setBusyTeacherId(null);
    }
  };

  const handleDeleteTeacher = async (row: SupabaseTeacherRow) => {
    setBusyTeacherId(row.id);
    setTeacherFeedback(null);
    try {
      const res = await realtimeService.deleteTeacherAccount(row);
      if (res.ok) {
        onToast?.(`Đã xóa tài khoản ${row.full_name}.`, 'info');
        setConfirmDeleteId(null);
        setTeacherRows((prev) => prev.filter((item) => item.id !== row.id));
        void loadAdminLists();
      } else {
        const msg = res.error || 'Không thể xóa tài khoản.';
        setTeacherFeedback({ type: 'error', message: msg });
        onToast?.(msg, 'error');
      }
    } finally {
      setBusyTeacherId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] bg-[#222220]/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#FAF7F3] text-[#222220] rounded-3xl border border-[#E6DDD3] p-6 shadow-[0_18px_48px_rgba(38,32,26,0.16)] space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-[#222220]">Tài khoản &amp; Cài đặt hệ thống</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white border border-[#E6DDD3] text-[#6E665E] hover:text-[#222220] hover:bg-[#F4EEE7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Admin Subtabs — Amber underline style */}
        {currentAccount.role === 'admin' && (
          <div className="flex flex-wrap gap-5 border-b border-[#E6DDD3]">
            <button
              type="button"
              onClick={() => setAdminSection('general')}
              className={`relative pb-2.5 text-xs font-semibold cursor-pointer transition-colors ${
                adminSection === 'general' ? 'text-[#C24E0E]' : 'text-[#6E665E] hover:text-[#222220]'
              }`}
            >
              Tài khoản &amp; Kết nối
              {adminSection === 'general' && (
                <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#C24E0E]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setAdminSection('teachers')}
              className={`relative pb-2.5 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                adminSection === 'teachers' ? 'text-[#C24E0E]' : 'text-[#6E665E] hover:text-[#222220]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Quản lý Giáo viên</span>
              {adminSection === 'teachers' && (
                <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#C24E0E]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setAdminSection('logs')}
              className={`relative pb-2.5 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                adminSection === 'logs' ? 'text-[#C24E0E]' : 'text-[#6E665E] hover:text-[#222220]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Nhật ký hệ thống</span>
              {adminSection === 'logs' && (
                <span className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#C24E0E]" />
              )}
            </button>
          </div>
        )}

        {adminSection === 'general' ? (
          <>
            {/* Authenticated Account Info */}
            <div className="rounded-2xl bg-white border border-[#E6DDD3] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#222220] flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-[#C24E0E]" />
                  <span>Tài khoản đang đăng nhập</span>
                </div>
                <span className="text-[11px] font-semibold text-[#355A34]">
                  {currentAccount.role === 'admin' ? 'Quản trị viên' : 'Giáo viên'}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-[#C24E0E] text-white font-bold text-sm flex items-center justify-center shrink-0">
                    {currentAccount.initials}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#222220] truncate">
                      {currentAccount.name}
                    </div>
                    <div className="text-xs text-[#6E665E] truncate">
                      {supabaseSessionEmail || currentAccount.email || 'Đã xác thực'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onSupabaseLogout?.()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
                </button>
              </div>

              <p className="text-[11px] text-[#6E665E] bg-[#FAF7F3] border border-[#E6DDD3] rounded-xl px-3 py-2">
                Để chuyển sang tài khoản khác, vui lòng bấm <strong>Đăng xuất</strong> và đăng nhập
                bằng Email &amp; Mật khẩu của tài khoản đó.
              </p>
            </div>

            {/* Supabase Config (Admin Only) */}
            {currentAccount.role === 'admin' && (
              <div className="rounded-2xl bg-white border border-[#E6DDD3] p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#222220]">
                  <Database className="w-4 h-4 text-[#C24E0E]" />
                  <span>Cấu hình Supabase (Online Sync &amp; Realtime)</span>
                </div>
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="Supabase Project URL"
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD4C9] text-xs font-mono outline-none focus:border-[#C24E0E]"
                />
                <input
                  type="text"
                  value={anonKey}
                  onChange={(e) => setAnonKey(e.target.value)}
                  placeholder="Supabase Anon Key"
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD4C9] text-xs font-mono outline-none focus:border-[#C24E0E]"
                />
                <input
                  type="text"
                  value={bucket}
                  onChange={(e) => setBucket(e.target.value)}
                  placeholder="Storage Bucket Name"
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD4C9] text-xs font-mono outline-none focus:border-[#C24E0E]"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onSaveSupabaseConfig({ url, anonKey, bucket })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white text-xs font-semibold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Lưu cấu hình</span>
                  </button>
                  <button
                    type="button"
                    disabled={testing}
                    onClick={async () => {
                      setTesting(true);
                      try {
                        await onTestSupabase({ url, anonKey, bucket });
                      } finally {
                        setTesting(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF7F3] hover:bg-[#FCE9D6] border border-[#DDD4C9] text-xs font-semibold text-[#222220] cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
                    <span>Kiểm tra kết nối</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopySql(SUPABASE_MIGRATION_SQL, 'SQL Migration RBAC')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F4EEE7] border border-[#DDD4C9] text-xs font-semibold text-[#222220] cursor-pointer"
                  >
                    <ClipboardCopy className="w-3.5 h-3.5" />
                    <span>Sao chép SQL Migration</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopySql(GAME_ROOM_SQL_PATCH, 'Game Room SQL Patch')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F4EEE7] border border-[#DDD4C9] text-xs font-semibold text-[#222220] cursor-pointer"
                  >
                    <ClipboardCopy className="w-3.5 h-3.5" />
                    <span>Sao chép Game Room SQL</span>
                  </button>
                </div>
              </div>
            )}

            {/* Backup (Admin Only) & Local Cache */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6DDD3]">
              {currentAccount.role === 'admin' ? (
                <button
                  type="button"
                  onClick={onExportBackup}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FCE9D6] hover:bg-[#F9DCBE] text-[#9A3C09] border border-[#F3A85B]/45 text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Sao lưu JSON</span>
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => void onClearLocalCache()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-[#DDD4C9] text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa bộ nhớ tệp cục bộ</span>
              </button>
            </div>
          </>
        ) : adminSection === 'teachers' ? (
          <div className="space-y-4">
            <form
              onSubmit={(e) => void handleCreateTeacher(e)}
              className="rounded-2xl bg-white border border-[#E6DDD3] p-4 space-y-2.5"
            >
              <div className="text-xs font-semibold text-[#222220] flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-[#C24E0E]" />
                  <span>Tạo tài khoản Giáo viên mới (Supabase Auth &amp; Profiles)</span>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Họ tên hiển thị (vd: Cô Lan)"
                  className="px-3 py-2 rounded-xl border border-[#DDD4C9] text-xs outline-none focus:border-[#C24E0E]"
                />
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Email đăng nhập"
                  className="px-3 py-2 rounded-xl border border-[#DDD4C9] text-xs outline-none focus:border-[#C24E0E]"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mật khẩu ban đầu (tối thiểu 6 ký tự)"
                  className="px-3 py-2 rounded-xl border border-[#DDD4C9] text-xs outline-none focus:border-[#C24E0E]"
                />
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as 'teacher' | 'admin')}
                  className="px-3 py-2 rounded-xl border border-[#DDD4C9] text-xs font-semibold outline-none focus:border-[#C24E0E]"
                >
                  <option value="teacher">Giáo viên</option>
                  <option value="admin">Quản trị viên</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="submit"
                  disabled={creatingTeacher}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {creatingTeacher ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>{creatingTeacher ? 'Đang tạo...' : 'Tạo tài khoản'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopySql(
                      SUPABASE_PROFILES_SYNC_SQL,
                      'SQL đồng bộ Profiles & khôi phục GV'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF7F3] hover:bg-[#FCE9D6] border border-[#DDD4C9] text-[#6E665E] hover:text-[#222220] text-[11px] font-semibold cursor-pointer"
                  title="Sao chép SQL chạy 1 lần trong Supabase SQL Editor để tự động đồng bộ mọi tài khoản Auth vào bảng profiles"
                >
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  <span>SQL đồng bộ Profiles</span>
                </button>
              </div>

              {teacherFeedback && (
                <div
                  className={`rounded-xl px-3 py-2.5 text-xs space-y-2 border ${
                    teacherFeedback.type === 'success'
                      ? 'bg-[#EEF5EC] border-[#355A34]/25 text-[#274626]'
                      : teacherFeedback.type === 'warning'
                      ? 'bg-[#FFF5E8] border-[#C24E0E]/35 text-[#8A3508]'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <p className="leading-relaxed">{teacherFeedback.message}</p>
                  {teacherFeedback.showSqlHelper && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopySql(
                          SUPABASE_PROFILES_SYNC_SQL,
                          'SQL đồng bộ Profiles & khôi phục GV'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C24E0E] hover:bg-[#A6410B] text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <ClipboardCopy className="w-3 h-3" />
                      <span>Sao chép SQL đồng bộ Profiles</span>
                    </button>
                  )}
                </div>
              )}
            </form>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#222220]">
                  Danh sách tài khoản trên máy chủ ({teacherRows.length})
                </span>
                <button
                  type="button"
                  onClick={() => void loadAdminLists()}
                  className="text-xs font-semibold text-[#C24E0E] hover:underline cursor-pointer"
                >
                  {loadingAdminData ? 'Đang tải...' : 'Làm mới'}
                </button>
              </div>

              {teacherRows.map((tr) => {
                const isBusy = busyTeacherId === tr.id;
                const isSelf = tr.id === currentAccount.id || tr.user_id === currentAccount.id;
                return (
                  <div
                    key={tr.id}
                    className="rounded-xl bg-white border border-[#E6DDD3] p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#222220]">
                          {tr.full_name}{' '}
                          <span className="font-mono text-[10px] text-[#6E665E]">
                            ({tr.email || tr.username || tr.id})
                          </span>
                        </div>
                        <div className="text-[11px] text-[#6E665E]">
                          Chức danh:{' '}
                          <strong>
                            {tr.role === 'admin'
                              ? 'Quản trị viên'
                              : tr.display_title || 'Giáo viên'}
                          </strong>{' '}
                          · Trạng thái:{' '}
                          <strong className={tr.status === 'locked' ? 'text-rose-700' : 'text-[#355A34]'}>
                            {tr.status === 'locked' ? 'Đã khóa' : 'Hoạt động'}
                          </strong>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setResetTargetId(resetTargetId === tr.id ? null : tr.id);
                            setResetPasswordVal('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF7F3] hover:bg-[#FCE9D6] border border-[#DDD4C9] text-[11px] font-semibold text-[#222220] cursor-pointer disabled:opacity-50"
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>Đổi MK</span>
                        </button>
                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleLockTeacher(tr)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FCE9D6] border border-[#F3A85B]/45 text-[#9A3C09] text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {tr.status === 'locked' ? (
                                <LockOpen className="w-3 h-3" />
                              ) : (
                                <Lock className="w-3 h-3" />
                              )}
                              <span>{tr.status === 'locked' ? 'Mở' : 'Khóa'}</span>
                            </button>
                            {confirmDeleteId === tr.id ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDeleteTeacher(tr)}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {isBusy ? 'Đang xóa...' : 'Xác nhận xóa'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(tr.id)}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {resetTargetId === tr.id && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="password"
                          minLength={6}
                          value={resetPasswordVal}
                          onChange={(e) => setResetPasswordVal(e.target.value)}
                          placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)..."
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#DDD4C9] text-xs outline-none focus:border-[#C24E0E]"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleResetTeacherPassword(tr)}
                          className="px-3 py-1.5 rounded-lg bg-[#C24E0E] hover:bg-[#A6410B] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                        >
                          {isBusy ? 'Đang lưu...' : 'Cập nhật'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#222220]">
                Nhật ký hoạt động gần đây ({activityLogs.length})
              </span>
              <button
                type="button"
                onClick={() => void loadAdminLists()}
                className="text-xs font-semibold text-[#C24E0E] hover:underline cursor-pointer"
              >
                {loadingAdminData ? 'Đang tải...' : 'Làm mới'}
              </button>
            </div>
            <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-1">
              {activityLogs.length === 0 ? (
                <div className="rounded-xl bg-white border border-[#E6DDD3] p-6 text-center text-xs text-[#6E665E]">
                  Chưa có bản ghi nhật ký hoặc tài khoản chưa đăng nhập Admin Supabase.
                </div>
              ) : (
                activityLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl bg-white border border-[#E6DDD3] px-3 py-2 text-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#222220]">
                        {log.actor_name}{' '}
                        <span className="font-mono text-[#C24E0E]">[{log.action_type}]</span>
                      </div>
                      <div className="text-[11px] text-[#6E665E] truncate">
                        {log.target_type || ''} {log.target_id || ''}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-[#9A9086] shrink-0">
                      {new Date(log.created_at).toLocaleString('vi-VN')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const WeeklyLessonsModal: React.FC<{
  open: boolean;
  weeklyLessons: number[];
  onClose: () => void;
  onSave: (nums: number[]) => void;
}> = ({ open, weeklyLessons, onClose, onSave }) => {
  const [selected, setSelected] = useState<number[]>(weeklyLessons);

  useEffect(() => {
    setSelected(weeklyLessons);
  }, [weeklyLessons, open]);

  if (!open) return null;

  const toggleNum = (num: number) => {
    setSelected((prev) =>
      prev.includes(num) ? prev.filter((n) => n !== num) : [...prev, num].sort((a, b) => a - b)
    );
  };

  return (
    <div className="fixed inset-0 z-[110] bg-[#222220]/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col bg-[#FAF7F3] text-[#222220] rounded-3xl border border-[#E6DDD3] p-6 shadow-[0_18px_48px_rgba(38,32,26,0.16)] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-[#222220]">Chọn Bài học trong tuần</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white border border-[#E6DDD3] text-[#6E665E] hover:text-[#222220] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2 pr-1">
          {ALL_LESSONS.map((l) => {
            const active = selected.includes(l.num);
            return (
              <button
                key={l.num}
                type="button"
                onClick={() => toggleNum(l.num)}
                className={`text-left px-3 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#C24E0E] text-white border-[#C24E0E]'
                    : 'bg-white hover:bg-[#FCE9D6]/60 text-[#222220] border-[#E6DDD3]'
                }`}
              >
                <div className="font-bold">Bài {l.num}</div>
                <div className="truncate opacity-85">{l.title}</div>
              </button>
            );
          })}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white hover:bg-[#F4EEE7] border border-[#DDD4C9] text-xs font-semibold text-[#222220] cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(selected.length > 0 ? selected : [50]);
              onClose();
            }}
            className="px-5 py-2 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white text-xs font-semibold cursor-pointer"
          >
            Lưu danh sách ({selected.length})
          </button>
        </div>
      </div>
    </div>
  );
};

export const WeeklyScheduleModal: React.FC<{
  open: boolean;
  schedules: WeeklyScheduleMap;
  onClose: () => void;
  onSave: (next: WeeklyScheduleMap) => void;
  onToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ open, schedules, onClose, onSave, onToast }) => {
  const [draft, setDraft] = useState<WeeklyScheduleMap>(schedules);
  const [dayIdx, setDayIdx] = useState<number>(1);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [timeInput, setTimeInput] = useState('18:30 – 19:45');
  const [classesInput, setClassesInput] = useState('C6.A3');
  const [teacherInput, setTeacherInput] = useState('');
  const [classInUrlInput, setClassInUrlInput] = useState('');
  const [classInCourseIdInput, setClassInCourseIdInput] = useState('');
  const [classInClassIdInput, setClassInClassIdInput] = useState('');
  const [classInTeacherPhoneInput, setClassInTeacherPhoneInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // ClassIn Open API status & sync state
  const [classInStatus, setClassInStatus] = useState<ClassInStatus | null>(null);
  const [syncCourseIdsInput, setSyncCourseIdsInput] = useState('');
  const [syncingOpenApi, setSyncingOpenApi] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setDraft(schedules);
    setEditingIndex(null);
    setFormError(null);
    setSyncMessage(null);
    if (open) {
      const existingIds = extractCourseIdsFromSchedule(schedules);
      if (existingIds.length > 0) {
        setSyncCourseIdsInput(existingIds.join(', '));
      }
      void getClassInApiStatus().then((res) => {
        if (res.ok && res.status) {
          setClassInStatus(res.status);
        }
      });
    }
  }, [schedules, open]);

  if (!open) return null;

  const days = [
    { idx: 1, label: 'Thứ 2' },
    { idx: 2, label: 'Thứ 3' },
    { idx: 3, label: 'Thứ 4' },
    { idx: 4, label: 'Thứ 5' },
    { idx: 5, label: 'Thứ 6' },
    { idx: 6, label: 'Thứ 7' },
    { idx: 0, label: 'Chủ nhật' },
  ];

  const daySlots: ScheduleSlot[] = draft[dayIdx] || [];

  const resetSlotForm = () => {
    setEditingIndex(null);
    setTimeInput('18:30 – 19:45');
    setClassesInput('');
    setTeacherInput('');
    setClassInUrlInput('');
    setClassInCourseIdInput('');
    setClassInClassIdInput('');
    setClassInTeacherPhoneInput('');
    setFormError(null);
  };

  const handleStartEditSlot = (index: number) => {
    const target = daySlots[index];
    if (!target) return;
    setEditingIndex(index);
    setTimeInput(target.time);
    setClassesInput(target.classes.join(', '));
    setTeacherInput(target.teacher || '');
    setClassInUrlInput(target.classInUrl || '');
    setClassInCourseIdInput(target.classInCourseId || '');
    setClassInClassIdInput(target.classInClassId || '');
    setClassInTeacherPhoneInput(target.classInTeacherPhone || '');
    setFormError(null);
  };

  const handleAddOrUpdateSlot = () => {
    const classes = classesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!timeInput.trim() || classes.length === 0) {
      setFormError('Vui lòng nhập khung giờ và tên lớp.');
      return;
    }

    const rawUrl = classInUrlInput.trim();
    const parsedInvite = rawUrl ? parseClassInInput(rawUrl) : { url: null, courseId: null };
    if (rawUrl && !parsedInvite.url) {
      setFormError('Hãy dán link lớp ClassIn (https://www.classin.com/s/a/?cid=...) hoặc mã ID lớp học.');
      return;
    }

    const cleanCourseId = (classInCourseIdInput.trim() || parsedInvite.courseId || '').trim();
    if (cleanCourseId && !/^\d{1,24}$/.test(cleanCourseId)) {
      setFormError('ID lớp học (Course ID) ClassIn chỉ gồm chữ số.');
      return;
    }

    const cleanClassId = classInClassIdInput.trim();
    if (cleanClassId && !/^\d{1,24}$/.test(cleanClassId)) {
      setFormError('Class ID ClassIn chỉ gồm chữ số.');
      return;
    }

    const finalUrl = parsedInvite.url || buildClassInInviteUrl(cleanCourseId) || undefined;

    const nextSlot: ScheduleSlot = {
      time: timeInput.trim(),
      classes,
      teacher: teacherInput.trim() || undefined,
      classInUrl: finalUrl,
      classInCourseId: cleanCourseId || undefined,
      classInClassId: cleanClassId || undefined,
      classInTeacherPhone: classInTeacherPhoneInput.trim() || undefined,
    };

    setDraft((prev) => {
      const list = [...(prev[dayIdx] || [])];
      if (editingIndex !== null && editingIndex >= 0 && editingIndex < list.length) {
        list[editingIndex] = { ...list[editingIndex], ...nextSlot };
      } else {
        list.push(nextSlot);
      }
      return { ...prev, [dayIdx]: list };
    });

    resetSlotForm();
  };

  const handleRemoveSlot = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      [dayIdx]: (prev[dayIdx] || []).filter((_, i) => i !== index),
    }));
    if (editingIndex === index) resetSlotForm();
  };

  const handleSyncFromClassIn = async () => {
    const parsedIds = syncCourseIdsInput
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter((s) => /^\d{1,24}$/.test(s));
    const fromDraft = extractCourseIdsFromSchedule(draft);
    const mergedIds = Array.from(new Set([...parsedIds, ...fromDraft]));

    setSyncingOpenApi(true);
    setSyncMessage(null);
    try {
      const res = await syncScheduleFromClassIn(mergedIds);
      if (res.ok && res.items) {
        if (res.items.length === 0) {
          setSyncMessage({
            type: 'info',
            text: 'Kết nối ClassIn thành công nhưng không có tiết học mới trong các Course ID đã chọn.',
          });
        } else {
          const nextSchedule = mergeClassInItemsIntoSchedule(draft, res.items);
          setDraft(nextSchedule);
          const msg = `Đã đồng bộ ${res.items.length} tiết học từ ClassIn Open API! Bấm "Lưu lịch dạy" để phát cho tất cả giáo viên.`;
          setSyncMessage({ type: 'success', text: msg });
          onToast?.(`Đã lấy ${res.items.length} ca học từ ClassIn!`, 'success');
        }
      } else {
        setSyncMessage({
          type: 'error',
          text: res.error || 'Không thể đồng bộ từ ClassIn Open API.',
        });
      }
    } finally {
      setSyncingOpenApi(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] bg-[#222220]/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#FAF7F3] text-[#222220] rounded-3xl border border-[#E6DDD3] p-6 shadow-[0_18px_48px_rgba(38,32,26,0.16)] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-[#222220]">Chỉnh sửa Lịch dạy tuần &amp; ClassIn</h3>
            <p className="text-xs text-[#6E665E]">
              Gắn link mở nhanh lớp ClassIn cho từng ca hoặc đồng bộ tự động qua ClassIn Open API.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white border border-[#E6DDD3] text-[#6E665E] hover:text-[#222220] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ClassIn Open API Sync Panel */}
        <div className="rounded-2xl bg-white border border-[#E6DDD3] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#222220]">
              <Video className="w-4 h-4 text-[#C24E0E]" />
              <span>Đồng bộ tự động qua ClassIn Open API</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border ${
                classInStatus?.configured
                  ? 'bg-[#EEF5EC] text-[#274626] border-[#355A34]/25'
                  : 'bg-[#FAF7F3] text-[#6E665E] border-[#E6DDD3]'
              }`}
            >
              {classInStatus?.configured
                ? `Đã cấu hình (${classInStatus.apiHost})`
                : 'Chưa cấu hình Secrets máy chủ'}
            </span>
          </div>

          {classInStatus?.configured ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={syncCourseIdsInput}
                onChange={(e) => setSyncCourseIdsInput(e.target.value)}
                placeholder="Nhập Course ID ClassIn (vd: 123456, 789012)..."
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-[#DDD4C9] bg-[#FAF7F3] text-xs font-mono outline-none focus:border-[#C24E0E]"
              />
              <button
                type="button"
                disabled={syncingOpenApi}
                onClick={() => void handleSyncFromClassIn()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingOpenApi ? 'animate-spin' : ''}`} />
                <span>{syncingOpenApi ? 'Đang đồng bộ...' : 'Đồng bộ từ ClassIn'}</span>
              </button>
            </div>
          ) : (
            <p className="text-[11px] text-[#6E665E] leading-relaxed">
              Để bật đồng bộ tự động &amp; tạo link API trực tiếp, thêm 2 biến{' '}
              <code className="px-1 py-0.5 rounded bg-[#F4EEE7] text-[#222220] font-mono">
                CLASSIN_SID
              </code>{' '}
              và{' '}
              <code className="px-1 py-0.5 rounded bg-[#F4EEE7] text-[#222220] font-mono">
                CLASSIN_SECRET
              </code>{' '}
              trong <strong>AI Studio Settings → Secrets</strong>. Ngay bây giờ bạn vẫn có thể dán
              trực tiếp <strong>Link lớp ClassIn</strong> cho từng ca học bên dưới.
            </p>
          )}

          {syncMessage && (
            <div
              className={`rounded-xl px-3 py-2 text-xs border ${
                syncMessage.type === 'success'
                  ? 'bg-[#EEF5EC] border-[#355A34]/25 text-[#274626]'
                  : syncMessage.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-[#FAF7F3] border-[#E6DDD3] text-[#6E665E]'
              }`}
            >
              {syncMessage.text}
            </div>
          )}
        </div>

        {/* Day Selector */}
        <div className="flex flex-wrap gap-1.5">
          {days.map((d) => (
            <button
              key={d.idx}
              type="button"
              onClick={() => {
                setDayIdx(d.idx);
                resetSlotForm();
              }}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                dayIdx === d.idx
                  ? 'bg-[#C24E0E] text-white border-[#C24E0E]'
                  : 'bg-white text-[#222220] border-[#E6DDD3] hover:bg-[#F4EEE7]'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        {/* Slots for selected weekday */}
        <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
          {daySlots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DDD4C9] bg-white/70 px-4 py-4 text-center text-xs text-[#6E665E]">
              Chưa có ca học nào cho ngày này. Thêm ca học mới ở bên dưới.
            </div>
          ) : (
            daySlots.map((slot, i) => (
              <div
                key={i}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white border ${
                  editingIndex === i ? 'border-[#C24E0E] ring-2 ring-[#C24E0E]/15' : 'border-[#E6DDD3]'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-semibold truncate">
                    <span className="font-mono text-[#C24E0E] mr-2">{slot.time}</span>
                    <span>{slot.classes.join(', ')}</span>
                    {slot.teacher ? (
                      <span className="text-[#6E665E] font-medium"> · {slot.teacher}</span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6E665E]">
                    {slot.classInUrl ? (
                      <span className="inline-flex items-center gap-1 text-[#355A34] font-medium truncate max-w-[260px]">
                        <Link2 className="w-3 h-3 shrink-0" />
                        <span className="truncate">{slot.classInUrl}</span>
                      </span>
                    ) : null}
                    {slot.classInCourseId ? (
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#FCE9D6] text-[#9A3C09]">
                        ID {slot.classInCourseId}
                        {slot.classInClassId ? ` · #${slot.classInClassId}` : ''}
                      </span>
                    ) : null}
                    {!slot.classInUrl && !slot.classInCourseId && (
                      <span className="text-[#9A9086]">Chưa gắn link ClassIn</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStartEditSlot(i)}
                    title="Chỉnh sửa ca học & link ClassIn"
                    className="p-1.5 rounded-lg text-[#6E665E] hover:text-[#C24E0E] hover:bg-[#FCE9D6]/60 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveSlot(i)}
                    title="Xóa ca học"
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Add / Edit Slot Form */}
        <div className="rounded-2xl bg-white border border-[#E6DDD3] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#222220]">
              {editingIndex !== null ? 'Chỉnh sửa ca học đang chọn' : 'Thêm ca học mới'}
            </span>
            {editingIndex !== null && (
              <button
                type="button"
                onClick={resetSlotForm}
                className="text-[11px] font-semibold text-[#6E665E] hover:text-[#222220] cursor-pointer"
              >
                Hủy chỉnh sửa
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={timeInput}
              onChange={(e) => setTimeInput(e.target.value)}
              placeholder="18:30 – 19:45"
              className="sm:col-span-4 px-3 py-2 rounded-xl border border-[#DDD4C9] bg-[#FAF7F3] text-xs font-mono outline-none focus:border-[#C24E0E]"
            />
            <input
              type="text"
              value={classesInput}
              onChange={(e) => setClassesInput(e.target.value)}
              placeholder="Tên lớp (vd: C6.A3)"
              className="sm:col-span-4 px-3 py-2 rounded-xl border border-[#DDD4C9] bg-[#FAF7F3] text-xs outline-none focus:border-[#C24E0E]"
            />
            <input
              type="text"
              value={teacherInput}
              onChange={(e) => setTeacherInput(e.target.value)}
              placeholder="Giáo viên (vd: Cô Tràng)"
              className="sm:col-span-4 px-3 py-2 rounded-xl border border-[#DDD4C9] bg-[#FAF7F3] text-xs outline-none focus:border-[#C24E0E]"
            />
            <input
              type="text"
              value={classInUrlInput}
              onChange={(e) => {
                const val = e.target.value;
                const parsed = parseClassInInput(val);
                if (parsed.url && val.trim() !== parsed.url) {
                  setClassInUrlInput(parsed.url);
                } else {
                  setClassInUrlInput(val);
                }
                if (parsed.courseId && !classInCourseIdInput.trim()) {
                  setClassInCourseIdInput(parsed.courseId);
                }
              }}
              placeholder="Dán link mời ClassIn (https://www.classin.com/s/a/?cid=...) hoặc ID lớp học"
              className="sm:col-span-12 px-3 py-2 rounded-xl border border-[#DDD4C9] bg-[#FAF7F3] text-xs outline-none focus:border-[#C24E0E]"
            />
            <input
              type="text"
              value={classInCourseIdInput}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '');
                setClassInCourseIdInput(v);
                if (v.length >= 6 && !classInUrlInput.trim()) {
                  const autoUrl = buildClassInInviteUrl(v);
                  if (autoUrl) setClassInUrlInput(autoUrl);
                }
              }}
              placeholder="ID lớp học ClassIn (vd: 316827215)"
              className="sm:col-span-4 px-3 py-2 rounded-xl border border-[#DDD4C9] bg-[#FAF7F3] text-xs font-mono outline-none focus:border-[#C24E0E]"
            />
            <input
              type="text"
              value={classInClassIdInput}
              onChange={(e) => setClassInClassIdInput(e.target.value)}
              placeholder="Class ID (tùy chọn)"
              className="sm:col-span-4 px-3 py-2 rounded-xl border border-[#DDD4C9] bg-[#FAF7F3] text-xs font-mono outline-none focus:border-[#C24E0E]"
            />
            <input
              type="text"
              value={classInTeacherPhoneInput}
              onChange={(e) => setClassInTeacherPhoneInput(e.target.value)}
              placeholder="SĐT/UID GV ClassIn"
              className="sm:col-span-4 px-3 py-2 rounded-xl border border-[#DDD4C9] bg-[#FAF7F3] text-xs outline-none focus:border-[#C24E0E]"
            />
          </div>

          {formError && <div className="text-xs text-rose-700 font-medium">{formError}</div>}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleAddOrUpdateSlot}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#FCE9D6] hover:bg-[#F9DCBE] text-[#9A3C09] border border-[#F3A85B]/45 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{editingIndex !== null ? 'Cập nhật ca học' : 'Thêm ca học'}</span>
            </button>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[#E6DDD3]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white hover:bg-[#F4EEE7] border border-[#DDD4C9] text-xs font-semibold text-[#222220] cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="px-5 py-2 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white text-xs font-semibold cursor-pointer"
          >
            Lưu lịch dạy
          </button>
        </div>
      </div>
    </div>
  );
};
