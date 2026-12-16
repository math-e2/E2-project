// Supabase Free Plan monthly quotas (aligned with dashboard limits)
export const SUPABASE_FREE_EGRESS_GB = 5;
export const SUPABASE_FREE_MESSAGES_MONTHLY = 2_000_000;
export const SUPABASE_FREE_PEAK_CONNECTIONS = 200;

// Target classroom workload: 3 teachers/day × 10 students/teacher, max 300 student-sessions/month
export const TARGET_DAILY_TEACHERS = 3;
export const TARGET_STUDENTS_PER_TEACHER = 10;
export const TARGET_PEAK_CONNECTIONS =
  TARGET_DAILY_TEACHERS * (1 + TARGET_STUDENTS_PER_TEACHER); // 33 / 200 (16.5%)
export const TARGET_MONTHLY_STUDENTS = 300;

// Safe per-teacher daily cap: 45 MB/GV/ngày × 3 GV = 135 MB/ngày (~4.0 GB/tháng < 5 GB Free Plan)
export const DEFAULT_DAILY_CAP_MB = 45;
export const DEFAULT_DAILY_CAP_BYTES = DEFAULT_DAILY_CAP_MB * 1024 * 1024;
// Safe per-teacher daily Realtime message cap: 15,000 msg/GV/ngày × 3 GV × 30 ngày = 1.35M < 2M
export const DEFAULT_DAILY_MSG_CAP = 15_000;

export const ECONOMY_THRESHOLD_RATIO = 0.8;
export const JSON_ENVELOPE_OVERHEAD_BYTES = 600;

const STORAGE_KEY = 'sparkle_daily_bandwidth_guard_v2';
const CAP_STORAGE_KEY = 'sparkle_daily_bandwidth_cap_mb_v2';

export type BandwidthCategory = 'frame' | 'signal' | 'db' | 'photo';

export interface DailyBandwidthState {
  dateKey: string;
  totalBytes: number;
  frameBytes: number;
  frameCount: number;
  signalBytes: number;
  signalCount: number;
  dbBytes: number;
  dbCount: number;
  photoBytes: number;
  photoCount: number;
  skippedDuplicateFrames: number;
  skippedWebrtcFrames: number;
  manualEconomyMode: boolean;
  dailyCapBytes: number;
}

export interface BandwidthSnapshot extends DailyBandwidthState {
  ratio: number;
  percent: number;
  realtimeMessagesToday: number;
  dailyMsgCap: number;
  messageRatio: number;
  messagePercent: number;
  economyMode: boolean;
  hardCapReached: boolean;
  remainingBytes: number;
  estimatedMonthlyGb: number; // This teacher × 30 days
  estimatedSystemMonthlyGb: number; // 3 teachers × 30 days
  estimatedSystemMonthlyMessages: number; // 3 teachers × 30 days
  estimated300StudentsGb: number; // Extrapolated for 300 student-sessions/month
  peakConnectionsTarget: number;
}

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadCapBytes(): number {
  try {
    const raw = localStorage.getItem(CAP_STORAGE_KEY);
    if (raw) {
      const mb = Number(raw);
      if (Number.isFinite(mb) && mb >= 25 && mb <= 155) {
        return Math.round(mb * 1024 * 1024);
      }
    }
  } catch {
    // Ignore
  }
  return DEFAULT_DAILY_CAP_BYTES;
}

function createFreshState(capBytes?: number): DailyBandwidthState {
  return {
    dateKey: getTodayDateKey(),
    totalBytes: 0,
    frameBytes: 0,
    frameCount: 0,
    signalBytes: 0,
    signalCount: 0,
    dbBytes: 0,
    dbCount: 0,
    photoBytes: 0,
    photoCount: 0,
    skippedDuplicateFrames: 0,
    skippedWebrtcFrames: 0,
    manualEconomyMode: false,
    dailyCapBytes: capBytes ?? loadCapBytes(),
  };
}

class DailyBandwidthGuard {
  private state: DailyBandwidthState;
  private listeners = new Set<(snap: BandwidthSnapshot) => void>();
  private persistTimer: number | null = null;

  constructor() {
    this.state = this.loadState();
  }

