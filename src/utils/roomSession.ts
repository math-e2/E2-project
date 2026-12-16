import { Participant, PracticeRoom } from '../types';

export const ROOM_AUTO_CLOSE_MINUTES = 15;
export const ROOM_AUTO_CLOSE_MS = ROOM_AUTO_CLOSE_MINUTES * 60 * 1000;

export function isParticipantInActiveSession(
  participant: Participant,
  room: PracticeRoom | null | undefined
): boolean {
  if (!participant || participant.status === 'removed') return false;
  if (!room) return true;
  if (room.status === 'closed') return false;

  const roomCodeUpper = (room.roomCode || '').trim().toUpperCase();
  const tokenUpper = (participant.sessionTokenHash || '').trim().toUpperCase();

  // New session-tagged participants: must match the exact active roomCode
  if (tokenUpper && tokenUpper !== 'SESSION_OK' && roomCodeUpper) {
    return tokenUpper === roomCodeUpper;
  }

  // Legacy untagged rows ('session_ok'): only valid if joined after the room was opened
  if (room.openedAt) {
    const openedMs = Date.parse(room.openedAt);
    const joinedMs = Date.parse(participant.joinedAt || '');
    if (Number.isFinite(openedMs) && Number.isFinite(joinedMs)) {
      return joinedMs >= openedMs - 5000;
    }
  }

  return true;
}

const CLOSED_CODES_STORAGE_KEY = 'sparkle_closed_room_codes_v1';
const CLOSED_CODE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type RoomCloseReason = 'manual' | 'auto_15m' | 'rotated';

export interface ClosedRoomCodeRecord {
  roomCode: string;
  closedAt: number;
  reason: RoomCloseReason;
  roomId?: string;
  teacherId?: string;
  teacherName?: string;
  replacedByCode?: string;
}

export function getRoomAutoCloseAtMs(room: PracticeRoom | null | undefined): number | null {
  if (!room || room.status !== 'open') return null;

  if (room.autoCloseAt) {
    const parsed = Date.parse(room.autoCloseAt);
    if (Number.isFinite(parsed)) return parsed;
  }

  if (room.openedAt) {
    const opened = Date.parse(room.openedAt);
    if (Number.isFinite(opened)) return opened + ROOM_AUTO_CLOSE_MS;
  }

  if (room.createdAt) {
    const created = Date.parse(room.createdAt);
    if (Number.isFinite(created)) return created + ROOM_AUTO_CLOSE_MS;
  }

  return null;
}

export function getRoomRemainingMs(room: PracticeRoom | null | undefined, nowMs = Date.now()): number {
  const closeAt = getRoomAutoCloseAtMs(room);
  if (closeAt === null) return 0;
  return Math.max(0, closeAt - nowMs);
}

export function isRoomAutoExpired(room: PracticeRoom | null | undefined, nowMs = Date.now()): boolean {
  if (!room || room.status !== 'open') return false;
  const closeAt = getRoomAutoCloseAtMs(room);
  if (closeAt === null) return false;
  return nowMs >= closeAt;
}

export function formatCountdownMmSs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function readClosedCodeMap(): Record<string, ClosedRoomCodeRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CLOSED_CODES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ClosedRoomCodeRecord>;
    if (!parsed || typeof parsed !== 'object') return {};
    const now = Date.now();
    const cleaned: Record<string, ClosedRoomCodeRecord> = {};
    for (const [key, rec] of Object.entries(parsed)) {
      if (rec && typeof rec.closedAt === 'number' && now - rec.closedAt < CLOSED_CODE_TTL_MS) {
        cleaned[key.toUpperCase()] = rec;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function writeClosedCodeMap(map: Record<string, ClosedRoomCodeRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(map)
      .sort((a, b) => (b[1]?.closedAt || 0) - (a[1]?.closedAt || 0))
      .slice(0, 200);
    localStorage.setItem(CLOSED_CODES_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota errors
  }
}

export function markRoomCodeClosed(
  roomCode: string,
  reason: RoomCloseReason,
  meta?: {
    roomId?: string;
    teacherId?: string;
    teacherName?: string;
    replacedByCode?: string;
  }
): void {
  const code = String(roomCode || '').trim().toUpperCase();
  if (!code) return;
  const map = readClosedCodeMap();
  map[code] = {
    roomCode: code,
    closedAt: Date.now(),
    reason,
    roomId: meta?.roomId,
    teacherId: meta?.teacherId,
    teacherName: meta?.teacherName,
    replacedByCode: meta?.replacedByCode?.trim().toUpperCase(),
  };
  writeClosedCodeMap(map);

  // Immediately clear any saved student session for this invalidated room code on this device
  try {
    sessionStorage.removeItem(`sparkle_stu_${code}`);
  } catch {
    // Ignore
  }
}

export function getClosedRoomCodeRecord(roomCode: string): ClosedRoomCodeRecord | null {
  const code = String(roomCode || '').trim().toUpperCase();
  if (!code) return null;
  const map = readClosedCodeMap();
  return map[code] || null;
}

export function clearClosedRoomCode(roomCode: string): void {
  const code = String(roomCode || '').trim().toUpperCase();
  if (!code) return;
  const map = readClosedCodeMap();
  if (code in map) {
    delete map[code];
    writeClosedCodeMap(map);
  }
}

export function generateUniqueRoomCode(
  lessonNum: number,
  roomNumber: number,
  excludeCodes: Iterable<string> = []
): string {
  const blocked = new Set<string>(Object.keys(readClosedCodeMap()));
  for (const c of excludeCodes) {
    const norm = String(c || '').trim().toUpperCase();
    if (norm) blocked.add(norm);
  }

  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const tag = Number(roomNumber) === 5 ? 'G' : `R${roomNumber}`;

  for (let attempt = 0; attempt < 30; attempt++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const candidate = `B${lessonNum}${tag}-${suffix}`;
    if (!blocked.has(candidate)) {
      return candidate;
    }
  }

  const fallbackSuffix = Date.now().toString(36).slice(-4).toUpperCase();
  return `B${lessonNum}${tag}-${fallbackSuffix}`;
}
