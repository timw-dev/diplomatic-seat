import React, { useRef, useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { INITIAL_STATE } from '../constants';
import { AppState } from '../types';
import {
  ControlPanel,
  CANVAS_WIDTH_STORAGE_KEY,
} from '../components/ControlPanel';
import { LibraryPanel } from '../components/LibraryPanel';
import { ParticipantEditor } from '../components/ParticipantEditor';
import { PreviewArea } from '../components/PreviewArea';
import { SeatingSnapshot } from '../db/seatingDb';
import { shiftSeatOccupants, swapSeatOccupants, SeatRef } from '../utils/seatSwap';
import {
  parseAndValidateSnapshotJson,
  serializeSnapshotJson,
} from '../utils/jsonSnapshot';

function createRichState(): AppState {
  return {
    ...INITIAL_STATE,
    header: {
      line1: 'HỘI NGHỊ GIAO BAN',
      line2: 'ĐOÀN CÔNG TÁC',
      line3: 'Phòng A1',
      line4: 'Dự kiến',
    },
    host: {
      columnLabel: 'CHỦ NHÀ',
      prefix: 'C',
      center: { seatId: 'C1', name: 'Nguyễn Văn A', title: 'Giám đốc' },
      rightSeats: [
        { seatId: 'C2', name: 'Trần Thị B', title: 'Phó Giám đốc' },
        { seatId: 'C4', name: 'Phạm Văn D', title: 'Chánh Văn phòng' },
      ],
      leftSeats: [{ seatId: 'C3', name: 'Lê Văn C', title: 'Trưởng phòng' }],
    },
    guest: {
      columnLabel: 'KHÁCH',
      prefix: 'K',
      center: { seatId: 'K1', name: 'Khách 1', title: 'Trưởng đoàn' },
      rightSeats: [{ seatId: 'K2', name: '', title: '' }],
      leftSeats: [{ seatId: 'K3', name: 'Khách 3', title: 'Thư ký' }],
    },
  };
}

describe('Phase 5B: ControlPanel 4 Tabs & QuickPasteModal', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('switches across all 4 Tabs and persists canvasWidth to localStorage', () => {
    const TestHost = () => {
      const [appState, setAppState] = useState<AppState>(() => createRichState());
      const [canvasWidth, setCanvasWidth] = useState<number>(1100);
      const previewRef = useRef<HTMLDivElement | null>(null);

      return (
        <div>
          <ControlPanel
            state={appState}
            setState={setAppState}
            previewRef={previewRef}
            canvasWidth={canvasWidth}
            onChangeCanvasWidth={setCanvasWidth}
          />
          <PreviewArea state={appState} previewRef={previewRef} canvasWidth={canvasWidth} />
        </div>
      );
    };

    render(<TestHost />);

    // Tab 1 (Thành phần) is active by default
    expect(screen.getByTestId('tab-participants')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('panel-participants')).toBeInTheDocument();
    expect(screen.getByTestId('open-quick-paste-btn')).toBeInTheDocument();
    expect(screen.getByTestId('drag-mode-swap')).toBeInTheDocument();
    expect(screen.getByTestId('drag-mode-shift')).toBeInTheDocument();

    // Switch to Tab 2 (Tiêu đề & Cửa)
    fireEvent.click(screen.getByTestId('tab-header'));
    expect(screen.getByTestId('tab-header')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('panel-header')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/VD: CỬA VÀO/i)).toBeInTheDocument();

    // Switch to Tab 3 (Trang trí & In A4)
    fireEvent.click(screen.getByTestId('tab-appearance'));
    expect(screen.getByTestId('tab-appearance')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('panel-appearance')).toBeInTheDocument();
    expect(screen.getByTestId('density-comfortable')).toHaveAttribute('aria-pressed', 'true');

    // Toggle density to compact & canvasWidth to 1340px
    fireEvent.click(screen.getByTestId('density-compact'));
    expect(screen.getByTestId('density-compact')).toHaveAttribute('aria-pressed', 'true');

    // Seat alignment defaults to center, can toggle to top
    expect(screen.getByTestId('seat-align-center')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('seat-align-top')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByTestId('seat-align-top'));
    expect(screen.getByTestId('seat-align-top')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('seat-align-center')).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByTestId('canvas-width-1340'));
    expect(screen.getByTestId('canvas-width-1340')).toHaveAttribute('aria-pressed', 'true');
    expect(window.localStorage.getItem(CANVAS_WIDTH_STORAGE_KEY)).toBe('1340');

    const canvas = document.getElementById('preview-area-canvas');
    expect(canvas).toHaveStyle({ width: '1340px', minWidth: '960px' });

    // Switch to Tab 4 (Thư viện)
    fireEvent.click(screen.getByTestId('tab-library'));
    expect(screen.getByTestId('tab-library')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('panel-library')).toBeInTheDocument();

    // Footer controls remain pinned across all tabs
    expect(screen.getByTestId('footer-save-snapshot-btn')).toBeInTheDocument();
    expect(screen.getByTestId('export-png-btn')).toBeInTheDocument();
    expect(screen.getByTestId('export-pdf-btn')).toBeInTheDocument();
  });

  it('opens QuickPasteModal, previews parsed rows in realtime, and applies to Host (replace) & Guest (fill-empty)', () => {
    let latestState: AppState = createRichState();
    const TestHost = () => {
      const [appState, setAppState] = useState<AppState>(() => createRichState());
      latestState = appState;
      const previewRef = useRef<HTMLDivElement | null>(null);

      return (
        <ControlPanel
          state={appState}
          setState={setAppState}
          previewRef={previewRef}
        />
      );
    };

    render(<TestHost />);

    // Open QuickPasteModal from Tab 1
    fireEvent.click(screen.getByTestId('open-quick-paste-btn'));
    expect(screen.getByTestId('quick-paste-modal')).toBeInTheDocument();

    const textarea = screen.getByTestId('quick-paste-textarea');
    fireEvent.change(textarea, {
      target: {
        value: [
          '1\tHoàng Văn X\tChủ tịch',
          '2\tNguyễn Thị Y\tPhó Chủ tịch',
          '3\tVũ Văn Z\tỦy viên',
          '4\tĐặng Thị W\tThư ký',
        ].join('\n'),
      },
    });

    // Realtime preview count & table rows
    expect(screen.getByTestId('quick-paste-preview-count')).toHaveTextContent('Nhận diện: 4 người');
    expect(screen.getByText('Hoàng Văn X')).toBeInTheDocument();
    expect(screen.getByText('Phó Chủ tịch')).toBeInTheDocument();

    // Apply to Host in replace mode (default)
    fireEvent.click(screen.getByTestId('quick-paste-apply-btn'));
    expect(screen.queryByTestId('quick-paste-modal')).not.toBeInTheDocument();

    expect(latestState.host.center).toEqual({
      seatId: 'C1',
      name: 'Hoàng Văn X',
      title: 'Chủ tịch',
    });
    expect(latestState.host.rightSeats).toEqual([
      { seatId: 'C2', name: 'Nguyễn Thị Y', title: 'Phó Chủ tịch' },
      { seatId: 'C4', name: 'Đặng Thị W', title: 'Thư ký' },
    ]);
    expect(latestState.host.leftSeats).toEqual([
      { seatId: 'C3', name: 'Vũ Văn Z', title: 'Ủy viên' },
    ]);

    // Open again, target Guest in fill-empty mode (K1 & K3 occupied, K2 empty -> fills K2 then creates K4)
    fireEvent.click(screen.getByTestId('open-quick-paste-btn'));
    fireEvent.click(screen.getByTestId('quick-paste-target-guest'));
    fireEvent.click(screen.getByTestId('quick-paste-mode-fill'));

    fireEvent.change(screen.getByTestId('quick-paste-textarea'), {
      target: {
        value: '1. Khách Điền K2 | Chuyên viên\n2. Khách Mới K4 | Trợ lý',
      },
    });
    fireEvent.click(screen.getByTestId('quick-paste-apply-btn'));

    expect(latestState.guest.center).toEqual({
      seatId: 'K1',
      name: 'Khách 1',
      title: 'Trưởng đoàn',
    });
    expect(latestState.guest.rightSeats).toEqual([
      { seatId: 'K2', name: 'Khách Điền K2', title: 'Chuyên viên' },
      { seatId: 'K4', name: 'Khách Mới K4', title: 'Trợ lý' },
    ]);
    expect(latestState.guest.leftSeats).toEqual([
      { seatId: 'K3', name: 'Khách 3', title: 'Thư ký' },
    ]);
  });
});

