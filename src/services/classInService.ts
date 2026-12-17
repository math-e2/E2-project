import { ScheduleSlot, WeeklyScheduleMap } from '../types';
import { realtimeService } from './storageService';

export interface ClassInStatus {
  configured: boolean;
  apiHost: string;
  hasDefaultCourses: boolean;
}

export interface ClassInSyncedLesson {
  dayOfWeek: number;
  time: string;
  className: string;
  courseId: string;
  classId: string;
  classInUrl?: string;
}

export function sanitizeClassInUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'classin:'
    ) {
      return trimmed;
    }
  } catch {
    // Reject malformed URLs
  }
  return null;
}

export function buildClassInInviteUrl(courseId?: string | null): string | null {
  const clean = (courseId || '').trim();
  if (!/^\d{5,24}$/.test(clean)) return null;
  return `https://www.classin.com/s/a/?cid=${clean}`;
}

export function parseClassInInput(raw?: string | null): {
  url: string | null;
  courseId: string | null;
} {
  if (!raw || typeof raw !== 'string') return { url: null, courseId: null };
  const trimmed = raw.trim();
  if (!trimmed) return { url: null, courseId: null };

  // Pure numeric ClassIn ID (e.g. 316827215)
  if (/^\d{5,24}$/.test(trimmed)) {
    return {
      url: buildClassInInviteUrl(trimmed),
      courseId: trimmed,
    };
  }

  // Extract first URL from pasted ClassIn invite message (e.g. "https://www.classin.com/s/a/?cid=316827215 hoặc sao chép...")
  const urlMatch = trimmed.match(/(?:https?:\/\/|classin:\/\/)[^\s"'<>]+/i);
  if (urlMatch) {
    const safeUrl = sanitizeClassInUrl(urlMatch[0]);
    if (safeUrl) {
      let extractedId: string | null = null;
      try {
        const parsed = new URL(safeUrl);
        const cid = parsed.searchParams.get('cid') || parsed.searchParams.get('courseId');
        if (cid && /^\d{5,24}$/.test(cid.trim())) {
          extractedId = cid.trim();
        }
      } catch {
        // Ignore
      }
      return { url: safeUrl, courseId: extractedId };
    }
  }

  return { url: null, courseId: null };
}

async function fetchClassInApi<T>(
  endpoint: string,
  options: { method?: 'GET' | 'POST'; body?: Record<string, unknown> } = {}
): Promise<{ ok: boolean; data?: T; error?: string; needsSetup?: boolean }> {
  const token = await realtimeService.getSupabaseAccessToken();
  if (!token) {
    return { ok: false, error: 'Vui lòng đăng nhập tài khoản giáo viên trước khi kết nối ClassIn.' };
  }

  try {
    const res = await fetch(endpoint, {
      method: options.method || 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        needsSetup: true,
        error:
          'Chế độ đồng bộ ClassIn Open API chưa kích hoạt. Bạn hãy dán trực tiếp link mời hoặc ID lớp ClassIn (vd: 316827215) vào từng ca học để mở nhanh 1 chạm.',
      };
    }
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || json.ok === false) {
      return {
        ok: false,
        error: typeof json.error === 'string' ? json.error : `Lỗi kết nối ClassIn (HTTP ${res.status}).`,
        needsSetup: Boolean(json.needsSetup),
      };
    }
    return { ok: true, data: json as unknown as T };
  } catch {
    return {
      ok: false,
      needsSetup: true,
      error:
        'Chế độ đồng bộ ClassIn Open API chưa kích hoạt. Bạn hãy dán trực tiếp link mời hoặc ID lớp ClassIn vào từng ca học.',
    };
  }
}

export async function getClassInApiStatus(): Promise<{
  ok: boolean;
  status?: ClassInStatus;
  error?: string;
}> {
  const res = await fetchClassInApi<ClassInStatus>('/api/classin/status', { method: 'GET' });
  if (!res.ok || !res.data) return { ok: false, error: res.error };
  return { ok: true, status: res.data };
}

export async function requestClassInLaunchLink(params: {
  courseId: string;
  classId?: string;
  telephone: string;
  deviceType?: '1' | '2' | '3';
}): Promise<{ ok: boolean; launchUrl?: string; error?: string }> {
  const res = await fetchClassInApi<{ launchUrl?: string }>('/api/classin/launch-link', {
    method: 'POST',
    body: {
      courseId: params.courseId.trim(),
      classId: params.classId?.trim() || '',
      telephone: params.telephone.trim(),
      deviceType: params.deviceType || '1',
    },
  });
  if (!res.ok) return { ok: false, error: res.error };
  const safeUrl = sanitizeClassInUrl(res.data?.launchUrl);
  if (!safeUrl) {
    return { ok: false, error: 'Đường dẫn mở lớp từ ClassIn không hợp lệ.' };
  }
  return { ok: true, launchUrl: safeUrl };
}

export async function syncScheduleFromClassIn(
  courseIds: string[]
): Promise<{
  ok: boolean;
  items?: ClassInSyncedLesson[];
  warnings?: string[];
  error?: string;
  needsSetup?: boolean;
}> {
  const res = await fetchClassInApi<{
    items?: ClassInSyncedLesson[];
    warnings?: string[];
  }>('/api/classin/sync-schedule', {
    method: 'POST',
    body: { courseIds },
  });
  if (!res.ok) {
    return { ok: false, error: res.error, needsSetup: res.needsSetup };
  }
  return {
    ok: true,
    items: Array.isArray(res.data?.items) ? res.data.items : [],
    warnings: Array.isArray(res.data?.warnings) ? res.data.warnings : undefined,
  };
}

export function extractCourseIdsFromSchedule(schedules: WeeklyScheduleMap): string[] {
  const ids = new Set<string>();
  Object.values(schedules).forEach((list) => {
    (list || []).forEach((slot) => {
      const cid = (slot.classInCourseId || '').trim();
      if (/^\d{1,24}$/.test(cid)) ids.add(cid);
    });
  });
  return Array.from(ids);
}

export function mergeClassInItemsIntoSchedule(
  current: WeeklyScheduleMap,
  items: ClassInSyncedLesson[]
): WeeklyScheduleMap {
  const next: WeeklyScheduleMap = {};
  [0, 1, 2, 3, 4, 5, 6].forEach((d) => {
    next[d] = [...(current[d] || [])];
  });

  items.forEach((item) => {
    const day = item.dayOfWeek;
    if (day < 0 || day > 6) return;
    const list = next[day] || [];
    const existingIdx = list.findIndex(
      (s) =>
        (item.classId && s.classInClassId === item.classId) ||
        (s.classInCourseId === item.courseId && s.time === item.time)
    );
    const syncedSlot: ScheduleSlot = {
      time: item.time,
      classes: [item.className],
      classInCourseId: item.courseId,
      classInClassId: item.classId || undefined,
      classInUrl: sanitizeClassInUrl(item.classInUrl) || undefined,
      syncedFromClassIn: true,
    };

    if (existingIdx >= 0) {
      const prev = list[existingIdx];
      list[existingIdx] = {
        ...prev,
        time: syncedSlot.time,
        classes: prev.classes.length > 0 ? prev.classes : syncedSlot.classes,
        classInCourseId: syncedSlot.classInCourseId || prev.classInCourseId,
        classInClassId: syncedSlot.classInClassId || prev.classInClassId,
        classInUrl: syncedSlot.classInUrl || prev.classInUrl,
        syncedFromClassIn: true,
      };
    } else {
      list.push(syncedSlot);
    }
    next[day] = list;
  });

  return next;
}
