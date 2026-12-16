import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, Pencil } from 'lucide-react';
import { ScheduleSlot, WeeklyScheduleMap } from '../types';

interface WeeklyCalendarProps {
  schedules: WeeklyScheduleMap;
  isAdmin: boolean;
  onEditSchedule: () => void;
}

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const VIETNAMESE_WEEKDAYS = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
];

function getVietnamNow(): Date {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utc + 7 * 3600000);
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatVietnameseDate(d: Date): string {
  const weekday = VIETNAMESE_WEEKDAYS[d.getDay()];
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${weekday}, ${dd}/${mm}/${yyyy}`;
}

function parseTimeRangeToMinutes(timeStr: string): [number, number] | null {
  const matches = timeStr.match(/(\d{1,2}):(\d{2})/g);
  if (!matches || matches.length < 2) return null;
  const toMin = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  };
  return [toMin(matches[0]), toMin(matches[1])];
}

export const WeeklyCalendar: React.FC<WeeklyCalendarProps> = ({
  schedules,
  isAdmin,
  onEditSchedule,
}) => {
  const [vnNow, setVnNow] = useState<Date>(() => getVietnamNow());
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const t = getVietnamNow();
    return new Date(t.getFullYear(), t.getMonth(), t.getDate());
  });
  const [viewYear, setViewYear] = useState<number>(() => getVietnamNow().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => getVietnamNow().getMonth());

  useEffect(() => {
    const id = window.setInterval(() => {
      setVnNow(getVietnamNow());
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  const todayDate = useMemo(
    () => new Date(vnNow.getFullYear(), vnNow.getMonth(), vnNow.getDate()),
    [vnNow]
  );

  const isSelectedToday = isSameDay(selectedDate, todayDate);
  const currentMinutes = vnNow.getHours() * 60 + vnNow.getMinutes();
  const slots: ScheduleSlot[] = schedules[selectedDate.getDay()] || [];

  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    // Monday = 0 ... Sunday = 6
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;

    const cells: { date: Date; inCurrentMonth: boolean }[] = [];
    for (let i = 0; i < totalCells; i++) {
      const cellDate = new Date(viewYear, viewMonth, 1 - startOffset + i);
      cells.push({
        date: cellDate,
        inCurrentMonth: cellDate.getMonth() === viewMonth,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const t = getVietnamNow();
    const clean = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    setSelectedDate(clean);
    setViewYear(clean.getFullYear());
    setViewMonth(clean.getMonth());
  };

  const getSlotStatus = (slot: ScheduleSlot) => {
    if (selectedDate.getTime() > todayDate.getTime()) {
      return {
        label: 'Sắp diễn ra',
        badgeClass: 'bg-[#FFD233] text-[#0C2332] border-[#071E12]',
      };
    }
    if (selectedDate.getTime() < todayDate.getTime()) {
      return {
        label: 'Đã kết thúc',
        badgeClass: 'bg-slate-100 text-slate-500 border-slate-300',
      };
    }
    const range = parseTimeRangeToMinutes(slot.time);
    if (!range) return null;
    const [start, end] = range;
    if (currentMinutes >= start && currentMinutes <= end) {
      return {
        label: 'Đang học',
        badgeClass: 'bg-emerald-300 text-[#071E12] border-[#071E12]',
      };
    }
    if (currentMinutes < start) {
      return {
        label: 'Sắp diễn ra',
        badgeClass: 'bg-[#FFD233] text-[#0C2332] border-[#071E12]',
      };
    }
    return {
      label: 'Đã kết thúc',
      badgeClass: 'bg-slate-100 text-slate-500 border-slate-300',
    };
  };

  const formattedClock = vnNow.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <section className="rounded-3xl border-2 border-[#071E12] overflow-hidden shadow-[5px_5px_0px_#071E12] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Column: Day Schedule */}
      <div className="lg:col-span-5 bg-[#F4F9FD] p-5 sm:p-7 flex flex-col justify-between gap-6 border-b-2 lg:border-b-0 lg:border-r-2 border-[#071E12] text-[#0C2332]">
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#D9480F]">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono">{formattedClock} (GMT+7)</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F2942] mt-1">
                {isSelectedToday ? 'Lớp học hôm nay' : 'Lớp học theo ngày'}
              </h2>
              <p className="text-xs font-semibold text-[#3E4C59] mt-0.5">
                {formatVietnameseDate(selectedDate)}
              </p>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={onEditSchedule}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FFD233] hover:bg-[#FFE066] border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-xs font-extrabold text-[#0C2332] transition-colors cursor-pointer shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Sửa lịch</span>
              </button>
            )}
          </div>

          {slots.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white/80 p-6 text-center text-xs sm:text-sm text-[#3E4C59]">
              Không có ca học nào vào ngày <strong>{formatVietnameseDate(selectedDate)}</strong>.
            </div>
          ) : (
            <div className="space-y-3">
              {slots.map((slot, idx) => {
                const status = getSlotStatus(slot);
                return (
                  <div
                    key={`${selectedDate.getDay()}-${idx}`}
                    className="bg-white rounded-2xl border-2 border-[#071E12] shadow-[3px_3px_0px_#071E12] px-4 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-sm font-extrabold text-[#0F2942]">
                        {slot.time}
                      </div>
                      <div className="text-xs font-bold text-[#3E4C59] mt-0.5 truncate">
                        Lớp: {slot.classes.join(', ')}
                      </div>
                    </div>
                    {status && (
                      <span
                        className={`px-3 py-1 rounded-full border text-[11px] font-extrabold shrink-0 ${status.badgeClass}`}
                      >
                        {status.label}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs">
          <span className="font-medium text-[#3E4C59]">Tổng ca học trong ngày:</span>
          <span className="font-extrabold text-[#0F2942]">{slots.length} ca</span>
        </div>
      </div>

      {/* Right Column: Monthly Interactive Calendar */}
      <div className="lg:col-span-7 bg-[#FFF8EB] p-5 sm:p-7 text-[#0C2332]">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#D9480F]" />
            <h3 className="text-base sm:text-lg font-extrabold text-[#0F2942]">
              Tháng {viewMonth + 1}, {viewYear}
            </h3>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleJumpToday}
              className="px-3 py-1.5 rounded-lg bg-[#E6F2FA] hover:bg-[#FFD233] text-[#0F2942] text-xs font-extrabold transition-colors cursor-pointer"
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Tháng trước"
              className="w-8 h-8 rounded-lg bg-white hover:bg-[#E6F2FA] border border-slate-200 flex items-center justify-center text-[#0F2942] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Tháng sau"
              className="w-8 h-8 rounded-lg bg-white hover:bg-[#E6F2FA] border border-slate-200 flex items-center justify-center text-[#0F2942] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 text-center mb-2">
          {WEEKDAY_HEADERS.map((label) => (
            <div key={label} className="text-xs font-bold text-[#3E4C59] py-1">
              {label}
            </div>
          ))}
        </div>

        {/* Month Grid */}
        <div className="grid grid-cols-7 gap-y-1.5 gap-x-1 text-center">
          {calendarDays.map(({ date, inCurrentMonth }) => {
            const isSelected = isSameDay(date, selectedDate);
            const isToday = isSameDay(date, todayDate);
            const hasClass = (schedules[date.getDay()] || []).length > 0;

            return (
              <button
                key={date.toISOString()}
                type="button"
                onClick={() => {
                  setSelectedDate(date);
                  if (!inCurrentMonth) {
                    setViewYear(date.getFullYear());
                    setViewMonth(date.getMonth());
                  }
                }}
                className={`mx-auto w-11 sm:w-14 h-12 sm:h-13 rounded-2xl flex flex-col items-center justify-center transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#0B2228] text-white border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12]'
                    : inCurrentMonth
                    ? `text-[#0C2332] hover:bg-white ${
                        isToday ? 'ring-2 ring-[#FF6B00]/50 bg-white/70' : ''
                      }`
                    : 'text-slate-400 hover:bg-white/60'
                }`}
              >
                <span className="text-sm font-extrabold leading-none">{date.getDate()}</span>
                <span
                  className={`mt-1.5 w-1.5 h-1.5 rounded-full ${
                    hasClass
                      ? isSelected || inCurrentMonth
                        ? 'bg-[#FF5722]'
                        : 'bg-[#FF5722]/40'
                      : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