describe('Phase 5B: LibraryPanel Snapshot Click & 3-Option Confirm', () => {
  const sampleSnapshot: SeatingSnapshot = {
    id: 101,
    name: 'Hội đàm mẫu 01',
    createdAt: 1700000000000,
    state: createRichState(),
  };

  it('loads snapshot immediately when there are no unsaved changes', () => {
    const onLoadSnapshot = vi.fn();

    render(
      <LibraryPanel
        state={INITIAL_STATE}
        snapshots={[sampleSnapshot]}
        members={[]}
        hasUnsavedChanges={false}
        onSaveSnapshot={vi.fn()}
        onLoadSnapshot={onLoadSnapshot}
        onDeleteSnapshot={vi.fn()}
        onUpsertMember={vi.fn()}
        onDeleteMember={vi.fn()}
        onExportJson={vi.fn()}
        onImportJsonFile={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('snapshot-item-101'));

    expect(screen.queryByTestId('snapshot-confirm-dialog')).not.toBeInTheDocument();
    expect(onLoadSnapshot).toHaveBeenCalledTimes(1);
    expect(onLoadSnapshot).toHaveBeenCalledWith(sampleSnapshot);
  });

  it('shows 3-option confirm dialog when unsaved changes exist and handles all 3 choices', async () => {
    const onSaveAndLoadSnapshot = vi.fn().mockResolvedValue(undefined);
    const onLoadSnapshot = vi.fn();

    render(
      <LibraryPanel
        state={INITIAL_STATE}
        snapshots={[sampleSnapshot]}
        members={[]}
        hasUnsavedChanges={true}
        onSaveSnapshot={vi.fn()}
        onLoadSnapshot={onLoadSnapshot}
        onSaveAndLoadSnapshot={onSaveAndLoadSnapshot}
        onDeleteSnapshot={vi.fn()}
        onUpsertMember={vi.fn()}
        onDeleteMember={vi.fn()}
        onExportJson={vi.fn()}
        onImportJsonFile={vi.fn()}
      />
    );

    // 1. Click snapshot -> opens 3-option confirm -> click "Hủy"
    fireEvent.click(screen.getByTestId('snapshot-item-101'));
    expect(screen.getByTestId('snapshot-confirm-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('confirm-save-and-open')).toHaveTextContent(
      'Lưu thành bản mới rồi mở'
    );
    expect(screen.getByTestId('confirm-discard-and-open')).toHaveTextContent(
      'Bỏ thay đổi & mở bản này'
    );
    expect(screen.getByTestId('confirm-cancel-open')).toHaveTextContent('Hủy');

    fireEvent.click(screen.getByTestId('confirm-cancel-open'));
    expect(screen.queryByTestId('snapshot-confirm-dialog')).not.toBeInTheDocument();
    expect(onLoadSnapshot).not.toHaveBeenCalled();
    expect(onSaveAndLoadSnapshot).not.toHaveBeenCalled();

    // 2. Click snapshot -> click "Bỏ thay đổi & mở bản này"
    fireEvent.click(screen.getByTestId('snapshot-item-101'));
    fireEvent.click(screen.getByTestId('confirm-discard-and-open'));
    expect(screen.queryByTestId('snapshot-confirm-dialog')).not.toBeInTheDocument();
    expect(onLoadSnapshot).toHaveBeenCalledTimes(1);
    expect(onLoadSnapshot).toHaveBeenCalledWith(sampleSnapshot);

    // 3. Click snapshot -> click "Lưu thành bản mới rồi mở"
    fireEvent.click(screen.getByTestId('snapshot-item-101'));
    fireEvent.click(screen.getByTestId('confirm-save-and-open'));
    await waitFor(() => {
      expect(onSaveAndLoadSnapshot).toHaveBeenCalledTimes(1);
      expect(onSaveAndLoadSnapshot).toHaveBeenCalledWith(sampleSnapshot);
      expect(screen.queryByTestId('snapshot-confirm-dialog')).not.toBeInTheDocument();
    });
  });
});

describe('Phase 5B: PreviewArea Compact Density, Canvas Width, DragLeave & Shift Mode', () => {
  it('renders compact density styles, custom canvasWidth, larger door label, and equipment bar spacing', () => {
    const compactState: AppState = {
      ...createRichState(),
      density: 'compact',
    };

    const TestHarness = () => {
      const previewRef = useRef<HTMLDivElement | null>(null);
      return (
        <PreviewArea
          state={compactState}
          previewRef={previewRef}
          canvasWidth={1220}
        />
      );
    };

    render(<TestHarness />);

    const canvas = document.getElementById('preview-area-canvas');
    expect(canvas).toHaveStyle({ width: '1220px', minWidth: '960px' });

    const mainGrid = screen.getByTestId('preview-main-grid');
    expect(mainGrid.className).toContain('grid-cols-[1fr_280px_1fr]');
    expect(mainGrid.className).toContain('gap-y-[4px]');

    const hostCenterCard = screen.getByTestId('preview-seat-card-host-center-center');
    expect(hostCenterCard.className).toContain('min-h-[42px]');
    expect(hostCenterCard.className).toContain('py-1');

    const doorLabel = screen.getByTestId('preview-door-label');
    expect(doorLabel.className).toContain('text-[13px]');
    expect(doorLabel.className).toContain('font-extrabold');

    const equipmentWrapper = screen.getByTestId('equipment-icons-bar').parentElement;
    expect(equipmentWrapper?.className).toContain('mt-0');
    expect(equipmentWrapper?.className).toContain('mb-4');
  });

  it('keeps dropTarget highlight when onDragLeave fires with relatedTarget inside card, and clears when leaving outside', () => {
    const state = createRichState();

    const TestHarness = () => {
      const previewRef = useRef<HTMLDivElement | null>(null);
      return <PreviewArea state={state} previewRef={previewRef} />;
    };

    render(<TestHarness />);

    const sourceCard = screen.getByTestId('preview-seat-card-host-center-center');
    const targetCard = screen.getByTestId('preview-seat-card-host-rightSeats-0');
    const innerTextEl = screen.getByText('Trần Thị B');

    fireEvent.dragStart(sourceCard);
    fireEvent.dragOver(targetCard);
    expect(targetCard).toHaveAttribute('data-drop-target', 'true');

    // DragLeave with relatedTarget inside targetCard -> must NOT clear dropTarget
    const innerLeaveEvent = new MouseEvent('dragleave', {
      bubbles: true,
      cancelable: true,
      relatedTarget: innerTextEl,
    });
    fireEvent(targetCard, innerLeaveEvent);
    expect(targetCard).toHaveAttribute('data-drop-target', 'true');

    // DragLeave with relatedTarget outside targetCard -> clears dropTarget
    const outerLeaveEvent = new MouseEvent('dragleave', {
      bubbles: true,
      cancelable: true,
      relatedTarget: document.body,
    });
    fireEvent(targetCard, outerLeaveEvent);
    expect(targetCard).toHaveAttribute('data-drop-target', 'false');
  });

  it('supports shift dragMode on drop in PreviewArea while preserving seatIds', () => {
    const TestHarness = () => {
      const [appState, setAppState] = useState<AppState>(() => createRichState());
      const previewRef = useRef<HTMLDivElement | null>(null);
      const dragMode = 'shift' as const;

      const handleReorder = (source: SeatRef, target: SeatRef) => {
        setAppState((prev) =>
          dragMode === 'shift'
            ? shiftSeatOccupants(prev, source, target)
            : swapSeatOccupants(prev, source, target)
        );
      };

      return (
        <PreviewArea
          state={appState}
          previewRef={previewRef}
          dragMode={dragMode}
          onReorderSeats={handleReorder}
        />
      );
    };

    render(<TestHarness />);

    const c4Card = screen.getByTestId('preview-seat-card-host-rightSeats-1'); // C4 (#4): Phạm Văn D
    const c2Card = screen.getByTestId('preview-seat-card-host-rightSeats-0'); // C2 (#2): Trần Thị B
    const c3Card = screen.getByTestId('preview-seat-card-host-leftSeats-0');  // C3 (#3): Lê Văn C

    // Shift C4 -> C2: C2 gets Phạm Văn D, C3 gets Trần Thị B, C4 gets Lê Văn C
    fireEvent.dragStart(c4Card);
    fireEvent.dragOver(c2Card);
    fireEvent.drop(c2Card);

    expect(c2Card).toHaveTextContent('C2');
    expect(c2Card).toHaveTextContent('Phạm Văn D');
    expect(c3Card).toHaveTextContent('C3');
    expect(c3Card).toHaveTextContent('Trần Thị B');
    expect(c4Card).toHaveTextContent('C4');
    expect(c4Card).toHaveTextContent('Lê Văn C');
  });

  it('defaults seatAlignment to center with 270px minHeight and 2 spacer rows, and shifts to top when toggled', () => {
    const TestHarness = () => {
      const [appState, setAppState] = useState<AppState>(() => createRichState());
      const previewRef = useRef<HTMLDivElement | null>(null);
      return (
        <div>
          <ControlPanel state={appState} setState={setAppState} previewRef={previewRef} />
          <PreviewArea state={appState} previewRef={previewRef} />
        </div>
      );
    };

    render(<TestHarness />);

    // createRichState: host has 1 leftSeat, 2 rightSeats -> totalRows = 1 + 1 + 2 = 4, maxLeft = 1
    const mainGrid = screen.getByTestId('preview-main-grid');
    const backdropCol = screen.getByTestId('preview-center-backdrop');
    const axisLine = screen.getByTestId('preview-main-axis-line');
    const hostCenterCard = screen.getByTestId('preview-seat-card-host-center-center');
    const hostLeftCard = screen.getByTestId('preview-seat-card-host-leftSeats-0');

    expect(mainGrid).toHaveStyle({
      minHeight: '270px',
      gridTemplateRows: 'minmax(0, 1fr) repeat(4, auto) minmax(0, 1fr)',
    });
    expect(backdropCol).toHaveStyle({ gridColumn: '2', gridRow: '1 / span 6' });
    expect(hostLeftCard).toHaveStyle({ gridColumn: '1', gridRow: '2' });
    expect(hostCenterCard).toHaveStyle({ gridColumn: '1', gridRow: '3' });
    expect(axisLine).toHaveStyle({ gridColumn: '2', gridRow: '3' });

    // Switch to Tab 3 and click "Gần màn hình" (top)
    fireEvent.click(screen.getByTestId('tab-appearance'));
    fireEvent.click(screen.getByTestId('seat-align-top'));

    expect(mainGrid).toHaveStyle({
      minHeight: '270px',
      gridTemplateRows: 'repeat(4, auto) minmax(0, 1fr)',
    });
    expect(backdropCol).toHaveStyle({ gridColumn: '2', gridRow: '1 / span 5' });
    expect(hostLeftCard).toHaveStyle({ gridColumn: '1', gridRow: '1' });
    expect(hostCenterCard).toHaveStyle({ gridColumn: '1', gridRow: '2' });
    expect(axisLine).toHaveStyle({ gridColumn: '2', gridRow: '2' });
  });

  it('validates optional seatAlignment in jsonSnapshot with backward compatibility', () => {
    const legacyObj: Record<string, unknown> = { ...INITIAL_STATE };
    delete legacyObj.seatAlignment;

    const legacyRes = parseAndValidateSnapshotJson(JSON.stringify(legacyObj));
    expect(legacyRes.ok).toBe(true);
    if (legacyRes.ok) {
      expect(legacyRes.data.seatAlignment).toBe('center');
    }

    const topRes = parseAndValidateSnapshotJson(
      serializeSnapshotJson({ ...INITIAL_STATE, seatAlignment: 'top' })
    );
    expect(topRes.ok).toBe(true);
    if (topRes.ok) {
      expect(topRes.data.seatAlignment).toBe('top');
    }

    const invalidStringRes = parseAndValidateSnapshotJson(
      JSON.stringify({ ...INITIAL_STATE, seatAlignment: 'bottom' })
    );
    expect(invalidStringRes.ok).toBe(false);
    if (!invalidStringRes.ok) {
      expect(invalidStringRes.error).toContain('seatAlignment');
    }

    const invalidTypeRes = parseAndValidateSnapshotJson(
      JSON.stringify({ ...INITIAL_STATE, seatAlignment: 123 })
    );
    expect(invalidTypeRes.ok).toBe(false);
    if (!invalidTypeRes.ok) {
      expect(invalidTypeRes.error).toContain('seatAlignment');
    }
  });
});

describe('ParticipantEditor High-Contrast Sky/Amber Theme & Collapse/Expand', () => {
  it('applies Sky palette for Host (isHost=true) and Amber palette for Guest (isHost=false)', () => {
    const rich = createRichState();
    const { container } = render(
      <div>
        <ParticipantEditor
          title="Bên Chủ Nhà (Host)"
          isHost={true}
          group={rich.host}
          onUpdateGroup={vi.fn()}
        />
        <ParticipantEditor
          title="Bên Khách (Guest)"
          isHost={false}
          group={rich.guest}
          onUpdateGroup={vi.fn()}
        />
      </div>
    );

    const hostToggle = screen.getByTestId('toggle-group-host');
    const guestToggle = screen.getByTestId('toggle-group-guest');

    expect(hostToggle).toHaveTextContent('CHỦ NHÀ');
    expect(hostToggle).toHaveTextContent('4 ghế');
    expect(hostToggle.innerHTML).toContain('text-sky-400');
    expect(hostToggle.innerHTML).toContain('bg-sky-500/15');

    expect(guestToggle).toHaveTextContent('KHÁCH');
    expect(guestToggle).toHaveTextContent('3 ghế');
    expect(guestToggle.innerHTML).toContain('text-amber-400');
    expect(guestToggle.innerHTML).toContain('bg-amber-500/15');

    const hostCenterRow = screen.getByTestId('editor-seat-row-host-center');
    const guestCenterRow = screen.getByTestId('editor-seat-row-guest-center');
    expect(hostCenterRow.className).toContain('border-sky-500/45');
    expect(guestCenterRow.className).toContain('border-amber-500/45');

    const c1Input = screen.getByDisplayValue('C1');
    const k1Input = screen.getByDisplayValue('K1');
    expect(c1Input.className).toContain('bg-sky-600');
    expect(c1Input.className).toContain('text-white');
    expect(k1Input.className).toContain('bg-amber-500');
    expect(k1Input.className).toContain('text-slate-950');
    expect(k1Input.className).toContain('font-extrabold');

    // Legacy red highlight classes removed
    expect(container.innerHTML).not.toContain('text-red-500');
    expect(container.innerHTML).not.toContain('border-[#CC0000]');
  });

  it('toggles collapse/expand on ParticipantEditor header to hide/show seat list while preserving compact summary', () => {
    const rich = createRichState();
    rich.host.columnLabel = 'ĐOÀN CHỦ NHÀ A';

    render(
      <ParticipantEditor
        title="Bên Chủ Nhà (Host)"
        isHost={true}
        group={rich.host}
        onUpdateGroup={vi.fn()}
      />
    );

    const toggleBtn = screen.getByTestId('toggle-group-host');
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('group-seat-count-host')).toHaveTextContent('4 ghế');
    expect(screen.getByTestId('editor-seat-row-host-center')).toBeInTheDocument();
    expect(screen.getByTestId('editor-seat-row-host-left-0')).toBeInTheDocument();

    // Collapse
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('editor-seat-row-host-center')).not.toBeInTheDocument();
    expect(screen.queryByTestId('editor-seat-row-host-left-0')).not.toBeInTheDocument();
    expect(toggleBtn).toHaveTextContent('Bên Chủ Nhà (Host)');
    expect(toggleBtn).toHaveTextContent('ĐOÀN CHỦ NHÀ A');
    expect(toggleBtn).toHaveTextContent('4 ghế');

    // Expand again
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('editor-seat-row-host-center')).toBeInTheDocument();
    expect(screen.getByTestId('editor-seat-row-host-left-0')).toBeInTheDocument();
  });
});
