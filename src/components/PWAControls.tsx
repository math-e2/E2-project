import React, { useState } from 'react';
import { Download, Share, PlusSquare, WifiOff, X, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleTrigger = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowGuideModal(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleTrigger}
        title={isInstallable ? 'Cài đặt SPARKLE thành ứng dụng' : 'Hướng dẫn cài đặt ứng dụng PWA'}
        className={
          variant === 'header'
            ? 'inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#FFD233] hover:bg-[#FFE066] text-[#0C2332] border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-xs font-extrabold transition-all whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] shadow-[3px_3px_0px_#071E12] text-sm font-extrabold transition-all whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        {isIOS && !isInstallable ? (
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Download className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className={variant === 'header' ? 'hidden md:inline' : ''}>
          {isInstallable ? 'Cài App' : 'Cài PWA'}
        </span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#FFF8EB] text-[#0C2332] p-6 border-2 border-[#071E12] shadow-[6px_6px_0px_#071E12]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-extrabold text-[#0C2332]">
                  Cài đặt SPARKLE thành ứng dụng
                </h3>
                <p className="mt-1 text-xs text-[#3E4C59]">
                  Chạy toàn màn hình và giảng dạy Toán 6 ngay cả khi ngoại tuyến.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Đóng hướng dẫn"
                className="p-2 rounded-xl bg-white border-2 border-[#071E12] text-[#0C2332] hover:bg-[#FFD233] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-3 text-sm text-[#0C2332]">
                <li className="flex items-start gap-3">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#FFD233] border border-[#071E12] font-mono text-xs font-extrabold">
                    1
                  </span>
                  <span>
                    Nhấn nút{' '}
                    <strong className="inline-flex items-center gap-1">
                      <Share className="w-3.5 h-3.5 text-sky-600" /> Chia sẻ
                    </strong>{' '}
                    trên thanh công cụ Safari.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#FFD233] border border-[#071E12] font-mono text-xs font-extrabold">
                    2
                  </span>
                  <span>
                    Chọn{' '}
                    <strong className="inline-flex items-center gap-1">
                      <PlusSquare className="w-3.5 h-3.5 text-[#FF6B00]" /> Thêm vào MH chính
                    </strong>{' '}
                    (Add to Home Screen).
                  </span>
                </li>
              </ol>
            ) : (
              <ul className="mt-4 space-y-2.5 text-xs sm:text-sm text-[#0C2332]">
                <li className="p-3 rounded-2xl bg-white border border-[#071E12]/20">
                  <strong>Chrome / Edge (Desktop):</strong> Nhấn biểu tượng cài đặt (Install) ở bên
                  phải thanh địa chỉ trình duyệt.
                </li>
                <li className="p-3 rounded-2xl bg-white border border-[#071E12]/20">
                  <strong>Android (Chrome):</strong> Mở menu trình duyệt (⋮) và chọn{' '}
                  <em>Cài đặt ứng dụng</em>.
                </li>
                <li className="p-3 rounded-2xl bg-white border border-[#071E12]/20">
                  <strong>iPhone / iPad (Safari):</strong> Nhấn <em>Chia sẻ</em> →{' '}
                  <em>Thêm vào MH chính</em>.
                </li>
              </ul>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full py-2.5 rounded-xl bg-[#0F2942] hover:bg-[#163A5C] text-white text-sm font-extrabold border-2 border-[#071E12] cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#FFD233] border-2 border-[#071E12] shadow-[3px_3px_0px_#071E12] px-3.5 py-2 text-xs font-extrabold text-[#0C2332]"
    >
      <WifiOff className="w-4 h-4 shrink-0 text-[#D9480F]" />
      <span>Chế độ ngoại tuyến — Dữ liệu lưu cục bộ trên máy</span>
    </div>
  );
};
