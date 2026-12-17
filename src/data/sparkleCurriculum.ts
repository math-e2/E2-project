import {
  BuiltinQuestion,
  Lesson,
  MaterialFormat,
  MaterialItem,
  MaterialType,
  SandboxMode,
  Topic,
  UDSCItem,
  UDSCSectionGroup,
  UserAccount,
  WeeklyScheduleMap,
} from '../types';

export const PRESET_ACCOUNTS: UserAccount[] = [
  { id: 'admin_sparkle', name: 'Quản trị viên (Admin)', initials: 'AD', role: 'admin', status: 'active' },
  { id: 'teacher_trang', name: 'Cô Tràng', initials: 'CT', role: 'teacher', status: 'active' },
  { id: 'teacher_duc', name: 'Thầy Đức', initials: 'TĐ', role: 'teacher', status: 'active' },
  { id: 'teacher_trung', name: 'Thầy Trung', initials: 'TT', role: 'teacher', status: 'active' },
  { id: 'teacher_vy', name: 'Cô Vy', initials: 'CV', role: 'teacher', status: 'active' },
  { id: 'teacher_man', name: 'Thầy Mẫn', initials: 'TM', role: 'teacher', status: 'active' },
  { id: 'teacher_long', name: 'Thầy Long', initials: 'TL', role: 'teacher', status: 'active' },
];

export const DEFAULT_WEEKLY_LESSONS: number[] = [50, 51, 52];

export const DEFAULT_WEEKLY_SCHEDULE: WeeklyScheduleMap = {
  1: [{ time: '18:00 – 19:30', classes: ['F6.M1', 'F6.M2'] }],
  2: [
    {
      time: '18:30 – 19:45',
      classes: ['C6.A3'],
      teacher: 'Cô Tràng',
      classInCourseId: '316827215',
      classInUrl: 'https://www.classin.com/s/a/?cid=316827215',
    },
    {
      time: '18:30 – 19:45',
      classes: ['C6.E'],
      teacher: 'Thầy Đức',
      classInCourseId: '316827489',
      classInUrl: 'https://www.classin.com/s/a/?cid=316827489',
    },
    {
      time: '20:00 – 21:15',
      classes: ['C6.J'],
      teacher: 'Thầy Đức',
      classInCourseId: '316827607',
      classInUrl: 'https://www.classin.com/s/a/?cid=316827607',
    },
    { time: '18:00 – 19:30', classes: ['F6.M3'] },
    { time: '19:45 – 21:15', classes: ['F6.M4'] },
  ],
  3: [
    {
      time: '18:30 – 19:45',
      classes: ['C6.D'],
      teacher: 'Thầy Trung',
      classInCourseId: '316827965',
      classInUrl: 'https://www.classin.com/s/a/?cid=316827965',
    },
    {
      time: '20:00 – 21:15',
      classes: ['C6.A'],
      teacher: 'Thầy Long',
      classInCourseId: '316827757',
      classInUrl: 'https://www.classin.com/s/a/?cid=316827757',
    },
    {
      time: '20:00 – 21:15',
      classes: ['C6.F'],
      teacher: 'Cô Thảo',
      classInCourseId: '316828133',
      classInUrl: 'https://www.classin.com/s/a/?cid=316828133',
    },
    { time: '18:00 – 19:30', classes: ['F6.M1', 'F6.M2'] },
  ],
  4: [
    {
      time: '18:30 – 19:45',
      classes: ['C6.A3'],
      teacher: 'Cô Tràng',
      classInCourseId: '316827215',
      classInUrl: 'https://www.classin.com/s/a/?cid=316827215',
    },
    {
      time: '18:30 – 19:45',
      classes: ['C6.E'],
      teacher: 'Thầy Đức',
      classInCourseId: '316827489',
      classInUrl: 'https://www.classin.com/s/a/?cid=316827489',
    },
    {
      time: '20:00 – 21:15',
      classes: ['C6.J'],
      teacher: 'Thầy Đức',
      classInCourseId: '316827607',
      classInUrl: 'https://www.classin.com/s/a/?cid=316827607',
    },
    { time: '18:00 – 19:30', classes: ['F6.M3'] },
    { time: '19:45 – 21:15', classes: ['F6.M4'] },
  ],
  5: [
    {
      time: '18:30 – 19:45',
      classes: ['C6.D'],
      teacher: 'Thầy Trung',
      classInCourseId: '316827965',
      classInUrl: 'https://www.classin.com/s/a/?cid=316827965',
    },
    {
      time: '20:00 – 21:15',
      classes: ['C6.A'],
      teacher: 'Thầy Long',
      classInCourseId: '316827757',
      classInUrl: 'https://www.classin.com/s/a/?cid=316827757',
    },
    {
      time: '20:00 – 21:15',
      classes: ['C6.F'],
      teacher: 'Cô Thảo',
      classInCourseId: '316828133',
      classInUrl: 'https://www.classin.com/s/a/?cid=316828133',
    },
    { time: '18:00 – 19:30', classes: ['F6.M5'] },
  ],
  6: [
    {
      time: '14:00 – 15:15',
      classes: ['C6.G'],
      teacher: 'Cô Tràng',
      classInCourseId: '316828433',
      classInUrl: 'https://www.classin.com/s/a/?cid=316828433',
    },
    {
      time: '15:30 – 16:45',
      classes: ['C6.A2'],
      teacher: 'Cô Tràng',
      classInCourseId: '316828621',
      classInUrl: 'https://www.classin.com/s/a/?cid=316828621',
    },
    { time: '08:30 – 10:00', classes: ['F6.S1', 'F6.S2'] },
    { time: '14:00 – 15:30', classes: ['F6.S3'] },
  ],
  0: [
    {
      time: '14:00 – 15:15',
      classes: ['C6.G'],
      teacher: 'Cô Tràng',
      classInCourseId: '316828433',
      classInUrl: 'https://www.classin.com/s/a/?cid=316828433',
    },
    {
      time: '15:30 – 16:45',
      classes: ['C6.A2'],
      teacher: 'Cô Tràng',
      classInCourseId: '316828621',
      classInUrl: 'https://www.classin.com/s/a/?cid=316828621',
    },
    { time: '08:30 – 10:00', classes: ['F6.S4'] },
  ],
};

