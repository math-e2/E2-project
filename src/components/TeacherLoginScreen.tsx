import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  Users,
} from 'lucide-react';

interface TeacherLoginScreenProps {
  checkingSession: boolean;
  onLogin: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onJoinStudentRoomCode: (code: string) => void;
}

export const TeacherLoginScreen: React.FC<TeacherLoginScreenProps> = ({
  checkingSession,
  onLogin,
  onJoinStudentRoomCode,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showStudentJoin, setShowStudentJoin] = useState(false);
  const [studentCode, setStudentCode] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('Vui lòng nhập đầy đủ Email và Mật khẩu.');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await onLogin(trimmedEmail, password);
      if (!res.ok) {
        setErrorMsg(res.error || 'Email hoặc mật khẩu không chính xác.');
      } else {
        setPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = studentCode.trim().toUpperCase();
    if (!cleaned) return;
    onJoinStudentRoomCode(cleaned);
  };

  return (
    <div className="min-h-screen bg-[#F4EFEA] text-[#222220] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-4">
        <div className="bg-[#FAF7F3] text-[#222220] rounded-3xl border border-[#E6DDD3] shadow-[0_14px_40px_rgba(38,32,26,0.07)] p-7 sm:p-8 space-y-6">
          {/* Header Brand */}
          <div className="flex flex-col items-center text-center">
            <div className="bg-white rounded-2xl px-4 py-2.5 border border-[#E6DDD3] shadow-[0_4px_14px_rgba(38,32,26,0.04)] inline-flex items-center gap-3">
              <img
                src="/assets/aistudio/image_f21c014b.png"
                alt="Everest Education"
                className="h-8 w-auto object-contain"
              />
              <div className="h-6 w-px bg-[#E6DDD3]" />
              <div className="text-left leading-tight">
                <div className="text-sm font-bold text-[#222220]">Toán 6</div>
              </div>
            </div>
          </div>

          {checkingSession ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
              <div className="w-8 h-8 rounded-full border-2 border-[#E6DDD3] border-t-[#C24E0E] animate-spin" />
              <div className="text-xs font-medium text-[#6E665E]">
                Đang kiểm tra phiên đăng nhập...
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {errorMsg && (
                <div className="flex items-start gap-2.5 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="teacher-login-email"
                  className="block text-xs font-semibold text-[#222220]"
                >
                  Email giáo viên
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#9A9086] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="teacher-login-email"
                    type="email"
                    required
                    autoComplete="username"
                    autoFocus
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="vd: ten.giaovien@everest.edu.vn"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#DDD4C9] text-sm font-medium text-[#222220] placeholder:text-[#9A9086] outline-none focus:border-[#C24E0E] focus:ring-2 focus:ring-[#C24E0E]/15 transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="teacher-login-password"
                  className="block text-xs font-semibold text-[#222220]"
                >
                  Mật khẩu
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#9A9086] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="teacher-login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Nhập mật khẩu của bạn..."
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white border border-[#DDD4C9] text-sm font-medium text-[#222220] placeholder:text-[#9A9086] outline-none focus:border-[#C24E0E] focus:ring-2 focus:ring-[#C24E0E]/15 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#6E665E] hover:text-[#222220] hover:bg-[#F4EEE7] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white shadow-[0_6px_18px_rgba(194,78,14,0.24)] active:scale-[0.99] text-sm font-semibold transition-all cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>{submitting ? 'Đang xác thực...' : 'Đăng nhập'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="flex items-start gap-2.5 rounded-xl bg-[#F4EEE7] border border-[#E6DDD3] px-3.5 py-2.5 text-[11px] text-[#6E665E]">
                <ShieldCheck className="w-4 h-4 text-[#C24E0E] shrink-0 mt-0.5" />
                <span>
                  Mỗi giáo viên chỉ vào được đúng tài khoản của mình. Nếu quên mật khẩu, hãy liên hệ
                  Quản trị viên để được cấp lại.
                </span>
              </div>
            </form>
          )}
        </div>

        {/* Optional Student Room Code Entry */}
        <div className="bg-[#FAF7F3] text-[#222220] rounded-2xl border border-[#E6DDD3] p-4 shadow-[0_6px_20px_rgba(38,32,26,0.04)]">
          {!showStudentJoin ? (
            <button
              type="button"
              onClick={() => setShowStudentJoin(true)}
              className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-[#C24E0E] hover:text-[#A6410B] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Users className="w-4 h-4" />
                <span>Học sinh vào phòng luyện tập bằng mã phòng</span>
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <form onSubmit={handleJoinStudent} className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#222220]">
                <span className="inline-flex items-center gap-1.5 text-[#C24E0E]">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Vào phòng luyện tập (Học sinh)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowStudentJoin(false)}
                  className="text-[11px] text-[#6E665E] hover:text-[#222220] underline cursor-pointer"
                >
                  Thu gọn
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value.toUpperCase())}
                  placeholder="Nhập mã phòng (vd: SPK49A)..."
                  className="flex-1 px-3.5 py-2 rounded-xl bg-white text-[#222220] border border-[#DDD4C9] text-xs font-mono font-semibold uppercase tracking-wider outline-none focus:border-[#C24E0E]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                >
                  Vào phòng
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
