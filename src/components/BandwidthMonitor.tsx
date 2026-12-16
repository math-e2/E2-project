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
    ? 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
    : snap.percent >= 65
    ? 'bg-[#FCE9D6] text-[#9A3C09] border-[#F3A85B]/50 hover:bg-[#F9DCBE]'
    : 'bg-white hover:bg-[#F4EEE7] text-[#222220] border-[#E6DDD3]';

  const barColor = snap.economyMode
    ? 'bg-rose-500'
    : snap.percent >= 65
    ? 'bg-[#C24E0E]'
    : 'bg-[#4C7A49]';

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
        className={`inline-flex items-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-[0_2px_8px_rgba(38,32,26,0.03)] ${
          variant === 'header' ? 'px-2.5 py-1.5' : 'px-3 py-1.5'
        } ${statusTone}`}
      >
        <Gauge className="w-3.5 h-3.5 shrink-0 text-[#C24E0E]" />
        <span className="font-mono tabular-nums">
          {formatBytesCompact(snap.totalBytes)} / {capMb.toFixed(0)}MB
        </span>
        {snap.economyMode && (
          <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-rose-200/70 text-[10px]">
            Tiết kiệm
          </span>
        )}
      </button>

      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[135] bg-[#222220]/45 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#FAF7F3] text-[#222220] rounded-3xl border border-[#E6DDD3] p-5 sm:p-6 shadow-[0_18px_48px_rgba(38,32,26,0.16)] space-y-4"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold tracking-wide text-[#C24E0E]">
                  Giám sát băng thông · {snap.dateKey}
                </div>
                <h3 className="text-lg font-bold text-[#222220] flex items-center gap-2 mt-0.5">
                  <Activity className="w-5 h-5 text-[#C24E0E]" />
                  <span>Data sử dụng trong ngày</span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 rounded-xl bg-white border border-[#E6DDD3] text-[#6E665E] hover:text-[#222220] hover:bg-[#F4EEE7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Daily Limit Progress Card */}
            <div className="rounded-2xl bg-white border border-[#E6DDD3] p-4 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <div className="text-2xl font-mono font-bold text-[#222220] tabular-nums">
                    {usedMb.toFixed(2)} MB{' '}
                    <span className="text-xs font-medium text-[#6E665E]">
                      / {capMb.toFixed(1)} MB ({currentCapGb} GB/ngày)
                    </span>
                  </div>
                  <div className="text-[11px] font-medium text-[#6E665E] mt-0.5">
                    Còn lại hôm nay:{' '}
                    <span className="font-mono font-semibold text-[#222220]">
                      {formatBytesCompact(snap.remainingBytes)}
                    </span>{' '}
                    · Ước tính 30 ngày:{' '}
                    <span className="font-mono font-semibold text-[#3B5E3A]">
                      {snap.estimatedMonthlyGb.toFixed(2)} GB / 5.0 GB
                    </span>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-xl text-xs font-semibold shrink-0 tabular-nums ${
                    snap.economyMode
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : 'bg-[#DFE7DB] text-[#355A34]'
                  }`}
                >
                  {snap.percent.toFixed(1)}%
                </span>
              </div>

              {/* Progress bar with 85% Economy Marker */}
              <div className="space-y-1">
                <div className="relative h-3 rounded-full bg-[#EFE8DF] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 rounded-full ${barColor}`}
                    style={{ width: `${Math.min(100, Math.max(snap.percent, snap.totalBytes > 0 ? 1.5 : 0))}%` }}
                  />
                  <div
                    title={`Ngưỡng 85% tự bật Chế độ tiết kiệm (${economyMb.toFixed(1)} MB)`}
                    className="absolute top-0 bottom-0 w-0.5 bg-[#C24E0E]"
                    style={{ left: '85%' }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-medium text-[#6E665E]">
                  <span>0 MB</span>
                  <span className="text-[#C24E0E] font-semibold">
                    Ngưỡng tiết kiệm 85% ({economyMb.toFixed(0)} MB)
                  </span>
                  <span>Trần {capMb.toFixed(0)} MB</span>
                </div>
              </div>

              {/* Active Protection Status */}
              <div
                className={`rounded-xl px-3 py-2.5 border text-xs font-medium flex items-start gap-2 ${
                  snap.economyMode
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : 'bg-[#EEF3EB] border-[#D2DFCD] text-[#2F4F2E]'
                }`}
              >
                {snap.economyMode ? (
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                ) : (
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#3B5E3A]" />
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
              <div className="rounded-2xl bg-white border border-[#E6DDD3] p-3">
                <div className="text-[11px] font-medium text-[#6E665E]">Ảnh xem trước Realtime</div>
                <div className="text-sm font-mono font-bold text-[#222220] mt-0.5 tabular-nums">
                  {formatBytesCompact(snap.frameBytes)}
                </div>
                <div className="text-[10px] text-[#9A9086]">{snap.frameCount} khung hình đã gửi/nhận</div>
              </div>

              <div className="rounded-2xl bg-white border border-[#E6DDD3] p-3">
                <div className="text-[11px] font-medium text-[#6E665E]">Đáp án, Điểm &amp; Tín hiệu</div>
                <div className="text-sm font-mono font-bold text-[#222220] mt-0.5 tabular-nums">
                  {formatBytesCompact(snap.signalBytes + snap.photoBytes)}
                </div>
                <div className="text-[10px] text-[#9A9086]">
                  {snap.signalCount} gói · {snap.photoCount} ảnh bài làm (720px WebP)
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-[#E6DDD3] p-3">
                <div className="text-[11px] font-medium text-[#6E665E]">Truy vấn DB (14 ngày / 60s)</div>
                <div className="text-sm font-mono font-bold text-[#222220] mt-0.5 tabular-nums">
                  {formatBytesCompact(snap.dbBytes)}
                </div>
                <div className="text-[10px] text-[#9A9086]">{snap.dbCount} lượt đồng bộ</div>
              </div>

              <div className="rounded-2xl bg-[#F4EEE7] border border-[#E6DDD3] p-3">
                <div className="text-[11px] font-medium text-[#222220] flex items-center gap-1">
                  <Wifi className="w-3.5 h-3.5 text-[#3B5E3A]" />
                  <span>Khung tiết kiệm được</span>
                </div>
                <div className="text-sm font-mono font-bold text-[#355A34] mt-0.5 tabular-nums">
                  {snap.skippedDuplicateFrames + snap.skippedWebrtcFrames} khung
                </div>
                <div className="text-[10px] text-[#6E665E]">
                  {snap.skippedDuplicateFrames} trùng ảnh · {snap.skippedWebrtcFrames} qua WebRTC P2P
                </div>
              </div>
            </div>

            {/* Daily Limit Selector */}
            <div className="rounded-2xl bg-white border border-[#E6DDD3] p-3.5 space-y-2">
              <div className="text-xs font-semibold text-[#222220]">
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
                      className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-semibold cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#C24E0E] text-white border-[#C24E0E]'
                          : 'bg-[#FAF7F3] hover:bg-[#FCE9D6] text-[#222220] border-[#E6DDD3]'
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
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                  snap.manualEconomyMode
                    ? 'bg-[#3B5E3A] text-white'
                    : 'bg-[#FCE9D6] hover:bg-[#F9DCBE] text-[#9A3C09] border border-[#F3A85B]/45'
                }`}
              >
                {snap.manualEconomyMode ? 'Tắt chế độ tiết kiệm thủ công' : 'Bật chế độ tiết kiệm ngay'}
              </button>

              <button
                type="button"
                onClick={() => dailyBandwidthGuard.resetToday()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F4EEE7] border border-[#DDD4C9] text-xs font-semibold text-[#6E665E] cursor-pointer"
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
