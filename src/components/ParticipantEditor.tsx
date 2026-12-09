import React, { useEffect, useMemo, useState } from 'react';
import { GroupState, SeatDragMode, SeatPerson } from '../types';
import {
  Users,
  Plus,
  Trash2,
  Crown,
  GripVertical,
  BookUser,
  BookmarkPlus,
  Search,
  Check,
  ChevronDown,
  ChevronRight,
  ListOrdered,
  Columns2,
} from 'lucide-react';
import {
  SeatGroupKey,
  SeatRef,
  getOrderedGroupSeatRefs,
  isSameSeatRef,
  parseSeatRef,
  serializeSeatRef,
} from '../utils/seatSwap';
import {
  DirectoryMember,
  bulkUpsertMembers,
  extractDepartmentFromColumnLabel,
  isIndexedDbAvailable,
  listMembers,
  upsertMember,
} from '../db/seatingDb';

export type ParticipantViewMode = 'priority' | 'split';

interface ParticipantEditorProps {
  title: string;
  isHost: boolean;
  group: GroupState;
  onUpdateGroup: (updatedGroup: GroupState) => void;
  dragMode?: SeatDragMode;
  onReorderSeats?: (source: SeatRef, target: SeatRef) => void;
  onSwapSeats?: (source: SeatRef, target: SeatRef) => void;
  directoryMembers?: DirectoryMember[];
  onSaveToDirectory?: (member: {
    name: string;
    title: string;
    department?: string;
  }) => Promise<DirectoryMember | null> | void;
  onSaveGroupToDirectory?: (
    group: GroupState,
    department: string
  ) =>
    | Promise<{ added: number; skipped: number } | void>
    | { added: number; skipped: number }
    | void;
}

const DND_MIME = 'application/x-diplomatic-seat';

const GROUP_THEME = {
  host: {
    heading: 'text-sky-400',
    pill: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    pillLabel: 'CHỦ NHÀ',
    cardBorder: 'border-sky-500/45',
    focusBorder: 'focus:border-sky-400',
    seatBadge: 'bg-sky-600 text-white font-bold',
    crownHeading: 'text-sky-300',
    addButton: 'text-sky-400 hover:text-sky-300 hover:border-sky-500/50',
    pickerOpen: 'bg-sky-500/20 border-sky-400 text-sky-300',
    pickerItemHover: 'hover:border-sky-500/60',
    dropTargetCard: 'border-sky-400 ring-2 ring-sky-400/70 bg-[#2b2e33]',
    dropTargetRow: 'bg-[#2a2d34] ring-2 ring-sky-400/80 border-sky-400',
    swapBadge: 'bg-sky-500/20 border-sky-400/60 text-sky-200',
  },
  guest: {
    heading: 'text-amber-400',
    pill: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    pillLabel: 'KHÁCH',
    cardBorder: 'border-amber-500/45',
    focusBorder: 'focus:border-amber-400',
    seatBadge: 'bg-amber-500 text-slate-950 font-extrabold',
    crownHeading: 'text-amber-400',
    addButton: 'text-amber-400 hover:text-amber-300 hover:border-amber-500/50',
    pickerOpen: 'bg-amber-500/20 border-amber-400 text-amber-300',
    pickerItemHover: 'hover:border-amber-500/60',
    dropTargetCard: 'border-amber-300 ring-2 ring-amber-400/80 bg-[#2b2e33]',
    dropTargetRow: 'bg-[#2a2d34] ring-2 ring-amber-400/80 border-amber-300',
    swapBadge: 'bg-amber-500/20 border-amber-400/60 text-amber-200',
  },
} as const;

// Shared fallback for browsers/test environments where synthetic DragEvent lacks dataTransfer
let activeEditorDragSource: SeatRef | null = null;

function readDragSource(e: React.DragEvent): SeatRef | null {
  try {
    const raw =
      e.dataTransfer?.getData(DND_MIME) || e.dataTransfer?.getData('text/plain');
    const parsed = parseSeatRef(raw);
    if (parsed) return parsed;
  } catch {
    // Ignore dataTransfer read errors
  }
  return activeEditorDragSource;
}

function getSlotKey(ref: SeatRef): string {
  if (ref.slot === 'center') return 'center';
  return ref.slot === 'leftSeats' ? `left-${ref.index}` : `right-${ref.index}`;
}

function reorderWithinGroupFallback(
  group: GroupState,
  source: SeatRef,
  target: SeatRef,
  dragMode: SeatDragMode
): GroupState {
  if (source.group !== target.group || isSameSeatRef(source, target)) return group;

  const readPerson = (ref: SeatRef): SeatPerson | null => {
    if (ref.slot === 'center') return group.center;
    if (typeof ref.index !== 'number') return null;
    return group[ref.slot][ref.index] ?? null;
  };

  const applyOccupant = (
    g: GroupState,
    ref: SeatRef,
    occ: { name: string; title: string }
  ): GroupState => {
    if (ref.slot === 'center') {
      return { ...g, center: { ...g.center, name: occ.name, title: occ.title } };
    }
    if (typeof ref.index !== 'number') return g;
    return {
      ...g,
      [ref.slot]: g[ref.slot].map((item, i) =>
        i === ref.index ? { ...item, name: occ.name, title: occ.title } : item
      ),
    };
  };

  if (dragMode === 'shift') {
    const orderedRefs = getOrderedGroupSeatRefs(group, source.group);
    const sourceIdx = orderedRefs.findIndex((ref) => isSameSeatRef(ref, source));
    const targetIdx = orderedRefs.findIndex((ref) => isSameSeatRef(ref, target));
    if (sourceIdx === -1 || targetIdx === -1 || sourceIdx === targetIdx) {
      return group;
    }

    const occupants = orderedRefs.map((ref) => {
      const person = readPerson(ref);
      return { name: person?.name ?? '', title: person?.title ?? '' };
    });
    const nextOccupants = [...occupants];
    const [moved] = nextOccupants.splice(sourceIdx, 1);
    nextOccupants.splice(targetIdx, 0, moved);

    let nextGroup = group;
    for (let i = 0; i < orderedRefs.length; i++) {
      nextGroup = applyOccupant(nextGroup, orderedRefs[i], nextOccupants[i]);
    }
    return nextGroup;
  }

  const sPerson = readPerson(source);
  const tPerson = readPerson(target);
  if (!sPerson || !tPerson) return group;

  const sOccupant = { name: sPerson.name, title: sPerson.title };
  const tOccupant = { name: tPerson.name, title: tPerson.title };

  return applyOccupant(applyOccupant(group, source, tOccupant), target, sOccupant);
}

