import React, { useRef, useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { INITIAL_STATE } from '../constants';
import { AppState } from '../types';
import {
  DirectoryMember,
  SeatingDbMembersLike,
  bulkUpsertMembers,
  extractDepartmentFromColumnLabel,
  extractUniqueDepartments,
  isIndexedDbAvailable,
  listSnapshots,
  saveSnapshot,
  updateMember,
} from '../db/seatingDb';
import {
  buildDefaultSnapshotName,
  buildExportFilename,
  getPreferredChartTitle,
} from '../utils/jsonSnapshot';
import { downloadChartPng, exportChartPdf } from '../utils/exportChart';
import { PreviewArea } from '../components/PreviewArea';
import { DirectoryManagerModal } from '../components/DirectoryManagerModal';
import { ParticipantEditor } from '../components/ParticipantEditor';
import { ControlPanel } from '../components/ControlPanel';

vi.mock('../db/seatingDb', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db/seatingDb')>();
  return {
    ...actual,
    saveSnapshot: vi.fn(actual.saveSnapshot),
    listSnapshots: vi.fn(actual.listSnapshots),
  };
});

vi.mock('../utils/exportChart', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/exportChart')>();
  return {
    ...actual,
    downloadChartPng: vi.fn().mockResolvedValue('data:image/png;base64,MOCK_PNG'),
    exportChartPdf: vi.fn().mockResolvedValue(undefined),
  };
});

function createInMemoryMembersDb(
  seed: DirectoryMember[] = []
): SeatingDbMembersLike {
  let nextId = seed.reduce((max, m) => Math.max(max, m.id ?? 0), 0) + 1;
  const rows: DirectoryMember[] = seed.map((m) => ({ ...m }));

  return {
    members: {
      toArray: async () => [...rows],
      get: async (id: number) => rows.find((r) => r.id === id),
      put: async (item: DirectoryMember) => {
        const idx = rows.findIndex((r) => r.id === item.id);
        if (idx >= 0) {
          rows[idx] = { ...item };
        } else {
          rows.push({ ...item });
        }
        return item.id ?? 0;
      },
      add: async (item: DirectoryMember) => {
        const assignedId = nextId++;
        rows.push({ ...item, id: assignedId });
        return assignedId;
      },
    },
  };
}

function createStateWithFlowers(flowerCount: number): AppState {
  return {
    ...INITIAL_STATE,
    backdrop: {
      type: 'flower',
      flowerCount,
      customImageDataUrl: null,
    },
  };
}

