import React, { useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  BookUser,
  Download,
  History,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { DirectoryMember, SeatingSnapshot } from '../db/seatingDb';
import { AppState } from '../types';
import { buildDefaultSnapshotName } from '../utils/jsonSnapshot';

interface LibraryPanelProps {
  state: AppState;
  snapshots: SeatingSnapshot[];
  members: DirectoryMember[];
  hasUnsavedChanges?: boolean;
  onSaveSnapshot: (name: string) => Promise<void> | void;
  onLoadSnapshot: (snapshot: SeatingSnapshot) => void;
  onSaveAndLoadSnapshot?: (snapshot: SeatingSnapshot) => Promise<void> | void;
  onDeleteSnapshot: (id: number) => Promise<void> | void;
  onUpsertMember: (input: {
    name: string;
    title: string;
    department: string;
  }) => Promise<void> | void;
  onDeleteMember: (id: number) => Promise<void> | void;
  onExportJson: () => void;
  onImportJsonFile: (file: File) => void;
  onOpenDirectoryManager?: () => void;
  statusBanner?: { type: 'success' | 'error'; message: string } | null;
}

type LibraryTab = 'snapshots' | 'directory';

function formatTimestamp(ts: number): string {
  try {
    return new Date(ts).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export const LibraryPanel: React.FC<LibraryPanelProps> = ({
  state,
  snapshots,
  members,
  hasUnsavedChanges = false,
  onSaveSnapshot,
  onLoadSnapshot,
  onSaveAndLoadSnapshot,
  onDeleteSnapshot,
  onUpsertMember,
  onDeleteMember,
  onExportJson,
  onImportJsonFile,
  onOpenDirectoryManager,
  statusBanner,
}) => {
  const [activeTab, setActiveTab] = useState<LibraryTab>('snapshots');
  const [snapshotName, setSnapshotName] = useState<string>('');
  const [memberSearch, setMemberSearch] = useState<string>('');
  const [newName, setNewName] = useState<string>('');
  const [newTitle, setNewTitle] = useState<string>('');
  const [newDepartment, setNewDepartment] = useState<string>('');
  const [pendingSnapshot, setPendingSnapshot] = useState<SeatingSnapshot | null>(null);
  const [isSavingAndOpening, setIsSavingAndOpening] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  const handleSaveSnapshotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = snapshotName.trim() || buildDefaultSnapshotName(state);
    await onSaveSnapshot(finalName);
    setSnapshotName('');
  };

  const handleAddMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await onUpsertMember({
      name: newName,
      title: newTitle,
      department: newDepartment,
    });
    setNewName('');
    setNewTitle('');
    setNewDepartment('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportJsonFile(file);
    }
    e.target.value = '';
  };

  const handleRequestLoadSnapshot = (snap: SeatingSnapshot) => {
    if (!hasUnsavedChanges) {
      onLoadSnapshot(snap);
      return;
    }
    setPendingSnapshot(snap);
  };

  const handleConfirmSaveAndOpen = async () => {
    if (!pendingSnapshot || isSavingAndOpening) return;
    setIsSavingAndOpening(true);
    try {
      if (onSaveAndLoadSnapshot) {
        await onSaveAndLoadSnapshot(pendingSnapshot);
      } else {
        await onSaveSnapshot(buildDefaultSnapshotName(state));
        onLoadSnapshot(pendingSnapshot);
      }
      setPendingSnapshot(null);
    } finally {
      setIsSavingAndOpening(false);
    }
  };

  const handleConfirmDiscardAndOpen = () => {
    if (!pendingSnapshot || isSavingAndOpening) return;
    onLoadSnapshot(pendingSnapshot);
    setPendingSnapshot(null);
  };

  const handleConfirmCancel = () => {
    if (isSavingAndOpening) return;
    setPendingSnapshot(null);
  };

  return (
    <div className="space-y-3 text-xs text-slate-200">
      {/* Tab Switcher */}
      <div className="grid grid-cols-2 gap-1 bg-[#242629] p-1 rounded-md border border-[#3f4144]">
        <button
          type="button"
          onClick={() => setActiveTab('snapshots')}
          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'snapshots'
              ? 'bg-[#CC0000] text-white shadow-sm'
              : 'text-[#8e9299] hover:text-white'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Bản lưu & JSON ({snapshots.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('directory')}
          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'directory'
              ? 'bg-[#CC0000] text-white shadow-sm'
              : 'text-[#8e9299] hover:text-white'
          }`}
        >
          <BookUser className="w-3.5 h-3.5" />
          <span>Danh bạ ({members.length})</span>
        </button>
      </div>

      {onOpenDirectoryManager && (
        <button
          type="button"
          data-testid="library-open-directory-manager-btn"
          onClick={onOpenDirectoryManager}
          className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-[#242629] hover:bg-[#2a2d32] border border-[#3f4144] text-emerald-400 font-semibold text-[11px] transition-colors cursor-pointer"
        >
          <BookUser className="w-3.5 h-3.5" />
          <span>Quản lý danh bạ</span>
        </button>
      )}

      {statusBanner && (
        <div
          role={statusBanner.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2 p-2 rounded border text-[11px] ${
            statusBanner.type === 'error'
              ? 'bg-red-950/60 border-red-700/70 text-red-200'
              : 'bg-emerald-950/60 border-emerald-700/70 text-emerald-200'
          }`}
        >
          {statusBanner.type === 'error' ? (
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-400" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
          )}
          <span>{statusBanner.message}</span>
        </div>
      )}

      {activeTab === 'snapshots' ? (
        <div className="space-y-3">
          {/* Save Snapshot Form */}
          <form onSubmit={handleSaveSnapshotSubmit} className="space-y-1.5">
            <label className="block text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
              Lưu trạng thái hiện tại
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={snapshotName}
                onChange={(e) => setSnapshotName(e.target.value)}
                placeholder="Tên bản lưu (để trống = ngày giờ)"
                className="flex-1 bg-[#242629] border border-[#3f4144] rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#CC0000]"
              />
              <button
                type="submit"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#CC0000] hover:bg-[#b30000] text-white font-semibold text-[11px] shrink-0 transition-colors cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Lưu bản lưu</span>
              </button>
            </div>
          </form>

          {/* JSON Backup Controls */}
          <div className="p-2.5 bg-[#242629] border border-[#2d2f33] rounded-md space-y-2">
            <div className="text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
              Sao lưu & Khôi phục tệp JSON
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onExportJson}
                className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-[#1a1c1e] hover:bg-[#2a2d32] border border-[#3f4144] text-slate-200 font-medium text-[11px] transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Xuất JSON</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-[#1a1c1e] hover:bg-[#2a2d32] border border-[#3f4144] text-slate-200 font-medium text-[11px] transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-sky-400" />
                <span>Nhập JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
                data-testid="library-json-file-input"
              />
            </div>
          </div>

          {/* Saved Snapshots List */}
          <div className="space-y-1.5">
            <div className="text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
              Danh sách bản lưu gần đây
            </div>
            {snapshots.length === 0 ? (
              <div className="p-3 text-center text-[#8e9299] italic bg-[#242629]/50 rounded border border-dashed border-[#3f4144]">
                Chưa có bản lưu nào trong trình duyệt.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-52 overflow-y-auto custom-scrollbar pr-0.5">
                {snapshots.map((snap, idx) => (
                  <div
                    key={snap.id ?? `${snap.name}-${snap.createdAt}-${idx}`}
                    data-testid={`snapshot-item-${snap.id ?? idx}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleRequestLoadSnapshot(snap)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleRequestLoadSnapshot(snap);
                      }
                    }}
                    title="Nhấn để mở bản lưu lên sơ đồ xem trước"
                    className="p-2 bg-[#242629] hover:bg-[#2a2d34] border border-[#2d2f33] hover:border-emerald-600/60 rounded flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-white truncate" title={snap.name}>
                        {snap.name}
                      </div>
                      <div className="text-[10px] text-[#8e9299]">
                        {formatTimestamp(snap.createdAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-700/80 text-white text-[10px] font-semibold">
                        <RotateCcw className="w-3 h-3" />
                        <span>Mở</span>
                      </span>
                      {typeof snap.id === 'number' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void onDeleteSnapshot(snap.id!);
                          }}
                          className="p-1 text-[#8e9299] hover:text-red-400 hover:bg-[#2a2d32] rounded transition-colors cursor-pointer"
                          title="Xóa bản lưu"
                          aria-label={`Xóa bản lưu ${snap.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Add Member Form */}
          <form
            onSubmit={handleAddMemberSubmit}
            className="p-2.5 bg-[#242629] border border-[#2d2f33] rounded-md space-y-2"
          >
            <div className="text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
              Thêm nhân sự vào danh bạ
            </div>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Họ và tên *"
              required
              className="w-full bg-[#1a1c1e] border border-[#3f4144] rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#CC0000]"
            />
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Chức danh"
                className="w-full bg-[#1a1c1e] border border-[#3f4144] rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#CC0000]"
              />
              <input
                type="text"
                value={newDepartment}
                onChange={(e) => setNewDepartment(e.target.value)}
                placeholder="Đơn vị / Cơ quan"
                className="w-full bg-[#1a1c1e] border border-[#3f4144] rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#CC0000]"
              />
            </div>
            <button
              type="submit"
              disabled={!newName.trim()}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-[#CC0000] hover:bg-[#b30000] disabled:opacity-40 text-white font-semibold text-[11px] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm nhân sự</span>
            </button>
          </form>

          {/* Search Directory */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8e9299] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Tìm tên, chức danh, đơn vị..."
              className="w-full bg-[#242629] border border-[#3f4144] rounded pl-8 pr-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#CC0000]"
            />
          </div>

          {/* Members List */}
          <div className="space-y-1.5 max-h-52 overflow-y-auto custom-scrollbar pr-0.5">
            {filteredMembers.length === 0 ? (
              <div className="p-3 text-center text-[#8e9299] italic bg-[#242629]/50 rounded border border-dashed border-[#3f4144]">
                {members.length === 0
                  ? 'Danh bạ trống. Hãy thêm nhân sự hoặc lưu từ ghế.'
                  : 'Không tìm thấy nhân sự phù hợp.'}
              </div>
            ) : (
              filteredMembers.map((member) => (
                <div
                  key={member.id ?? `${member.name}-${member.title}`}
                  className="p-2 bg-[#242629] border border-[#2d2f33] rounded flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{member.name}</div>
                    <div className="text-[10px] text-[#8e9299] truncate">
                      {[member.title, member.department].filter(Boolean).join(' • ') ||
                        'Chưa có chức danh'}
                    </div>
                  </div>
                  {typeof member.id === 'number' && (
                    <button
                      type="button"
                      onClick={() => onDeleteMember(member.id!)}
                      className="p-1 text-[#8e9299] hover:text-red-400 hover:bg-[#2a2d32] rounded transition-colors shrink-0 cursor-pointer"
                      title="Xóa khỏi danh bạ"
                      aria-label={`Xóa nhân sự ${member.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 3-Option Confirm Modal when switching snapshot with unsaved changes */}
      {pendingSnapshot && (
        <div
          data-testid="snapshot-confirm-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="snapshot-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleConfirmCancel();
          }}
        >
          <div className="w-full max-w-md bg-[#1a1c1e] border border-[#3f4144] rounded-xl shadow-2xl overflow-hidden text-slate-100">
            <div className="px-4 py-3 bg-[#242629] border-b border-[#2d2f33] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <h4 id="snapshot-confirm-title" className="text-xs font-bold uppercase tracking-wider text-white">
                  Có thay đổi chưa lưu
                </h4>
              </div>
              <button
                type="button"
                onClick={handleConfirmCancel}
                aria-label="Đóng hộp thoại xác nhận"
                className="p-1 rounded text-[#8e9299] hover:text-white hover:bg-[#2f3237] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <p className="text-slate-300 leading-relaxed">
                Sơ đồ hiện tại có thay đổi chưa được lưu. Bạn muốn xử lý thế nào trước khi mở bản lưu{' '}
                <span className="font-bold text-white">"{pendingSnapshot.name}"</span>?
              </p>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  data-testid="confirm-save-and-open"
                  disabled={isSavingAndOpening}
                  onClick={() => void handleConfirmSaveAndOpen()}
                  className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>
                    {isSavingAndOpening ? 'Đang lưu...' : 'Lưu thành bản mới rồi mở'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="confirm-discard-and-open"
                  disabled={isSavingAndOpening}
                  onClick={handleConfirmDiscardAndOpen}
                  className="w-full py-2 px-3 rounded-lg bg-amber-600/90 hover:bg-amber-500 disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Bỏ thay đổi & mở bản này</span>
                </button>

                <button
                  type="button"
                  data-testid="confirm-cancel-open"
                  disabled={isSavingAndOpening}
                  onClick={handleConfirmCancel}
                  className="w-full py-2 px-3 rounded-lg bg-[#242629] hover:bg-[#2f3237] border border-[#3f4144] text-slate-300 font-medium text-xs transition-colors cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