export const ParticipantEditor: React.FC<ParticipantEditorProps> = ({
  title,
  isHost,
  group,
  onUpdateGroup,
  dragMode = 'swap' as SeatDragMode,
  onReorderSeats,
  onSwapSeats,
  directoryMembers,
  onSaveToDirectory,
  onSaveGroupToDirectory,
}) => {
  const groupKey: SeatGroupKey = isHost ? 'host' : 'guest';
  const theme = GROUP_THEME[groupKey];
  const totalSeats = 1 + group.leftSeats.length + group.rightSeats.length;

  const [isExpanded, setIsExpanded] = useState(true);
  const [viewMode, setViewMode] = useState<ParticipantViewMode>('priority');
  const [dragSource, setDragSource] = useState<SeatRef | null>(null);
  const [dropTarget, setDropTarget] = useState<SeatRef | null>(null);

  const [localMembers, setLocalMembers] = useState<DirectoryMember[]>([]);
  const [activePickerKey, setActivePickerKey] = useState<string | null>(null);
  const [pickerQuery, setPickerQuery] = useState<string>('');
  const [justSavedKey, setJustSavedKey] = useState<string | null>(null);
  const [groupSaveFeedback, setGroupSaveFeedback] = useState<string | null>(null);
  const [isSavingGroup, setIsSavingGroup] = useState<boolean>(false);

  useEffect(() => {
    if (directoryMembers !== undefined) return;
    let cancelled = false;
    listMembers().then((items) => {
      if (!cancelled) setLocalMembers(items);
    });
    return () => {
      cancelled = true;
    };
  }, [directoryMembers]);

  const effectiveMembers = directoryMembers ?? localMembers;

  const filteredMembers = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return effectiveMembers;
    return effectiveMembers.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q)
    );
  }, [effectiveMembers, pickerQuery]);

  const orderedRefs = useMemo(
    () => getOrderedGroupSeatRefs(group, groupKey),
    [group, groupKey]
  );

  const splitVisualRefs = useMemo<SeatRef[]>(() => {
    const refs: SeatRef[] = [{ group: groupKey, slot: 'center' }];
    group.leftSeats.forEach((_, idx) =>
      refs.push({ group: groupKey, slot: 'leftSeats', index: idx })
    );
    group.rightSeats.forEach((_, idx) =>
      refs.push({ group: groupKey, slot: 'rightSeats', index: idx })
    );
    return refs;
  }, [group.leftSeats, group.rightSeats, groupKey]);

  const isMemberAlreadySaved = (person: SeatPerson): boolean => {
    const pName = person.name.trim().toLowerCase();
    const pTitle = person.title.trim().toLowerCase();
    if (!pName) return true;
    return effectiveMembers.some(
      (m) =>
        m.name.trim().toLowerCase() === pName &&
        m.title.trim().toLowerCase() === pTitle
    );
  };

  const handleSaveSeatMember = async (slotKey: string, person: SeatPerson) => {
    const trimmedName = person.name.trim();
    if (!trimmedName) return;

    if (onSaveToDirectory) {
      await onSaveToDirectory({ name: trimmedName, title: person.title.trim() });
    } else {
      const saved = await upsertMember({
        name: trimmedName,
        title: person.title.trim(),
        department: '',
      });
      if (saved) {
        const refreshed = await listMembers();
        setLocalMembers(refreshed);
      }
    }

    setJustSavedKey(slotKey);
    setTimeout(() => {
      setJustSavedKey((prev) => (prev === slotKey ? null : prev));
    }, 1800);
  };

  const handleSaveGroup = async () => {
    if (isSavingGroup) return;
    const department = extractDepartmentFromColumnLabel(group.columnLabel);
    const namedItems = orderedRefs
      .map((ref) => {
        if (ref.slot === 'center') return group.center;
        return typeof ref.index === 'number' ? group[ref.slot][ref.index] : undefined;
      })
      .filter((s): s is SeatPerson => Boolean(s && s.name.trim().length > 0))
      .map((s) => ({
        name: s.name.trim(),
        title: s.title.trim(),
        department,
      }));

    if (namedItems.length === 0) {
      setGroupSaveFeedback('Chưa có ghế nào có họ tên để lưu.');
      setTimeout(() => setGroupSaveFeedback(null), 3000);
      return;
    }

    setIsSavingGroup(true);
    try {
      if (onSaveGroupToDirectory) {
        const res = await onSaveGroupToDirectory(group, department);
        if (
          res &&
          typeof res.added === 'number' &&
          typeof res.skipped === 'number'
        ) {
          setGroupSaveFeedback(
            `Đã lưu ${res.added} người, bỏ qua ${res.skipped} trùng`
          );
        } else {
          setGroupSaveFeedback(`Đã lưu ${namedItems.length} người vào danh bạ`);
        }
      } else {
        const res = await bulkUpsertMembers(namedItems);
        if (isIndexedDbAvailable()) {
          const refreshed = await listMembers();
          setLocalMembers(refreshed);
        }
        setGroupSaveFeedback(
          `Đã lưu ${res.added} người, bỏ qua ${res.skipped} trùng`
        );
      }
    } finally {
      setIsSavingGroup(false);
      setTimeout(() => {
        setGroupSaveFeedback(null);
      }, 3500);
    }
  };

  const togglePicker = (slotKey: string) => {
    setActivePickerKey((prev) => {
      const next = prev === slotKey ? null : slotKey;
      setPickerQuery('');
      return next;
    });
  };

  const applyMemberToCenter = (member: DirectoryMember) => {
    onUpdateGroup({
      ...group,
      center: {
        ...group.center,
        name: member.name,
        title: member.title,
      },
    });
    setActivePickerKey(null);
    setPickerQuery('');
  };

  const applyMemberToSeatList = (
    listName: 'leftSeats' | 'rightSeats',
    index: number,
    member: DirectoryMember
  ) => {
    const list = group[listName].map((item, idx) =>
      idx === index ? { ...item, name: member.name, title: member.title } : item
    );
    onUpdateGroup({ ...group, [listName]: list });
    setActivePickerKey(null);
    setPickerQuery('');
  };

  const renderDirectoryActions = (
    slotKey: string,
    person: SeatPerson,
    onSelectMember: (member: DirectoryMember) => void
  ) => {
    const isOpen = activePickerKey === slotKey;
    const canSave = person.name.trim().length > 0 && !isMemberAlreadySaved(person);
    const isSaved = justSavedKey === slotKey;

    return (
      <div className="space-y-1.5 mt-1">
        <div className="flex items-center justify-between gap-1.5 pl-6">
          <button
            type="button"
            data-testid={`pick-member-${groupKey}-${slotKey}`}
            onClick={() => togglePicker(slotKey)}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
              isOpen
                ? theme.pickerOpen
                : 'bg-[#1a1c1e] hover:bg-[#2a2d32] border-[#3f4144] text-slate-300'
            }`}
            title="Chọn nhân sự từ danh bạ để điền nhanh (giữ nguyên số ghế)"
          >
            <BookUser className={`w-3 h-3 ${theme.heading}`} />
            <span>Chọn từ danh bạ</span>
          </button>

          {isSaved ? (
            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-medium px-1.5">
              <Check className="w-3 h-3" />
              <span>Đã lưu danh bạ</span>
            </span>
          ) : (
            canSave && (
              <button
                type="button"
                data-testid={`save-member-${groupKey}-${slotKey}`}
                onClick={() => handleSaveSeatMember(slotKey, person)}
                className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-[#1a1c1e] hover:bg-emerald-950/60 border border-[#3f4144] hover:border-emerald-700 text-emerald-400 transition-colors cursor-pointer"
                title="Lưu nhanh họ tên & chức danh vào danh bạ"
              >
                <BookmarkPlus className="w-3 h-3" />
                <span>+ Lưu vào danh bạ</span>
              </button>
            )
          )}
        </div>

        {isOpen && (
          <div
            data-testid={`member-picker-dropdown-${groupKey}-${slotKey}`}
            className="ml-6 p-2 bg-[#16181a] border border-[#3f4144] rounded-md shadow-xl space-y-1.5"
          >
            <div className="relative">
              <Search className="w-3 h-3 text-[#8e9299] absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Tìm tên, chức danh, đơn vị..."
                className={`w-full bg-[#242629] border border-[#3f4144] rounded pl-6 pr-2 py-1 text-[11px] text-white focus:outline-none ${theme.focusBorder}`}
                autoFocus
              />
            </div>
            <div className="max-h-36 overflow-y-auto custom-scrollbar space-y-1">
              {filteredMembers.length === 0 ? (
                <div className="text-[11px] text-[#8e9299] italic text-center py-2">
                  {effectiveMembers.length === 0
                    ? 'Chưa có nhân sự trong danh bạ.'
                    : 'Không tìm thấy nhân sự phù hợp.'}
                </div>
              ) : (
                filteredMembers.map((member) => (
                  <button
                    key={member.id ?? `${member.name}-${member.title}`}
                    type="button"
                    onClick={() => onSelectMember(member)}
                    className={`w-full text-left px-2 py-1.5 rounded bg-[#242629] hover:bg-[#2f3237] border border-transparent ${theme.pickerItemHover} transition-colors cursor-pointer`}
                  >
                    <div className="font-semibold text-white text-[11px] truncate">
                      {member.name}
                    </div>
                    {(member.title || member.department) && (
                      <div className="text-[10px] text-[#8e9299] truncate">
                        {[member.title, member.department]
                          .filter(Boolean)
                          .join(' • ')}
                      </div>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  const updateColumnLabel = (label: string) => {
    onUpdateGroup({ ...group, columnLabel: label });
  };

  const updatePrefix = (prefix: string) => {
    onUpdateGroup({ ...group, prefix });
  };

  const updateCenterPerson = (field: keyof SeatPerson, val: string) => {
    onUpdateGroup({
      ...group,
      center: { ...group.center, [field]: val },
    });
  };

  const updateSeatItem = (
    listName: 'leftSeats' | 'rightSeats',
    index: number,
    field: keyof SeatPerson,
    val: string
  ) => {
    const list = [...group[listName]];
    list[index] = { ...list[index], [field]: val };
    onUpdateGroup({ ...group, [listName]: list });
  };

  const deleteSeatItem = (listName: 'leftSeats' | 'rightSeats', index: number) => {
    const list = group[listName].filter((_, i) => i !== index);
    onUpdateGroup({ ...group, [listName]: list });
  };

  const addLeftSeat = () => {
    const existingOdds = group.leftSeats
      .map((s) => parseInt(s.seatId.replace(/\D/g, ''), 10))
      .filter((num) => !isNaN(num) && num % 2 === 1);

    const maxOdd = existingOdds.length > 0 ? Math.max(...existingOdds) : 1;
    const nextOdd = maxOdd + 2;
    const newSeatId = `${group.prefix}${nextOdd}`;

    const newPerson: SeatPerson = {
      seatId: newSeatId,
      name: '',
      title: '',
    };

    onUpdateGroup({
      ...group,
      leftSeats: [...group.leftSeats, newPerson],
    });
  };

  const addRightSeat = () => {
    const existingEvens = group.rightSeats
      .map((s) => parseInt(s.seatId.replace(/\D/g, ''), 10))
      .filter((num) => !isNaN(num) && num % 2 === 0);

    const maxEven = existingEvens.length > 0 ? Math.max(...existingEvens) : 0;
    const nextEven = maxEven + 2;
    const newSeatId = `${group.prefix}${nextEven}`;

    const newPerson: SeatPerson = {
      seatId: newSeatId,
      name: '',
      title: '',
    };

    onUpdateGroup({
      ...group,
      rightSeats: [...group.rightSeats, newPerson],
    });
  };

  const handleDragStart = (e: React.DragEvent, ref: SeatRef) => {
    activeEditorDragSource = ref;
    setDragSource(ref);
    const payload = serializeSeatRef(ref);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      try {
        e.dataTransfer.setData(DND_MIME, payload);
        e.dataTransfer.setData('text/plain', payload);
      } catch {
        // Ignore restricted dataTransfer writes
      }
    }
  };

  const handleDragEnd = () => {
    activeEditorDragSource = null;
    setDragSource(null);
    setDropTarget(null);
  };

  const handleDragOver = (e: React.DragEvent, targetRef: SeatRef) => {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    const sourceRef = readDragSource(e);
    if (sourceRef && !dragSource) {
      setDragSource(sourceRef);
    }
    if (sourceRef && isSameSeatRef(sourceRef, targetRef)) {
      return;
    }
    if (!isSameSeatRef(dropTarget, targetRef)) {
      setDropTarget(targetRef);
    }
  };

  const handleDragLeave = (e: React.DragEvent, targetRef: SeatRef) => {
    if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget as Node)) {
      return;
    }
    if (isSameSeatRef(dropTarget, targetRef)) {
      setDropTarget(null);
    }
  };

  const handleDrop = (e: React.DragEvent, targetRef: SeatRef) => {
    e.preventDefault();
    const sourceRef = readDragSource(e);
    activeEditorDragSource = null;
    setDragSource(null);
    setDropTarget(null);

    if (!sourceRef || isSameSeatRef(sourceRef, targetRef)) {
      return;
    }

    if (onReorderSeats) {
      onReorderSeats(sourceRef, targetRef);
    } else if (onSwapSeats) {
      onSwapSeats(sourceRef, targetRef);
    } else if (sourceRef.group === groupKey && targetRef.group === groupKey) {
      onUpdateGroup(
        reorderWithinGroupFallback(group, sourceRef, targetRef, dragMode)
      );
    }
  };

  const dragActionTitle =
    dragMode === 'shift'
      ? 'Kéo để chèn & đẩy thứ tự người ngồi (giữ nguyên số ghế)'
      : 'Kéo để hoán đổi người ngồi (giữ nguyên số ghế)';

  const getDropFeedback = (
    targetRef: SeatRef
  ): {
    isTarget: boolean;
    showSwapBadge: boolean;
    insertPosition: 'before' | 'after' | null;
    priorityPosition: number;
  } => {
    const isTarget = isSameSeatRef(dropTarget, targetRef);
    const priorityIdx = orderedRefs.findIndex((ref) =>
      isSameSeatRef(ref, targetRef)
    );
    const priorityPosition = priorityIdx >= 0 ? priorityIdx + 1 : 1;

    if (!isTarget) {
      return {
        isTarget: false,
        showSwapBadge: false,
        insertPosition: null,
        priorityPosition,
      };
    }

    const activeSource = dragSource ?? activeEditorDragSource;
    if (
      dragMode === 'shift' &&
      activeSource &&
      activeSource.group === groupKey
    ) {
      const visualList = viewMode === 'priority' ? orderedRefs : splitVisualRefs;
      const sourceIdx = visualList.findIndex((ref) =>
        isSameSeatRef(ref, activeSource)
      );
      const targetIdx = visualList.findIndex((ref) =>
        isSameSeatRef(ref, targetRef)
      );
      const insertPosition: 'before' | 'after' =
        sourceIdx !== -1 && targetIdx !== -1 && sourceIdx < targetIdx
          ? 'after'
          : 'before';
      return {
        isTarget: true,
        showSwapBadge: false,
        insertPosition,
        priorityPosition,
      };
    }

    return {
      isTarget: true,
      showSwapBadge:
        dragMode === 'swap' ||
        Boolean(activeSource && activeSource.group !== groupKey),
      insertPosition: null,
      priorityPosition,
    };
  };

  const renderInsertionLine = (
    slotKey: string,
    position: 'before' | 'after',
    priorityPosition: number
  ) => (
    <div
      data-testid={`editor-insert-line-${groupKey}-${slotKey}`}
      data-position={position}
      className={`absolute left-1 right-1 z-20 flex items-center gap-1.5 pointer-events-none transition-opacity duration-150 ${
        position === 'before' ? '-top-2.5' : '-bottom-2.5'
      }`}
    >
      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
      <div className="h-0.5 bg-emerald-400 flex-1 rounded-full shadow-[0_0_8px_rgba(52,211,153,0.85)]" />
      <span className="px-1.5 py-0.5 rounded bg-emerald-500/90 border border-emerald-300 text-slate-950 text-[10px] font-extrabold shrink-0 shadow-sm">
        Chèn vào vị trí #{priorityPosition}
      </span>
    </div>
  );

  const renderSwapBadge = (slotKey: string) => (
    <span
      data-testid={`editor-swap-badge-${groupKey}-${slotKey}`}
      className={`px-1.5 py-0.5 rounded border text-[10px] font-bold transition-all duration-150 ${theme.swapBadge}`}
    >
      Hoán đổi
    </span>
  );

  const centerRef: SeatRef = { group: groupKey, slot: 'center' };
  const centerFeedback = getDropFeedback(centerRef);

  return (
    <div className={`${isExpanded ? 'space-y-4' : ''} text-slate-200`}>
      {/* Header row: collapse toggle + "+ Lưu cả đoàn" action */}
      <div
        className={`flex items-center justify-between gap-2 ${
          isExpanded ? 'border-b border-[#2d2f33] pb-2' : ''
        }`}
      >
        <button
          type="button"
          data-testid={`toggle-group-${groupKey}`}
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded((prev) => !prev)}
          className="min-w-0 flex-1 flex items-center justify-between gap-2 text-left cursor-pointer rounded px-1 -mx-1 py-0.5 hover:bg-[#2a2d32]/60 transition-colors"
        >
          <div className="min-w-0 flex-1">
            <div
              className={`flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider ${theme.heading}`}
            >
              {isExpanded ? (
                <ChevronDown className="w-4 h-4 shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 shrink-0" />
              )}
              <Users className="w-4 h-4 shrink-0" />
              <span className="truncate">{title}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider border shrink-0 ${theme.pill}`}
              >
                {theme.pillLabel}
              </span>
            </div>
            {!isExpanded && group.columnLabel && (
              <div className="mt-1 pl-6 text-[11px] text-slate-300 font-medium truncate">
                {group.columnLabel}
              </div>
            )}
          </div>
          <span
            data-testid={`group-seat-count-${groupKey}`}
            className="text-[11px] font-semibold text-slate-300 bg-[#1a1c1e] border border-[#3f4144] rounded px-2 py-0.5 shrink-0"
          >
            {totalSeats} ghế
          </span>
        </button>

        <button
          type="button"
          data-testid={`save-group-directory-${groupKey}`}
          disabled={isSavingGroup}
          onClick={(e) => {
            e.stopPropagation();
            void handleSaveGroup();
          }}
          title="Lưu toàn bộ thành viên có tên trong đoàn vào danh bạ"
          className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold bg-[#1a1c1e] hover:bg-emerald-950/60 border border-[#3f4144] hover:border-emerald-700 text-emerald-400 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
        >
          <BookmarkPlus className="w-3 h-3" />
          <span>+ Lưu cả đoàn</span>
        </button>
      </div>

      {groupSaveFeedback && (
        <div
          role="status"
          data-testid={`save-group-feedback-${groupKey}`}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-emerald-950/60 border border-emerald-700/60 text-emerald-300 text-[11px] font-medium"
        >
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>{groupSaveFeedback}</span>
        </div>
      )}

      {isExpanded && (
        <div className="space-y-3 text-xs">
          {/* Column Label & Prefix */}
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block text-[#8e9299] mb-1 text-[10px] uppercase font-bold tracking-wider">
                Tên Cột / Đoàn
              </label>
              <input
                type="text"
                value={group.columnLabel}
                onChange={(e) => updateColumnLabel(e.target.value)}
                className={`w-full bg-[#242629] border border-[#3f4144] rounded p-2 text-xs text-white focus:outline-none ${theme.focusBorder} font-bold`}
                placeholder={
                  isHost
                    ? 'VD: ĐƠN VỊ CHỦ NHÀ (CHỦ NHÀ)'
                    : 'VD: ĐƠN VỊ KHÁCH (KHÁCH)'
                }
              />
            </div>
            <div>
              <label className="block text-[#8e9299] mb-1 text-[10px] uppercase font-bold tracking-wider">
                Tiền tố
              </label>
              <input
                type="text"
                value={group.prefix}
                onChange={(e) => updatePrefix(e.target.value)}
                className={`w-full bg-[#242629] border border-[#3f4144] rounded p-2 text-xs text-white focus:outline-none ${theme.focusBorder} text-center font-mono uppercase`}
                placeholder={isHost ? 'C' : 'K'}
              />
            </div>
          </div>

          {/* View Mode Toggle: Thứ tự 1 -> N vs Chia Trái / Phải */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
              Chế độ danh sách
            </span>
            <div className="inline-flex bg-[#1a1c1e] p-0.5 rounded-md border border-[#3f4144]">
              <button
                type="button"
                data-testid={`view-mode-priority-${groupKey}`}
                aria-pressed={viewMode === 'priority'}
                onClick={() => setViewMode('priority')}
                className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                  viewMode === 'priority'
                    ? theme.seatBadge
                    : 'text-[#8e9299] hover:text-white'
                }`}
              >
                <ListOrdered className="w-3 h-3" />
                <span>Thứ tự 1 → N</span>
              </button>
              <button
                type="button"
                data-testid={`view-mode-split-${groupKey}`}
                aria-pressed={viewMode === 'split'}
                onClick={() => setViewMode('split')}
                className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                  viewMode === 'split'
                    ? theme.seatBadge
                    : 'text-[#8e9299] hover:text-white'
                }`}
              >
                <Columns2 className="w-3 h-3" />
                <span>Chia Trái / Phải</span>
              </button>
            </div>
          </div>

          {viewMode === 'priority' ? (
            <div
              data-testid={`priority-seat-list-${groupKey}`}
              className="space-y-1.5"
            >
              {orderedRefs.map((ref, idx) => {
                const slotKey = getSlotKey(ref);
                const priorityNumber = idx + 1;
                const feedback = getDropFeedback(ref);
                const isCenter = ref.slot === 'center';
                const person = isCenter
                  ? group.center
                  : group[ref.slot][ref.index!];

                if (!person) return null;

                const sideBadgeLabel = isCenter
                  ? 'Trung tâm'
                  : ref.slot === 'rightSeats'
                    ? 'Phải'
                    : 'Trái';

                const sideBadgeClass = isCenter
                  ? `${theme.pill}`
                  : ref.slot === 'rightSeats'
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                    : 'bg-slate-700/40 text-slate-300 border-slate-600/50';

                return (
                  <div key={`${groupKey}-${slotKey}`} className="relative">
                    {feedback.insertPosition === 'before' &&
                      renderInsertionLine(
                        slotKey,
                        'before',
                        feedback.priorityPosition
                      )}

                    <div
                      data-testid={`editor-seat-row-${groupKey}-${slotKey}`}
                      onDragOver={(e) => handleDragOver(e, ref)}
                      onDragLeave={(e) => handleDragLeave(e, ref)}
                      onDrop={(e) => handleDrop(e, ref)}
                      className={`p-2 bg-[#242629] border rounded-md space-y-1.5 transition-all duration-150 ${
                        feedback.showSwapBadge
                          ? isCenter
                            ? theme.dropTargetCard
                            : theme.dropTargetRow
                          : feedback.insertPosition
                            ? 'border-emerald-500/60 bg-[#272c2a]'
                            : isCenter
                              ? theme.cardBorder
                              : 'border-[#2d2f33]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-[#1a1c1e] border border-[#3f4144] font-mono text-[10px] font-bold text-slate-200">
                            #{priorityNumber}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${sideBadgeClass}`}
                          >
                            {isCenter && <Crown className="w-2.5 h-2.5" />}
                            <span>{sideBadgeLabel}</span>
                          </span>
                        </div>
                        {feedback.showSwapBadge && renderSwapBadge(slotKey)}
                      </div>

                      <div
                        className={`grid gap-1.5 items-center ${
                          isCenter
                            ? 'grid-cols-[20px_56px_1fr_1fr]'
                            : 'grid-cols-[20px_52px_1fr_1fr_28px]'
                        }`}
                      >
                        <div
                          draggable
                          data-testid={`editor-seat-drag-${groupKey}-${slotKey}`}
                          onDragStart={(e) => handleDragStart(e, ref)}
                          onDragEnd={handleDragEnd}
                          role="button"
                          tabIndex={0}
                          aria-label={`Kéo để sắp xếp vị trí ${person.seatId || `#${priorityNumber}`}`}
                          title={dragActionTitle}
                          className="flex items-center justify-center h-7 rounded text-[#8e9299] hover:text-white hover:bg-[#2f3237] cursor-grab active:cursor-grabbing"
                        >
                          <GripVertical className="w-3.5 h-3.5 pointer-events-none" />
                        </div>

                        <input
                          type="text"
                          value={person.seatId}
                          onChange={(e) =>
                            isCenter
                              ? updateCenterPerson('seatId', e.target.value)
                              : updateSeatItem(
                                  ref.slot as 'leftSeats' | 'rightSeats',
                                  ref.index!,
                                  'seatId',
                                  e.target.value
                                )
                          }
                          className={`w-full ${theme.seatBadge} text-center rounded px-1 py-1 font-mono border border-transparent focus:outline-none ${theme.focusBorder}`}
                          placeholder={`${group.prefix || (isHost ? 'C' : 'K')}${priorityNumber}`}
                        />

                        <input
                          type="text"
                          value={person.name}
                          onChange={(e) =>
                            isCenter
                              ? updateCenterPerson('name', e.target.value)
                              : updateSeatItem(
                                  ref.slot as 'leftSeats' | 'rightSeats',
                                  ref.index!,
                                  'name',
                                  e.target.value
                                )
                          }
                          className={`w-full bg-[#1a1c1e] border border-[#3f4144] rounded px-2 py-1 text-white ${
                            isCenter ? 'font-semibold' : ''
                          } focus:outline-none ${theme.focusBorder}`}
                          placeholder="Họ và tên"
                        />

                        <input
                          type="text"
                          value={person.title}
                          onChange={(e) =>
                            isCenter
                              ? updateCenterPerson('title', e.target.value)
                              : updateSeatItem(
                                  ref.slot as 'leftSeats' | 'rightSeats',
                                  ref.index!,
                                  'title',
                                  e.target.value
                                )
                          }
                          className={`w-full bg-[#1a1c1e] border border-[#3f4144] rounded px-2 py-1 text-[#8e9299] focus:outline-none ${theme.focusBorder}`}
                          placeholder={isCenter ? 'Chức danh' : 'Chức danh / Vị trí'}
                        />

                        {!isCenter && (
                          <button
                            type="button"
                            onClick={() =>
                              deleteSeatItem(
                                ref.slot as 'leftSeats' | 'rightSeats',
                                ref.index!
                              )
                            }
                            className="p-1 text-[#8e9299] hover:text-red-400 hover:bg-[#2a2d32] rounded transition-colors flex items-center justify-center cursor-pointer"
                            title="Xóa vị trí này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {renderDirectoryActions(slotKey, person, (member) =>
                        isCenter
                          ? applyMemberToCenter(member)
                          : applyMemberToSeatList(
                              ref.slot as 'leftSeats' | 'rightSeats',
                              ref.index!,
                              member
                            )
                      )}
                    </div>

                    {feedback.insertPosition === 'after' &&
                      renderInsertionLine(
                        slotKey,
                        'after',
                        feedback.priorityPosition
                      )}
                  </div>
                );
              })}

              {/* Add Seat Controls in Priority Mode */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={addRightSeat}
                  className={`flex items-center justify-center gap-1 bg-[#242629] hover:bg-[#2a2d32] ${theme.addButton} px-2 py-1.5 rounded text-[10px] font-semibold transition-colors border border-[#3f4144] cursor-pointer`}
                >
                  <Plus className="w-3 h-3" />
                  <span>Thêm vị trí chẵn (Phải)</span>
                </button>
                <button
                  type="button"
                  onClick={addLeftSeat}
                  className={`flex items-center justify-center gap-1 bg-[#242629] hover:bg-[#2a2d32] ${theme.addButton} px-2 py-1.5 rounded text-[10px] font-semibold transition-colors border border-[#3f4144] cursor-pointer`}
                >
                  <Plus className="w-3 h-3" />
                  <span>Thêm vị trí lẻ (Trái)</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              data-testid={`split-seat-list-${groupKey}`}
              className="space-y-3"
            >
              {/* Center Leader (Trưởng đoàn - C1/K1) */}
              <div className="relative">
                {centerFeedback.insertPosition === 'before' &&
                  renderInsertionLine(
                    'center',
                    'before',
                    centerFeedback.priorityPosition
                  )}

              <div
                data-testid={`editor-seat-row-${groupKey}-center`}
                onDragOver={(e) => handleDragOver(e, centerRef)}
                onDragLeave={(e) => handleDragLeave(e, centerRef)}
                onDrop={(e) => handleDrop(e, centerRef)}
                className={`p-2.5 bg-[#242629] border rounded-md space-y-2 transition-all duration-150 ${
                  centerFeedback.showSwapBadge
                    ? theme.dropTargetCard
                    : centerFeedback.insertPosition
                      ? 'border-emerald-500/60 bg-[#272c2a]'
                      : theme.cardBorder
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`flex items-center gap-1.5 font-bold text-[10px] uppercase tracking-wider pointer-events-none ${theme.crownHeading}`}
                  >
                    <Crown className="w-3.5 h-3.5" />
                    <span>Trưởng Đoàn / Vị Trí Trung Tâm (Trục chính)</span>
                  </div>
                  {centerFeedback.showSwapBadge && renderSwapBadge('center')}
                </div>
                <div className="grid grid-cols-[20px_56px_1fr_1fr] gap-1.5 items-center">
                  <div
                    draggable
                    data-testid={`editor-seat-drag-${groupKey}-center`}
                    onDragStart={(e) => handleDragStart(e, centerRef)}
                    onDragEnd={handleDragEnd}
                    role="button"
                    tabIndex={0}
                    aria-label={`Kéo để sắp xếp vị trí ${group.center.seatId || 'trung tâm'}`}
                    title={dragActionTitle}
                    className="flex items-center justify-center h-7 rounded text-[#8e9299] hover:text-white hover:bg-[#2f3237] cursor-grab active:cursor-grabbing"
                  >
                    <GripVertical className="w-3.5 h-3.5 pointer-events-none" />
                  </div>
                  <input
                    type="text"
                    value={group.center.seatId}
                    onChange={(e) => updateCenterPerson('seatId', e.target.value)}
                    className={`w-full ${theme.seatBadge} text-center rounded px-1 py-1 font-mono border border-transparent focus:outline-none ${theme.focusBorder}`}
                    placeholder={isHost ? 'C1' : 'K1'}
                  />
                  <input
                    type="text"
                    value={group.center.name}
                    onChange={(e) => updateCenterPerson('name', e.target.value)}
                    className={`w-full bg-[#1a1c1e] border border-[#3f4144] rounded px-2 py-1 text-white font-semibold focus:outline-none ${theme.focusBorder}`}
                    placeholder="Họ và Tên"
                  />
                  <input
                    type="text"
                    value={group.center.title}
                    onChange={(e) => updateCenterPerson('title', e.target.value)}
                    className={`w-full bg-[#1a1c1e] border border-[#3f4144] rounded px-2 py-1 text-[#8e9299] focus:outline-none ${theme.focusBorder}`}
                    placeholder="Chức danh"
                  />
                </div>
                {renderDirectoryActions(
                  'center',
                  group.center,
                  applyMemberToCenter
                )}
              </div>

              {centerFeedback.insertPosition === 'after' &&
                renderInsertionLine(
                  'center',
                  'after',
                  centerFeedback.priorityPosition
                )}
              </div>

              {/* Left Seats (Odd numbers: C3, C5, C7...) */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-[#8e9299] font-bold text-[10px] uppercase tracking-wider">
                  <span>
                    Dãy bên trái (Số Lẻ: {group.prefix}3, {group.prefix}5,{' '}
                    {group.prefix}7...)
                  </span>
                  <button
                    type="button"
                    onClick={addLeftSeat}
                    className={`flex items-center gap-1 bg-[#242629] hover:bg-[#2a2d32] ${theme.addButton} px-2 py-0.5 rounded text-[10px] transition-colors border border-[#3f4144] cursor-pointer`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Thêm vị trí lẻ</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  {group.leftSeats.map((person, idx) => {
                    const seatRef: SeatRef = {
                      group: groupKey,
                      slot: 'leftSeats',
                      index: idx,
                    };
                    const slotKey = `left-${idx}`;
                    const feedback = getDropFeedback(seatRef);
                    return (
                      <div key={idx} className="relative">
                        {feedback.insertPosition === 'before' &&
                          renderInsertionLine(
                            slotKey,
                            'before',
                            feedback.priorityPosition
                          )}

                        <div
                          data-testid={`editor-seat-row-${groupKey}-${slotKey}`}
                          onDragOver={(e) => handleDragOver(e, seatRef)}
                          onDragLeave={(e) => handleDragLeave(e, seatRef)}
                          onDrop={(e) => handleDrop(e, seatRef)}
                          className={`rounded p-0.5 transition-all duration-150 ${
                            feedback.showSwapBadge
                              ? theme.dropTargetRow
                              : feedback.insertPosition
                                ? 'bg-[#272c2a] ring-1 ring-emerald-500/60'
                                : ''
                          }`}
                        >
                          {feedback.showSwapBadge && (
                            <div className="flex justify-end px-1 pb-1">
                              {renderSwapBadge(slotKey)}
                            </div>
                          )}
                          <div className="grid grid-cols-[20px_52px_1fr_1fr_28px] gap-1.5 items-center">
                            <div
                              draggable
                              data-testid={`editor-seat-drag-${groupKey}-${slotKey}`}
                              onDragStart={(e) => handleDragStart(e, seatRef)}
                              onDragEnd={handleDragEnd}
                              role="button"
                              tabIndex={0}
                              aria-label={`Kéo để sắp xếp vị trí ${person.seatId || `${group.prefix} lẻ`}`}
                              title={dragActionTitle}
                              className="flex items-center justify-center h-7 rounded text-[#8e9299] hover:text-white hover:bg-[#2a2d32] cursor-grab active:cursor-grabbing"
                            >
                              <GripVertical className="w-3.5 h-3.5 pointer-events-none" />
                            </div>
                            <input
                              type="text"
                              value={person.seatId}
                              onChange={(e) =>
                                updateSeatItem(
                                  'leftSeats',
                                  idx,
                                  'seatId',
                                  e.target.value
                                )
                              }
                              className={`w-full ${theme.seatBadge} text-center rounded px-1 py-1 font-mono border border-transparent focus:outline-none ${theme.focusBorder}`}
                              placeholder={`${group.prefix || (isHost ? 'C' : 'K')}3`}
                            />
                            <input
                              type="text"
                              value={person.name}
                              onChange={(e) =>
                                updateSeatItem(
                                  'leftSeats',
                                  idx,
                                  'name',
                                  e.target.value
                                )
                              }
                              className={`w-full bg-[#242629] border border-[#3f4144] rounded px-2 py-1 text-white focus:outline-none ${theme.focusBorder}`}
                              placeholder="Họ và tên"
                            />
                            <input
                              type="text"
                              value={person.title}
                              onChange={(e) =>
                                updateSeatItem(
                                  'leftSeats',
                                  idx,
                                  'title',
                                  e.target.value
                                )
                              }
                              className={`w-full bg-[#242629] border border-[#3f4144] rounded px-2 py-1 text-[#8e9299] focus:outline-none ${theme.focusBorder}`}
                              placeholder="Chức danh / Vị trí"
                            />
                            <button
                              type="button"
                              onClick={() => deleteSeatItem('leftSeats', idx)}
                              className="p-1 text-[#8e9299] hover:text-red-400 hover:bg-[#2a2d32] rounded transition-colors flex items-center justify-center cursor-pointer"
                              title="Xóa vị trí này"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {renderDirectoryActions(slotKey, person, (member) =>
                            applyMemberToSeatList('leftSeats', idx, member)
                          )}
                        </div>

                        {feedback.insertPosition === 'after' &&
                          renderInsertionLine(
                            slotKey,
                            'after',
                            feedback.priorityPosition
                          )}
                      </div>
                    );
                  })}
                  {group.leftSeats.length === 0 && (
                    <div className="text-[#8e9299] italic text-[11px] py-1 text-center">
                      Chưa có vị trí bên trái
                    </div>
                  )}
                </div>
              </div>

              {/* Right Seats (Even numbers: C2, C4, C6...) */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between text-[#8e9299] font-bold text-[10px] uppercase tracking-wider">
                  <span>
                    Dãy bên phải (Số Chẵn: {group.prefix}2, {group.prefix}4,{' '}
                    {group.prefix}6...)
                  </span>
                  <button
                    type="button"
                    onClick={addRightSeat}
                    className={`flex items-center gap-1 bg-[#242629] hover:bg-[#2a2d32] ${theme.addButton} px-2 py-0.5 rounded text-[10px] transition-colors border border-[#3f4144] cursor-pointer`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Thêm vị trí chẵn</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  {group.rightSeats.map((person, idx) => {
                    const seatRef: SeatRef = {
                      group: groupKey,
                      slot: 'rightSeats',
                      index: idx,
                    };
                    const slotKey = `right-${idx}`;
                    const feedback = getDropFeedback(seatRef);
                    return (
                      <div key={idx} className="relative">
                        {feedback.insertPosition === 'before' &&
                          renderInsertionLine(
                            slotKey,
                            'before',
                            feedback.priorityPosition
                          )}

                        <div
                          data-testid={`editor-seat-row-${groupKey}-${slotKey}`}
                          onDragOver={(e) => handleDragOver(e, seatRef)}
                          onDragLeave={(e) => handleDragLeave(e, seatRef)}
                          onDrop={(e) => handleDrop(e, seatRef)}
                          className={`rounded p-0.5 transition-all duration-150 ${
                            feedback.showSwapBadge
                              ? theme.dropTargetRow
                              : feedback.insertPosition
                                ? 'bg-[#272c2a] ring-1 ring-emerald-500/60'
                                : ''
                          }`}
                        >
                          {feedback.showSwapBadge && (
                            <div className="flex justify-end px-1 pb-1">
                              {renderSwapBadge(slotKey)}
                            </div>
                          )}
                          <div className="grid grid-cols-[20px_52px_1fr_1fr_28px] gap-1.5 items-center">
                            <div
                              draggable
                              data-testid={`editor-seat-drag-${groupKey}-${slotKey}`}
                              onDragStart={(e) => handleDragStart(e, seatRef)}
                              onDragEnd={handleDragEnd}
                              role="button"
                              tabIndex={0}
                              aria-label={`Kéo để sắp xếp vị trí ${person.seatId || `${group.prefix} chẵn`}`}
                              title={dragActionTitle}
                              className="flex items-center justify-center h-7 rounded text-[#8e9299] hover:text-white hover:bg-[#2a2d32] cursor-grab active:cursor-grabbing"
                            >
                              <GripVertical className="w-3.5 h-3.5 pointer-events-none" />
                            </div>
                            <input
                              type="text"
                              value={person.seatId}
                              onChange={(e) =>
                                updateSeatItem(
                                  'rightSeats',
                                  idx,
                                  'seatId',
                                  e.target.value
                                )
                              }
                              className={`w-full ${theme.seatBadge} text-center rounded px-1 py-1 font-mono border border-transparent focus:outline-none ${theme.focusBorder}`}
                              placeholder={`${group.prefix || (isHost ? 'C' : 'K')}2`}
                            />
                            <input
                              type="text"
                              value={person.name}
                              onChange={(e) =>
                                updateSeatItem(
                                  'rightSeats',
                                  idx,
                                  'name',
                                  e.target.value
                                )
                              }
                              className={`w-full bg-[#242629] border border-[#3f4144] rounded px-2 py-1 text-white focus:outline-none ${theme.focusBorder}`}
                              placeholder="Họ và tên"
                            />
                            <input
                              type="text"
                              value={person.title}
                              onChange={(e) =>
                                updateSeatItem(
                                  'rightSeats',
                                  idx,
                                  'title',
                                  e.target.value
                                )
                              }
                              className={`w-full bg-[#242629] border border-[#3f4144] rounded px-2 py-1 text-[#8e9299] focus:outline-none ${theme.focusBorder}`}
                              placeholder="Chức danh / Vị trí"
                            />
                            <button
                              type="button"
                              onClick={() => deleteSeatItem('rightSeats', idx)}
                              className="p-1 text-[#8e9299] hover:text-red-400 hover:bg-[#2a2d32] rounded transition-colors flex items-center justify-center cursor-pointer"
                              title="Xóa vị trí này"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {renderDirectoryActions(slotKey, person, (member) =>
                            applyMemberToSeatList('rightSeats', idx, member)
                          )}
                        </div>

                        {feedback.insertPosition === 'after' &&
                          renderInsertionLine(
                            slotKey,
                            'after',
                            feedback.priorityPosition
                          )}
                      </div>
                    );
                  })}
                  {group.rightSeats.length === 0 && (
                    <div className="text-[#8e9299] italic text-[11px] py-1 text-center">
                      Chưa có vị trí bên phải
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