describe('Phase 6: Directory Helpers & Bulk Upsert', () => {
  it('extractUniqueDepartments returns sorted unique non-empty trimmed departments', () => {
    expect(extractUniqueDepartments([])).toEqual([]);

    const members: DirectoryMember[] = [
      { id: 1, name: 'A', title: 'T1', department: '  Văn phòng Chính phủ ', updatedAt: 1 },
      { id: 2, name: 'B', title: 'T2', department: 'Bộ Ngoại giao', updatedAt: 2 },
      { id: 3, name: 'C', title: 'T3', department: 'văn phòng chính phủ', updatedAt: 3 },
      { id: 4, name: 'D', title: 'T4', department: '   ', updatedAt: 4 },
      { id: 5, name: 'E', title: 'T5', department: '', updatedAt: 5 },
      { id: 6, name: 'F', title: 'T6', department: 'Bộ Công Thương', updatedAt: 6 },
    ];

    expect(extractUniqueDepartments(members)).toEqual([
      'Bộ Công Thương',
      'Bộ Ngoại giao',
      'Văn phòng Chính phủ',
    ]);
  });

  it('bulkUpsertMembers and updateMember do not crash when indexedDB is missing', async () => {
    expect(isIndexedDbAvailable()).toBe(false);

    const bulkRes = await bulkUpsertMembers([
      { name: 'Nguyễn Văn A', title: 'Bộ trưởng', department: 'Bộ Ngoại giao' },
      { name: '   ', title: 'Trống' },
    ]);
    expect(bulkRes).toEqual({
      added: 0,
      skipped: 2,
      members: [],
    });

    await expect(updateMember(1, { name: 'Tên mới' })).resolves.toBeNull();
  });

  it('bulkUpsertMembers skips empty names, deduplicates trim/lowercase, and attaches department', async () => {
    const mockDb = createInMemoryMembersDb([
      {
        id: 1,
        name: 'Nguyễn Văn A',
        title: 'Bộ trưởng',
        department: 'Bộ Ngoại giao',
        updatedAt: 1000,
      },
    ]);

    const result = await bulkUpsertMembers(
      [
        { name: '   ', title: 'Không hợp lệ', department: 'ABC' },
        { name: '  nguyễn văn a ', title: ' BỘ TRƯỞNG ', department: 'Khác' },
        { name: 'Trần Thị B', title: 'Thứ trưởng', department: '  Bộ Tài chính  ' },
        { name: 'trần thị b', title: 'thứ trưởng', department: 'Bộ Tài chính' },
        { name: 'Lê Văn C', title: 'Vụ trưởng' },
      ],
      mockDb
    );

    expect(result.added).toBe(2);
    expect(result.skipped).toBe(3);
    expect(result.members).toHaveLength(3);

    const tranB = result.members.find((m) => m.name === 'Trần Thị B');
    expect(tranB).toBeDefined();
    expect(tranB?.department).toBe('Bộ Tài chính');

    const leC = result.members.find((m) => m.name === 'Lê Văn C');
    expect(leC).toBeDefined();
    expect(leC?.department).toBe('');
  });

  it('updateMember patches member fields and rejects blank name', async () => {
    const mockDb = createInMemoryMembersDb([
      {
        id: 10,
        name: 'Phạm Minh D',
        title: 'Cục trưởng',
        department: 'Cục Lễ tân',
        updatedAt: 500,
      },
    ]);

    const blankRes = await updateMember(10, { name: '   ' }, mockDb);
    expect(blankRes).toBeNull();

    const missingRes = await updateMember(999, { name: 'Test' }, mockDb);
    expect(missingRes).toBeNull();

    const updated = await updateMember(
      10,
      { name: '  Phạm Minh D (Mới) ', title: ' Thứ trưởng ', department: ' Bộ Ngoại giao ' },
      mockDb
    );
    expect(updated).not.toBeNull();
    expect(updated?.name).toBe('Phạm Minh D (Mới)');
    expect(updated?.title).toBe('Thứ trưởng');
    expect(updated?.department).toBe('Bộ Ngoại giao');
  });
});

