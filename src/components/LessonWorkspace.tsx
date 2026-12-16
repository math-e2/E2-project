import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  DoorOpen,
  ExternalLink,
  FilePlus,
  Gamepad2,
  Maximize2,
  Minimize2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  UDSC_SECTIONS,
  getBaseRoomKey,
  getBuiltinMaterialsForLesson,
  getFormatBadgeMeta,
  getMaterialSectionKey,
  getSectionItem,
  resolveRuntimeUrl,
} from '../data/sparkleCurriculum';
import { getFileBlob } from '../services/storageService';
import { isParticipantInActiveSession } from '../utils/roomSession';
import {
  AppState,
  ExerciseItem,
  HomeworkMeta,
  Lesson,
  MaterialItem,
  PracticeRoom,
  UDSCItem,
  UserAccount,
} from '../types';
import { PracticeRoomConsole } from './PracticeRoomConsole';

interface LessonWorkspaceProps {
  lesson: Lesson;
  initialRoomNumber?: number | null;
  initialRoomTeacherId?: string | null;
  appState: AppState;
  accounts: UserAccount[];
  currentAccount: UserAccount;
  onBack: () => void;
  onSelectLesson: (lessonId: string) => void;
  onOpenUploadMaterial: (
    lessonId: string,
    sectionKey: string,
    materialType: 'lecture' | 'homework'
  ) => void;
  onAddQuickGameLink: (
    lessonId: string,
    sectionKey: string,
    title: string,
    url: string,
    mode: 'game_embed' | 'game_newtab'
  ) => void;
  onAddQuickGameToRoom: (
    room: PracticeRoom,
    title: string,
    url: string,
    mode: 'game_embed' | 'game_newtab'
  ) => void;
  onActivateGame: (roomId: string, exerciseId: string) => void;
  onUpdateExercise: (updated: ExerciseItem) => void;
  onDeleteExercise: (exerciseId: string, roomId: string) => void;
  onPreviewMaterial: (mat: MaterialItem) => void;
  onDownloadMaterial: (mat: MaterialItem) => void;
  onUpdateMaterial: (updated: MaterialItem) => void;
  onDeleteMaterial: (matId: string) => void;
  onSaveHomeworkMeta: (lessonId: string, meta: HomeworkMeta) => void;
  onEnsureRoomOpen: (
    lessonId: string,
    roomNumber: number,
    teacherIdOverride?: string
  ) => PracticeRoom;
  onToggleRoomStatus: (roomId: string) => void;
  onExtendRoomTimer: (roomId: string) => void;
  onToggleAllowRejoin: (roomId: string) => void;
  onRegenerateRoomCode: (roomId: string) => void;
  onAddExercise: (roomId: string) => void;
  onAddBuiltinQuizExercise: (roomId: string, lesson: Lesson) => void;
  onUpdateSubmissionGrade: (submissionId: string, score: number, feedback: string) => void;
  onAwardBonusPoints: (roomId: string, studentId: string, delta: number) => void;
  onRemoveParticipant: (participantId: string) => void;
  onOpenStudentRoomPreview: (code: string) => void;
  onAttachRoomRealtime?: (roomId: string) => void;
  onDetachRoomRealtime?: () => void;
  onRequestSyncStudents?: (roomId: string) => void;
  onRefreshContent?: () => Promise<void> | void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type StageLinkItem =
  | { kind: 'material'; data: MaterialItem }
  | { kind: 'exercise'; data: ExerciseItem };

export const LessonWorkspace: React.FC<LessonWorkspaceProps> = ({
  lesson,
  initialRoomNumber = null,
  initialRoomTeacherId = null,
  appState,
  accounts,
  currentAccount,
  onBack,
  onSelectLesson: _onSelectLesson,
  onOpenUploadMaterial,
  onAddQuickGameLink,
  onAddQuickGameToRoom,
  onActivateGame,
  onUpdateExercise,
  onDeleteExercise,
  onPreviewMaterial: _onPreviewMaterial,
  onDownloadMaterial,
  onUpdateMaterial,
  onDeleteMaterial,
  onSaveHomeworkMeta,
  onEnsureRoomOpen,
  onToggleRoomStatus,
  onExtendRoomTimer,
  onToggleAllowRejoin,
  onRegenerateRoomCode,
  onAddExercise,
  onAddBuiltinQuizExercise,
  onUpdateSubmissionGrade,
  onAwardBonusPoints,
  onRemoveParticipant,
  onOpenStudentRoomPreview,
  onAttachRoomRealtime,
  onDetachRoomRealtime,
  onRequestSyncStudents,
  onRefreshContent,
  onToast,
}) => {
  const [activeSectionKey, setActiveSectionKey] = useState<string>('lesson_title_stage');
  const [selectedItemIndex, setSelectedItemIndex] = useState<number>(0);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [sidebarPinned, setSidebarPinned] = useState(false);
  const [showEmptySections, setShowEmptySections] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [titleAnimKey, setTitleAnimKey] = useState(1);
  const [stageFullscreen, setStageFullscreen] = useState(false);
  const [fullscreenBarHovered, setFullscreenBarHovered] = useState(false);
  const [managingRoomNum, setManagingRoomNum] = useState<number | null>(initialRoomNumber);
  const [selectedRoomTeacherId, setSelectedRoomTeacherId] = useState<string>(
    currentAccount.role === 'admin' && initialRoomTeacherId
      ? initialRoomTeacherId
      : currentAccount.id
  );

  // Single Admin Edit/Add/Delete Modal state
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [editDrafts, setEditDrafts] = useState<Record<string, { title: string; url: string }>>({});
  const [quickTitle, setQuickTitle] = useState('');
  const [quickUrl, setQuickUrl] = useState('');
  const [quickMode, setQuickMode] = useState<'game_embed' | 'game_newtab'>('game_embed');

  // Resolved inline viewer state for the active link/material
  const [resolvedStageUrl, setResolvedStageUrl] = useState<string>('');
  const [resolvedHtmlContent, setResolvedHtmlContent] = useState<string | null>(null);

  // Homework meta edit state (used in Admin modal)
  const existingHwMeta = appState.homeworkMeta[lesson.id] || {
    note: '',
    dueDate: '',
    updatedAt: '',
  };
  const [hwNote, setHwNote] = useState(existingHwMeta.note);
  const [hwDueDate, setHwDueDate] = useState(existingHwMeta.dueDate);

  const isAdmin = currentAccount.role === 'admin';

  useEffect(() => {
    setHwNote(existingHwMeta.note);
    setHwDueDate(existingHwMeta.dueDate);
  }, [lesson.id, existingHwMeta.note, existingHwMeta.dueDate]);

  useEffect(() => {
    setManagingRoomNum(initialRoomNumber ?? null);
  }, [lesson.id, initialRoomNumber]);

  useEffect(() => {
    if (currentAccount.role === 'admin' && initialRoomTeacherId) {
      setSelectedRoomTeacherId(initialRoomTeacherId);
    } else {
      setSelectedRoomTeacherId(currentAccount.id);
    }
    if (currentAccount.role !== 'admin') {
      setShowEmptySections(false);
      setAdminModalOpen(false);
    }
  }, [currentAccount.id, currentAccount.role, initialRoomTeacherId]);

  useEffect(() => {
    setSelectedItemIndex(0);
    setAdminModalOpen(false);
  }, [activeSectionKey, lesson.id]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setStageFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = () => {
    setStageFullscreen((prev) => {
      const next = !prev;
      if (next) {
        void document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  };

  const currentSection = getSectionItem(activeSectionKey);
  const builtinMaterials = useMemo(() => getBuiltinMaterialsForLesson(lesson), [lesson]);

  const sidebarVisible = sidebarPinned || sidebarHovered;

  const getRoomForNumber = (roomNumber: number, teacherIdOverride?: string): PracticeRoom | null => {
    // Strictly isolate each room by teacherId to prevent cross-teacher mix-ups
    const tid =
      currentAccount.role === 'admin'
        ? teacherIdOverride || selectedRoomTeacherId || currentAccount.id
        : currentAccount.id;
    const id = `${lesson.id}__r${roomNumber}__${tid}`;
    return appState.practiceRooms[id] || null;
  };

  const getExercisesForRoom = (roomNumber: number, rm: PracticeRoom | null) => {
    const baseKey = getBaseRoomKey(lesson.id, roomNumber);
    return appState.exercises.filter((e) => (rm && e.roomId === rm.id) || e.roomId === baseKey);
  };

  const managedRoom =
    managingRoomNum !== null
      ? getRoomForNumber(managingRoomNum, selectedRoomTeacherId)
      : null;

  useEffect(() => {
    if (managingRoomNum !== null && !managedRoom) {
      onEnsureRoomOpen(lesson.id, managingRoomNum, selectedRoomTeacherId);
    }
  }, [managingRoomNum, managedRoom, lesson.id, selectedRoomTeacherId, onEnsureRoomOpen]);

  useEffect(() => {
    if (managingRoomNum !== null && managedRoom?.id && managedRoom.status === 'open') {
      onAttachRoomRealtime?.(managedRoom.id);
      return () => {
        onDetachRoomRealtime?.();
      };
    }
    return undefined;
  }, [
    managingRoomNum,
    managedRoom?.id,
    managedRoom?.roomCode,
    managedRoom?.status,
    onAttachRoomRealtime,
    onDetachRoomRealtime,
  ]);

  const countMaterialsForItem = (item: UDSCItem): number => {
    if (item.kind === 'title_stage') return 0;
    if (item.kind === 'practice_room') {
      const roomNum = item.roomNumber || 1;
      const rm = getRoomForNumber(roomNum);
      return getExercisesForRoom(roomNum, rm).length;
    }
    if (item.kind === 'bonus') {
      const rm = getRoomForNumber(5);
      const exCount = getExercisesForRoom(5, rm).length;
      const matCount = appState.materials.filter(
        (m) => m.lessonId === lesson.id && getMaterialSectionKey(m) === 'btvn_bonus'
      ).length;
      return exCount + matCount;
    }
    if (item.kind === 'homework') {
      return appState.materials.filter(
        (m) =>
          m.lessonId === lesson.id &&
          (m.materialType === 'homework' || getMaterialSectionKey(m) === 'btvn_homework')
      ).length;
    }
    const keys = item.includeSectionKeys ? item.includeSectionKeys : [item.key];
    const userCount = appState.materials.filter(
      (m) => m.lessonId === lesson.id && keys.includes(getMaterialSectionKey(m))
    ).length;
    const builtinCount = builtinMaterials.filter(
      (m) => m.sectionKey && keys.includes(m.sectionKey)
    ).length;
    return userCount + builtinCount;
  };

  const sectionMaterials = useMemo(() => {
    if (currentSection.kind === 'homework') {
      return appState.materials.filter(
        (m) =>
          m.lessonId === lesson.id &&
          (m.materialType === 'homework' || getMaterialSectionKey(m) === 'btvn_homework')
      );
    }
    if (currentSection.kind === 'bonus') {
      return appState.materials.filter(
        (m) => m.lessonId === lesson.id && getMaterialSectionKey(m) === 'btvn_bonus'
      );
    }
    const keysToMatch = currentSection.includeSectionKeys
      ? currentSection.includeSectionKeys
      : [currentSection.key];
    const userMats = appState.materials.filter(
      (m) => m.lessonId === lesson.id && keysToMatch.includes(getMaterialSectionKey(m))
    );
    const matchingBuiltin = builtinMaterials.filter(
      (m) => m.sectionKey && keysToMatch.includes(m.sectionKey)
    );
    return [...userMats, ...matchingBuiltin];
  }, [appState.materials, builtinMaterials, currentSection, lesson.id]);

  // Unified items for the current section (materials, exercises, or bonus games)
  const currentRoomNumber =
    currentSection.kind === 'bonus'
      ? 5
      : currentSection.kind === 'practice_room'
      ? currentSection.roomNumber || 1
      : null;

  const currentSectionRoom =
    currentRoomNumber !== null ? getRoomForNumber(currentRoomNumber) : null;

  const currentRoomExercises = useMemo(() => {
    if (currentRoomNumber === null) return [];
    return getExercisesForRoom(currentRoomNumber, currentSectionRoom);
  }, [currentRoomNumber, currentSectionRoom, appState.exercises, lesson.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeStageItems: StageLinkItem[] = useMemo(() => {
    if (currentSection.kind === 'practice_room') {
      return currentRoomExercises.map((ex) => ({ kind: 'exercise', data: ex }));
    }
    if (currentSection.kind === 'bonus') {
      return [
        ...currentRoomExercises.map((ex): StageLinkItem => ({ kind: 'exercise', data: ex })),
        ...sectionMaterials.map((mat): StageLinkItem => ({ kind: 'material', data: mat })),
      ];
    }
    if (currentSection.kind === 'title_stage') return [];
    return sectionMaterials.map((mat): StageLinkItem => ({ kind: 'material', data: mat }));
  }, [currentSection.kind, currentRoomExercises, sectionMaterials]);

  const activeStageItem: StageLinkItem | null =
    activeStageItems[selectedItemIndex] || activeStageItems[0] || null;

  // Resolve active material or exercise URL/HTML immediately without an intermediate screen
  useEffect(() => {
    let revokeUrl: string | null = null;
    let cancelled = false;

    async function resolveActive() {
      if (!activeStageItem) {
        setResolvedStageUrl('');
        setResolvedHtmlContent(null);
        return;
      }
      if (activeStageItem.kind === 'material') {
        const mat = activeStageItem.data;
        if (mat.htmlContent) {
          if (!cancelled) {
            setResolvedHtmlContent(mat.htmlContent);
            setResolvedStageUrl('');
          }
          return;
        }
        if (mat.sourceType === 'file' && mat.blobKey) {
          const blob = await getFileBlob(mat.blobKey);
          if (blob && !cancelled) {
            if (mat.format === 'html') {
              setResolvedHtmlContent(await blob.text());
              setResolvedStageUrl('');
              return;
            }
            const obj = URL.createObjectURL(blob);
            revokeUrl = obj;
            setResolvedHtmlContent(null);
            setResolvedStageUrl(obj);
            return;
          }
        }
        if (!cancelled) {
          setResolvedHtmlContent(null);
          setResolvedStageUrl(resolveRuntimeUrl(mat.url || ''));
        }
      } else {
        const ex = activeStageItem.data;
        if (ex.sourceType === 'file' && ex.blobKey) {
          const blob = await getFileBlob(ex.blobKey);
          if (blob && !cancelled) {
            if (ex.format === 'html') {
              setResolvedHtmlContent(await blob.text());
              setResolvedStageUrl('');
              return;
            }
            const obj = URL.createObjectURL(blob);
            revokeUrl = obj;
            setResolvedHtmlContent(null);
            setResolvedStageUrl(obj);
            return;
          }
        }
        if (!cancelled) {
          setResolvedHtmlContent(null);
          setResolvedStageUrl(resolveRuntimeUrl(ex.url || ''));
        }
      }
    }

    void resolveActive();
    return () => {
      cancelled = true;
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [activeStageItem]);

  const titleWords = useMemo(() => lesson.title.split(/\s+/).filter(Boolean), [lesson.title]);

  const flatSections = useMemo(() => UDSC_SECTIONS.flatMap((g) => g.items), []);

  const sectionHasContent = (item: UDSCItem): boolean => {
    if (item.kind === 'title_stage') return true;
    const count = countMaterialsForItem(item);
    if (item.kind === 'practice_room') {
      const rm = getRoomForNumber(item.roomNumber || 1);
      return count > 0 || rm?.status === 'open';
    }
    if (item.kind === 'bonus') {
      const rm = getRoomForNumber(5);
      return count > 0 || rm?.status === 'open';
    }
    if (item.kind === 'homework') {
      return count > 0 || Boolean((appState.homeworkMeta[lesson.id]?.note || '').trim());
    }
    return count > 0;
  };

  const navigableSections = flatSections.filter(sectionHasContent);
  const navIndex = navigableSections.findIndex((i) => i.key === activeSectionKey);
  const navPosition = navIndex >= 0 ? navIndex + 1 : 1;
  const canGoPrev = navIndex > 0;
  const canGoNext =
    navIndex >= 0 ? navIndex < navigableSections.length - 1 : navigableSections.length > 1;

  const handleSelectSection = (item: UDSCItem) => {
    setActiveSectionKey(item.key);
    setSelectedItemIndex(0);
    // If Practice Room has zero links yet, open Live Console directly rather than an empty card
    if (item.kind === 'practice_room' || item.kind === 'bonus') {
      const rNum = item.kind === 'bonus' ? 5 : item.roomNumber || 1;
      const rm = getRoomForNumber(rNum);
      const exs = getExercisesForRoom(rNum, rm);
      const hasBonusMat =
        item.kind === 'bonus' &&
        appState.materials.some(
          (m) => m.lessonId === lesson.id && getMaterialSectionKey(m) === 'btvn_bonus'
        );
      if (exs.length === 0 && !hasBonusMat) {
        onEnsureRoomOpen(lesson.id, rNum, selectedRoomTeacherId);
        setManagingRoomNum(rNum);
      } else {
        setManagingRoomNum(null);
      }
    } else {
      setManagingRoomNum(null);
    }
    if (!sidebarPinned) {
      setSidebarHovered(false);
    }
  };

  const handlePrevSection = () => {
    if (navIndex > 0) {
      handleSelectSection(navigableSections[navIndex - 1]);
    }
  };

  const handleNextSection = () => {
    if (navIndex >= 0 && navIndex < navigableSections.length - 1) {
      handleSelectSection(navigableSections[navIndex + 1]);
    } else if (navIndex === -1 && navigableSections.length > 0) {
      handleSelectSection(navigableSections[0]);
    }
  };

  const openAdminModal = () => {
    if (!isAdmin) return;
    const initialDrafts: Record<string, { title: string; url: string }> = {};
    activeStageItems.forEach((entry) => {
      if (entry.kind === 'material') {
        initialDrafts[entry.data.id] = {
          title: entry.data.title,
          url: entry.data.url || '',
        };
      } else {
        initialDrafts[entry.data.id] = {
          title: entry.data.title,
          url: entry.data.url || '',
        };
      }
    });
    setEditDrafts(initialDrafts);
    setQuickTitle('');
    setQuickUrl('');
    setAdminModalOpen(true);
  };

  const isGameNewTab =
    activeStageItem?.kind === 'material'
      ? activeStageItem.data.sourceType === 'game_newtab' ||
        activeStageItem.data.format === 'game_newtab'
      : activeStageItem?.kind === 'exercise'
      ? activeStageItem.data.format === 'game_newtab'
      : false;

  const isImageItem =
    activeStageItem?.kind === 'material' && activeStageItem.data.format === 'image';

  const isBuiltinQuiz =
    activeStageItem?.kind === 'exercise' &&
    activeStageItem.data.format === 'quiz' &&
    Boolean(activeStageItem.data.questions?.length);

  return (
    <div className="relative pb-4 pt-1">
      {/* Left Hover Edge Strip + Non-overlapping Bottom-Left Mục lục Button */}
      {!sidebarVisible && (
        <>
          <div
            onMouseEnter={() => setSidebarHovered(true)}
            className="fixed left-0 top-12 bottom-16 w-2 z-40 no-print"
          />
          {managingRoomNum === null && (
            <button
              type="button"
              onMouseEnter={() => setSidebarHovered(true)}
              onClick={() => setSidebarPinned(true)}
              title="Mở mục lục bài học"
              className="fixed bottom-4 left-4 z-[95] inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-[#FFF8EB] hover:bg-[#FFD233] text-[#0F2942] border-2 border-[#071E12] shadow-[4px_4px_0px_#071E12] text-xs font-extrabold cursor-pointer no-print"
            >
              <ChevronRight className="w-4 h-4 text-[#D9480F]" />
              <span>Mục lục · Bài {lesson.num}</span>
            </button>
          )}
        </>
      )}

      {/* Hover / Pinned Left Mục lục Sidebar */}
      {sidebarVisible && (
        <aside
          onMouseLeave={() => {
            if (!sidebarPinned) {
              setSidebarHovered(false);
            }
          }}
          className="fixed left-0 top-0 bottom-0 z-50 w-[290px] sm:w-[315px] bg-[#FFF8EB] border-r-2 border-[#071E12] shadow-[8px_0px_28px_rgba(7,30,18,0.45)] flex flex-col text-[#0C2332] animate-fade-slide-up no-print"
        >
          {/* Sidebar Header */}
          <div className="px-4 pt-4 pb-3 border-b border-[#071E12]/15 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9480F]">
                MỤC LỤC BÀI HỌC
              </div>
              <div className="text-base font-extrabold text-[#0F2942] truncate">
                Bài {lesson.num}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#E6F2FA] hover:bg-[#FFD233] border border-[#071E12] text-xs font-extrabold text-[#0F2942] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Trang chủ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSidebarPinned(false);
                  setSidebarHovered(false);
                }}
                title="Đóng mục lục"
                className="p-1.5 rounded-xl hover:bg-white border border-transparent hover:border-[#071E12]/30 text-[#0C2332] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Sidebar Groups Accordion (empty sections hidden cleanly; Admin can reveal to populate) */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {UDSC_SECTIONS.map((group) => {
              const visibleItems =
                isAdmin && showEmptySections
                  ? group.items
                  : group.items.filter(
                      (item) => sectionHasContent(item) || item.key === activeSectionKey
                    );
              if (visibleItems.length === 0) return null;

              const isCollapsed = !!collapsedGroups[group.key];
              return (
                <div
                  key={group.key}
                  className="bg-white rounded-2xl border-2 border-[#071E12] p-2.5 space-y-1.5"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedGroups((prev) => ({ ...prev, [group.key]: !prev[group.key] }))
                    }
                    className="w-full flex items-center justify-between px-1.5 py-1 text-xs font-extrabold text-[#0F2942] cursor-pointer"
                  >
                    <span>{group.label}</span>
                    {isCollapsed ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                    ) : (
                      <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                    )}
                  </button>

                  {!isCollapsed && (
                    <div className="space-y-1">
                      {visibleItems.map((item) => {
                        const isActive = activeSectionKey === item.key && managingRoomNum === null;
                        const isManagingThisRoom =
                          managingRoomNum !== null &&
                          ((item.kind === 'practice_room' && managingRoomNum === item.roomNumber) ||
                            (item.kind === 'bonus' && managingRoomNum === 5));
                        const selected = isActive || isManagingThisRoom;
                        const count = countMaterialsForItem(item);
                        const isPractice = item.kind === 'practice_room';

                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handleSelectSection(item)}
                            className={`w-full text-left px-3 py-2 rounded-xl text-xs font-extrabold transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                              selected
                                ? 'bg-[#0B2228] text-white'
                                : isPractice
                                ? 'bg-[#E6F2FA] hover:bg-[#d7ebf8] text-[#0F2942]'
                                : 'text-[#3E4C59] hover:bg-[#FFF8EB] hover:text-[#0F2942]'
                            }`}
                          >
                            <span className="truncate">{item.label}</span>
                            {count > 0 && (
                              <span
                                className={`w-5 h-5 rounded border text-[10px] font-mono flex items-center justify-center shrink-0 ${
                                  selected
                                    ? 'bg-white/15 border-white/30 text-white'
                                    : 'bg-slate-50 border-slate-300 text-slate-600'
                                }`}
                              >
                                {count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Empty-section toggle ONLY visible to Admin */}
          {isAdmin && (
            <div className="p-3 border-t border-[#071E12]/15 bg-white/70 shrink-0">
              <button
                type="button"
                onClick={() => setShowEmptySections((v) => !v)}
                className="w-full py-2 px-3 rounded-xl bg-white hover:bg-[#E6F2FA] border border-[#071E12] text-xs font-extrabold text-[#0F2942] cursor-pointer"
              >
                {showEmptySections ? 'Ẩn mục chưa có tài liệu' : 'Hiện tất cả mục (Admin)'}
              </button>
            </div>
          )}
        </aside>
      )}

      {/* Main Content Stage */}
      <main className="w-full min-w-0">
        {managingRoomNum !== null && managedRoom ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSidebarPinned(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFF8EB] hover:bg-[#FFD233] text-[#0F2942] border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-xs font-extrabold cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5 text-[#D9480F]" />
                <span>Mục lục · Bài {lesson.num}</span>
              </button>
              <button
                type="button"
                onClick={() => setManagingRoomNum(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFF8EB] hover:bg-[#FFD233] text-[#0C2332] border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-xs font-extrabold cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Quay lại nội dung trình chiếu</span>
              </button>
            </div>
            <PracticeRoomConsole
              lesson={lesson}
              roomNumber={managingRoomNum}
              room={managedRoom}
              exercises={getExercisesForRoom(managingRoomNum, managedRoom)}
              participants={appState.participants.filter(
                (p) => p.roomId === managedRoom.id && isParticipantInActiveSession(p, managedRoom)
              )}
              submissions={appState.submissions.filter((s) => {
                if (s.roomId !== managedRoom.id) return false;
                if (managedRoom.status === 'closed') return false;
                if (managedRoom.openedAt) {
                  const openedMs = Date.parse(managedRoom.openedAt);
                  const subMs = Date.parse(s.submittedAt || '');
                  if (Number.isFinite(openedMs) && Number.isFinite(subMs)) {
                    return subMs >= openedMs - 5000;
                  }
                }
                return true;
              })}
              accounts={accounts}
              currentAccount={currentAccount}
              onChangeRoomTeacher={(tid) => {
                setSelectedRoomTeacherId(tid);
                onEnsureRoomOpen(lesson.id, managingRoomNum, tid);
              }}
              onToggleStatus={onToggleRoomStatus}
              onExtendTimer={onExtendRoomTimer}
              onToggleAllowRejoin={onToggleAllowRejoin}
              onRegenerateCode={onRegenerateRoomCode}
              onAddExercise={onAddExercise}
              onAddBuiltinQuiz={() => onAddBuiltinQuizExercise(managedRoom.id, lesson)}
              onAddQuickGameToRoom={onAddQuickGameToRoom}
              onActivateGame={onActivateGame}
              onDeleteExercise={onDeleteExercise}
              onUpdateGrade={onUpdateSubmissionGrade}
              onAwardBonus={onAwardBonusPoints}
              onRemoveParticipant={onRemoveParticipant}
              onOpenStudentPreview={onOpenStudentRoomPreview}
              onRequestSyncStudents={onRequestSyncStudents}
              onToast={onToast}
            />
          </div>
        ) : managingRoomNum !== null ? (
          <div className="rounded-3xl bg-[#FFF8EB] border-2 border-[#071E12] p-8 text-center text-sm font-extrabold text-[#0F2942]">
            Đang khởi tạo phòng học...
          </div>
        ) : currentSection.kind === 'title_stage' ? (
          /* Title Stage matching reference screenshot */
          <section
            className={`${
              stageFullscreen
                ? 'fixed inset-0 z-[90] bg-[#0B2B1E] p-3 sm:p-6 flex flex-col justify-center'
                : 'bg-[#FFF8EB] rounded-3xl border-2 border-[#071E12] p-4 sm:p-6 shadow-[6px_6px_0px_#071E12]'
            } text-[#0C2332] space-y-4`}
          >
            {/* Compact Top Action Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSidebarPinned((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#E6F2FA] border-2 border-[#071E12] text-xs font-extrabold text-[#0F2942] cursor-pointer"
                >
                  <span>Bài {lesson.num}</span>
                  <span className="text-[#D9480F]">· {currentSection.label}</span>
                </button>
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={handlePrevSection}
                  disabled={!canGoPrev}
                  title="Mục trước"
                  className="w-8 h-8 rounded-lg bg-white hover:bg-[#E6F2FA] border border-slate-300 flex items-center justify-center text-[#0F2942] disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextSection}
                  disabled={!canGoNext}
                  title="Mục tiếp theo"
                  className="w-8 h-8 rounded-lg bg-[#0B2228] hover:bg-[#163A5C] text-white flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setTitleAnimKey((k) => k + 1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FFD233] hover:bg-[#FFE066] text-[#0C2332] border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-xs font-extrabold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Chạy chữ</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#E6F2FA] text-[#0F2942] border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-xs font-extrabold cursor-pointer"
                >
                  {stageFullscreen ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5" />
                      <span>Thu nhỏ</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>Toàn màn hình</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 16:9 Whiteboard Frame with Official Illustration */}
            <div className="relative w-full max-w-6xl mx-auto aspect-video rounded-3xl overflow-hidden border-2 border-[#071E12] shadow-[5px_5px_0px_#071E12] bg-[#FFFDF5]">
              <img
                src="/assets/aistudio/image_dcc4b215.png"
                alt="Khung bài giảng Everest Toán 6"
                className="absolute inset-0 w-full h-full object-cover select-none"
              />
              <div
                key={titleAnimKey}
                className="relative z-10 h-full w-full flex flex-col items-center justify-center text-center px-[17%] sm:px-[20%] pb-[4%]"
              >
                <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-[#FFEFE2] border border-[#FFAD75] text-[11px] sm:text-xs font-extrabold text-[#D9480F] uppercase tracking-wider mb-3 sm:mb-4">
                  <span>
                    {lesson.topicCode.toUpperCase()} · BÀI {lesson.num}
                  </span>
                </div>
                <h2 className="text-lg sm:text-3xl lg:text-4xl font-extrabold text-[#0F2942] leading-snug">
                  {titleWords.map((word, idx) => (
                    <span
                      key={`${titleAnimKey}-${idx}`}
                      className="animate-word-reveal"
                      style={{ animationDelay: `${idx * 75}ms` }}
                    >
                      {word}
                    </span>
                  ))}
                </h2>
                <p className="mt-2.5 sm:mt-4 text-xs sm:text-base font-bold text-[#1E6B43]">
                  {lesson.topicTitle}
                </p>
              </div>
            </div>
          </section>
        ) : (
          /* Direct Link / Content Viewer Stage (Full-width + Scroll/Fullscreen support) */
          <section
            className={`${
              stageFullscreen
                ? 'fixed inset-0 z-[105] bg-white flex flex-col'
                : `rounded-3xl border-2 border-[#071E12] p-2 sm:p-3 shadow-[5px_5px_0px_#071E12] flex flex-col gap-2 ${
                    currentSection.surface === 'blue' ? 'bg-[#E6F2FA]' : 'bg-[#FFF8EB]'
                  }`
            } text-[#0C2332]`}
          >
            {/* Hover zone when in Fullscreen so controls auto-hide until hovered */}
            {stageFullscreen && !fullscreenBarHovered && (
              <div
                onMouseEnter={() => setFullscreenBarHovered(true)}
                className="fixed top-0 left-0 right-0 h-3 z-[114]"
              />
            )}

            {/* Slim Top Stage Bar (floating hover-reveal in fullscreen!) */}
            <div
              onMouseLeave={() => setFullscreenBarHovered(false)}
              className={
                stageFullscreen
                  ? `fixed top-2 right-3 z-[115] flex flex-wrap items-center gap-1.5 rounded-2xl border-2 border-[#071E12] bg-[#FFF8EB]/95 backdrop-blur px-2.5 py-1.5 shadow-[4px_4px_0px_#071E12] transition-opacity duration-200 ${
                      fullscreenBarHovered ? 'opacity-100' : 'opacity-25 hover:opacity-100'
                    }`
                  : 'flex flex-wrap items-center justify-between gap-2 shrink-0'
              }
            >
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => setSidebarPinned((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white hover:bg-[#FFD233] border-2 border-[#071E12] text-xs font-extrabold text-[#0F2942] cursor-pointer"
                >
                  <span>Bài {lesson.num}</span>
                  <span className="text-[#D9480F]">· {currentSection.label}</span>
                </button>

                {/* Switcher tabs ONLY when this section has 2+ links (first link is already open!) */}
                {activeStageItems.length > 1 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {activeStageItems.map((entry, idx) => {
                      const title = entry.data.title;
                      const active =
                        idx === (activeStageItems[selectedItemIndex] ? selectedItemIndex : 0);
                      return (
                        <button
                          key={entry.data.id}
                          type="button"
                          onClick={() => setSelectedItemIndex(idx)}
                          title={title}
                          className={`max-w-[200px] truncate px-2.5 py-1 rounded-xl border border-[#071E12] text-xs font-extrabold cursor-pointer ${
                            active
                              ? 'bg-[#0F2942] text-white'
                              : 'bg-white hover:bg-[#FFD233] text-[#0C2332]'
                          }`}
                        >
                          {idx + 1}. {title}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 ml-auto shrink-0">
                <button
                  type="button"
                  onClick={handlePrevSection}
                  disabled={!canGoPrev}
                  title="Mục trước"
                  className="w-8 h-8 rounded-lg bg-white hover:bg-[#FFD233] border border-[#071E12]/30 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextSection}
                  disabled={!canGoNext}
                  title="Mục tiếp theo"
                  className="w-8 h-8 rounded-lg bg-[#0B2228] text-white flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                {currentRoomNumber !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      if (stageFullscreen) handleToggleFullscreen();
                      onEnsureRoomOpen(lesson.id, currentRoomNumber, selectedRoomTeacherId);
                      setManagingRoomNum(currentRoomNumber);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#0F2942] hover:bg-[#163A5C] text-white border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
                  >
                    <DoorOpen className="w-3.5 h-3.5 text-[#FFD233]" />
                    <span>Phòng HS Live</span>
                  </button>
                )}

                {onRefreshContent && (
                  <button
                    type="button"
                    onClick={() => void onRefreshContent()}
                    title="Cập nhật nội dung mới nhất từ Admin"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-[#FFD233] border-2 border-[#071E12] text-xs font-extrabold text-[#0F2942] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#FF6B00]" />
                    <span className="hidden sm:inline">Cập nhật</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  title={stageFullscreen ? 'Thoát toàn màn hình' : 'Mở toàn màn hình'}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-[#FFD233] border-2 border-[#071E12] text-xs font-extrabold text-[#0F2942] cursor-pointer"
                >
                  {stageFullscreen ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Thu nhỏ</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Phóng lớn</span>
                    </>
                  )}
                </button>

                {/* SINGLE Admin Edit / Add / Delete Icon — Invisible to non-Admin accounts */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={openAdminModal}
                    title="Chỉnh sửa / Bổ sung / Xóa học liệu (Admin)"
                    className="p-1.5 rounded-xl bg-[#FFD233] hover:bg-[#FFE066] border-2 border-[#071E12] shadow-[2px_2px_0px_#071E12] text-[#0C2332] cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Optional Homework Note Banner (Read-only display for teachers/class) */}
            {currentSection.kind === 'homework' &&
              (existingHwMeta.note.trim() || existingHwMeta.dueDate) && (
                <div className="rounded-2xl bg-white border-2 border-[#071E12] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-[#0C2332]">
                    <Calendar className="w-4 h-4 text-[#FF6B00] shrink-0" />
                    <span>
                      <strong>Dặn dò BTVN:</strong>{' '}
                      {existingHwMeta.note || 'Xem tài liệu BTVN bên dưới.'}
                    </span>
                  </div>
                  {existingHwMeta.dueDate && (
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#FFD233] border border-[#071E12] font-mono font-extrabold">
                      Hạn nộp: {existingHwMeta.dueDate}
                    </span>
                  )}
                </div>
              )}

            {/* Direct Full-Stage Link / Embedded Viewer */}
            {!activeStageItem ? (
              <div className="rounded-2xl border-2 border-dashed border-[#071E12]/30 bg-white/80 p-10 text-center space-y-2">
                <BookOpen className="w-8 h-8 text-[#0F2942]/40 mx-auto" />
                <div className="text-sm font-extrabold text-[#0C2332]">
                  Chưa có học liệu nào trong mục này
                </div>
                {isAdmin && (
                  <p className="text-xs text-[#3E4C59]">
                    Nhấn icon <Pencil className="w-3.5 h-3.5 inline text-[#FF6B00]" /> ở góc phải
                    trên để bổ sung học liệu / link cho mục này.
                  </p>
                )}
              </div>
            ) : isBuiltinQuiz && activeStageItem.kind === 'exercise' ? (
              <div className="rounded-2xl bg-white border-2 border-[#071E12] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold text-[#0F2942]">
                    {activeStageItem.data.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      if (currentRoomNumber !== null) {
                        onEnsureRoomOpen(lesson.id, currentRoomNumber, selectedRoomTeacherId);
                        setManagingRoomNum(currentRoomNumber);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF6B00] text-white border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
                  >
                    <DoorOpen className="w-4 h-4" />
                    <span>Mở phòng HS làm bài</span>
                  </button>
                </div>
                <div className="space-y-2.5">
                  {activeStageItem.data.questions!.map((q, i) => (
                    <div
                      key={q.id}
                      className="rounded-xl bg-[#FFF8EB] border border-[#071E12]/25 p-3 space-y-1"
                    >
                      <div className="text-xs font-extrabold text-[#D9480F]">Câu {i + 1}</div>
                      <div className="text-sm font-bold text-[#0F2942]">{q.prompt}</div>
                      {q.options && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {q.options.map((opt) => (
                            <span
                              key={opt}
                              className="px-2.5 py-1 rounded-lg bg-white border border-[#071E12]/20 text-xs font-semibold"
                            >
                              {opt}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : isGameNewTab && resolvedStageUrl ? (
              <div className="rounded-2xl bg-white border-2 border-[#071E12] p-10 text-center space-y-4">
                <Gamepad2 className="w-12 h-12 text-[#FF6B00] mx-auto" />
                <h3 className="text-lg font-extrabold text-[#0F2942]">
                  {activeStageItem.data.title}
                </h3>
                <p className="text-xs text-[#3E4C59] font-mono break-all">{resolvedStageUrl}</p>
                <a
                  href={resolvedStageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#FF6B00] hover:bg-[#E85D00] text-white border-2 border-[#071E12] shadow-[4px_4px_0px_#071E12] text-sm font-extrabold"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Mở trò chơi ngay</span>
                </a>
              </div>
            ) : resolvedHtmlContent ? (
              <div
                className={`${
                  stageFullscreen
                    ? 'flex-1 min-h-0 h-screen'
                    : 'rounded-2xl border-2 border-[#071E12] h-[calc(100vh-5.25rem)] min-h-[540px]'
                } bg-white overflow-y-auto`}
              >
                <iframe
                  key={`${activeStageItem.data.id}-${activeStageItem.data.updatedAt || ''}-doc`}
                  srcDoc={resolvedHtmlContent}
                  title={activeStageItem.data.title}
                  scrolling="yes"
                  className={`w-full border-0 bg-white ${
                    stageFullscreen ? 'h-full' : 'h-full min-h-[680px]'
                  }`}
                />
              </div>
            ) : isImageItem && resolvedStageUrl ? (
              <div
                className={`${
                  stageFullscreen
                    ? 'flex-1 min-h-0 h-screen'
                    : 'rounded-2xl border-2 border-[#071E12] h-[calc(100vh-5.25rem)] min-h-[540px]'
                } bg-white flex items-center justify-center p-4 overflow-auto`}
              >
                <img
                  key={`${activeStageItem.data.id}-${activeStageItem.data.updatedAt || ''}-${resolvedStageUrl}`}
                  src={resolvedStageUrl}
                  alt={activeStageItem.data.title}
                  className="max-w-full max-h-full object-contain rounded-xl"
                />
              </div>
            ) : resolvedStageUrl ? (
              <div
                className={`${
                  stageFullscreen
                    ? 'flex-1 min-h-0 h-screen'
                    : 'rounded-2xl border-2 border-[#071E12] h-[calc(100vh-5.25rem)] min-h-[540px]'
                } bg-white overflow-y-auto`}
              >
                <iframe
                  key={`${activeStageItem.data.id}-${activeStageItem.data.updatedAt || ''}-${resolvedStageUrl}`}
                  src={resolvedStageUrl}
                  title={activeStageItem.data.title}
                  allow="fullscreen; autoplay"
                  scrolling="yes"
                  className={`w-full border-0 bg-white ${
                    stageFullscreen ? 'h-full' : 'h-full min-h-[680px]'
                  }`}
                />
              </div>
            ) : (
              <div className="rounded-2xl border-2 border-dashed border-[#071E12]/30 bg-white p-10 text-center space-y-3">
                <div className="text-sm font-extrabold text-[#0F2942]">
                  {activeStageItem.data.title}
                </div>
                {activeStageItem.kind === 'material' &&
                  activeStageItem.data.sourceType === 'file' && (
                    <button
                      type="button"
                      onClick={() => onDownloadMaterial(activeStageItem.data)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFD233] border-2 border-[#071E12] text-xs font-extrabold cursor-pointer"
                    >
                      <span>Tải file về máy</span>
                    </button>
                  )}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Bottom-right floating section pager (< 1/N >) skipping empty sections */}
      {managingRoomNum === null && (
        <div className="fixed bottom-4 right-4 z-[95] bg-[#FFF8EB] rounded-2xl border-2 border-[#071E12] shadow-[4px_4px_0px_#071E12] p-1.5 flex items-center gap-1.5 no-print">
          <button
            type="button"
            onClick={handlePrevSection}
            disabled={!canGoPrev}
            title="Mục có tài liệu trước đó"
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
              canGoPrev
                ? 'bg-white hover:bg-[#E6F2FA] text-[#0F2942] border border-[#071E12]/20 cursor-pointer'
                : 'text-slate-400 cursor-not-allowed'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <span className="px-2 font-mono text-sm font-extrabold text-[#0F2942] select-none min-w-[3rem] text-center">
            {navPosition}/{navigableSections.length}
          </span>

          <button
            type="button"
            onClick={handleNextSection}
            disabled={!canGoNext}
            title="Mục có tài liệu tiếp theo"
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
              canGoNext
                ? 'bg-[#0B2228] hover:bg-[#163A5C] text-white cursor-pointer'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ADMIN-ONLY Section Edit / Add / Delete Modal */}
      {isAdmin && adminModalOpen && (
        <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-[#FFF8EB] text-[#0C2332] rounded-3xl border-2 border-[#071E12] p-6 shadow-[6px_6px_0px_#071E12] space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9480F]">
                  Quản trị học liệu (Admin)
                </div>
                <h3 className="text-lg font-extrabold text-[#0F2942]">
                  {currentSection.label} — Bài {lesson.num}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAdminModalOpen(false)}
                className="p-2 rounded-xl bg-white border-2 border-[#071E12] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Existing Items: Edit or Delete */}
            <div className="space-y-3">
              <div className="text-xs font-extrabold text-[#0F2942]">
                Danh sách hiện có ({activeStageItems.length})
              </div>

              {activeStageItems.length === 0 ? (
                <div className="rounded-xl bg-white border border-dashed border-[#071E12]/30 p-4 text-center text-xs text-[#3E4C59]">
                  Chưa có học liệu hay link nào trong mục này.
                </div>
              ) : (
                activeStageItems.map((entry) => {
                  const id = entry.data.id;
                  const isBuiltin = entry.data.sourceType === 'builtin';
                  const draft = editDrafts[id] || {
                    title: entry.data.title,
                    url: entry.data.url || '',
                  };
                  const badge = getFormatBadgeMeta(entry.data.format);
                  return (
                    <div
                      key={id}
                      className="rounded-2xl bg-white border-2 border-[#071E12] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${badge.badge}`}
                        >
                          {entry.kind === 'exercise' ? `BÀI TẬP · ${badge.iconText}` : badge.iconText}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {entry.kind === 'exercise' && currentRoomNumber === 5 && (
                            <button
                              type="button"
                              onClick={() => {
                                const rm = onEnsureRoomOpen(lesson.id, 5, selectedRoomTeacherId);
                                onActivateGame(rm.id, id);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold cursor-pointer"
                            >
                              Ưu tiên đầu
                            </button>
                          )}
                          {!isBuiltin && (
                            <button
                              type="button"
                              onClick={() => {
                                if (entry.kind === 'material') {
                                  onDeleteMaterial(id);
                                } else {
                                  onDeleteExercise(id, entry.data.roomId);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 text-[11px] font-extrabold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Xóa</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {!isBuiltin ? (
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <input
                            type="text"
                            value={draft.title}
                            onChange={(e) =>
                              setEditDrafts((prev) => ({
                                ...prev,
                                [id]: { ...draft, title: e.target.value },
                              }))
                            }
                            placeholder="Tiêu đề..."
                            className="sm:col-span-5 px-2.5 py-1.5 rounded-xl border border-[#071E12] text-xs font-bold"
                          />
                          <input
                            type="text"
                            value={draft.url}
                            onChange={(e) =>
                              setEditDrafts((prev) => ({
                                ...prev,
                                [id]: { ...draft, url: e.target.value },
                              }))
                            }
                            placeholder="https://... hoặc /file.html"
                            className="sm:col-span-5 px-2.5 py-1.5 rounded-xl border border-[#071E12] text-xs font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (entry.kind === 'material') {
                                onUpdateMaterial({
                                  ...entry.data,
                                  title: draft.title.trim() || entry.data.title,
                                  url: draft.url.trim(),
                                });
                              } else {
                                onUpdateExercise({
                                  ...entry.data,
                                  title: draft.title.trim() || entry.data.title,
                                  url: draft.url.trim(),
                                });
                              }
                            }}
                            className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#0F2942] hover:bg-[#163A5C] text-white text-xs font-extrabold cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Lưu</span>
                          </button>
                        </div>
                      ) : (
                        <div className="text-xs font-bold text-[#3E4C59]">
                          {entry.data.title} (Mặc định hệ thống)
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Add New Link / File / Exercise */}
            <div className="rounded-2xl bg-white border-2 border-[#071E12] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-[#0F2942] flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#FF6B00]" />
                  <span>Bổ sung học liệu / Link mới</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {currentRoomNumber !== null ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const rm = onEnsureRoomOpen(
                            lesson.id,
                            currentRoomNumber,
                            selectedRoomTeacherId
                          );
                          onAddBuiltinQuizExercise(rm.id, lesson);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FFD233] border border-[#071E12] text-xs font-extrabold cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#D9480F]" />
                        <span>Thêm Trắc nghiệm mẫu</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const rm = onEnsureRoomOpen(
                            lesson.id,
                            currentRoomNumber,
                            selectedRoomTeacherId
                          );
                          setAdminModalOpen(false);
                          onAddExercise(rm.id);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FF6B00] text-white border border-[#071E12] text-xs font-extrabold cursor-pointer"
                      >
                        <FilePlus className="w-3.5 h-3.5" />
                        <span>Tải tệp / Tạo bài tập</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setAdminModalOpen(false);
                        onOpenUploadMaterial(
                          lesson.id,
                          currentSection.key,
                          currentSection.kind === 'homework' ? 'homework' : 'lecture'
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FF6B00] text-white border border-[#071E12] text-xs font-extrabold cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Tải tệp từ máy / Thêm chi tiết</span>
                    </button>
                  )}
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!quickUrl.trim()) {
                    onToast('Vui lòng nhập đường dẫn URL.', 'error');
                    return;
                  }
                  const cleanTitle =
                    quickTitle.trim() || `${currentSection.label} — Bài ${lesson.num}`;
                  if (currentRoomNumber !== null) {
                    const rm = onEnsureRoomOpen(
                      lesson.id,
                      currentRoomNumber,
                      selectedRoomTeacherId
                    );
                    onAddQuickGameToRoom(rm, cleanTitle, quickUrl.trim(), quickMode);
                  } else {
                    onAddQuickGameLink(
                      lesson.id,
                      currentSection.key,
                      cleanTitle,
                      quickUrl.trim(),
                      quickMode
                    );
                  }
                  setQuickTitle('');
                  setQuickUrl('');
                }}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1"
              >
                <input
                  type="text"
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="Tiêu đề link..."
                  className="sm:col-span-4 px-3 py-2 rounded-xl border border-[#071E12] text-xs outline-none"
                />
                <input
                  type="text"
                  required
                  value={quickUrl}
                  onChange={(e) => setQuickUrl(e.target.value)}
                  placeholder="https://... hoặc /tenfile.html"
                  className="sm:col-span-4 px-3 py-2 rounded-xl border border-[#071E12] text-xs font-mono outline-none"
                />
                <select
                  value={quickMode}
                  onChange={(e) => setQuickMode(e.target.value as 'game_embed' | 'game_newtab')}
                  className="sm:col-span-2 px-2 py-2 rounded-xl border border-[#071E12] text-xs font-bold outline-none"
                >
                  <option value="game_embed">Nhúng trực tiếp</option>
                  <option value="game_newtab">Mở tab mới</option>
                </select>
                <button
                  type="submit"
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl bg-[#0F2942] hover:bg-[#163A5C] text-white text-xs font-extrabold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm</span>
                </button>
              </form>
            </div>

            {/* Homework Metadata Editor (ONLY shown inside Admin modal when in homework) */}
            {currentSection.kind === 'homework' && (
              <div className="rounded-2xl bg-white border-2 border-[#071E12] p-4 space-y-2.5">
                <div className="text-xs font-extrabold text-[#0F2942] flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#FF6B00]" />
                  <span>Dặn dò & Hạn nộp BTVN</span>
                </div>
                <textarea
                  rows={2}
                  value={hwNote}
                  onChange={(e) => setHwNote(e.target.value)}
                  placeholder="Nhập dặn dò BTVN..."
                  className="w-full px-3 py-2 rounded-xl border border-[#071E12] bg-[#FFF8EB] text-xs outline-none"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={hwDueDate}
                    onChange={(e) => setHwDueDate(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[#071E12] bg-[#FFF8EB] text-xs font-bold"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onSaveHomeworkMeta(lesson.id, {
                        note: hwNote,
                        dueDate: hwDueDate,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Lưu dặn dò</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