export const TOPICS: Topic[] = [
  {
    id: 'topic-1',
    code: 'Chủ đề 1',
    title: 'Hình có trục đối xứng và tâm đối xứng',
    shortDesc: 'Nhận diện trục đối xứng, tâm đối xứng và luyện tập ứng dụng trong hình học phẳng.',
    lessons: [
      { num: 47, title: 'Trục đối xứng' },
      { num: 48, title: 'Tâm đối xứng' },
      { num: 49, title: 'Luyện tập chung Hình có trục đối xứng, tâm đối xứng' },
    ],
  },
  {
    id: 'topic-2',
    code: 'Chủ đề 2',
    title: 'Biểu thức và tìm x',
    shortDesc: 'Tính giá trị biểu thức, tìm x có dấu ngoặc, ôn tập số học, hình học và kiểm tra số 3.',
    lessons: [
      { num: 50, title: 'Tính giá trị của biểu thức và Tìm x' },
      { num: 51, title: 'Tìm x có liên quan đến dấu ngoặc' },
      { num: 52, title: 'Ôn tập 3a (Số học)' },
      { num: 53, title: 'Ôn tập 3b (Hình học)' },
      { num: 54, title: 'Bài Kiểm Tra Số 3 (đề thi thử cuối kì) và Sửa bài' },
    ],
  },
  {
    id: 'topic-3',
    code: 'Chủ đề 3',
    title: 'Phân số và hỗn số',
    shortDesc: 'Mở rộng, so sánh, các phép tính cộng trừ nhân chia phân số, hỗn số và toán đố.',
    lessons: [
      { num: 55, title: 'Mở rộng phân số & Phân số bằng nhau' },
      { num: 56, title: 'So sánh và Sắp xếp các phân số' },
      { num: 57, title: 'Phép cộng trừ của phân số dương' },
      { num: 58, title: 'Phép nhân chia của phân số dương' },
      { num: 59, title: 'Giới thiệu và So sánh Phân số và Hỗn số có tử âm' },
      { num: 60, title: 'Cộng trừ phân số và hỗn số (1)' },
      { num: 61, title: 'Cộng trừ phân số và hỗn số (2)' },
      { num: 62, title: 'Phép nhân và chia phân số và hỗn số' },
      { num: 63, title: 'Toán đố liên quan đến làm bằng nhau' },
    ],
  },
  {
    id: 'topic-4',
    code: 'Chủ đề 4',
    title: 'Hình học cơ bản',
    shortDesc: 'Điểm, đường thẳng, tia, trung điểm đoạn thẳng, góc và tính góc trong hình vuông, hình chữ nhật.',
    lessons: [
      { num: 64, title: 'Điểm, Đường thẳng và Tia' },
      { num: 65, title: 'Trung điểm của đoạn thẳng' },
      { num: 66, title: 'Góc và Số đo góc' },
      { num: 67, title: 'Tìm góc trong một hình vuông, hình chữ nhật' },
    ],
  },
  {
    id: 'topic-5',
    code: 'Chủ đề 5',
    title: 'Số thập phân và tỉ số phần trăm',
    shortDesc: 'Số thập phân âm, chuyển đổi, các phép tính, bài toán tỉ số phần trăm và kiểm tra số 4.',
    lessons: [
      { num: 68, title: 'Giới thiệu số thập phân âm, làm tròn số' },
      { num: 69, title: 'Chuyển đổi giữa phân số, hỗn số, số thập phân và phần trăm' },
      { num: 70, title: 'Các phép tính với số thập phân (1)' },
      { num: 71, title: 'Các phép tính với số thập phân (2)' },
      { num: 72, title: 'Tỉ số phần trăm của một số' },
      { num: 73, title: 'Bài toán liên quan đến tỉ số phần trăm (1)' },
      { num: 74, title: 'Bài toán liên quan đến tỉ số phần trăm (2)' },
      { num: 75, title: 'Ôn tập 4' },
      { num: 76, title: 'Bài kiểm tra số 4 (đề thi thử giữa kì) và sửa bài' },
    ],
  },
  {
    id: 'topic-6',
    code: 'Chủ đề 6',
    title: 'Dữ liệu và xác suất',
    shortDesc: 'Thu thập, phân loại dữ liệu, biểu đồ tranh, biểu đồ cột, cột kép và xác suất thực nghiệm.',
    lessons: [
      { num: 77, title: 'Thu thập và phân loại dữ liệu' },
      { num: 78, title: 'Bảng dữ liệu và biểu đồ tranh' },
      { num: 79, title: 'Biểu đồ cột' },
      { num: 80, title: 'Biểu đồ cột kép' },
      { num: 81, title: 'Mô hình xác suất đơn giản' },
      { num: 82, title: 'Xác suất thực nghiệm' },
      { num: 83, title: 'Xác suất của biến cố đơn (1)' },
      { num: 84, title: 'Xác suất của biến cố đơn (2)' },
    ],
  },
  {
    id: 'topic-7',
    code: 'Chủ đề 7',
    title: 'Ôn tập và toán tư duy',
    shortDesc: 'Luyện tập tổng hợp cuối kì, đề thi thử và các chuyên đề toán tư duy Gà & Thỏ, Sudoku.',
    lessons: [
      { num: 85, title: 'Luyện tập về Phân số và Hỗn số (1)' },
      { num: 86, title: 'Luyện tập về Phân số và Hỗn số (2)' },
      { num: 87, title: 'Luyện tập về Số thập phân, Tỉ số phần trăm (1)' },
      { num: 88, title: 'Luyện tập về Số thập phân, Tỉ số phần trăm (2)' },
      { num: 89, title: 'Luyện tập về hình học và xác suất' },
      { num: 90, title: 'Bài kiểm tra số 5 (đề thi thử cuối kì) và Sửa bài' },
      { num: 91, title: 'Luyện tập về toán tìm x và Làm đề thi thử' },
      { num: 92, title: 'Luyện tập về biểu đồ và Làm đề thi thử' },
      { num: 93, title: 'Toán tư duy: Gà và Thỏ' },
      { num: 94, title: 'Toán tư duy: Giải đố sudoku và Tổng kết' },
    ],
  },
];

