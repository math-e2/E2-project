import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  Database,
  Download,
  ExternalLink,
  History,
  KeyRound,
  Lock,
  LockOpen,
  LogIn,
  LogOut,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { ALL_LESSONS, resolveMaterialUrl } from '../data/sparkleCurriculum';
import {
  GAME_ROOM_SQL_PATCH,
  SUPABASE_MIGRATION_SQL,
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
    <div className="fixed bottom-20 md:bottom-5 right-4 z-[130] space-y-2 max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border-2 border-[#071E12] shadow-[4px_4px_0px_#071E12] text-xs font-extrabold animate-fade-slide-up ${
            t.type === 'error'
              ? 'bg-rose-100 text-rose-900'
              : t.type === 'info'
              ? 'bg-[#E6F2FA] text-[#0C2332]'
              : 'bg-[#FFD233] text-[#0C2332]'
          }`}
        >
          <span>{t.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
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
    <div className="fixed inset-0 z-[110] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-6 shadow-[6px_6px_0px_#071E12] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-[#0F2942] flex items-center gap-2">
            <Upload className="w-5 h-5 text-[#FF6B00]" />
            <span>
              {mode === 'material' ? 'Thêm học liệu mới' : 'Thêm bài tập vào Practice Room'}
            </span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white border-2 border-[#071E12] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          {mode === 'material' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-extrabold mb-1">Bài học</label>
                <select
                  value={lessonId}
                  onChange={(e) => setLessonId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border-2 border-[#071E12] bg-white text-xs font-bold"
                >
                  {ALL_LESSONS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.fullTitle}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-extrabold mb-1">Loại học liệu</label>
                <select
                  value={materialType}
                  onChange={(e) => setMaterialType(e.target.value as MaterialType)}
                  className="w-full px-3 py-2 rounded-xl border-2 border-[#071E12] bg-white text-xs font-bold"
                >
                  <option value="lecture">Bài giảng / UDSC</option>
                  <option value="homework">Bài tập về nhà</option>
                  <option value="game">Game Room</option>
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-extrabold mb-1">Tiêu đề</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Slide UDSC 1 - Tìm x có dấu ngoặc"
              className="w-full px-3 py-2 rounded-xl border-2 border-[#071E12] bg-white text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold mb-1">
              Tải tệp từ máy (HTML, PDF, Ảnh, PPTX, Word — lưu offline IndexedDB)
            </label>
            <input
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full px-3 py-2 rounded-xl border-2 border-[#071E12] bg-white text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold mb-1">
              Hoặc dán đường dẫn URL (Google Slides, Wordwall, HTML...)
            </label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-xl border-2 border-[#071E12] bg-white text-xs font-mono"
            />
          </div>

          {mode === 'exercise' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-extrabold mb-1">
                  Đáp án tự chấm (tùy chọn)
                </label>
                <input
                  type="text"
                  value={answerKey}
                  onChange={(e) => setAnswerKey(e.target.value)}
                  placeholder="vd: 12"
                  className="w-full px-3 py-2 rounded-xl border-2 border-[#071E12] bg-white text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold mb-1">Thang điểm</label>
                <input
                  type="number"
                  value={maxScore}
                  onChange={(e) => setMaxScore(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border-2 border-[#071E12] bg-white text-xs font-mono"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] shadow-[3px_3px_0px_#071E12] text-sm font-extrabold cursor-pointer disabled:opacity-60"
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
    <div className="fixed inset-0 z-[115] bg-slate-950/80 flex items-center justify-center p-2 sm:p-5">
      <div
        className={`bg-white rounded-3xl border-2 border-[#071E12] shadow-2xl flex flex-col overflow-hidden ${
          fullscreen ? 'w-full h-full' : 'w-full max-w-6xl h-[88vh]'
        }`}
      >
        <div className="bg-[#0F2942] text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="font-extrabold text-sm truncate">{material.title}</div>
          <div className="flex items-center gap-2 shrink-0">
            {resolvedUrl && (
              <a
                href={resolvedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-[#FF6B00] text-xs font-bold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Mở tab mới</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setFullscreen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
            >
              {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-extrabold cursor-pointer"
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
  accounts: UserAccount[];
  currentAccount: UserAccount;
  supabaseConfig: SupabaseConfig;
  supabaseSessionEmail?: string | null;
  onClose: () => void;
  onSwitchAccount: (accountId: string) => void;
  onSupabaseLogin?: (email: string, password: string) => Promise<void>;
  onSupabaseLogout?: () => Promise<void>;
  onSaveSupabaseConfig: (cfg: SupabaseConfig) => void;
  onTestSupabase: (cfg: SupabaseConfig) => Promise<void>;
  onExportBackup: () => void;
  onClearLocalCache: () => Promise<void>;
  onToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({
  open,
  accounts,
  currentAccount,
  supabaseConfig,
  supabaseSessionEmail,
  onClose,
  onSwitchAccount,
  onSupabaseLogin,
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

  // Supabase Email/Password Login
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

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
      if (tRes.rows.length > 0) setTeacherRows(tRes.rows);
      if (lRes.rows.length > 0) setActivityLogs(lRes.rows);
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
    if (!newEmail.trim() || !newName.trim() || !newPassword) return;
    const res = await realtimeService.invokeAdminManageTeacher({
      action: 'create',
      email: newEmail.trim(),
      full_name: newName.trim(),
      display_title: newRole === 'admin' ? 'Quản trị viên' : 'Giáo viên',
      password: newPassword,
      role: newRole,
    });
    if (res.ok) {
      onToast?.(`Đã tạo tài khoản ${newName.trim()}!`, 'success');
      setNewEmail('');
      setNewName('');
      setNewPassword('');
      void loadAdminLists();
    } else {
      onToast?.(res.error || 'Không thể tạo tài khoản giáo viên.', 'error');
    }
  };

  const handleResetTeacherPassword = async (id: string) => {
    if (!resetPasswordVal.trim()) return;
    const res = await realtimeService.invokeAdminManageTeacher({
      action: 'reset_password',
      teacher_id: id,
      password: resetPasswordVal.trim(),
    });
    if (res.ok) {
      onToast?.('Đã đặt lại mật khẩu giáo viên.', 'success');
      setResetTargetId(null);
      setResetPasswordVal('');
    } else {
      onToast?.(res.error || 'Lỗi đổi mật khẩu.', 'error');
    }
  };

  const handleToggleLockTeacher = async (id: string, currentStatus: string) => {
    const res = await realtimeService.invokeAdminManageTeacher({
      action: 'toggle_lock',
      teacher_id: id,
      status: currentStatus === 'locked' ? 'active' : 'locked',
    });
    if (res.ok) {
      onToast?.('Đã cập nhật trạng thái tài khoản.', 'success');
      void loadAdminLists();
    } else {
      onToast?.(res.error || 'Lỗi cập nhật trạng thái.', 'error');
    }
  };

  const handleDeleteTeacher = async (id: string) => {
    const res = await realtimeService.invokeAdminManageTeacher({
      action: 'delete',
      teacher_id: id,
    });
    if (res.ok) {
      onToast?.('Đã xóa tài khoản giáo viên.', 'info');
      setConfirmDeleteId(null);
      void loadAdminLists();
    } else {
      onToast?.(res.error || 'Không thể xóa tài khoản.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-[110] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-6 shadow-[6px_6px_0px_#071E12] space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-extrabold text-[#0F2942]">Tài khoản & Cài đặt hệ thống</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white border-2 border-[#071E12] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Admin Subtabs */}
        {currentAccount.role === 'admin' && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setAdminSection('general')}
              className={`px-3 py-1.5 rounded-xl border-2 border-[#071E12] text-xs font-extrabold cursor-pointer ${
                adminSection === 'general' ? 'bg-[#0F2942] text-white' : 'bg-white text-[#0C2332]'
              }`}
            >
              Tài khoản & Kết nối
            </button>
            <button
              type="button"
              onClick={() => setAdminSection('teachers')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-[#071E12] text-xs font-extrabold cursor-pointer ${
                adminSection === 'teachers' ? 'bg-[#0F2942] text-white' : 'bg-white text-[#0C2332]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Quản lý Giáo viên</span>
            </button>
            <button
              type="button"
              onClick={() => setAdminSection('logs')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-[#071E12] text-xs font-extrabold cursor-pointer ${
                adminSection === 'logs' ? 'bg-[#0F2942] text-white' : 'bg-white text-[#0C2332]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Nhật ký hệ thống</span>
            </button>
          </div>
        )}

        {adminSection === 'general' ? (
          <>
            {/* Supabase Auth Email/Password */}
            <div className="rounded-2xl bg-white border-2 border-[#071E12] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-[#0F2942] flex items-center gap-1.5">
                  <LogIn className="w-4 h-4 text-[#FF6B00]" />
                  <span>Đăng nhập Supabase (Email & Mật khẩu)</span>
                </div>
                {supabaseSessionEmail && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 border border-emerald-300 text-[11px] font-bold text-emerald-800">
                    {supabaseSessionEmail}
                  </span>
                )}
              </div>

              {supabaseSessionEmail ? (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#3E4C59]">
                    Đang xác thực phiên làm việc Supabase với tài khoản{' '}
                    <strong>{supabaseSessionEmail}</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={() => void onSupabaseLogout?.()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 border border-[#071E12] text-rose-800 font-extrabold cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!onSupabaseLogin || !loginEmail.trim() || !loginPassword) return;
                    setLoggingIn(true);
                    try {
                      await onSupabaseLogin(loginEmail.trim(), loginPassword);
                      setLoginPassword('');
                    } finally {
                      setLoggingIn(false);
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                >
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="Email giáo viên..."
                    className="sm:col-span-5 px-3 py-2 rounded-xl border border-[#071E12] text-xs outline-none"
                  />
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Mật khẩu..."
                    className="sm:col-span-4 px-3 py-2 rounded-xl border border-[#071E12] text-xs outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loggingIn}
                    className="sm:col-span-3 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border border-[#071E12] text-xs font-extrabold cursor-pointer disabled:opacity-60"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>{loggingIn ? 'Đang vào...' : 'Đăng nhập'}</span>
                  </button>
                </form>
              )}
            </div>

            {/* Quick Local Account Switcher */}
            <div className="space-y-2.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#D9480F]">
                Chuyển nhanh hồ sơ giảng dạy (Offline / Nội bộ)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {accounts.map((acc) => {
                  const active = acc.id === currentAccount.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => onSwitchAccount(acc.id)}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border-2 text-left cursor-pointer ${
                        active
                          ? 'bg-[#0F2942] text-white border-[#071E12]'
                          : 'bg-white hover:bg-[#FFD233] text-[#0C2332] border-[#071E12]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-[#FF6B00] text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                          {acc.initials}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate">{acc.name}</div>
                          <div
                            className={`text-[10px] font-bold ${
                              active ? 'text-[#FFD233]' : 'text-[#3E4C59]'
                            }`}
                          >
                            {acc.role === 'admin' ? 'Quản trị viên' : 'Giáo viên'}
                            {acc.status === 'locked' ? ' · Đã khóa' : ''}
                          </div>
                        </div>
                      </div>
                      {active && <UserCheck className="w-4 h-4 text-[#FFD233] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Supabase Config */}
            <div className="rounded-2xl bg-white border-2 border-[#071E12] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F2942]">
                <Database className="w-4 h-4 text-[#FF6B00]" />
                <span>Cấu hình Supabase (Online Sync & Realtime)</span>
              </div>
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Supabase Project URL"
                className="w-full px-3 py-2 rounded-xl border border-[#071E12] text-xs font-mono"
              />
              <input
                type="text"
                value={anonKey}
                onChange={(e) => setAnonKey(e.target.value)}
                placeholder="Supabase Anon Key"
                className="w-full px-3 py-2 rounded-xl border border-[#071E12] text-xs font-mono"
              />
              <input
                type="text"
                value={bucket}
                onChange={(e) => setBucket(e.target.value)}
                placeholder="Storage Bucket Name"
                className="w-full px-3 py-2 rounded-xl border border-[#071E12] text-xs font-mono"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onSaveSupabaseConfig({ url, anonKey, bucket })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-extrabold cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E6F2FA] border border-[#071E12] text-xs font-extrabold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
                  <span>Kiểm tra kết nối</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopySql(SUPABASE_MIGRATION_SQL, 'SQL Migration RBAC')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#FFD233] border border-[#071E12] text-xs font-extrabold cursor-pointer"
                >
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  <span>Sao chép SQL Migration</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopySql(GAME_ROOM_SQL_PATCH, 'Game Room SQL Patch')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#FFD233] border border-[#071E12] text-xs font-extrabold cursor-pointer"
                >
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  <span>Sao chép Game Room SQL</span>
                </button>
              </div>
            </div>

            {/* Backup & Cache */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#071E12]/15">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFD233] border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Sao lưu JSON</span>
              </button>
              <button
                type="button"
                onClick={() => void onClearLocalCache()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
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
              className="rounded-2xl bg-white border-2 border-[#071E12] p-4 space-y-2.5"
            >
              <div className="text-xs font-extrabold text-[#0F2942] flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-[#FF6B00]" />
                <span>Tạo tài khoản Giáo viên mới (Supabase Edge Function)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Họ tên hiển thị (vd: Cô Lan)"
                  className="px-3 py-2 rounded-xl border border-[#071E12] text-xs"
                />
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Email đăng nhập"
                  className="px-3 py-2 rounded-xl border border-[#071E12] text-xs"
                />
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mật khẩu ban đầu"
                  className="px-3 py-2 rounded-xl border border-[#071E12] text-xs"
                />
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as 'teacher' | 'admin')}
                  className="px-3 py-2 rounded-xl border border-[#071E12] text-xs font-bold"
                >
                  <option value="teacher">Giáo viên</option>
                  <option value="admin">Quản trị viên</option>
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border border-[#071E12] text-xs font-extrabold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tạo tài khoản</span>
              </button>
            </form>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#0F2942]">
                  Danh sách tài khoản trên máy chủ ({teacherRows.length})
                </span>
                <button
                  type="button"
                  onClick={() => void loadAdminLists()}
                  className="text-xs font-bold text-[#FF6B00] hover:underline cursor-pointer"
                >
                  {loadingAdminData ? 'Đang tải...' : 'Làm mới'}
                </button>
              </div>

              {teacherRows.map((tr) => (
                <div
                  key={tr.id}
                  className="rounded-xl bg-white border border-[#071E12] p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-[#0F2942]">
                        {tr.full_name}{' '}
                        <span className="font-mono text-[10px] text-[#3E4C59]">
                          ({tr.email || tr.id})
                        </span>
                      </div>
                      <div className="text-[11px] text-[#3E4C59]">
                        Chức danh: <strong>{tr.display_title || 'Giáo viên'}</strong> · Trạng thái:{' '}
                        <strong>{tr.status === 'locked' ? 'Đã khóa' : 'Hoạt động'}</strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setResetTargetId(resetTargetId === tr.id ? null : tr.id);
                          setResetPasswordVal('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E6F2FA] border border-[#071E12] text-[11px] font-bold cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Đổi MK</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleLockTeacher(tr.id, tr.status)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 text-[11px] font-bold cursor-pointer"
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
                          onClick={() => void handleDeleteTeacher(tr.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold cursor-pointer"
                        >
                          Xác nhận xóa
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(tr.id)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {resetTargetId === tr.id && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="password"
                        value={resetPasswordVal}
                        onChange={(e) => setResetPasswordVal(e.target.value)}
                        placeholder="Nhập mật khẩu mới..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#071E12] text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => void handleResetTeacherPassword(tr.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#0F2942] text-white text-xs font-extrabold cursor-pointer"
                      >
                        Cập nhật
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#0F2942]">
                Nhật ký hoạt động gần đây ({activityLogs.length})
              </span>
              <button
                type="button"
                onClick={() => void loadAdminLists()}
                className="text-xs font-bold text-[#FF6B00] hover:underline cursor-pointer"
              >
                {loadingAdminData ? 'Đang tải...' : 'Làm mới'}
              </button>
            </div>
            <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-1">
              {activityLogs.length === 0 ? (
                <div className="rounded-xl bg-white border border-[#071E12]/30 p-6 text-center text-xs text-[#3E4C59]">
                  Chưa có bản ghi nhật ký hoặc tài khoản chưa đăng nhập Admin Supabase.
                </div>
              ) : (
                activityLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl bg-white border border-[#071E12]/30 px-3 py-2 text-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-extrabold text-[#0F2942]">
                        {log.actor_name}{' '}
                        <span className="font-mono text-[#FF6B00]">[{log.action_type}]</span>
                      </div>
                      <div className="text-[11px] text-[#3E4C59] truncate">
                        {log.target_type || ''} {log.target_id || ''}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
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
    <div className="fixed inset-0 z-[110] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-6 shadow-[6px_6px_0px_#071E12] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-[#0F2942]">Chọn Bài học trong tuần</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white border-2 border-[#071E12] cursor-pointer"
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
                className={`text-left px-3 py-2 rounded-xl border-2 text-xs font-bold cursor-pointer ${
                  active
                    ? 'bg-[#FF6B00] text-white border-[#071E12]'
                    : 'bg-white hover:bg-[#E6F2FA] text-[#0C2332] border-[#071E12]/30'
                }`}
              >
                <div className="font-extrabold">Bài {l.num}</div>
                <div className="truncate opacity-85">{l.title}</div>
              </button>
            );
          })}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(selected.length > 0 ? selected : [50]);
              onClose();
            }}
            className="px-5 py-2 rounded-xl bg-[#0F2942] text-white border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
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
}> = ({ open, schedules, onClose, onSave }) => {
  const [draft, setDraft] = useState<WeeklyScheduleMap>(schedules);
  const [dayIdx, setDayIdx] = useState<number>(1);
  const [timeInput, setTimeInput] = useState('18:00 – 19:30');
  const [classesInput, setClassesInput] = useState('F6.M1, F6.M2');

  useEffect(() => {
    setDraft(schedules);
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

  const handleAddSlot = () => {
    const classes = classesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!timeInput.trim() || classes.length === 0) return;
    setDraft((prev) => ({
      ...prev,
      [dayIdx]: [...(prev[dayIdx] || []), { time: timeInput.trim(), classes }],
    }));
  };

  const handleRemoveSlot = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      [dayIdx]: (prev[dayIdx] || []).filter((_, i) => i !== index),
    }));
  };

  return (
    <div className="fixed inset-0 z-[110] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-6 shadow-[6px_6px_0px_#071E12] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-[#0F2942]">Chỉnh sửa Lịch dạy tuần</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white border-2 border-[#071E12] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {days.map((d) => (
            <button
              key={d.idx}
              type="button"
              onClick={() => setDayIdx(d.idx)}
              className={`px-3 py-1.5 rounded-xl border-2 border-[#071E12] text-xs font-extrabold cursor-pointer ${
                dayIdx === d.idx ? 'bg-[#0F2942] text-white' : 'bg-white text-[#0C2332]'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        <div className="space-y-2 max-h-48 overflow-y-auto">
          {daySlots.map((slot, i) => (
            <div
              key={i}
              className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-[#071E12]"
            >
              <div className="text-xs font-bold">
                <span className="font-mono text-[#0F2942] mr-2">{slot.time}</span>
                <span>{slot.classes.join(', ')}</span>
              </div>
              <button
                type="button"
                onClick={() => handleRemoveSlot(i)}
                className="text-rose-600 hover:bg-rose-50 p-1 rounded cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-[#071E12]/15">
          <input
            type="text"
            value={timeInput}
            onChange={(e) => setTimeInput(e.target.value)}
            placeholder="18:00 – 19:30"
            className="sm:col-span-4 px-3 py-2 rounded-xl border-2 border-[#071E12] bg-white text-xs font-mono"
          />
          <input
            type="text"
            value={classesInput}
            onChange={(e) => setClassesInput(e.target.value)}
            placeholder="F6.M1, F6.M2"
            className="sm:col-span-5 px-3 py-2 rounded-xl border-2 border-[#071E12] bg-white text-xs"
          />
          <button
            type="button"
            onClick={handleAddSlot}
            className="sm:col-span-3 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-[#FFD233] border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm ca</span>
          </button>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="px-5 py-2 rounded-xl bg-[#FF6B00] text-white border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
          >
            Lưu lịch dạy
          </button>
        </div>
      </div>
    </div>
  );
};
