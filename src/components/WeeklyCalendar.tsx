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
        badgeClass: 'bg-[#FCE9D6] text-[#9A3C09] border-[#F3A85B]/45',
      };
    }
    if (selectedDate.getTime() < todayDate.getTime()) {
      return {
        label: 'Đã kết thúc',
        badgeClass: 'bg-[#F4EEE7] text-[#6E665E] border-[#E6DDD3]',
      };
    }
    const range = parseTimeRangeToMinutes(slot.time);
    if (!range) return null;
    const [start, end] = range;
    if (currentMinutes >= start && currentMinutes <= end) {
      return {
        label: 'Đang học',
        badgeClass: 'bg-[#EEF3EB] text-[#355A34] border-[#355A34]/25',
      };
    }
    if (currentMinutes < start) {
      return {
        label: 'Sắp diễn ra',
        badgeClass: 'bg-[#FCE9D6] text-[#9A3C09] border-[#F3A85B]/45',
      };
    }
    return {
      label: 'Đã kết thúc',
      badgeClass: 'bg-[#F4EEE7] text-[#6E665E] border-[#E6DDD3]',
    };
  };

  const formattedClock = vnNow.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <section className="rounded-3xl border border-[#E6DDD3] overflow-hidden shadow-[0_6px_24px_rgba(38,32,26,0.05)] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Column: Day Schedule */}
      <div className="lg:col-span-5 bg-[#F4EEE7] p-5 sm:p-7 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r border-[#E6DDD3] text-[#222220]">
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#C24E0E]">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono tabular-nums">{formattedClock} (GMT+7)</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#222220] mt-1">
                {isSelectedToday ? 'Lớp học hôm nay' : 'Lớp học theo ngày'}
              </h2>
              <p className="text-xs font-medium text-[#6E665E] mt-0.5">
                {formatVietnameseDate(selectedDate)}
              </p>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={onEditSchedule}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#FAF7F3] border border-[#DDD4C9] text-xs font-semibold text-[#222220] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5 text-[#C24E0E]" />
                <span>Sửa lịch</span>
              </button>
            )}
          </div>

          {slots.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DDD4C9] bg-[#FAF7F3]/80 p-6 text-center text-xs sm:text-sm text-[#6E665E]">
              Không có ca học nào vào ngày <strong className="text-[#222220]">{formatVietnameseDate(selectedDate)}</strong>.
            </div>
          ) : (
            <div className="space-y-3">
              {slots.map((slot, idx) => {
                const status = getSlotStatus(slot);
                return (
                  <div
                    key={`${selectedDate.getDay()}-${idx}`}
                    className="bg-[#FAF7F3] rounded-2xl border border-[#E6DDD3] shadow-[0_2px_10px_rgba(38,32,26,0.03)] px-4 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-sm font-bold text-[#222220] tabular-nums">
                        {slot.time}
                      </div>
                      <div className="text-xs font-medium text-[#6E665E] mt-0.5 truncate">
                        Lớp: <span className="font-semibold text-[#222220]">{slot.classes.join(', ')}</span>
                      </div>
                    </div>
                    {status && (
                      <span
                        className={`px-3 py-1 rounded-full border text-[11px] font-semibold shrink-0 whitespace-nowrap ${status.badgeClass}`}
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

        <div className="pt-4 border-t border-[#E6DDD3] flex items-center justify-between text-xs">
          <span className="font-medium text-[#6E665E]">Tổng ca học trong ngày:</span>
          <span className="font-bold text-[#222220] tabular-nums">{slots.length} ca</span>
        </div>
      </div>

      {/* Right Column: Monthly Interactive Calendar */}
      <div className="lg:col-span-7 bg-[#FAF7F3] p-5 sm:p-7 text-[#222220]">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#C24E0E]" />
            <h3 className="text-base sm:text-lg font-extrabold text-[#222220]">
              Tháng {viewMonth + 1}, {viewYear}
            </h3>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleJumpToday}
              className="px-3 py-1.5 rounded-xl bg-[#FCE9D6] hover:bg-[#F9DCBE] text-[#9A3C09] text-xs font-semibold transition-colors cursor-pointer"
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Tháng trước"
              className="w-8 h-8 rounded-xl bg-white hover:bg-[#F4EEE7] border border-[#E6DDD3] flex items-center justify-center text-[#222220] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Tháng sau"
              className="w-8 h-8 rounded-xl bg-white hover:bg-[#F4EEE7] border border-[#E6DDD3] flex items-center justify-center text-[#222220] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 text-center mb-2">
          {WEEKDAY_HEADERS.map((label) => (
            <div key={label} className="text-xs font-semibold text-[#9A9086] py-1">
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
                    ? 'bg-[#222220] text-white shadow-[0_6px_16px_rgba(34,34,32,0.18)]'
                    : inCurrentMonth
                    ? `text-[#222220] hover:bg-white ${
                        isToday ? 'ring-2 ring-[#C24E0E]/45 bg-[#FCE9D6]/50' : ''
                      }`
                    : 'text-[#C1B7AC] hover:bg-white/60'
                }`}
              >
                <span className="text-sm font-bold leading-none tabular-nums">{date.getDate()}</span>
                <span
                  className={`mt-1.5 w-1.5 h-1.5 rounded-full ${
                    hasClass
                      ? isSelected
                        ? 'bg-[#F3A85B]'
                        : inCurrentMonth
                        ? 'bg-[#C24E0E]'
                        : 'bg-[#C24E0E]/35'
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