describe('Phase 6: PreviewArea Flower Grid & Drag-Drop Badge', () => {
  const PreviewHost: React.FC<{
    state: AppState;
    dragMode?: 'swap' | 'shift';
  }> = ({ state, dragMode = 'swap' }) => {
    const previewRef = useRef<HTMLDivElement | null>(null);
    return <PreviewArea state={state} previewRef={previewRef} dragMode={dragMode} />;
  };

  it('renders backdrop-flower-grid with grid-cols-2 grid-rows-2 when flowerCount = 4', () => {
    render(<PreviewHost state={createStateWithFlowers(4)} />);

    const grid = screen.getByTestId('backdrop-flower-grid');
    expect(grid).toHaveClass('grid', 'grid-cols-2', 'grid-rows-2', 'place-items-center');
    expect(screen.getAllByLabelText('Bồn hoa lễ tân')).toHaveLength(4);
  });

  it('renders backdrop-flower-grid with grid-cols-2 grid-rows-3 when flowerCount = 6', () => {
    render(<PreviewHost state={createStateWithFlowers(6)} />);

    const grid = screen.getByTestId('backdrop-flower-grid');
    expect(grid).toHaveClass('grid', 'grid-cols-2', 'grid-rows-3', 'place-items-center');
    expect(screen.getAllByLabelText('Bồn hoa lễ tân')).toHaveLength(6);
  });

  it('renders backdrop-flower-grid with grid-cols-3 grid-rows-3 for 8 flowers and auto-rows-fr for 10 flowers', () => {
    const { rerender } = render(<PreviewHost state={createStateWithFlowers(8)} />);

    const grid8 = screen.getByTestId('backdrop-flower-grid');
    expect(grid8).toHaveClass('grid', 'grid-cols-3', 'grid-rows-3', 'place-items-center');
    expect(screen.getAllByLabelText('Bồn hoa lễ tân')).toHaveLength(8);

    rerender(<PreviewHost state={createStateWithFlowers(10)} />);
    const grid10 = screen.getByTestId('backdrop-flower-grid');
    expect(grid10).toHaveClass('grid', 'grid-cols-3', 'auto-rows-fr', 'place-items-center');
    expect(screen.getAllByLabelText('Bồn hoa lễ tân')).toHaveLength(10);
  });

  it('shows drop action badge ("Hoán đổi" / "Chèn vào đây") when dragging over a target seat card', () => {
    const state: AppState = {
      ...INITIAL_STATE,
      host: {
        ...INITIAL_STATE.host,
        center: { seatId: 'C1', name: 'Chủ nhà 1', title: 'Bộ trưởng' },
        rightSeats: [{ seatId: 'C2', name: 'Chủ nhà 2', title: 'Thứ trưởng' }],
      },
    };

    const { rerender } = render(<PreviewHost state={state} dragMode="swap" />);

    const sourceCard = screen.getByTestId('preview-seat-card-host-center-center');
    const targetCard = screen.getByTestId('preview-seat-card-host-rightSeats-0');

    fireEvent.dragStart(sourceCard);
    fireEvent.dragOver(targetCard);

    const swapBadge = screen.getByTestId('drop-action-badge-host-rightSeats-0');
    expect(swapBadge).toHaveTextContent('Hoán đổi');
    expect(swapBadge).toHaveClass('transition-all', 'duration-150');

    fireEvent.dragEnd(sourceCard);
    expect(screen.queryByTestId('drop-action-badge-host-rightSeats-0')).not.toBeInTheDocument();

    rerender(<PreviewHost state={state} dragMode="shift" />);
    fireEvent.dragStart(sourceCard);
    fireEvent.dragOver(targetCard);

    const shiftBadge = screen.getByTestId('drop-action-badge-host-rightSeats-0');
    expect(shiftBadge).toHaveTextContent('Chèn vào đây');
  });
});

