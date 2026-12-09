import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  BackdropState,
  ColorState,
  GroupState,
  HeaderState,
  LayoutDensity,
  SeatAlignment,
  SeatDragMode,
} from '../types';
import { HeaderEditor } from './HeaderEditor';
import { ParticipantEditor } from './ParticipantEditor';
import { BackdropEditor } from './BackdropEditor';
import { ColorEditor } from './ColorEditor';
import { LibraryPanel } from './LibraryPanel';
import { QuickPasteModal } from './QuickPasteModal';
import { DirectoryManagerModal } from './DirectoryManagerModal';
import { INITIAL_STATE } from '../constants';
import { SeatGroupKey, SeatRef, shiftSeatOccupants, swapSeatOccupants } from '../utils/seatSwap';
import {
  BulkApplyMode,
  ParsedParticipantRow,
  applyParsedParticipantsToGroup,
} from '../utils/bulkTextParser';
import {
  DirectoryMember,
  SeatingSnapshot,
  bulkUpsertMembers,
  deleteMember,
  deleteSnapshot,
  isIndexedDbAvailable,
  listMembers,
  listSnapshots,
  saveSnapshot,
  upsertMember,
} from '../db/seatingDb';
import {
  buildDefaultSnapshotName,
  buildExportFilename,
  parseAndValidateSnapshotJson,
  serializeSnapshotJson,
  triggerJsonDownload,
} from '../utils/jsonSnapshot';
import {
  DEFAULT_EXPORT_SCALE,
  ExportScale,
  downloadChartPng,
  exportChartPdf,
} from '../utils/exportChart';
import {
  Download,
  RotateCcw,
  ArrowLeftRight,
  FileText,
  Users,
  Layout,
  Check,
  Database,
  BookmarkPlus,
  Printer,
  AlertCircle,
  ClipboardPaste,
  Move,
  Maximize2,
  Rows3,
  AlignVerticalJustifyCenter,
  BookUser,
  Upload,
  Sparkles,
  X,
} from 'lucide-react';

export const CANVAS_WIDTH_STORAGE_KEY = 'diplomatic-seat:canvas-width';
export const DEFAULT_CANVAS_WIDTH = 1100;
export const CANVAS_WIDTH_OPTIONS = [
  { value: 1100, label: '1100px', description: 'Tiêu chuẩn' },
  { value: 1220, label: '1220px', description: 'Rộng' },
  { value: 1340, label: '1340px', description: 'Siêu rộng' },
] as const;

export type ControlTab = 'participants' | 'header' | 'appearance' | 'library';

