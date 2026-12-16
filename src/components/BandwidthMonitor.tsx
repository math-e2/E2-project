import React, { useEffect, useState } from 'react';
import { Activity, Gauge, RotateCcw, ShieldAlert, ShieldCheck, Wifi, X } from 'lucide-react';
import {
  BandwidthSnapshot,
  ECONOMY_THRESHOLD_RATIO,
  dailyBandwidthGuard,
  formatBytesCompact,
} from '../utils/bandwidthGuard';

interface BandwidthMonitorButtonProps {
  variant?: 'header' | 'room';
  onEconomyModeChange?: (economyMode: boolean) => void;
}

const CAP_PRESETS_GB = [0.08, 0.12, 0.15, 0.16];

export const BandwidthMonitorButton: React.FC<BandwidthMonitorButtonProps> = ({
  variant = 'header',
  onEconomyModeChange,
}) => {
  const [snap, setSnap] = useState<BandwidthSnapshot>(() => dailyBandwidthGuard.getSnapshot());
  const [open, setOpen] = useState(false);

  useEffect(() => {
    return dailyBandwidthGuard.subscribe((next) => {
      setSnap(next);
    });
  }, []);

  const capMb = snap.dailyCapBytes / (1024 * 1024);
  const usedMb = snap.totalBytes / (1024 * 1024);
  const economyMb = capMb * ECONOMY_THRESHOLD_RATIO;
  const currentCapGb = Number((snap.dailyCapBytes / (1024 * 1024 * 1024)).toFixed(2));

  const statusTone = snap.economyMode
    ? 'bg-rose-500 text-white border-[#071E12]'
    : snap.percent >= 65
    ? 'bg-amber-400 text-[#0C2332] border-[#071E12]'
    : variant === 'header'
    ? 'bg-white/15 hover:bg-white/25 text-white border-white/25'
    : 'bg-white hover:bg-[#FFD233] text-[#0F2942] border-[#071E12]';

  const barColor = snap.economyMode
    ? 'bg-rose-500'
    : snap.percent >= 65
    ? 'bg-amber-500'
    : 'bg-emerald-500';

  const handleToggleManualEconomy = () => {
    const nextManual = !snap.manualEconomyMode;
    dailyBandwidthGuard.setManualEconomyMode(nextManual);
    onEconomyModeChange?.(nextManual || snap.ratio >= ECONOMY_THRESHOLD_RATIO);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`Theo dõi băng thông Supabase trong ngày (${usedMb.toFixed(1)} / ${capMb.toFixed(0)} MB)`}
        className={`inline-flex items-center gap-1.5 rounded-xl border-2 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
          variant === 'header' ? 'px-2.5 py-1.5' : 'px-3 py-1.5 shadow-[2px_2px_0px_#071E12]'
        } ${statusTone}`}
      >
        <Gauge className="w-3.5 h-3.5 shrink-0" />
        <span className="font-mono">
          {formatBytesCompact(snap.totalBytes)} / {capMb.toFixed(0)}MB
        </span>
        {snap.economyMode && (
          <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-black/20 text-[10px]">
            Tiết kiệm
          </span>
        )}
      </button>

      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[135] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-5 sm:p-6 shadow-[6px_6px_0px_#071E12] space-y-4"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9480F]">
                  GIÁM SÁT BĂNG THÔNG SUPABASE · {snap.dateKey}
                </div>
                <h3 className="text-lg font-extrabold text-[#0F2942] flex items-center gap-2 mt-0.5">
                  <Activity className="w-5 h-5 text-[#FF6B00]" />
                  <span>Data sử dụng trong ngày</span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 rounded-xl bg-white border-2 border-[#071E12] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Daily Limit Progress Card */}
            <div className="rounded-2xl bg-white border-2 border-[#071E12] p-4 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <div className="text-2xl font-mono font-extrabold text-[#0F2942]">
                    {usedMb.toFixed(2)} MB{' '}
                    <span className="text-xs font-bold text-[#3E4C59]">
                      / {capMb.toFixed(1)} MB ({currentCapGb} GB/ngày)
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-[#3E4C59] mt-0.5">
                    Còn lại hôm nay:{' '}
                    <span className="font-mono text-[#0F2942]">
                      {formatBytesCompact(snap.remainingBytes)}
                    </span>{' '}
                    · Ước tính 30 ngày:{' '}
                    <span className="font-mono text-emerald-700">
                      {snap.estimatedMonthlyGb.toFixed(2)} GB / 5.0 GB
                    </span>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-xl border text-xs font-extrabold shrink-0 ${
                    snap.economyMode
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  }`}
                >
                  {snap.percent.toFixed(1)}%
                </span>
              </div>

              {/* Progress bar with 85% Economy Marker */}
              <div className="space-y-1">
                <div className="relative h-4 rounded-full bg-slate-100 border border-[#071E12]/30 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${barColor}`}
                    style={{ width: `${Math.min(100, Math.max(snap.percent, snap.totalBytes > 0 ? 1.5 : 0))}%` }}
                  />
                  {/* 85% Economy threshold marker */}
                  <div
                    title={`Ngưỡng 85% tự bật Chế độ tiết kiệm (${economyMb.toFixed(1)} MB)`}
                    className="absolute top-0 bottom-0 w-0.5 bg-[#D9480F]"
                    style={{ left: '85%' }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-bold text-[#3E4C59]">
                  <span>0 MB</span>
                  <span className="text-[#D9480F]">
                    Ngưỡng tiết kiệm 85% ({economyMb.toFixed(0)} MB)
                  </span>
                  <span>Trần {capMb.toFixed(0)} MB</span>
                </div>
              </div>

              {/* Active Protection Status */}
              <div
                className={`rounded-xl px-3 py-2 border text-xs font-bold flex items-start gap-2 ${
                  snap.economyMode
                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                }`}
              >
                {snap.economyMode ? (
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                ) : (
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                )}
                <span>
                  {snap.economyMode
                    ? 'Đang bật Chế độ tiết kiệm: tạm dừng gửi ảnh xem trước Realtime; đáp án HTML, điểm số và chia sẻ WebRTC P2P (0 tốn data) vẫn đồng bộ bình thường.'
                    : 'Đang hoạt động tối ưu: Lưới 420×260 WebP (20s/lần), Phóng to 880×540 WebP (4s/lần), tính cả 600B JSON mỗi khung hình.'}
                </span>
              </div>
            </div>

            {/* Category Breakdown */}
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-2xl bg-white border-2 border-[#071E12] p-3">
                <div className="text-[11px] font-bold text-[#3E4C59]">Ảnh xem trước Realtime</div>
                <div className="text-sm font-mono font-extrabold text-[#0F2942] mt-0.5">
                  {formatBytesCompact(snap.frameBytes)}
                </div>
                <div className="text-[10px] text-[#3E4C59]">{snap.frameCount} khung hình đã gửi/nhận</div>
              </div>

              <div className="rounded-2xl bg-white border-2 border-[#071E12] p-3">
                <div className="text-[11px] font-bold text-[#3E4C59]">Đáp án, Điểm & Tín hiệu</div>
                <div className="text-sm font-mono font-extrabold text-[#0F2942] mt-0.5">
                  {formatBytesCompact(snap.signalBytes + snap.photoBytes)}
                </div>
                <div className="text-[10px] text-[#3E4C59]">
                  {snap.signalCount} gói · {snap.photoCount} ảnh bài làm (720px WebP)
                </div>
              </div>

              <div className="rounded-2xl bg-white border-2 border-[#071E12] p-3">
                <div className="text-[11px] font-bold text-[#3E4C59]">Truy vấn DB (14 ngày / 60s)</div>
                <div className="text-sm font-mono font-extrabold text-[#0F2942] mt-0.5">
                  {formatBytesCompact(snap.dbBytes)}
                </div>
                <div className="text-[10px] text-[#3E4C59]">{snap.dbCount} lượt đồng bộ</div>
              </div>

              <div className="rounded-2xl bg-[#E6F2FA] border-2 border-[#071E12] p-3">
                <div className="text-[11px] font-bold text-[#0F2942] flex items-center gap-1">
                  <Wifi className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Khung tiết kiệm được</span>
                </div>
                <div className="text-sm font-mono font-extrabold text-emerald-700 mt-0.5">
                  {snap.skippedDuplicateFrames + snap.skippedWebrtcFrames} khung
                </div>
                <div className="text-[10px] text-[#3E4C59]">
                  {snap.skippedDuplicateFrames} trùng ảnh · {snap.skippedWebrtcFrames} qua WebRTC P2P
                </div>
              </div>
            </div>

            {/* Daily Limit Selector (Safe range within 5GB/month) */}
            <div className="rounded-2xl bg-white border-2 border-[#071E12] p-3.5 space-y-2">
              <div className="text-xs font-extrabold text-[#0F2942]">
                Khoảng giới hạn Data trong ngày (an toàn gói miễn phí 5 GB/tháng):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CAP_PRESETS_GB.map((gb) => {
                  const active = Math.abs(currentCapGb - gb) < 0.005;
                  return (
                    <button
                      key={gb}
                      type="button"
                      onClick={() => dailyBandwidthGuard.setDailyCapGb(gb)}
                      className={`px-3 py-1.5 rounded-xl border-2 text-xs font-mono font-extrabold cursor-pointer ${
                        active
                          ? 'bg-[#0F2942] text-white border-[#071E12]'
                          : 'bg-[#FFF8EB] hover:bg-[#FFD233] text-[#0C2332] border-[#071E12]/40'
                      }`}
                    >
                      {gb.toFixed(2)} GB/ngày
                      {gb === 0.15 ? ' (Chuẩn)' : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleToggleManualEconomy}
                className={`px-3.5 py-2 rounded-xl border-2 border-[#071E12] text-xs font-extrabold cursor-pointer ${
                  snap.manualEconomyMode
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#FFD233] hover:bg-[#FFE066] text-[#0C2332]'
                }`}
              >
                {snap.manualEconomyMode ? 'Tắt chế độ tiết kiệm thủ công' : 'Bật chế độ tiết kiệm ngay'}
              </button>

              <button
                type="button"
                onClick={() => dailyBandwidthGuard.resetToday()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border-2 border-[#071E12] text-xs font-extrabold text-[#3E4C59] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Đặt lại bộ đếm hôm nay</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