describe('Phase 6 (Part 2 & 3): DirectoryManagerModal', () => {
  const seedMembers: DirectoryMember[] = [
    {
      id: 1,
      name: 'Nguyễn Văn An',
      title: 'Bộ trưởng',
      department: 'Bộ Ngoại giao',
      updatedAt: 100,
    },
    {
      id: 2,
      name: 'Trần Thị Bình',
      title: 'Thứ trưởng',
      department: 'Bộ Ngoại giao',
      updatedAt: 200,
    },
    {
      id: 3,
      name: 'Lê Hoàng Cường',
      title: 'Tổng Giám đốc',
      department: 'Tập đoàn Điện lực',
      updatedAt: 300,
    },
    {
      id: 4,
      name: 'Phạm Minh Dũng',
      title: 'Chuyên viên',
      department: '',
      updatedAt: 400,
    },
  ];

  it('filters by organization/department & search, edits member inline, and bulk-applies selected members to Host/Guest', () => {
    const onApplyToGroup = vi.fn();
    const onClose = vi.fn();

    const ModalHost = () => {
      const [members, setMembers] = useState<DirectoryMember[]>(seedMembers);
      return (
        <DirectoryManagerModal
          isOpen={true}
          onClose={onClose}
          members={members}
          onMembersChange={setMembers}
          onApplyToGroup={onApplyToGroup}
        />
      );
    };

    render(<ModalHost />);

    // Department pills include Tất cả, Bộ Ngoại giao, Tập đoàn Điện lực, Chưa phân tổ chức
    expect(screen.getByTestId('directory-filter-all')).toHaveTextContent('Tất cả (4)');
    expect(screen.getByTestId('directory-filter-unassigned')).toHaveTextContent(
      'Chưa phân tổ chức (1)'
    );

    // Filter by "Bộ Ngoại giao"
    const ngoaiGiaoBtn = screen.getByRole('button', { name: /Bộ Ngoại giao \(2\)/i });
    fireEvent.click(ngoaiGiaoBtn);

    expect(screen.getByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getByText('Trần Thị Bình')).toBeInTheDocument();
    expect(screen.queryByText('Lê Hoàng Cường')).not.toBeInTheDocument();
    expect(screen.queryByText('Phạm Minh Dũng')).not.toBeInTheDocument();

    // Edit Trần Thị Bình inline
    fireEvent.click(screen.getByTestId('directory-edit-btn-2'));
    fireEvent.change(screen.getByTestId('directory-edit-name'), {
      target: { value: 'Trần Thị Bình (Đã sửa)' },
    });
    fireEvent.change(screen.getByTestId('directory-edit-title'), {
      target: { value: 'Thứ trưởng Thường trực' },
    });
    fireEvent.click(screen.getByTestId('directory-edit-save'));

    expect(screen.getByText('Trần Thị Bình (Đã sửa)')).toBeInTheDocument();
    expect(screen.getByText('Thứ trưởng Thường trực')).toBeInTheDocument();

    // Select all currently filtered (Bộ Ngoại giao: 2 members) and bulk apply to Host (replace mode)
    fireEvent.click(screen.getByTestId('directory-select-all-filtered'));
    const actionBar = screen.getByTestId('directory-bulk-action-bar');
    expect(actionBar).toHaveTextContent('Đã chọn 2 người');

    fireEvent.click(screen.getByTestId('directory-apply-mode-replace'));
    fireEvent.click(screen.getByTestId('directory-apply-host'));

    expect(onApplyToGroup).toHaveBeenCalledTimes(1);
    expect(onApplyToGroup).toHaveBeenCalledWith(
      'host',
      [
        { name: 'Nguyễn Văn An', title: 'Bộ trưởng' },
        { name: 'Trần Thị Bình (Đã sửa)', title: 'Thứ trưởng Thường trực' },
      ],
      'replace'
    );
    expect(onClose).toHaveBeenCalledTimes(1);

    // Filter unassigned and apply to Guest (fill-empty mode)
    fireEvent.click(screen.getByTestId('directory-filter-unassigned'));
    expect(screen.getByText('Phạm Minh Dũng')).toBeInTheDocument();
    expect(screen.queryByText('Nguyễn Văn An')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('directory-member-checkbox-4'));
    fireEvent.click(screen.getByTestId('directory-apply-mode-fill'));
    fireEvent.click(screen.getByTestId('directory-apply-guest'));

    expect(onApplyToGroup).toHaveBeenLastCalledWith(
      'guest',
      [{ name: 'Phạm Minh Dũng', title: 'Chuyên viên' }],
      'fill-empty'
    );
  });
});