export function readStoredCanvasWidth(): number {
  if (typeof window === 'undefined') return DEFAULT_CANVAS_WIDTH;
  try {
    const saved = window.localStorage.getItem(CANVAS_WIDTH_STORAGE_KEY);
    if (saved !== null) {
      const parsed = Number(saved);
      if (CANVAS_WIDTH_OPTIONS.some((opt) => opt.value === parsed)) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_CANVAS_WIDTH;
}

export function persistCanvasWidth(width: number): void {
  try {
    window.localStorage.setItem(CANVAS_WIDTH_STORAGE_KEY, String(width));
  } catch {
    // Ignore storage access errors
  }
}

interface ControlPanelProps {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  previewRef: React.RefObject<HTMLDivElement | null>;
  onSwapSeats?: (source: SeatRef, target: SeatRef) => void;
  onReorderSeats?: (source: SeatRef, target: SeatRef) => void;
  dragMode?: SeatDragMode;
  onChangeDragMode?: (mode: SeatDragMode) => void;
  canvasWidth?: number;
  onChangeCanvasWidth?: (width: number) => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  state,
  setState,
  previewRef,
  onSwapSeats,
  onReorderSeats,
  dragMode: controlledDragMode,
  onChangeDragMode,
  canvasWidth: controlledCanvasWidth,
  onChangeCanvasWidth,
}) => {
  const [activeTab, setActiveTab] = useState<ControlTab>('participants');
  const [isQuickPasteOpen, setIsQuickPasteOpen] = useState<boolean>(false);
  const [isDirectoryModalOpen, setIsDirectoryModalOpen] = useState<boolean>(false);
  const [isQuickSaveOpen, setIsQuickSaveOpen] = useState<boolean>(false);
  const [quickSaveName, setQuickSaveName] = useState<string>('');
  const [isQuickSaving, setIsQuickSaving] = useState<boolean>(false);
  const quickSaveInputRef = useRef<HTMLInputElement | null>(null);
  const [internalDragMode, setInternalDragMode] = useState<SeatDragMode>('swap');
  const [internalCanvasWidth, setInternalCanvasWidth] = useState<number>(readStoredCanvasWidth);

  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isPrintingPdf, setIsPrintingPdf] = useState<boolean>(false);
  const [exportSuccess, setExportSuccess] = useState<boolean>(false);
  const [exportScale, setExportScale] = useState<ExportScale>(DEFAULT_EXPORT_SCALE);

  const toolbarJsonInputRef = useRef<HTMLInputElement | null>(null);

  const [members, setMembers] = useState<DirectoryMember[]>([]);
  const [snapshots, setSnapshots] = useState<SeatingSnapshot[]>([]);
  const [libraryBanner, setLibraryBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const lastCleanStateRef = useRef<string>(serializeSnapshotJson(state));
  const hasUnsavedChanges = serializeSnapshotJson(state) !== lastCleanStateRef.current;

  const dragMode = controlledDragMode ?? internalDragMode;
  const canvasWidth = controlledCanvasWidth ?? internalCanvasWidth;

  const handleSelectDragMode = (mode: SeatDragMode) => {
    if (onChangeDragMode) {
      onChangeDragMode(mode);
    } else {
      setInternalDragMode(mode);
    }
  };

  const handleSelectCanvasWidth = (width: number) => {
    persistCanvasWidth(width);
    if (onChangeCanvasWidth) {
      onChangeCanvasWidth(width);
    } else {
      setInternalCanvasWidth(width);
    }
  };

  const showBanner = useCallback(
    (type: 'success' | 'error', message: string) => {
      setLibraryBanner({ type, message });
      setTimeout(() => {
        setLibraryBanner((prev) => (prev?.message === message ? null : prev));
      }, 5000);
    },
    []
  );

  const refreshLibrary = useCallback(async () => {
    const [loadedMembers, loadedSnapshots] = await Promise.all([
      listMembers(),
      listSnapshots(),
    ]);
    setMembers(loadedMembers);
    setSnapshots(loadedSnapshots);
  }, []);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  useEffect(() => {
    if (!isQuickSaveOpen) return;
    if (quickSaveInputRef.current) {
      quickSaveInputRef.current.focus();
      quickSaveInputRef.current.select();
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isQuickSaving) {
        setIsQuickSaveOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isQuickSaveOpen, isQuickSaving]);

  // Handlers
  const handleUpdateHeader = (field: keyof HeaderState, value: string) => {
    setState((prev) => ({
      ...prev,
      header: { ...prev.header, [field]: value },
    }));
  };

  const handleUpdateDoor = (label: string) => {
    setState((prev) => ({
      ...prev,
      door: { label },
    }));
  };

  const handleUpdateFooterNote = (footerNote: string) => {
    setState((prev) => ({ ...prev, footerNote }));
  };

  const handleUpdateHost = (host: GroupState) => {
    setState((prev) => ({ ...prev, host }));
  };

  const handleUpdateGuest = (guest: GroupState) => {
    setState((prev) => ({ ...prev, guest }));
  };

  const handleUpdateBackdrop = (backdrop: BackdropState) => {
    setState((prev) => ({ ...prev, backdrop }));
  };

  const handleToggleSeatChairs = (showSeatChairs: boolean) => {
    setState((prev) => ({ ...prev, showSeatChairs }));
  };

  const handleUpdateDensity = (density: LayoutDensity) => {
    setState((prev) => ({ ...prev, density }));
  };

  const handleUpdateSeatAlignment = (seatAlignment: SeatAlignment) => {
    setState((prev) => ({ ...prev, seatAlignment }));
  };

  const handleUpdateColors = (colors: ColorState) => {
    setState((prev) => ({ ...prev, colors }));
  };

  const handleReorderSeats = (source: SeatRef, target: SeatRef) => {
    if (onReorderSeats) {
      onReorderSeats(source, target);
    } else if (onSwapSeats && dragMode === 'swap') {
      onSwapSeats(source, target);
    } else {
      setState((prev) =>
        dragMode === 'shift'
          ? shiftSeatOccupants(prev, source, target)
          : swapSeatOccupants(prev, source, target)
      );
    }
  };

  const handleResetDefault = () => {
    if (window.confirm('Xóa dữ liệu hiện tại và khôi phục trạng thái mặc định?')) {
      lastCleanStateRef.current = serializeSnapshotJson(INITIAL_STATE);
      setState(INITIAL_STATE);
    }
  };

  const handleSwapHostGuest = () => {
    const stripRoleSuffix = (label: string) =>
      label.replace(/\s*\((CHỦ NHÀ|KHÁCH)\)\s*$/i, '').trim();

    setState((prev) => {
      const nextHostBase = stripRoleSuffix(prev.guest.columnLabel);
      const nextGuestBase = stripRoleSuffix(prev.host.columnLabel);
      return {
        ...prev,
        host: {
          ...prev.guest,
          columnLabel: nextHostBase ? `${nextHostBase} (CHỦ NHÀ)` : '',
        },
        guest: {
          ...prev.host,
          columnLabel: nextGuestBase ? `${nextGuestBase} (KHÁCH)` : '',
        },
      };
    });
  };

  // Directory & Snapshot Handlers
  const handleUpsertMember = async (input: {
    name: string;
    title: string;
    department?: string;
  }) => {
    const saved = await upsertMember(input);
    if (saved) {
      await refreshLibrary();
      showBanner('success', `Đã lưu "${saved.name}" vào danh bạ.`);
    } else {
      showBanner(
        'error',
        'Không thể lưu vào danh bạ (trình duyệt không hỗ trợ IndexedDB hoặc tên trống).'
      );
    }
    return saved;
  };

  const handleDeleteMember = async (id: number) => {
    const ok = await deleteMember(id);
    if (ok) {
      await refreshLibrary();
    }
  };

  const handleSaveGroupToDirectory = async (
    group: GroupState,
    department: string
  ): Promise<{ added: number; skipped: number }> => {
    const seats = [group.center, ...group.rightSeats, ...group.leftSeats].filter(
      (s) => s.name.trim().length > 0
    );
    if (seats.length === 0) {
      return { added: 0, skipped: 0 };
    }
    const result = await bulkUpsertMembers(
      seats.map((s) => ({
        name: s.name.trim(),
        title: s.title.trim(),
        department,
      }))
    );
    if (isIndexedDbAvailable()) {
      await refreshLibrary();
    }
    showBanner(
      'success',
      `Đã lưu ${result.added} người vào danh bạ, bỏ qua ${result.skipped} trùng.`
    );
    return { added: result.added, skipped: result.skipped };
  };

  const handleApplyDirectoryToGroup = (
    groupKey: SeatGroupKey,
    rows: ParsedParticipantRow[],
    mode: BulkApplyMode
  ) => {
    if (rows.length === 0) return;
    setState((prev) => ({
      ...prev,
      [groupKey]: applyParsedParticipantsToGroup(prev[groupKey], rows, mode),
    }));
    const label = groupKey === 'host' ? 'Chủ nhà' : 'Khách';
    showBanner('success', `Đã đưa ${rows.length} người từ danh bạ vào bên ${label}.`);
  };

  const handleSaveSnapshot = async (customName?: string) => {
    const targetName = customName?.trim() || buildDefaultSnapshotName(state);
    const saved = await saveSnapshot(targetName, state);
    if (saved) {
      lastCleanStateRef.current = serializeSnapshotJson(state);
      await refreshLibrary();
      showBanner('success', `Đã lưu bản lưu "${saved.name}".`);
    } else {
      showBanner(
        'error',
        'Không thể lưu bản lưu vào IndexedDB trên trình duyệt này.'
      );
    }
  };

  const handleOpenQuickSave = () => {
    setQuickSaveName(buildDefaultSnapshotName(state));
    setIsQuickSaveOpen(true);
  };

  const handleConfirmQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isQuickSaving) return;
    setIsQuickSaving(true);
    try {
      await handleSaveSnapshot(quickSaveName);
      setIsQuickSaveOpen(false);
    } finally {
      setIsQuickSaving(false);
    }
  };

  const handleLoadSnapshot = (snapshot: SeatingSnapshot) => {
    const cloned = JSON.parse(JSON.stringify(snapshot.state)) as AppState;
    lastCleanStateRef.current = serializeSnapshotJson(cloned);
    setState(cloned);
    showBanner('success', `Đã khôi phục bản lưu "${snapshot.name}".`);
  };

  const handleSaveAndLoadSnapshot = async (snapshot: SeatingSnapshot) => {
    const targetName = buildDefaultSnapshotName(state);
    const saved = await saveSnapshot(targetName, state);
    if (!saved) {
      showBanner(
        'error',
        'Không thể lưu bản lưu hiện tại vào IndexedDB. Đã giữ nguyên dữ liệu.'
      );
      return;
    }
    const cloned = JSON.parse(JSON.stringify(snapshot.state)) as AppState;
    lastCleanStateRef.current = serializeSnapshotJson(cloned);
    setState(cloned);
    await refreshLibrary();
    showBanner('success', `Đã lưu "${saved.name}" và mở "${snapshot.name}".`);
  };

  const handleDeleteSnapshot = async (id: number) => {
    const ok = await deleteSnapshot(id);
    if (ok) {
      await refreshLibrary();
    }
  };

  const handleExportJson = () => {
    try {
      const filename = triggerJsonDownload(state);
      showBanner('success', `Đã xuất tệp sao lưu "${filename}".`);
    } catch (err) {
      console.error('Lỗi xuất JSON:', err);
      showBanner('error', 'Không thể xuất tệp JSON.');
    }
  };

  const handleImportJsonFile = async (file: File) => {
    try {
      const text = await file.text();
      const result = parseAndValidateSnapshotJson(text);
      if (!result.ok) {
        showBanner('error', result.error);
        return;
      }
      lastCleanStateRef.current = serializeSnapshotJson(result.data);
      setState(result.data);
      showBanner('success', `Đã nhập sơ đồ từ tệp "${file.name}" thành công.`);
    } catch (err) {
      console.error('Lỗi đọc tệp JSON:', err);
      showBanner('error', 'Không thể đọc tệp JSON. Vui lòng thử lại.');
    }
  };

  // High-DPI Export Handlers
  const handleExportPNG = async () => {
    if (!previewRef.current) return;
    setIsExporting(true);
    setExportSuccess(false);

    try {
      await downloadChartPng(previewRef.current, {
        pixelRatio: exportScale,
        backgroundColor: state.colors?.previewBg || '#FFFFFF',
        filename: buildExportFilename(state, 'png'),
      });

      setExportSuccess(true);
      setTimeout(() => setExportSuccess(false), 3000);
    } catch (err) {
      console.error('Lỗi khi xuất sơ đồ PNG:', err);
      alert('Không thể xuất file PNG. Vui lòng thử lại.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPDF = async () => {
    if (!previewRef.current) return;
    setIsPrintingPdf(true);

    try {
      await exportChartPdf(previewRef.current, {
        pixelRatio: exportScale,
        backgroundColor: state.colors?.previewBg || '#FFFFFF',
        title: buildDefaultSnapshotName(state),
      });
    } catch (err) {
      console.error('Lỗi khi xuất PDF / In:', err);
      alert('Không thể mở hộp thoại in PDF. Vui lòng thử lại.');
    } finally {
      setIsPrintingPdf(false);
    }
  };

  const density = state.density ?? 'comfortable';
  const seatAlignment = state.seatAlignment ?? 'center';

  const tabs: { id: ControlTab; label: string; icon: React.ReactNode; testId: string }[] = [
    {
      id: 'participants',
      label: 'Thành phần',
      icon: <Users className="w-3.5 h-3.5" />,
      testId: 'tab-participants',
    },
    {
      id: 'header',
      label: 'Tiêu đề & Cửa',
      icon: <FileText className="w-3.5 h-3.5" />,
      testId: 'tab-header',
    },
    {
      id: 'appearance',
      label: 'Trang trí & In A4',
      icon: <Layout className="w-3.5 h-3.5" />,
      testId: 'tab-appearance',
    },
    {
      id: 'library',
      label: 'Thư viện',
      icon: <Database className="w-3.5 h-3.5" />,
      testId: 'tab-library',
    },
  ];

  return (
    <div className="w-full h-full bg-[#1a1c1e] text-slate-100 flex flex-col border-r border-[#2d2f33] shadow-2xl overflow-hidden font-sans">
      {/* Sidebar Header */}
      <div className="p-3.5 bg-[#242629] border-b border-[#2d2f33] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#CC0000] flex items-center justify-center font-black text-white text-sm shadow-md shrink-0">
            C1
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-sm tracking-wide text-white truncate">
              Quản Lý Sơ Đồ Chỗ Ngồi
            </h2>
            <p className="text-[10px] text-[#8e9299] uppercase tracking-widest truncate">
              DIPLOMATIC SEATING CHART
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleResetDefault}
          className="p-1.5 text-[#8e9299] hover:text-red-400 hover:bg-[#2a2d32] rounded transition-colors shrink-0 cursor-pointer"
          title="Khôi phục mặc định"
          aria-label="Khôi phục mặc định"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Top Quick JSON Toolbar (Always visible on every tab) */}
      <div
        data-testid="top-json-toolbar"
        className="px-3 py-1.5 bg-[#1e2024] border-b border-[#2d2f33] flex items-center justify-between gap-2 shrink-0"
      >
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#8e9299] truncate">
          Sao lưu JSON
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="toolbar-import-json-btn"
            onClick={() => toolbarJsonInputRef.current?.click()}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#242629] hover:bg-[#2f3237] border border-[#3f4144] text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            <Upload className="w-3 h-3 text-sky-400" />
            <span>Nhập JSON</span>
          </button>
          <button
            type="button"
            data-testid="toolbar-export-json-btn"
            onClick={handleExportJson}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#242629] hover:bg-[#2f3237] border border-[#3f4144] text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            <Download className="w-3 h-3 text-emerald-400" />
            <span>Xuất JSON</span>
          </button>
          <input
            ref={toolbarJsonInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportJsonFile(file);
              e.target.value = '';
            }}
            className="hidden"
            data-testid="toolbar-json-file-input"
          />
        </div>
      </div>

      {/* 4 Fixed Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Bảng điều khiển sơ đồ chỗ ngồi"
        className="grid grid-cols-4 gap-1 p-2 bg-[#202225] border-b border-[#2d2f33] shrink-0"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              data-testid={tab.testId}
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-md text-[10px] font-bold leading-tight text-center transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#CC0000] text-white shadow-sm'
                  : 'bg-[#242629] text-[#8e9299] hover:text-white hover:bg-[#2a2d32]'
              }`}
            >
              {tab.icon}
              <span className="truncate w-full">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Tab Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 custom-scrollbar">
        {activeTab === 'participants' && (
          <div data-testid="panel-participants" className="space-y-4">
            {/* Quick Paste + Directory Manager + Drag Mode + Swap Host/Guest Toolbar */}
            <div className="p-2.5 bg-[#242629] border border-[#2d2f33] rounded-lg space-y-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="open-quick-paste-btn"
                  onClick={() => setIsQuickPasteOpen(true)}
                  className="py-2 px-2 rounded-lg bg-[#CC0000] hover:bg-[#b30000] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Dán nhanh</span>
                </button>
                <button
                  type="button"
                  data-testid="open-directory-manager-btn"
                  onClick={() => setIsDirectoryModalOpen(true)}
                  className="py-2 px-2 rounded-lg bg-[#1a1c1e] hover:bg-[#2a2d32] border border-[#3f4144] text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <BookUser className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">Quản lý danh bạ</span>
                </button>
              </div>

              {/* Drag Mode Selector */}
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
                  <Move className="w-3 h-3 text-amber-400" />
                  <span>Chế độ kéo thả ghế</span>
                </div>
                <div className="grid grid-cols-2 gap-1 bg-[#1a1c1e] p-1 rounded-md border border-[#3f4144]">
                  <button
                    type="button"
                    data-testid="drag-mode-swap"
                    aria-pressed={dragMode === 'swap'}
                    onClick={() => handleSelectDragMode('swap')}
                    className={`py-1 px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                      dragMode === 'swap'
                        ? 'bg-[#CC0000] text-white shadow-xs'
                        : 'text-[#8e9299] hover:text-white'
                    }`}
                  >
                    Đổi chỗ
                  </button>
                  <button
                    type="button"
                    data-testid="drag-mode-shift"
                    aria-pressed={dragMode === 'shift'}
                    onClick={() => handleSelectDragMode('shift')}
                    className={`py-1 px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                      dragMode === 'shift'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-[#8e9299] hover:text-white'
                    }`}
                  >
                    Chèn &amp; Đẩy
                  </button>
                </div>
              </div>

              {/* Swap Host <-> Guest */}
              <button
                type="button"
                data-testid="swap-host-guest-btn"
                onClick={handleSwapHostGuest}
                className="w-full flex items-center justify-center gap-1.5 text-xs text-slate-200 bg-[#1a1c1e] hover:bg-[#2a2d32] border border-[#3f4144] px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-red-500" />
                <span>Đổi bên Chủ ↔ Khách</span>
              </button>
            </div>

            {/* Host Editor */}
            <div className="p-3 bg-[#242629]/70 border border-[#2d2f33] rounded-lg">
              <ParticipantEditor
                title="Bên Chủ Nhà (Host)"
                isHost={true}
                group={state.host}
                onUpdateGroup={handleUpdateHost}
                dragMode={dragMode}
                onReorderSeats={handleReorderSeats}
                directoryMembers={members}
                onSaveToDirectory={handleUpsertMember}
                onSaveGroupToDirectory={handleSaveGroupToDirectory}
              />
            </div>

            {/* Guest Editor */}
            <div className="p-3 bg-[#242629]/70 border border-[#2d2f33] rounded-lg">
              <ParticipantEditor
                title="Bên Khách (Guest)"
                isHost={false}
                group={state.guest}
                onUpdateGroup={handleUpdateGuest}
                dragMode={dragMode}
                onReorderSeats={handleReorderSeats}
                directoryMembers={members}
                onSaveToDirectory={handleUpsertMember}
                onSaveGroupToDirectory={handleSaveGroupToDirectory}
              />
            </div>
          </div>
        )}

        {activeTab === 'header' && (
          <div data-testid="panel-header">
            <HeaderEditor
              header={state.header}
              door={state.door}
              footerNote={state.footerNote}
              onUpdateHeader={handleUpdateHeader}
              onUpdateDoor={handleUpdateDoor}
              onUpdateFooterNote={handleUpdateFooterNote}
            />
          </div>
        )}

        {activeTab === 'appearance' && (
          <div data-testid="panel-appearance" className="space-y-4">
            <BackdropEditor
              backdrop={state.backdrop}
              onUpdateBackdrop={handleUpdateBackdrop}
              showSeatChairs={Boolean(state.showSeatChairs)}
              onToggleSeatChairs={handleToggleSeatChairs}
            />

            {/* A4 Density & Canvas Width Controls */}
            <div className="p-3 bg-[#242629] border border-[#2d2f33] rounded-lg space-y-3 text-xs">
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
                  <Rows3 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Mật độ In A4</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 bg-[#1a1c1e] p-1 rounded-md border border-[#3f4144]">
                  <button
                    type="button"
                    data-testid="density-comfortable"
                    aria-pressed={density === 'comfortable'}
                    onClick={() => handleUpdateDensity('comfortable')}
                    className={`py-1.5 px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                      density === 'comfortable'
                        ? 'bg-[#CC0000] text-white shadow-xs'
                        : 'text-[#8e9299] hover:text-white'
                    }`}
                  >
                    Tiêu chuẩn
                  </button>
                  <button
                    type="button"
                    data-testid="density-compact"
                    aria-pressed={density === 'compact'}
                    onClick={() => handleUpdateDensity('compact')}
                    className={`py-1.5 px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                      density === 'compact'
                        ? 'bg-[#CC0000] text-white shadow-xs'
                        : 'text-[#8e9299] hover:text-white'
                    }`}
                  >
                    Gọn (In A4)
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-[#2d2f33]">
                <div className="flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
                  <AlignVerticalJustifyCenter className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Vị trí ghế theo bàn</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 bg-[#1a1c1e] p-1 rounded-md border border-[#3f4144]">
                  <button
                    type="button"
                    data-testid="seat-align-center"
                    aria-pressed={seatAlignment === 'center'}
                    onClick={() => handleUpdateSeatAlignment('center')}
                    className={`py-1.5 px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                      seatAlignment === 'center'
                        ? 'bg-[#CC0000] text-white shadow-xs'
                        : 'text-[#8e9299] hover:text-white'
                    }`}
                  >
                    Giữa bàn
                  </button>
                  <button
                    type="button"
                    data-testid="seat-align-top"
                    aria-pressed={seatAlignment === 'top'}
                    onClick={() => handleUpdateSeatAlignment('top')}
                    className={`py-1.5 px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                      seatAlignment === 'top'
                        ? 'bg-[#CC0000] text-white shadow-xs'
                        : 'text-[#8e9299] hover:text-white'
                    }`}
                  >
                    Gần màn hình
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-[#2d2f33]">
                <div className="flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
                  <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>Độ rộng sơ đồ</span>
                </div>
                <div className="grid grid-cols-3 gap-1 bg-[#1a1c1e] p-1 rounded-md border border-[#3f4144]">
                  {CANVAS_WIDTH_OPTIONS.map((opt) => {
                    const isSelected = canvasWidth === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`canvas-width-${opt.value}`}
                        aria-pressed={isSelected}
                        onClick={() => handleSelectCanvasWidth(opt.value)}
                        className={`py-1.5 px-1 rounded text-center transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#CC0000] text-white shadow-xs'
                            : 'text-[#8e9299] hover:text-white'
                        }`}
                      >
                        <div className="text-[11px] font-bold">{opt.label}</div>
                        <div className="text-[9px] opacity-80">{opt.description}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-[#2d2f33]">
                <div className="flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>Độ nét xuất ảnh PNG / PDF</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 bg-[#1a1c1e] p-1 rounded-md border border-[#3f4144]">
                  <button
                    type="button"
                    data-testid="export-scale-2x"
                    onClick={() => {
                      setExportScale(2);
                      setExportSuccess(false);
                    }}
                    aria-pressed={exportScale === 2}
                    className={`py-1.5 px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                      exportScale === 2
                        ? 'bg-[#CC0000] text-white shadow-xs'
                        : 'text-[#8e9299] hover:text-white'
                    }`}
                  >
                    2x (Tiêu chuẩn)
                  </button>
                  <button
                    type="button"
                    data-testid="export-scale-3x"
                    onClick={() => {
                      setExportScale(3);
                      setExportSuccess(false);
                    }}
                    aria-pressed={exportScale === 3}
                    className={`py-1.5 px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                      exportScale === 3
                        ? 'bg-[#CC0000] text-white shadow-xs'
                        : 'text-[#8e9299] hover:text-white'
                    }`}
                  >
                    3x Nét cao
                  </button>
                </div>
              </div>
            </div>

            <ColorEditor
              colors={
                state.colors || {
                  hostAccent: '#CC0000',
                  guestAccent: '#CC0000',
                  titleColor: '#CC0000',
                  previewBg: '#FFFFFF',
                }
              }
              onUpdateColors={handleUpdateColors}
            />
          </div>
        )}

        {activeTab === 'library' && (
          <div data-testid="panel-library">
            <LibraryPanel
              state={state}
              snapshots={snapshots}
              members={members}
              hasUnsavedChanges={hasUnsavedChanges}
              onSaveSnapshot={handleSaveSnapshot}
              onLoadSnapshot={handleLoadSnapshot}
              onSaveAndLoadSnapshot={handleSaveAndLoadSnapshot}
              onDeleteSnapshot={handleDeleteSnapshot}
              onUpsertMember={handleUpsertMember}
              onDeleteMember={handleDeleteMember}
              onExportJson={handleExportJson}
              onImportJsonFile={handleImportJsonFile}
              onOpenDirectoryManager={() => setIsDirectoryModalOpen(true)}
              statusBanner={libraryBanner}
            />
          </div>
        )}
      </div>

      {/* Pinned Export & Quick Save Footer */}
      <div
        data-testid="control-panel-footer"
        className="p-3 bg-[#242629] border-t border-[#2d2f33] shrink-0 space-y-2"
      >
        {libraryBanner && activeTab !== 'library' && (
          <div
            role={libraryBanner.type === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-1.5 p-2 rounded border text-[11px] ${
              libraryBanner.type === 'error'
                ? 'bg-red-950/60 border-red-700/70 text-red-200'
                : 'bg-emerald-950/60 border-emerald-700/70 text-emerald-200'
            }`}
          >
            {libraryBanner.type === 'error' ? (
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-400" />
            ) : (
              <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
            )}
            <span>{libraryBanner.message}</span>
          </div>
        )}

        {/* Primary Footer Actions: Save Snapshot + PNG + PDF */}
        <div className="grid grid-cols-[auto_1fr_auto] gap-1.5">
          <button
            type="button"
            data-testid="footer-save-snapshot-btn"
            onClick={handleOpenQuickSave}
            className="flex items-center justify-center gap-1 py-2 px-2.5 rounded-lg bg-[#1a1c1e] hover:bg-[#2a2d32] border border-[#3f4144] text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer shrink-0"
            title="Lưu nhanh trạng thái hiện tại vào trình duyệt"
          >
            <BookmarkPlus className="w-3.5 h-3.5 text-amber-400" />
            <span>Lưu bản lưu</span>
          </button>

          <button
            type="button"
            data-testid="export-png-btn"
            onClick={handleExportPNG}
            disabled={isExporting || isPrintingPdf}
            className={`py-2 px-2.5 rounded-lg font-bold text-xs shadow-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              exportSuccess
                ? 'bg-emerald-600 text-white'
                : 'bg-[#CC0000] hover:bg-[#b30000] active:scale-[0.99] text-white'
            } disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            {isExporting ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
                <span className="truncate">Đang tạo ({exportScale}x)...</span>
              </>
            ) : exportSuccess ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Đã tải PNG!</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Tải PNG ({exportScale}x)</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="export-pdf-btn"
            onClick={handleExportPDF}
            disabled={isExporting || isPrintingPdf}
            className="py-2 px-2.5 rounded-lg font-bold text-[11px] bg-[#1a1c1e] hover:bg-[#2a2d32] border border-[#3f4144] text-slate-100 flex items-center justify-center gap-1 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
            title="Xuất bản in PDF sắc nét (khổ A4 ngang)"
          >
            <Printer className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{isPrintingPdf ? 'Đang tạo...' : 'Xuất PDF'}</span>
          </button>
        </div>
      </div>

      {/* Quick Paste Modal */}
      <QuickPasteModal
        isOpen={isQuickPasteOpen}
        onClose={() => setIsQuickPasteOpen(false)}
        state={state}
        setState={setState}
        onApplied={(targetGroup, count) => {
          const label = targetGroup === 'host' ? 'Chủ nhà' : 'Khách';
          showBanner('success', `Đã điền ${count} người vào bên ${label}.`);
        }}
      />

      {/* Directory Manager Modal */}
      <DirectoryManagerModal
        isOpen={isDirectoryModalOpen}
        onClose={() => setIsDirectoryModalOpen(false)}
        members={members}
        onMembersChange={setMembers}
        onApplyToGroup={handleApplyDirectoryToGroup}
      />

      {/* Quick Save Snapshot Modal */}
      {isQuickSaveOpen && (
        <div
          data-testid="quick-save-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-save-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isQuickSaving) {
              setIsQuickSaveOpen(false);
            }
          }}
        >
          <form
            onSubmit={handleConfirmQuickSave}
            className="w-full max-w-md bg-[#1a1c1e] border border-[#3f4144] rounded-xl shadow-2xl overflow-hidden text-slate-100"
          >
            <div className="px-4 py-3 bg-[#242629] border-b border-[#2d2f33] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
                  <BookmarkPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="quick-save-modal-title" className="text-sm font-bold text-white">
                    Lưu bản lưu nhanh
                  </h3>
                  <p className="text-[11px] text-[#8e9299]">
                    Kiểm tra hoặc đổi tên bản lưu trước khi lưu
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickSaveOpen(false)}
                disabled={isQuickSaving}
                aria-label="Đóng hộp thoại lưu bản lưu"
                className="p-1.5 rounded-lg text-[#8e9299] hover:text-white hover:bg-[#2f3237] transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-2">
              <label
                htmlFor="quick-save-name-input"
                className="block text-[10px] uppercase font-bold tracking-wider text-[#8e9299]"
              >
                Tên bản lưu
              </label>
              <input
                id="quick-save-name-input"
                ref={quickSaveInputRef}
                type="text"
                data-testid="quick-save-name-input"
                value={quickSaveName}
                onChange={(e) => setQuickSaveName(e.target.value)}
                disabled={isQuickSaving}
                placeholder="Nhập tên bản lưu..."
                className="w-full bg-[#242629] border border-[#3f4144] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#CC0000]"
              />
            </div>

            <div className="px-4 py-3 bg-[#242629] border-t border-[#2d2f33] flex items-center justify-end gap-2">
              <button
                type="button"
                data-testid="quick-save-cancel-btn"
                onClick={() => setIsQuickSaveOpen(false)}
                disabled={isQuickSaving}
                className="px-3 py-1.5 rounded-lg bg-[#1a1c1e] hover:bg-[#2a2d32] border border-[#3f4144] text-xs font-semibold text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                data-testid="quick-save-confirm-btn"
                disabled={isQuickSaving}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#CC0000] hover:bg-[#b30000] text-xs font-bold text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{isQuickSaving ? 'Đang lưu...' : 'Lưu bản lưu'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
