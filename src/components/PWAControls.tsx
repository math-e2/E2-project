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
        title={isInstallable ? 'Cài đặt ứng dụng Toán 6' : 'Hướng dẫn cài đặt ứng dụng PWA'}
        className={
          variant === 'header'
            ? 'inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#FCE9D6] hover:bg-[#F9DCBE] text-[#9A3C09] border border-[#F3A85B]/45 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white shadow-[0_4px_14px_rgba(194,78,14,0.2)] text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer'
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
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#222220]/45 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#FAF7F3] text-[#222220] p-6 border border-[#E6DDD3] shadow-[0_18px_48px_rgba(38,32,26,0.16)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-[#222220]">
                  Cài đặt ứng dụng Toán 6
                </h3>
                <p className="mt-1 text-xs text-[#6E665E]">
                  Chạy toàn màn hình và giảng dạy Toán 6 ngay cả khi ngoại tuyến.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Đóng hướng dẫn"
                className="p-2 rounded-xl bg-white border border-[#E6DDD3] text-[#6E665E] hover:text-[#222220] hover:bg-[#F4EEE7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-3 text-sm text-[#222220]">
                <li className="flex items-start gap-3">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#FCE9D6] text-[#9A3C09] font-mono text-xs font-bold">
                    1
                  </span>
                  <span>
                    Nhấn nút{' '}
                    <strong className="inline-flex items-center gap-1">
                      <Share className="w-3.5 h-3.5 text-[#C24E0E]" /> Chia sẻ
                    </strong>{' '}
                    trên thanh công cụ Safari.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#FCE9D6] text-[#9A3C09] font-mono text-xs font-bold">
                    2
                  </span>
                  <span>
                    Chọn{' '}
                    <strong className="inline-flex items-center gap-1">
                      <PlusSquare className="w-3.5 h-3.5 text-[#C24E0E]" /> Thêm vào MH chính
                    </strong>{' '}
                    (Add to Home Screen).
                  </span>
                </li>
              </ol>
            ) : (
              <ul className="mt-4 space-y-2.5 text-xs sm:text-sm text-[#222220]">
                <li className="p-3 rounded-2xl bg-white border border-[#E6DDD3]">
                  <strong>Chrome / Edge (Desktop):</strong> Nhấn biểu tượng cài đặt (Install) ở bên
                  phải thanh địa chỉ trình duyệt.
                </li>
                <li className="p-3 rounded-2xl bg-white border border-[#E6DDD3]">
                  <strong>Android (Chrome):</strong> Mở menu trình duyệt (⋮) và chọn{' '}
                  <em>Cài đặt ứng dụng</em>.
                </li>
                <li className="p-3 rounded-2xl bg-white border border-[#E6DDD3]">
                  <strong>iPhone / iPad (Safari):</strong> Nhấn <em>Chia sẻ</em> →{' '}
                  <em>Thêm vào MH chính</em>.
                </li>
              </ul>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full py-2.5 rounded-xl bg-[#C24E0E] hover:bg-[#A6410B] text-white text-sm font-semibold shadow-[0_4px_14px_rgba(194,78,14,0.2)] cursor-pointer transition-colors"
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
      className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-2xl bg-[#FAF7F3] border border-[#F3A85B]/60 shadow-[0_10px_28px_rgba(38,32,26,0.12)] px-4 py-2.5 text-xs font-semibold text-[#222220]"
    >
      <WifiOff className="w-4 h-4 shrink-0 text-[#C24E0E]" />
      <span>Chế độ ngoại tuyến — Dữ liệu lưu cục bộ trên máy</span>
    </div>
  );
};