describe('Phase 6 (Part 2 & 3): ParticipantEditor Priority View, Drag Indicator & Save Group', () => {
  const sampleHostGroup = {
    columnLabel: 'BỘ NGOẠI GIAO (CHỦ NHÀ)',
    prefix: 'C',
    center: { seatId: 'C1', name: 'Nguyễn Văn A', title: 'Bộ trưởng' },
    rightSeats: [
      { seatId: 'C2', name: 'Trần Thị B', title: 'Thứ trưởng' },
      { seatId: 'C4', name: 'Phạm Văn D', title: 'Vụ trưởng' },
    ],
    leftSeats: [{ seatId: 'C3', name: 'Lê Văn C', title: 'Cục trưởng' }],
  };

  it('defaults to Thứ tự 1 → N view, switches to Chia Trái / Phải and back, and renders shift insertion lines & swap badge', () => {
    render(
      <ParticipantEditor
        title="Bên Chủ Nhà (Host)"
        isHost={true}
        group={sampleHostGroup}
        onUpdateGroup={vi.fn()}
        dragMode="shift"
      />
    );

    const priorityToggle = screen.getByTestId('view-mode-priority-host');
    const splitToggle = screen.getByTestId('view-mode-split-host');
    expect(priorityToggle).toHaveAttribute('aria-pressed', 'true');
    expect(splitToggle).toHaveAttribute('aria-pressed', 'false');

    // Single vertical list in priority order: #1 C1 (Trung tâm), #2 C2 (Phải), #3 C3 (Trái), #4 C4 (Phải)
    const priorityList = screen.getByTestId('priority-seat-list-host');
    const rows = within(priorityList).getAllByTestId(/^editor-seat-row-host-/);
    expect(rows.map((r) => r.getAttribute('data-testid'))).toEqual([
      'editor-seat-row-host-center',
      'editor-seat-row-host-right-0',
      'editor-seat-row-host-left-0',
      'editor-seat-row-host-right-1',
    ]);
    expect(rows[0]).toHaveTextContent('Trung tâm');
    expect(rows[1]).toHaveTextContent('Phải');
    expect(rows[2]).toHaveTextContent('Trái');

    // Drag from top (#1 C1) down onto #3 C3 -> insertion line appears BELOW target (#3)
    const c1Drag = screen.getByTestId('editor-seat-drag-host-center');
    const c3Row = screen.getByTestId('editor-seat-row-host-left-0');
    fireEvent.dragStart(c1Drag);
    fireEvent.dragOver(c3Row);

    const insertAfterLine = screen.getByTestId('editor-insert-line-host-left-0');
    expect(insertAfterLine).toHaveAttribute('data-position', 'after');
    expect(insertAfterLine).toHaveTextContent('Chèn vào vị trí #3');
    fireEvent.dragEnd(c1Drag);

    // Drag from bottom (#4 C4) up onto #2 C2 -> insertion line appears ABOVE target (#2)
    const c4Drag = screen.getByTestId('editor-seat-drag-host-right-1');
    const c2Row = screen.getByTestId('editor-seat-row-host-right-0');
    fireEvent.dragStart(c4Drag);
    fireEvent.dragOver(c2Row);

    const insertBeforeLine = screen.getByTestId('editor-insert-line-host-right-0');
    expect(insertBeforeLine).toHaveAttribute('data-position', 'before');
    expect(insertBeforeLine).toHaveTextContent('Chèn vào vị trí #2');
    fireEvent.dragEnd(c4Drag);

    // Switch to Chia Trái / Phải
    fireEvent.click(splitToggle);
    expect(splitToggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('split-seat-list-host')).toBeInTheDocument();
    expect(screen.queryByTestId('priority-seat-list-host')).not.toBeInTheDocument();

    // Switch back to Thứ tự 1 → N
    fireEvent.click(priorityToggle);
    expect(screen.getByTestId('priority-seat-list-host')).toBeInTheDocument();
  });

  it('shows Hoán đổi badge when dragging in swap mode and saves whole group via + Lưu cả đoàn without collapsing', async () => {
    expect(extractDepartmentFromColumnLabel('BỘ NGOẠI GIAO (CHỦ NHÀ)')).toBe(
      'BỘ NGOẠI GIAO'
    );
    expect(extractDepartmentFromColumnLabel('ĐOÀN NHẬT BẢN (KHÁCH)')).toBe(
      'ĐOÀN NHẬT BẢN'
    );

    const onSaveGroupToDirectory = vi
      .fn()
      .mockResolvedValue({ added: 3, skipped: 1 });

    render(
      <ParticipantEditor
        title="Bên Chủ Nhà (Host)"
        isHost={true}
        group={sampleHostGroup}
        onUpdateGroup={vi.fn()}
        dragMode="swap"
        onSaveGroupToDirectory={onSaveGroupToDirectory}
      />
    );

    // Swap mode drag shows "Hoán đổi" badge
    const c1Drag = screen.getByTestId('editor-seat-drag-host-center');
    const c2Row = screen.getByTestId('editor-seat-row-host-right-0');
    fireEvent.dragStart(c1Drag);
    fireEvent.dragOver(c2Row);
    expect(screen.getByTestId('editor-swap-badge-host-right-0')).toHaveTextContent(
      'Hoán đổi'
    );
    fireEvent.dragEnd(c1Drag);

    // Click "+ Lưu cả đoàn" -> does NOT collapse group, calls handler with extracted department, shows toast
    const toggleBtn = screen.getByTestId('toggle-group-host');
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByTestId('save-group-directory-host'));

    await waitFor(() => {
      expect(onSaveGroupToDirectory).toHaveBeenCalledTimes(1);
      expect(onSaveGroupToDirectory).toHaveBeenCalledWith(
        sampleHostGroup,
        'BỘ NGOẠI GIAO'
      );
      expect(screen.getByTestId('save-group-feedback-host')).toHaveTextContent(
        'Đã lưu 3 người, bỏ qua 1 trùng'
      );
    });

    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('Phase 6 (Part 2 & 3): ControlPanel Top JSON Toolbar, Compact Footer & Directory Modal Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps Nhập JSON / Xuất JSON visible on every tab, keeps footer free of 2x/3x, and opens DirectoryManagerModal from both Thành phần and Thư viện tabs', () => {
    const TestHost = () => {
      const [appState, setAppState] = useState<AppState>(() => ({
        ...INITIAL_STATE,
        host: {
          ...INITIAL_STATE.host,
          center: { seatId: 'C1', name: 'Chủ tịch A', title: 'Chủ tịch' },
        },
      }));
      const previewRef = useRef<HTMLDivElement | null>(null);
      return (
        <div>
          <ControlPanel
            state={appState}
            setState={setAppState}
            previewRef={previewRef}
          />
          <div ref={previewRef} />
        </div>
      );
    };

    render(<TestHost />);

    // Top JSON toolbar is visible immediately on Tab 1 (Thành phần)
    const topToolbar = screen.getByTestId('top-json-toolbar');
    expect(within(topToolbar).getByTestId('toolbar-import-json-btn')).toHaveTextContent(
      'Nhập JSON'
    );
    expect(within(topToolbar).getByTestId('toolbar-export-json-btn')).toHaveTextContent(
      'Xuất JSON'
    );

    // Footer contains only Save Snapshot, Export PNG (3x), Export PDF — NO 2x/3x selector
    const footer = screen.getByTestId('control-panel-footer');
    expect(within(footer).getByTestId('footer-save-snapshot-btn')).toBeInTheDocument();
    expect(within(footer).getByTestId('export-png-btn')).toHaveTextContent('Tải PNG (3x)');
    expect(within(footer).getByTestId('export-pdf-btn')).toBeInTheDocument();
    expect(within(footer).queryByTestId('export-scale-2x')).not.toBeInTheDocument();
    expect(within(footer).queryByTestId('export-scale-3x')).not.toBeInTheDocument();

    // Switch across Tab 2, Tab 3, Tab 4 -> top JSON toolbar remains visible everywhere
    fireEvent.click(screen.getByTestId('tab-header'));
    expect(screen.getByTestId('toolbar-import-json-btn')).toBeVisible();
    expect(screen.getByTestId('toolbar-export-json-btn')).toBeVisible();

    fireEvent.click(screen.getByTestId('tab-appearance'));
    expect(screen.getByTestId('toolbar-import-json-btn')).toBeVisible();
    expect(screen.getByTestId('toolbar-export-json-btn')).toBeVisible();
    // 2x / 3x lives inside Tab 3 (Trang trí & In A4)
    expect(screen.getByTestId('export-scale-2x')).toBeInTheDocument();
    expect(screen.getByTestId('export-scale-3x')).toHaveAttribute('aria-pressed', 'true');

    // Open DirectoryManagerModal from Tab 4 (Thư viện)
    fireEvent.click(screen.getByTestId('tab-library'));
    fireEvent.click(screen.getByTestId('library-open-directory-manager-btn'));
    expect(screen.getByTestId('directory-manager-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('directory-modal-close-btn'));
    expect(screen.queryByTestId('directory-manager-modal')).not.toBeInTheDocument();

    // Open DirectoryManagerModal from Tab 1 (Thành phần)
    fireEvent.click(screen.getByTestId('tab-participants'));
    fireEvent.click(screen.getByTestId('open-directory-manager-btn'));
    expect(screen.getByTestId('directory-manager-modal')).toBeInTheDocument();
  });
});

describe('Phase 6 (Quick Save & Smart Naming): Helpers, Modal & Exports', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('buildDefaultSnapshotName and buildExportFilename prioritize header.line2 and fallback to header.line1 or default', () => {
    const fixedDate = new Date(2026, 11, 9, 8, 7); // 2026-12-09 08:07

    const stateWithLine2: AppState = {
      ...INITIAL_STATE,
      header: {
        ...INITIAL_STATE.header,
        line1: 'CHƯƠNG TRÌNH LÀM VIỆC',
        line2: '  Hội nghị Đối tác Chiến lược Việt - Đức  ',
      },
    };
    expect(getPreferredChartTitle(stateWithLine2)).toBe(
      'Hội nghị Đối tác Chiến lược Việt - Đức'
    );
    expect(buildDefaultSnapshotName(stateWithLine2, fixedDate)).toBe(
      'Hội nghị Đối tác Chiến lược Việt - Đức (08:07 09/12/2026)'
    );
    expect(buildExportFilename(stateWithLine2, 'png', fixedDate)).toBe(
      'hoi-nghi-doi-tac-chien-luoc-viet-duc-20261209-0807.png'
    );
    expect(buildExportFilename(stateWithLine2, 'json', fixedDate)).toBe(
      'hoi-nghi-doi-tac-chien-luoc-viet-duc-20261209-0807.json'
    );
    expect(buildExportFilename(stateWithLine2, 'pdf', fixedDate)).toBe(
      'hoi-nghi-doi-tac-chien-luoc-viet-duc-20261209-0807.pdf'
    );

    // Fallback to header.line1 when header.line2 is blank
    const stateFallbackLine1: AppState = {
      ...INITIAL_STATE,
      header: {
        ...INITIAL_STATE.header,
        line1: 'Đón tiếp Đoàn Đại biểu Cấp cao',
        line2: '   ',
      },
    };
    expect(getPreferredChartTitle(stateFallbackLine1)).toBe('Đón tiếp Đoàn Đại biểu Cấp cao');
    expect(buildDefaultSnapshotName(stateFallbackLine1, fixedDate)).toBe(
      'Đón tiếp Đoàn Đại biểu Cấp cao (08:07 09/12/2026)'
    );
    expect(buildExportFilename(stateFallbackLine1, 'png', fixedDate)).toBe(
      'don-tiep-doan-dai-bieu-cap-cao-20261209-0807.png'
    );

    // Truncates slug to <= 50 chars and falls back to Sơ đồ chỗ ngồi when both lines empty
    const longTitleState: AppState = {
      ...INITIAL_STATE,
      header: {
        ...INITIAL_STATE.header,
        line1: '',
        line2: 'Đoàn đại biểu cấp cao hợp tác kinh tế thương mại quốc tế song phương năm 2026',
      },
    };
    const longFilename = buildExportFilename(longTitleState, 'png', fixedDate);
    const slugPart = longFilename.replace('-20261209-0807.png', '');
    expect(slugPart.length).toBeLessThanOrEqual(50);
    expect(slugPart.endsWith('-')).toBe(false);

    const emptyState: AppState = {
      ...INITIAL_STATE,
      header: { ...INITIAL_STATE.header, line1: '  ', line2: '' },
    };
    expect(getPreferredChartTitle(emptyState)).toBe('Sơ đồ chỗ ngồi');
    expect(buildDefaultSnapshotName(emptyState, fixedDate)).toBe(
      'Sơ đồ chỗ ngồi (08:07 09/12/2026)'
    );
    expect(buildExportFilename(emptyState, 'json', fixedDate)).toBe(
      'so-do-cho-ngoi-20261209-0807.json'
    );
  });

  it('opens quick-save-modal on footer-save-snapshot-btn with prefilled focused input, allows editing/Enter/button save, and passes smart filenames to PNG/PDF exports', async () => {
    const mockedSaveSnapshot = vi.mocked(saveSnapshot);
    const mockedListSnapshots = vi.mocked(listSnapshots);
    mockedSaveSnapshot.mockImplementation(async (name, st) => ({
      id: 101,
      name,
      state: st,
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    }));
    mockedListSnapshots.mockResolvedValue([]);

    const TestHost = () => {
      const [appState, setAppState] = useState<AppState>(() => ({
        ...INITIAL_STATE,
        header: {
          ...INITIAL_STATE.header,
          line1: 'CHƯƠNG TRÌNH HỘI ĐÀM',
          line2: 'Đoàn Bộ Ngoại giao Lào',
        },
      }));
      const previewRef = useRef<HTMLDivElement | null>(null);
      return (
        <div>
          <ControlPanel
            state={appState}
            setState={setAppState}
            previewRef={previewRef}
          />
          <div ref={previewRef} data-testid="smart-export-preview" />
        </div>
      );
    };

    render(<TestHost />);

    // 1. Clicking footer-save-snapshot-btn opens quick-save-modal instead of saving immediately
    fireEvent.click(screen.getByTestId('footer-save-snapshot-btn'));
    expect(mockedSaveSnapshot).not.toHaveBeenCalled();

    const modal = screen.getByTestId('quick-save-modal');
    expect(modal).toBeInTheDocument();

    const nameInput = screen.getByTestId('quick-save-name-input') as HTMLInputElement;
    expect(nameInput).toHaveFocus();
    expect(nameInput.value).toMatch(/^Đoàn Bộ Ngoại giao Lào \(\d{2}:\d{2} \d{2}\/\d{2}\/\d{4}\)$/);

    // 2. Clicking Cancel closes modal without saving
    fireEvent.click(screen.getByTestId('quick-save-cancel-btn'));
    expect(screen.queryByTestId('quick-save-modal')).not.toBeInTheDocument();
    expect(mockedSaveSnapshot).not.toHaveBeenCalled();

    // 3. Re-open, edit name, and save via confirm button
    fireEvent.click(screen.getByTestId('footer-save-snapshot-btn'));
    const inputAgain = screen.getByTestId('quick-save-name-input') as HTMLInputElement;
    fireEvent.change(inputAgain, { target: { value: 'Bản lưu Cuộc họp Lào - Việt (Chính thức)' } });
    fireEvent.click(screen.getByTestId('quick-save-confirm-btn'));

    await waitFor(() => {
      expect(mockedSaveSnapshot).toHaveBeenCalledTimes(1);
      expect(mockedSaveSnapshot).toHaveBeenCalledWith(
        'Bản lưu Cuộc họp Lào - Việt (Chính thức)',
        expect.objectContaining({
          header: expect.objectContaining({ line2: 'Đoàn Bộ Ngoại giao Lào' }),
        })
      );
      expect(screen.queryByTestId('quick-save-modal')).not.toBeInTheDocument();
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Đã lưu bản lưu "Bản lưu Cuộc họp Lào - Việt (Chính thức)".'
    );

    // 4. Re-open and submit with Enter (form submit) using prefilled suggested name
    fireEvent.click(screen.getByTestId('footer-save-snapshot-btn'));
    const inputThird = screen.getByTestId('quick-save-name-input') as HTMLInputElement;
    const suggestedValue = inputThird.value;
    fireEvent.submit(inputThird.closest('form') as HTMLFormElement);

    await waitFor(() => {
      expect(mockedSaveSnapshot).toHaveBeenCalledTimes(2);
      expect(mockedSaveSnapshot).toHaveBeenLastCalledWith(suggestedValue, expect.any(Object));
      expect(screen.queryByTestId('quick-save-modal')).not.toBeInTheDocument();
    });

    // 5. PNG & PDF export pass smart filename & title prioritizing header.line2
    fireEvent.click(screen.getByTestId('export-png-btn'));
    await waitFor(() => {
      expect(downloadChartPng).toHaveBeenCalledWith(
        expect.any(HTMLElement),
        expect.objectContaining({
          filename: expect.stringMatching(/^doan-bo-ngoai-giao-lao-\d{8}-\d{4}\.png$/),
        })
      );
    });

    fireEvent.click(screen.getByTestId('export-pdf-btn'));
    await waitFor(() => {
      expect(exportChartPdf).toHaveBeenCalledWith(
        expect.any(HTMLElement),
        expect.objectContaining({
          title: expect.stringMatching(/^Đoàn Bộ Ngoại giao Lào \(\d{2}:\d{2} \d{2}\/\d{2}\/\d{4}\)$/),
        })
      );
    });
  });
});
