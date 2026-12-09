import React, { useEffect, useMemo, useState } from 'react';
import {
  BookUser,
  Building2,
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  DirectoryMember,
  deleteMember,
  extractUniqueDepartments,
  isIndexedDbAvailable,
  listMembers,
  updateMember,
  upsertMember,
} from '../db/seatingDb';
import { BulkApplyMode, ParsedParticipantRow } from '../utils/bulkTextParser';
import { SeatGroupKey } from '../utils/seatSwap';

export interface DirectoryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: DirectoryMember[];
  onMembersChange: (members: DirectoryMember[]) => void;
  onApplyToGroup: (
    groupKey: SeatGroupKey,
    rows: ParsedParticipantRow[],
    mode: BulkApplyMode
  ) => void;
}

const FILTER_ALL = '__ALL__';
const FILTER_UNASSIGNED = '__UNASSIGNED__';

function getMemberKey(member: DirectoryMember, index?: number): string {
  if (typeof member.id === 'number') {
    return String(member.id);
  }
  const base = `${member.name.trim().toLowerCase()}::${member.title.trim().toLowerCase()}`;
  return index !== undefined ? `${base}::${index}` : base;
}

export const DirectoryManagerModal: React.FC<DirectoryManagerModalProps> = ({
  isOpen,
  onClose,
  members,
  onMembersChange,
  onApplyToGroup,
}) => {
  const [selectedDept, setSelectedDept] = useState<string>(FILTER_ALL);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Add form state
  const [newName, setNewName] = useState<string>('');
  const [newTitle, setNewTitle] = useState<string>('');
  const [newDepartment, setNewDepartment] = useState<string>('');

  // Inline edit state
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editName, setEditName] = useState<string>('');
  const [editTitle, setEditTitle] = useState<string>('');
  const [editDepartment, setEditDepartment] = useState<string>('');

  // Multi-selection & bulk apply state
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [applyMode, setApplyMode] = useState<BulkApplyMode>('fill-empty');
  const [isBusy, setIsBusy] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const uniqueDepartments = useMemo(
    () => extractUniqueDepartments(members),
    [members]
  );

  const unassignedCount = useMemo(
    () => members.filter((m) => (m.department ?? '').trim().length === 0).length,
    [members]
  );

  const departmentCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of members) {
      const dept = (m.department ?? '').trim().toLowerCase();
      if (!dept) continue;
      counts.set(dept, (counts.get(dept) ?? 0) + 1);
    }
    return counts;
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      const dept = (m.department ?? '').trim();
      if (selectedDept === FILTER_UNASSIGNED) {
        if (dept.length > 0) return false;
      } else if (selectedDept !== FILTER_ALL) {
        if (dept.toLowerCase() !== selectedDept.toLowerCase()) return false;
      }

      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        dept.toLowerCase().includes(q)
      );
    });
  }, [members, selectedDept, searchQuery]);

  const selectedMembers = useMemo(
    () => members.filter((m, idx) => selectedKeys.has(getMemberKey(m, idx))),
    [members, selectedKeys]
  );

  if (!isOpen) return null;

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName || isBusy) return;

    const trimmedTitle = newTitle.trim();
    const trimmedDept = newDepartment.trim();

    setIsBusy(true);
    try {
      if (isIndexedDbAvailable()) {
        const saved = await upsertMember({
          name: trimmedName,
          title: trimmedTitle,
          department: trimmedDept,
        });
        if (saved) {
          const refreshed = await listMembers();
          onMembersChange(refreshed);
        }
      } else {
        const now = Date.now();
        const duplicateIdx = members.findIndex(
          (m) =>
            m.name.trim().toLowerCase() === trimmedName.toLowerCase() &&
            m.title.trim().toLowerCase() === trimmedTitle.toLowerCase()
        );
        if (duplicateIdx >= 0) {
          const next = members.map((m, idx) =>
            idx === duplicateIdx
              ? {
                  ...m,
                  name: trimmedName,
                  title: trimmedTitle,
                  department: trimmedDept || m.department,
                  updatedAt: now,
                }
              : m
          );
          onMembersChange(next);
        } else {
          const nextId =
            members.reduce((max, m) => Math.max(max, m.id ?? 0), 0) + 1;
          const created: DirectoryMember = {
            id: nextId,
            name: trimmedName,
            title: trimmedTitle,
            department: trimmedDept,
            updatedAt: now,
          };
          onMembersChange([created, ...members]);
        }
      }

      setNewName('');
      setNewTitle('');
      setNewDepartment('');
    } finally {
      setIsBusy(false);
    }
  };

  const startEditing = (member: DirectoryMember, key: string) => {
    setEditingKey(key);
    setEditName(member.name);
    setEditTitle(member.title);
    setEditDepartment(member.department ?? '');
  };

  const cancelEditing = () => {
    setEditingKey(null);
    setEditName('');
    setEditTitle('');
    setEditDepartment('');
  };

  const handleSaveEdit = async (member: DirectoryMember, memberIdx: number) => {
    const trimmedName = editName.trim();
    if (!trimmedName || isBusy) return;

    const trimmedTitle = editTitle.trim();
    const trimmedDept = editDepartment.trim();

    setIsBusy(true);
    try {
      if (isIndexedDbAvailable() && typeof member.id === 'number') {
        const updated = await updateMember(member.id, {
          name: trimmedName,
          title: trimmedTitle,
          department: trimmedDept,
        });
        if (updated) {
          const refreshed = await listMembers();
          onMembersChange(refreshed);
        }
      } else {
        const next = members.map((m, idx) => {
          const isMatch =
            typeof member.id === 'number' ? m.id === member.id : idx === memberIdx;
          if (!isMatch) return m;
          return {
            ...m,
            name: trimmedName,
            title: trimmedTitle,
            department: trimmedDept,
            updatedAt: Date.now(),
          };
        });
        onMembersChange(next);
      }
      cancelEditing();
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async (
    member: DirectoryMember,
    memberIdx: number,
    memberKey: string
  ) => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      if (isIndexedDbAvailable() && typeof member.id === 'number') {
        const ok = await deleteMember(member.id);
        if (ok) {
          const refreshed = await listMembers();
          onMembersChange(refreshed);
        }
      } else {
        const next = members.filter((m, idx) =>
          typeof member.id === 'number' ? m.id !== member.id : idx !== memberIdx
        );
        onMembersChange(next);
      }

      setSelectedKeys((prev) => {
        if (!prev.has(memberKey)) return prev;
        const next = new Set(prev);
        next.delete(memberKey);
        return next;
      });

      if (editingKey === memberKey) {
        cancelEditing();
      }
    } finally {
      setIsBusy(false);
    }
  };

  const toggleMemberSelection = (memberKey: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(memberKey)) {
        next.delete(memberKey);
      } else {
        next.add(memberKey);
      }
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      filteredMembers.forEach((m) => {
        const idx = members.indexOf(m);
        next.add(getMemberKey(m, idx >= 0 ? idx : undefined));
      });
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedKeys(new Set());
  };

  const handleBulkApply = (groupKey: SeatGroupKey) => {
    if (selectedMembers.length === 0) return;
    const rows: ParsedParticipantRow[] = selectedMembers.map((m) => ({
      name: m.name,
      title: m.title,
    }));
    onApplyToGroup(groupKey, rows, applyMode);
    setSelectedKeys(new Set());
    onClose();
  };

  return (
    <div
      data-testid="directory-manager-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="directory-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl bg-[#1a1c1e] border border-[#3f4144] rounded-xl shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-4 py-3 bg-[#242629] border-b border-[#2d2f33] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
              <BookUser className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="directory-modal-title" className="text-sm font-bold text-white truncate">
                Quản lý danh bạ nhân sự
              </h3>
              <p className="text-[11px] text-[#8e9299] truncate">
                Lọc theo tổ chức/công ty, chỉnh sửa và chọn hàng loạt đưa vào sơ đồ ({members.length} nhân sự)
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="directory-modal-close-btn"
            onClick={onClose}
            aria-label="Đóng quản lý danh bạ"
            className="p-1.5 rounded-lg text-[#8e9299] hover:text-white hover:bg-[#2f3237] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 overflow-y-auto custom-scrollbar flex-1 text-xs">
          {/* Add New Member Form */}
          <form
            onSubmit={(e) => void handleAddMember(e)}
            className="p-3 bg-[#242629] border border-[#2d2f33] rounded-lg space-y-2"
          >
            <div className="flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
              <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
              <span>Thêm thành viên mới</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[1.2fr_1fr_1fr_auto] gap-2">
              <input
                type="text"
                data-testid="directory-add-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Họ và tên *"
                required
                className="bg-[#1a1c1e] border border-[#3f4144] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
              <input
                type="text"
                data-testid="directory-add-title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Chức danh"
                className="bg-[#1a1c1e] border border-[#3f4144] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
              <input
                type="text"
                data-testid="directory-add-department"
                value={newDepartment}
                onChange={(e) => setNewDepartment(e.target.value)}
                placeholder="Tổ chức / Công ty"
                className="bg-[#1a1c1e] border border-[#3f4144] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                data-testid="directory-add-submit"
                disabled={!newName.trim() || isBusy}
                className="flex items-center justify-center gap-1 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold text-xs transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm</span>
              </button>
            </div>
          </form>

          {/* Department Filter Pills + Search */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
              <Building2 className="w-3.5 h-3.5 text-sky-400" />
              <span>Lọc theo Tổ chức / Công ty</span>
            </div>

            <div
              data-testid="directory-department-filters"
              className="flex flex-wrap items-center gap-1.5"
            >
              <button
                type="button"
                data-testid="directory-filter-all"
                aria-pressed={selectedDept === FILTER_ALL}
                onClick={() => setSelectedDept(FILTER_ALL)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                  selectedDept === FILTER_ALL
                    ? 'bg-[#CC0000] border-[#CC0000] text-white'
                    : 'bg-[#242629] border-[#3f4144] text-slate-300 hover:text-white hover:border-slate-500'
                }`}
              >
                Tất cả ({members.length})
              </button>

              {uniqueDepartments.map((dept, idx) => {
                const isSelected =
                  selectedDept.toLowerCase() === dept.toLowerCase();
                const count = departmentCounts.get(dept.toLowerCase()) ?? 0;
                return (
                  <button
                    key={dept}
                    type="button"
                    data-testid={`directory-filter-dept-${idx}`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedDept(dept)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-sky-600 border-sky-500 text-white'
                        : 'bg-[#242629] border-[#3f4144] text-slate-300 hover:text-white hover:border-sky-500/60'
                    }`}
                  >
                    {dept} ({count})
                  </button>
                );
              })}

              <button
                type="button"
                data-testid="directory-filter-unassigned"
                aria-pressed={selectedDept === FILTER_UNASSIGNED}
                onClick={() => setSelectedDept(FILTER_UNASSIGNED)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                  selectedDept === FILTER_UNASSIGNED
                    ? 'bg-amber-600 border-amber-500 text-white'
                    : 'bg-[#242629] border-[#3f4144] text-slate-300 hover:text-white hover:border-amber-500/60'
                }`}
              >
                Chưa phân tổ chức ({unassignedCount})
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#8e9299] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  data-testid="directory-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo tên, chức danh..."
                  className="w-full bg-[#242629] border border-[#3f4144] rounded-md pl-8 pr-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="directory-select-all-filtered"
                  disabled={filteredMembers.length === 0}
                  onClick={handleSelectAllFiltered}
                  className="px-2.5 py-1.5 rounded-md bg-[#242629] hover:bg-[#2f3237] disabled:opacity-40 border border-[#3f4144] text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
                >
                  Chọn tất cả đang lọc ({filteredMembers.length})
                </button>
                <button
                  type="button"
                  data-testid="directory-clear-selection"
                  disabled={selectedKeys.size === 0}
                  onClick={handleClearSelection}
                  className="px-2.5 py-1.5 rounded-md bg-[#242629] hover:bg-[#2f3237] disabled:opacity-40 border border-[#3f4144] text-[11px] font-medium text-slate-300 transition-colors cursor-pointer"
                >
                  Bỏ chọn
                </button>
              </div>
            </div>
          </div>

          {/* Members List */}
          <div className="border border-[#2d2f33] rounded-lg bg-[#16181a] overflow-hidden">
            {filteredMembers.length === 0 ? (
              <div className="p-6 text-center text-[#8e9299] italic">
                {members.length === 0
                  ? 'Danh bạ chưa có nhân sự nào. Hãy thêm mới hoặc lưu từ đoàn.'
                  : 'Không có nhân sự phù hợp với bộ lọc hiện tại.'}
              </div>
            ) : (
              <div className="divide-y divide-[#2d2f33] max-h-72 overflow-y-auto custom-scrollbar">
                {filteredMembers.map((member) => {
                  const memberIdx = members.indexOf(member);
                  const memberKey = getMemberKey(
                    member,
                    memberIdx >= 0 ? memberIdx : undefined
                  );
                  const isChecked = selectedKeys.has(memberKey);
                  const isEditing = editingKey === memberKey;

                  return (
                    <div
                      key={memberKey}
                      data-testid={`directory-member-row-${memberKey}`}
                      className={`p-2.5 flex items-center gap-2.5 transition-colors ${
                        isChecked ? 'bg-sky-950/25' : 'hover:bg-[#202226]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        data-testid={`directory-member-checkbox-${memberKey}`}
                        checked={isChecked}
                        onChange={() => toggleMemberSelection(memberKey)}
                        aria-label={`Chọn ${member.name}`}
                        className="w-4 h-4 rounded border-[#3f4144] bg-[#1a1c1e] text-sky-500 focus:ring-sky-500 cursor-pointer shrink-0"
                      />

                      {isEditing ? (
                        <div className="flex-1 grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-1.5 items-center">
                          <input
                            type="text"
                            data-testid="directory-edit-name"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder="Họ và tên *"
                            className="bg-[#1a1c1e] border border-sky-500 rounded px-2 py-1 text-xs text-white focus:outline-none"
                            autoFocus
                          />
                          <input
                            type="text"
                            data-testid="directory-edit-title"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            placeholder="Chức danh"
                            className="bg-[#1a1c1e] border border-[#3f4144] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-sky-500"
                          />
                          <input
                            type="text"
                            data-testid="directory-edit-department"
                            value={editDepartment}
                            onChange={(e) => setEditDepartment(e.target.value)}
                            placeholder="Tổ chức / Công ty"
                            className="bg-[#1a1c1e] border border-[#3f4144] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-sky-500"
                          />
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              data-testid="directory-edit-save"
                              disabled={!editName.trim() || isBusy}
                              onClick={() => void handleSaveEdit(member, memberIdx)}
                              className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Lưu</span>
                            </button>
                            <button
                              type="button"
                              data-testid="directory-edit-cancel"
                              onClick={cancelEditing}
                              className="px-2 py-1 rounded bg-[#242629] hover:bg-[#2f3237] border border-[#3f4144] text-slate-300 text-[11px] cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div
                            className="flex-1 min-w-0 cursor-pointer"
                            onClick={() => toggleMemberSelection(memberKey)}
                          >
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-white truncate">
                                {member.name}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                                  member.department?.trim()
                                    ? 'bg-sky-500/10 text-sky-300 border-sky-500/30'
                                    : 'bg-[#242629] text-[#8e9299] border-[#3f4144]'
                                }`}
                              >
                                {member.department?.trim() || 'Chưa phân tổ chức'}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#8e9299] truncate">
                              {member.title?.trim() || 'Chưa có chức danh'}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              data-testid={`directory-edit-btn-${memberKey}`}
                              onClick={() => startEditing(member, memberKey)}
                              aria-label={`Sửa ${member.name}`}
                              title="Sửa thông tin"
                              className="p-1.5 text-[#8e9299] hover:text-sky-400 hover:bg-[#242629] rounded transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              data-testid={`directory-delete-btn-${memberKey}`}
                              onClick={() => void handleDelete(member, memberIdx, memberKey)}
                              aria-label={`Xóa ${member.name}`}
                              title="Xóa khỏi danh bạ"
                              className="p-1.5 text-[#8e9299] hover:text-red-400 hover:bg-[#242629] rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Bulk Selection Action Bar */}
        {selectedMembers.length >= 1 && (
          <div
            data-testid="directory-bulk-action-bar"
            className="px-4 py-3 bg-[#202328] border-t border-emerald-700/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0"
          >
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                <Users className="w-4 h-4" />
                <span>Đã chọn {selectedMembers.length} người</span>
              </span>

              <div className="inline-flex bg-[#16181a] p-0.5 rounded-md border border-[#3f4144]">
                <button
                  type="button"
                  data-testid="directory-apply-mode-fill"
                  aria-pressed={applyMode === 'fill-empty'}
                  onClick={() => setApplyMode('fill-empty')}
                  className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                    applyMode === 'fill-empty'
                      ? 'bg-emerald-600 text-white'
                      : 'text-[#8e9299] hover:text-white'
                  }`}
                >
                  Điền ghế trống
                </button>
                <button
                  type="button"
                  data-testid="directory-apply-mode-replace"
                  aria-pressed={applyMode === 'replace'}
                  onClick={() => setApplyMode('replace')}
                  className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                    applyMode === 'replace'
                      ? 'bg-amber-600 text-white'
                      : 'text-[#8e9299] hover:text-white'
                  }`}
                >
                  Thay thế
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="directory-apply-host"
                onClick={() => handleBulkApply('host')}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition-colors cursor-pointer"
              >
                Đưa vào Chủ nhà
              </button>
              <button
                type="button"
                data-testid="directory-apply-guest"
                onClick={() => handleBulkApply('guest')}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs transition-colors cursor-pointer"
              >
                Đưa vào Khách
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
