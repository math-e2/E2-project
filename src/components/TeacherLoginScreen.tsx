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
    <div className="min-h-screen bg-[#0B2B1E] text-[#FFF8EB] flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] shadow-[6px_6px_0px_#071E12] p-6 sm:p-7 space-y-5">
          {/* Header Brand */}
          <div className="flex flex-col items-center text-center">
            <div className="bg-white rounded-2xl px-4 py-2 border-2 border-[#071E12] shadow-[3px_3px_0px_#071E12] inline-flex items-center gap-2.5">
              <img
                src="/assets/aistudio/image_f21c014b.png"
                alt="Everest Education"
                className="h-8 w-auto object-contain"
              />
              <div className="h-6 w-px bg-[#071E12]/20" />
              <div className="text-left leading-tight">
                <div className="text-sm font-extrabold text-[#0F2942]">Toán 6</div>
              </div>
            </div>
          </div>

          {checkingSession ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
              <div className="w-8 h-8 rounded-full border-3 border-[#0F2942]/20 border-t-[#FF6B00] animate-spin" />
              <div className="text-xs font-bold text-[#3E4C59]">
                Đang kiểm tra phiên đăng nhập...
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {errorMsg && (
                <div className="flex items-start gap-2 rounded-2xl bg-rose-50 border-2 border-rose-400 px-3.5 py-2.5 text-xs font-bold text-rose-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="teacher-login-email"
                  className="block text-xs font-extrabold text-[#0F2942]"
                >
                  Email giáo viên
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#3E4C59] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white border-2 border-[#071E12] text-sm font-medium text-[#0C2332] placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-[#FF6B00]/30"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="teacher-login-password"
                  className="block text-xs font-extrabold text-[#0F2942]"
                >
                  Mật khẩu
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#3E4C59] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white border-2 border-[#071E12] text-sm font-medium text-[#0C2332] placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-[#FF6B00]/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#3E4C59] hover:text-[#0F2942] hover:bg-slate-100 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] shadow-[3px_3px_0px_#071E12] active:translate-y-0.5 text-sm font-extrabold transition-all cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>{submitting ? 'Đang xác thực...' : 'Đăng nhập'}</span>
              </button>

              <div className="flex items-start gap-2 rounded-xl bg-[#E6F2FA] border border-[#071E12]/20 px-3 py-2 text-[11px] text-[#0F2942]">
                <ShieldCheck className="w-4 h-4 text-[#0F2942] shrink-0 mt-0.5" />
                <span>
                  Mỗi giáo viên chỉ vào được đúng tài khoản của mình. Nếu quên mật khẩu, hãy liên hệ
                  Quản trị viên để được cấp lại.
                </span>
              </div>
            </form>
          )}
        </div>

        {/* Optional Student Room Code Entry */}
        <div className="bg-[#0F2942] text-white rounded-2xl border-2 border-[#071E12] p-4 shadow-[4px_4px_0px_#071E12]">
          {!showStudentJoin ? (
            <button
              type="button"
              onClick={() => setShowStudentJoin(true)}
              className="w-full flex items-center justify-between gap-2 text-xs font-extrabold text-[#FFD233] hover:text-white transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Users className="w-4 h-4" />
                <span>Học sinh vào phòng luyện tập bằng mã phòng</span>
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <form onSubmit={handleJoinStudent} className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-extrabold text-[#FFD233]">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Vào phòng luyện tập (Học sinh)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowStudentJoin(false)}
                  className="text-[11px] text-slate-300 hover:text-white underline cursor-pointer"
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
                  className="flex-1 px-3 py-2 rounded-xl bg-white text-[#0C2332] border-2 border-[#071E12] text-xs font-extrabold uppercase tracking-wider outline-none"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#FFD233] hover:bg-[#FFC400] text-[#0C2332] border-2 border-[#071E12] text-xs font-extrabold cursor-pointer shrink-0"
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