export const ALL_LESSONS: Lesson[] = TOPICS.flatMap((topic) =>
  topic.lessons.map((lesson) => ({
    id: `lesson-${lesson.num}`,
    num: lesson.num,
    title: lesson.title,
    fullTitle: `Bài ${lesson.num} - ${lesson.title}`,
    topicId: topic.id,
    topicCode: topic.code,
    topicTitle: topic.title,
    rooms: [1, 2, 3, 4],
  }))
);

export const UDSC_SECTIONS: UDSCSectionGroup[] = [
  {
    key: 'lesson',
    label: 'Lesson',
    items: [
      { key: 'lesson_title_stage', label: 'Tên bài học', kind: 'title_stage' },
      {
        key: 'lesson_warmup',
        label: 'Intro / Khởi động trí não',
        kind: 'materials',
        materialType: 'lecture',
        surface: 'blue',
        includeSectionKeys: ['lesson_intro', 'lesson_warmup'],
      },
    ],
  },
  {
    key: 'udsc1',
    label: 'UDSC 1',
    items: [
      { key: 'udsc1_intro', label: 'Intro', kind: 'materials', materialType: 'lecture', surface: 'white' },
      { key: 'udsc1_task', label: 'Nhiệm vụ 1', kind: 'materials', materialType: 'lecture', surface: 'blue' },
      { key: 'udsc1_practice', label: 'Practice Room 1', kind: 'practice_room', roomNumber: 1 },
      { key: 'udsc1_game', label: 'Game 1', kind: 'game_slot', materialType: 'lecture', udscNum: 1 },
    ],
  },
  {
    key: 'udsc2',
    label: 'UDSC 2',
    items: [
      { key: 'udsc2_intro', label: 'Intro', kind: 'materials', materialType: 'lecture', surface: 'white' },
      { key: 'udsc2_task', label: 'Nhiệm vụ 2', kind: 'materials', materialType: 'lecture', surface: 'blue' },
      { key: 'udsc2_practice', label: 'Practice Room 2', kind: 'practice_room', roomNumber: 2 },
      { key: 'udsc2_game', label: 'Game 2', kind: 'game_slot', materialType: 'lecture', udscNum: 2 },
    ],
  },
  {
    key: 'udsc3',
    label: 'UDSC 3',
    items: [
      { key: 'udsc3_intro', label: 'Intro', kind: 'materials', materialType: 'lecture', surface: 'white' },
      { key: 'udsc3_task', label: 'Nhiệm vụ 3', kind: 'materials', materialType: 'lecture', surface: 'blue' },
      { key: 'udsc3_practice', label: 'Practice Room 3', kind: 'practice_room', roomNumber: 3 },
      { key: 'udsc3_game', label: 'Game 3', kind: 'game_slot', materialType: 'lecture', udscNum: 3 },
    ],
  },
  {
    key: 'udsc4',
    label: 'UDSC 4',
    items: [
      { key: 'udsc4_intro', label: 'Intro', kind: 'materials', materialType: 'lecture', surface: 'white' },
      { key: 'udsc4_task', label: 'Nhiệm vụ 4', kind: 'materials', materialType: 'lecture', surface: 'blue' },
      { key: 'udsc4_practice', label: 'Practice Room 4', kind: 'practice_room', roomNumber: 4 },
      { key: 'udsc4_game', label: 'Game 4', kind: 'game_slot', materialType: 'lecture', udscNum: 4 },
    ],
  },
  {
    key: 'btvn',
    label: 'BTVN & Bonus',
    items: [
      { key: 'btvn_homework', label: 'Bài tập về nhà', kind: 'homework' },
      { key: 'btvn_bonus', label: 'Bonus Game Room', kind: 'bonus' },
    ],
  },
];

