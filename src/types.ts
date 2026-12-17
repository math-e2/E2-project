export type AccountRole = 'admin' | 'teacher';

export interface UserAccount {
  id: string;
  name: string;
  initials: string;
  role: AccountRole;
  status: 'active' | 'inactive' | 'locked';
  email?: string;
}

export interface AuthState {
  teacherId: string;
  authenticated: boolean;
  email?: string;
  isSupabaseSession?: boolean;
}

export interface SupabaseTeacherRow {
  id: string;
  user_id: string;
  display_title?: string;
  full_name: string;
  username?: string;
  email: string;
  role?: AccountRole;
  avatar_initials?: string;
  status: 'active' | 'locked';
  created_at?: string;
  source?: 'profiles' | 'teachers' | 'both';
}

export interface ActivityLogItem {
  id: string;
  actor_id?: string;
  actor_name: string;
  actor_role: string;
  action_type: string;
  target_type?: string | null;
  target_id?: string | null;
  details?: Record<string, unknown>;
  created_at: string;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  bucket: string;
}

export interface ScheduleSlot {
  time: string;
  classes: string[];
  teacher?: string;
  room?: string;
  type?: string;
  classInUrl?: string;
  classInCourseId?: string;
  classInClassId?: string;
  classInTeacherPhone?: string;
  syncedFromClassIn?: boolean;
}

export type WeeklyScheduleMap = Record<number, ScheduleSlot[]>;

export interface TopicLessonStub {
  num: number;
  title: string;
}

export interface Topic {
  id: string;
  code: string;
  title: string;
  shortDesc: string;
  lessons: TopicLessonStub[];
}

export interface Lesson {
  id: string;
  num: number;
  title: string;
  fullTitle: string;
  topicId: string;
  topicCode: string;
  topicTitle: string;
  rooms: number[];
}

export type SectionItemKind =
  | 'title_stage'
  | 'materials'
  | 'practice_room'
  | 'game_slot'
  | 'homework'
  | 'bonus';

export type MaterialType = 'lecture' | 'homework' | 'exercise' | 'game';

export interface UDSCItem {
  key: string;
  label: string;
  kind: SectionItemKind;
  materialType?: MaterialType;
  surface?: 'white' | 'blue';
  includeSectionKeys?: string[];
  roomNumber?: number;
  udscNum?: number;
}

export interface UDSCSectionGroup {
  key: string;
  label: string;
  items: UDSCItem[];
}

export type MaterialFormat =
  | 'html'
  | 'pptx'
  | 'pdf'
  | 'docx'
  | 'xlsx'
  | 'image'
  | 'video'
  | 'game_embed'
  | 'game_newtab'
  | 'other';

export interface MaterialItem {
  id: string;
  lessonId: string;
  sectionKey?: string;
  materialType: MaterialType;
  title: string;
  description?: string;
  format: MaterialFormat;
  sourceType: 'file' | 'link' | 'game_embed' | 'game_newtab' | 'builtin';
  blobKey?: string | null;
  url: string;
  htmlContent?: string;
  size?: number;
  updatedAt: string;
}

export interface HomeworkMeta {
  note: string;
  dueDate: string;
  updatedAt: string;
}

export interface PracticeRoom {
  id: string;
  lessonId: string;
  roomNumber: number;
  teacherId: string;
  teacherName?: string;
  roomCode: string;
  status: 'draft' | 'open' | 'closed';
  allowRejoin: boolean;
  createdAt?: string | null;
  openedAt?: string | null;
  closedAt?: string | null;
  autoCloseAt?: string | null;
}

export interface BuiltinQuestion {
  id: string;
  prompt: string;
  type: 'choice' | 'input';
  options?: string[];
  correctAnswer: string;
  hint: string;
  explanation: string;
}

export interface ExerciseItem {
  id: string;
  roomId: string;
  title: string;
  url: string;
  format: MaterialFormat | 'quiz';
  answerKey: string;
  maxScore: number;
  sourceType: 'file' | 'link' | 'builtin';
  blobKey?: string | null;
  questions?: BuiltinQuestion[];
  updatedAt: string;
}

export interface Participant {
  id: string;
  roomId: string;
  studentId: string;
  studentName: string;
  sessionTokenHash?: string;
  status: 'active' | 'submitted' | 'graded' | 'removed';
  joinedAt: string;
  lastSeenAt: string;
  removedAt?: string | null;
  latestCanvasUrl?: string;
  latestIframeUrl?: string;
  latestPhotoUrl?: string;
  liveExerciseTitle?: string;
  livePhotos?: Record<string, string>;
  liveDrafts?: Record<string, { text: string; updatedAt?: string }>;
  liveFields?: Record<string, string>;
  liveActivity?: Array<{ type: string; label: string; time?: string }>;
  deviceMode?: string;
  screenStatus?: string;
  bonusPoints?: number;
}

export interface SubmissionAnswerData {
  text?: string;
  textAnswer?: string;
  photoDataUrl?: string | null;
  canvasDataUrl?: string;
  iframeSnapshotUrl?: string;
  liveFields?: Record<string, string>;
  quizAnswers?: Record<string, string>;
  source?: string;
  note?: string;
}

export interface Submission {
  id: string;
  roomId: string;
  studentId: string;
  exerciseId: string;
  answerData: SubmissionAnswerData;
  autoScore: number | null;
  teacherScore: number | null;
  teacherFeedback: string;
  submittedAt: string;
  gradedAt?: string | null;
  gradedBy?: string | null;
  status: 'submitted' | 'graded';
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export type ActiveTab = 'overview' | 'topics' | 'lessons' | 'library';

export interface AppState {
  materials: MaterialItem[];
  homeworkMeta: Record<string, HomeworkMeta>;
  practiceRooms: Record<string, PracticeRoom>;
  exercises: ExerciseItem[];
  participants: Participant[];
  submissions: Submission[];
}

export type SandboxMode = 'prime-factor' | 'number-line' | 'geometry' | 'fractions';
export type SandboxType = SandboxMode;