  private loadState(): DailyBandwidthState {
    const today = getTodayDateKey();
    const capBytes = loadCapBytes();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DailyBandwidthState>;
        if (parsed && parsed.dateKey === today) {
          return {
            ...createFreshState(capBytes),
            ...parsed,
            dailyCapBytes: capBytes,
          };
        }
      }
    } catch {
      // Ignore corrupt storage
    }
    return createFreshState(capBytes);
  }

  private ensureToday(): void {
    const today = getTodayDateKey();
    if (this.state.dateKey !== today) {
      this.state = createFreshState(this.state.dailyCapBytes);
      this.schedulePersist();
    }
  }

  private schedulePersist(): void {
    if (typeof window === 'undefined') return;
    if (this.persistTimer !== null) return;
    this.persistTimer = window.setTimeout(() => {
      this.persistTimer = null;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch {
        // Ignore quota errors
      }
    }, 1200);
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((cb) => {
      try {
        cb(snap);
      } catch {
        // Ignore listener error
      }
    });
  }

  getSnapshot(): BandwidthSnapshot {
    this.ensureToday();
    const cap = Math.max(1, this.state.dailyCapBytes);
    const ratio = this.state.totalBytes / cap;
    const percent = Math.min(100, Math.round(ratio * 1000) / 10);

    // Each realtime send/receive counts toward Supabase's 2M/month Realtime Messages quota
    const realtimeMessagesToday =
      this.state.frameCount + this.state.signalCount + this.state.photoCount;
    const dailyMsgCap = DEFAULT_DAILY_MSG_CAP;
    const messageRatio = realtimeMessagesToday / dailyMsgCap;
    const messagePercent = Math.min(100, Math.round(messageRatio * 1000) / 10);

    const economyMode =
      this.state.manualEconomyMode ||
      ratio >= ECONOMY_THRESHOLD_RATIO ||
      messageRatio >= ECONOMY_THRESHOLD_RATIO;
    const hardCapReached = ratio >= 1 || messageRatio >= 1;
    const remainingBytes = Math.max(0, cap - this.state.totalBytes);

    const gbDivisor = 1024 * 1024 * 1024;
    const estimatedMonthlyGb = (this.state.totalBytes * 30) / gbDivisor;
    const estimatedSystemMonthlyGb =
      (this.state.totalBytes * TARGET_DAILY_TEACHERS * 30) / gbDivisor;
    const estimatedSystemMonthlyMessages =
      realtimeMessagesToday * TARGET_DAILY_TEACHERS * 30;
    // 1 teacher handles ~10 students/day; 300 student-sessions/month = 30 teacher-class-sessions
    const estimated300StudentsGb =
      (this.state.totalBytes * (TARGET_MONTHLY_STUDENTS / TARGET_STUDENTS_PER_TEACHER)) /
      gbDivisor;

    return {
      ...this.state,
      ratio,
      percent,
      realtimeMessagesToday,
      dailyMsgCap,
      messageRatio,
      messagePercent,
      economyMode,
      hardCapReached,
      remainingBytes,
      estimatedMonthlyGb,
      estimatedSystemMonthlyGb,
      estimatedSystemMonthlyMessages,
      estimated300StudentsGb,
      peakConnectionsTarget: TARGET_PEAK_CONNECTIONS,
    };
  }

  subscribe(cb: (snap: BandwidthSnapshot) => void): () => void {
    this.listeners.add(cb);
    cb(this.getSnapshot());
    return () => {
      this.listeners.delete(cb);
    };
  }

  isEconomyMode(): boolean {
    return this.getSnapshot().economyMode;
  }

  canSendPreviewFrame(): boolean {
    const snap = this.getSnapshot();
    return !snap.economyMode && !snap.hardCapReached;
  }

  estimatePayloadBytes(payload: unknown, includeEnvelope = true): number {
    let rawBytes = 0;
    try {
      if (typeof payload === 'string') {
        rawBytes = payload.length;
      } else if (payload !== undefined && payload !== null) {
        rawBytes = JSON.stringify(payload).length;
      }
    } catch {
      rawBytes = 1024;
    }
    return rawBytes + (includeEnvelope ? JSON_ENVELOPE_OVERHEAD_BYTES : 0);
  }

  recordTraffic(
    category: BandwidthCategory,
    payloadBytes: number,
    includeEnvelope = true
  ): BandwidthSnapshot {
    this.ensureToday();
    const bytes =
      Math.max(0, Math.round(payloadBytes)) +
      (includeEnvelope ? JSON_ENVELOPE_OVERHEAD_BYTES : 0);

    this.state.totalBytes += bytes;
    if (category === 'frame') {
      this.state.frameBytes += bytes;
      this.state.frameCount += 1;
    } else if (category === 'photo') {
      this.state.photoBytes += bytes;
      this.state.photoCount += 1;
    } else if (category === 'db') {
      this.state.dbBytes += bytes;
      this.state.dbCount += 1;
    } else {
      this.state.signalBytes += bytes;
      this.state.signalCount += 1;
    }

    this.schedulePersist();
    this.emit();
    return this.getSnapshot();
  }

  recordSkippedFrame(reason: 'duplicate' | 'webrtc'): void {
    this.ensureToday();
    if (reason === 'duplicate') {
      this.state.skippedDuplicateFrames += 1;
    } else {
      this.state.skippedWebrtcFrames += 1;
    }
    this.schedulePersist();
    this.emit();
  }

  setManualEconomyMode(enabled: boolean): void {
    this.ensureToday();
    this.state.manualEconomyMode = enabled;
    this.schedulePersist();
    this.emit();
  }

  setDailyCapMb(mb: number): void {
    const clamped = Math.min(155, Math.max(25, Math.round(Number(mb) || DEFAULT_DAILY_CAP_MB)));
    const bytes = clamped * 1024 * 1024;
    this.state.dailyCapBytes = bytes;
    try {
      localStorage.setItem(CAP_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore
    }
    this.schedulePersist();
    this.emit();
  }

  setDailyCapGb(gb: number): void {
    this.setDailyCapMb(Math.round((Number(gb) || 0.045) * 1024));
  }

  resetToday(): void {
    this.state = createFreshState(this.state.dailyCapBytes);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore
    }
    this.emit();
  }
}

export const dailyBandwidthGuard = new DailyBandwidthGuard();

export function formatBytesCompact(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${Math.max(0, Math.round(bytes))} B`;
}