export function getLessonById(lessonId: string | null | undefined): Lesson | null {
  if (!lessonId) return null;
  return ALL_LESSONS.find((l) => l.id === lessonId) || null;
}

export function getSectionItem(sectionKey: string): UDSCItem {
  for (const group of UDSC_SECTIONS) {
    const found = group.items.find((i) => i.key === sectionKey);
    if (found) return found;
  }
  return UDSC_SECTIONS[0].items[0];
}

export function getMaterialTypeLabel(type: MaterialType | string, roomNumber?: number | null): string {
  if (type === 'lecture') return 'Bài giảng';
  if (type === 'homework') return 'Bài tập về nhà';
  if (type === 'game' || Number(roomNumber) === 5) return 'Game Room (Phòng Trò Chơi)';
  if (type === 'exercise') return `Practice Room ${roomNumber || ''}`.trim();
  return 'Học liệu';
}

export function buildStudentRoomUrl(code: string): string {
  try {
    const url = new URL(window.location.href);
    return `${url.origin}${url.pathname}?student_room=1&code=${encodeURIComponent(code)}`;
  } catch {
    return `?student_room=1&code=${encodeURIComponent(code)}`;
  }
}

export function detectMaterialFormat(input = ''): MaterialFormat {
  const s = String(input).toLowerCase();
  if (/\.(html|htm)(\?|#|$)/.test(s)) return 'html';
  if (/\.(pptx|ppt)(\?|#|$)/.test(s) || s.includes('presentation') || s.includes('slides')) return 'pptx';
  if (/\.pdf(\?|#|$)/.test(s)) return 'pdf';
  if (/\.(docx|doc)(\?|#|$)/.test(s) || s.includes('document')) return 'docx';
  if (/\.(xlsx|xls)(\?|#|$)/.test(s) || s.includes('spreadsheets')) return 'xlsx';
  if (/\.(jpg|jpeg|png|svg|webp|gif)(\?|#|$)/.test(s)) return 'image';
  if (/\.(mp4|webm|mov)(\?|#|$)/.test(s) || s.includes('youtube.com') || s.includes('youtu.be')) return 'video';
  return 'other';
}

export const MATH_E2_HOME_ROOT = 'https://math-e2.github.io/home';

export function getMaterialSectionKey(mat: {
  id?: string;
  sectionKey?: string;
  materialType?: MaterialType | string;
}): string {
  if (!mat) return 'lesson_intro';
  if (mat.sectionKey) return mat.sectionKey;
  const m = String(mat.id || '').match(/^mat_sec_([a-z0-9_]+)__/i);
  if (m) return m[1];
  if (mat.materialType === 'homework') return 'btvn_homework';
  return 'lesson_intro';
}

export function getBaseRoomKey(lessonId: string, roomNumber: number): string {
  return `${lessonId}__r${roomNumber}`;
}

export function extractBaseRoomKey(roomId: string | null | undefined): string {
  if (!roomId) return '';
  const parts = String(roomId).split('__');
  return parts.length >= 2 ? `${parts[0]}__${parts[1]}` : String(roomId);
}

export function getFormatBadgeMeta(format: MaterialFormat | 'quiz' | string) {
  const map: Record<string, { label: string; badge: string; iconText: string }> = {
    html: { label: 'HTML tương tác', badge: 'bg-sky-50 text-sky-700 border-sky-200', iconText: 'HTML' },
    pptx: { label: 'PowerPoint', badge: 'bg-orange-50 text-orange-700 border-orange-200', iconText: 'PPT' },
    pdf: { label: 'PDF', badge: 'bg-rose-50 text-rose-700 border-rose-200', iconText: 'PDF' },
    docx: { label: 'Word', badge: 'bg-blue-50 text-blue-700 border-blue-200', iconText: 'DOC' },
    xlsx: { label: 'Excel', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', iconText: 'XLS' },
    image: { label: 'Hình ảnh', badge: 'bg-violet-50 text-violet-700 border-violet-200', iconText: 'IMG' },
    video: { label: 'Video', badge: 'bg-amber-50 text-amber-800 border-amber-200', iconText: 'VID' },
    game_embed: { label: 'Game nhúng trực tiếp', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200', iconText: 'GAME' },
    game_newtab: { label: 'Game mở tab mới', badge: 'bg-purple-50 text-purple-700 border-purple-200', iconText: 'GAME' },
    quiz: { label: 'Trắc nghiệm tương tác', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200', iconText: 'QUIZ' },
    other: { label: 'Liên kết / Tài liệu', badge: 'bg-slate-100 text-slate-700 border-slate-200', iconText: 'LINK' },
  };
  return map[format] || map.other;
}

export function sanitizeMaterialUrl(input = ''): string {
  const s = String(input || '').trim();
  const mdIdx = s.indexOf('](http');
  if (mdIdx > 0) return s.slice(0, mdIdx);
  const encIdx = s.indexOf('%5D%28http');
  if (encIdx > 0) return s.slice(0, encIdx);
  return s;
}

export function normalizeMaterialInputUrl(input = ''): string {
  const s = sanitizeMaterialUrl(input);
  if (!s) return '';
  if (/^(blob:|data:)/i.test(s)) return s;
  if (/^https?:\/\//i.test(s)) {
    if (s.startsWith(MATH_E2_HOME_ROOT + '/')) {
      return '/' + s.slice(MATH_E2_HOME_ROOT.length + 1);
    }
    return s;
  }
  if (s.startsWith('./')) return '/' + s.slice(2).replace(/^\/+/, '');
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  const firstSegment = s.split('/')[0];
  const isFileExt = /\.(html|htm|pdf|pptx|ppt|docx|doc|xlsx|xls|png|jpg|jpeg|svg|webp|mp4|webm|zip)$/i.test(
    firstSegment
  );
  if (!isFileExt && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(firstSegment)) {
    return 'https://' + s;
  }
  return '/' + s.replace(/^\/+/, '');
}

const LOCAL_APP_ASSET_RE =
  /^\/(assets|pwa-|icon\.svg|apple-touch-icon|favicon|manifest|sw\.js|registerSW\.js)/i;

const LEGACY_SPA_HOST_RE = /^(myproject-e2\.vercel\.app|localhost|127\.0\.0\.1)$/i;

export function resolveRuntimeUrl(input = ''): string {
  const s = sanitizeMaterialUrl(input);
  if (!s) return '';
  if (/^(blob:|data:)/i.test(s)) return s;

  // Handle absolute URLs that accidentally point to the current SPA origin or legacy Vercel SPA host
  if (/^(https?:|\/\/)/i.test(s)) {
    try {
      const parsed = new URL(s.startsWith('//') ? `https:${s}` : s);
      const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      const isCurrentAppHost = Boolean(currentOrigin) && parsed.origin === currentOrigin;
      const isLegacySpaHost = LEGACY_SPA_HOST_RE.test(parsed.hostname);

      if ((isCurrentAppHost || isLegacySpaHost) && parsed.pathname && parsed.pathname !== '/') {
        if (LOCAL_APP_ASSET_RE.test(parsed.pathname)) {
          return `${parsed.pathname}${parsed.search}${parsed.hash}`;
        }
        const strippedPath = parsed.pathname.replace(/^\/home(?=\/)/i, '');
        return `${MATH_E2_HOME_ROOT}${strippedPath}${parsed.search}${parsed.hash}`;
      }
      return parsed.href;
    } catch {
      return s;
    }
  }

  const clean = s.startsWith('./')
    ? '/' + s.slice(2).replace(/^\/+/, '')
    : s.startsWith('/')
    ? s
    : '/' + s.replace(/^\/+/, '');

  // Local PWA/app assets stay root-relative; legacy Sparkle lesson/exercise HTML files live on math-e2.github.io/home
  if (LOCAL_APP_ASSET_RE.test(clean)) {
    return clean;
  }

  const stripped = clean.replace(/^\/home(?=\/)/i, '');
  return `${MATH_E2_HOME_ROOT}${stripped}`;
}

export function resolveMaterialUrl(input = ''): string {
  return resolveRuntimeUrl(input);
}

export function generateRoomCode(lessonNum: number, roomNumber: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  const tag = Number(roomNumber) === 5 ? 'G' : `R${roomNumber}`;
  return `B${lessonNum}${tag}-${suffix}`;
}

export function getSandboxForTopic(topicId: string): SandboxMode {
  switch (topicId) {
    case 'topic-1':
    case 'topic-4':
      return 'geometry';
    case 'topic-2':
    case 'topic-7':
      return 'number-line';
    case 'topic-3':
    case 'topic-5':
      return 'fractions';
    default:
      return 'prime-factor';
  }
}

export const BUILTIN_QUESTIONS_BY_TOPIC: Record<string, BuiltinQuestion[]> = {
  'topic-1': [
    {
      id: 't1-q1',
      type: 'choice',
      prompt: 'Hình nào dưới đây vừa có trục đối xứng, vừa có tâm đối xứng?',
      options: ['Hình thoi', 'Hình thang cân', 'Tam giác đều', 'Hình bình hành không phải hình thoi'],
      correctAnswer: 'Hình thoi',
      hint: 'Kiểm tra cả hai đường chéo (trục đối xứng) và giao điểm hai đường chéo (tâm đối xứng).',
      explanation: 'Hình thoi có 2 trục đối xứng là 2 đường chéo và tâm đối xứng là giao điểm 2 đường chéo.',
    },
    {
      id: 't1-q2',
      type: 'input',
      prompt: 'Hình lục giác đều có bao nhiêu trục đối xứng?',
      correctAnswer: '6',
      hint: 'Gồm 3 đường chéo chính nối đỉnh đối diện và 3 đường nối trung điểm cặp cạnh đối.',
      explanation: 'Hình lục giác đều có đúng 6 trục đối xứng.',
    },
  ],
  'topic-2': [
    {
      id: 't2-q1',
      type: 'input',
      prompt: 'Tìm số nguyên x biết: 15 - (x + 7) = -4',
      correctAnswer: '12',
      hint: 'Chuyển vế hoặc bỏ ngoặc cẩn thận: 15 - x - 7 = -4 ⇒ 8 - x = -4.',
      explanation: '8 - x = -4 ⇒ x = 8 - (-4) = 12.',
    },
    {
      id: 't2-q2',
      type: 'input',
      prompt: 'Tính giá trị biểu thức: 2 · 5^2 - 18 : 3^2',
      correctAnswer: '48',
      hint: 'Thực hiện lũy thừa trước: 5^2 = 25 và 3^2 = 9.',
      explanation: '2 · 25 - 18 : 9 = 50 - 2 = 48.',
    },
    {
      id: 't2-q3',
      type: 'choice',
      prompt: 'Tìm x biết: 3 · (x - 4) + 12 = 27',
      options: ['x = 9', 'x = 5', 'x = 13', 'x = 7'],
      correctAnswer: 'x = 9',
      hint: '3 · (x - 4) = 27 - 12 = 15.',
      explanation: '3 · (x - 4) = 15 ⇒ x - 4 = 5 ⇒ x = 9.',
    },
  ],
  'topic-3': [
    {
      id: 't3-q1',
      type: 'choice',
      prompt: 'Phân số tối giản của (-24)/36 là:',
      options: ['-2/3', '2/3', '-4/6', '-3/2'],
      correctAnswer: '-2/3',
      hint: 'Chia cả tử và mẫu cho ƯCLN(24, 36) = 12.',
      explanation: '(-24 : 12) / (36 : 12) = -2/3.',
    },
    {
      id: 't3-q2',
      type: 'choice',
      prompt: 'Kết quả của phép tính (-2)/3 + 5/6 là:',
      options: ['1/6', '3/9', '-1/6', '7/6'],
      correctAnswer: '1/6',
      hint: 'Quy đồng mẫu chung là 6: (-2)/3 = (-4)/6.',
      explanation: '(-4)/6 + 5/6 = 1/6.',
    },
  ],
  'topic-4': [
    {
      id: 't4-q1',
      type: 'input',
      prompt: 'Cho điểm M là trung điểm đoạn thẳng AB dài 14cm. Tính độ dài AM (cm).',
      correctAnswer: '7',
      hint: 'Trung điểm chia đoạn thẳng thành 2 phần bằng nhau: AM = AB / 2.',
      explanation: 'AM = 14 / 2 = 7 (cm).',
    },
    {
      id: 't4-q2',
      type: 'choice',
      prompt: 'Góc có số đo bằng 90° gọi là:',
      options: ['Góc vuông', 'Góc nhọn', 'Góc tù', 'Góc bẹt'],
      correctAnswer: 'Góc vuông',
      hint: 'Nhọn < 90°, Vuông = 90°, Tù > 90° và < 180°, Bẹt = 180°.',
      explanation: 'Góc có số đo bằng 90° là góc vuông.',
    },
  ],
  'topic-5': [
    {
      id: 't5-q1',
      type: 'input',
      prompt: 'Một chiếc ba lô giá 250.000đ được giảm giá 20%. Số tiền được giảm là bao nhiêu nghìn đồng? (chỉ nhập số)',
      correctAnswer: '50',
      hint: 'Tính 20% của 250 = 250 · 20 / 100.',
      explanation: '250 · 20% = 50 (nghìn đồng).',
    },
    {
      id: 't5-q2',
      type: 'choice',
      prompt: 'Số thập phân 0,75 viết dưới dạng phân số tối giản là:',
      options: ['3/4', '75/100', '7/5', '4/5'],
      correctAnswer: '3/4',
      hint: '0,75 = 75/100, chia cả tử và mẫu cho 25.',
      explanation: '75/100 = 3/4.',
    },
  ],
  'topic-6': [
    {
      id: 't6-q1',
      type: 'choice',
      prompt: 'Tung một đồng xu cân đối 20 lần thấy có 11 lần xuất hiện mặt Sấp (S). Xác suất thực nghiệm xuất hiện mặt S là:',
      options: ['11/20', '9/20', '1/2', '11/9'],
      correctAnswer: '11/20',
      hint: 'Xác suất thực nghiệm = Số lần xuất hiện biến cố / Tổng số lần thử.',
      explanation: '11 / 20 = 11/20 = 55%.',
    },
  ],
  'topic-7': [
    {
      id: 't7-q1',
      type: 'input',
      prompt: 'Vừa gà vừa thỏ có tổng cộng 10 con và 28 chân. Hỏi có bao nhiêu con thỏ?',
      correctAnswer: '4',
      hint: 'Giả sử 10 con đều là gà thì có 20 chân. Số chân thừa là 28 - 20 = 8 chân.',
      explanation: 'Mỗi con thỏ hơn gà 2 chân nên số thỏ là (28 - 20) / 2 = 4 con.',
    },
  ],
};

export function getBuiltinMaterialsForLesson(_lesson: Lesson): MaterialItem[] {
  return [];
}
