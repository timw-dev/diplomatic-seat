import React, { useRef, useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { INITIAL_STATE } from '../constants';
import { AppState } from '../types';
import {
  parseAndValidateSnapshotJson,
  serializeSnapshotJson,
  buildDefaultSnapshotName,
  buildJsonFilename,
  triggerJsonDownload,
} from '../utils/jsonSnapshot';
import {
  isIndexedDbAvailable,
  listMembers,
  upsertMember,
  deleteMember,
  listSnapshots,
  saveSnapshot,
  deleteSnapshot,
  DirectoryMember,
} from '../db/seatingDb';
import { ParticipantEditor } from '../components/ParticipantEditor';
import { ControlPanel } from '../components/ControlPanel';
import { toPng } from 'html-to-image';

vi.mock('html-to-image', () => ({
  toPng: vi.fn().mockResolvedValue('data:image/png;base64,MOCK_PNG'),
}));

function createSampleState(): AppState {
  return {
    ...INITIAL_STATE,
    header: {
      line1: 'HỘI ĐÀM SONG PHƯƠNG',
      line2: 'VIỆT NAM - NHẬT BẢN',
      line3: 'Ngày 10/12/2026',
      line4: 'Phòng Khánh tiết A',
    },
    host: {
      columnLabel: 'ĐOÀN VIỆT NAM (CHỦ NHÀ)',
      prefix: 'C',
      center: { seatId: 'C1', name: 'Nguyễn Văn A', title: 'Bộ trưởng' },
      rightSeats: [{ seatId: 'C2', name: 'Trần Thị B', title: 'Thứ trưởng' }],
      leftSeats: [{ seatId: 'C3', name: 'Lê Văn C', title: 'Vụ trưởng' }],
    },
    guest: {
      columnLabel: 'ĐOÀN NHẬT BẢN (KHÁCH)',
      prefix: 'K',
      center: { seatId: 'K1', name: 'Mr. Tanaka', title: 'Minister' },
      rightSeats: [{ seatId: 'K2', name: 'Ms. Sato', title: 'Director' }],
      leftSeats: [{ seatId: 'K3', name: 'Mr. Suzuki', title: 'Counselor' }],
    },
    footerNote: 'Ghi chú lễ tân',
  };
}

describe('Phase 4: JSON Snapshot Validation & Helpers', () => {
  it('Branch 1 (Happy path): parses valid AppState JSON and returns normalized AppState', () => {
    const sample = createSampleState();
    const raw = serializeSnapshotJson(sample);
    const result = parseAndValidateSnapshotJson(raw);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual(sample);
    }
  });

  it('Branch 2 (Invalid JSON syntax / empty): returns clear error without throwing', () => {
    const emptyRes = parseAndValidateSnapshotJson('   ');
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) {
      expect(emptyRes.error).toMatch(/trống/i);
    }

    const badSyntaxRes = parseAndValidateSnapshotJson('{ "header": [invalid json }');
    expect(badSyntaxRes.ok).toBe(false);
    if (!badSyntaxRes.ok) {
      expect(badSyntaxRes.error).toMatch(/cú pháp/i);
    }
  });

  it('Branch 3 (Missing required fields host/guest/header): rejects with descriptive message', () => {
    const sample = createSampleState();

    const missingHost = JSON.stringify({ header: sample.header, guest: sample.guest });
    const resHost = parseAndValidateSnapshotJson(missingHost);
    expect(resHost.ok).toBe(false);
    if (!resHost.ok) {
      expect(resHost.error).toContain('host');
    }

    const missingGuest = JSON.stringify({ header: sample.header, host: sample.host });
    const resGuest = parseAndValidateSnapshotJson(missingGuest);
    expect(resGuest.ok).toBe(false);
    if (!resGuest.ok) {
      expect(resGuest.error).toContain('guest');
    }

    const missingHeader = JSON.stringify({ host: sample.host, guest: sample.guest });
    const resHeader = parseAndValidateSnapshotJson(missingHeader);
    expect(resHeader.ok).toBe(false);
    if (!resHeader.ok) {
      expect(resHeader.error).toContain('header');
    }
  });

  it('Branch 4 (Wrong data types): rejects malformed nested fields safely', () => {
    const sample = createSampleState();

    // header.line1 as number
    const badHeader = JSON.stringify({
      ...sample,
      header: { ...sample.header, line1: 12345 },
    });
    const res1 = parseAndValidateSnapshotJson(badHeader);
    expect(res1.ok).toBe(false);
    if (!res1.ok) expect(res1.error).toContain('header.line1');

    // host.leftSeats not an array
    const badLeftSeats = JSON.stringify({
      ...sample,
      host: { ...sample.host, leftSeats: 'not-an-array' },
    });
    const res2 = parseAndValidateSnapshotJson(badLeftSeats);
    expect(res2.ok).toBe(false);
    if (!res2.ok) expect(res2.error).toContain('host.leftSeats');

    // seatId as number inside guest.rightSeats[0]
    const badSeatId = JSON.stringify({
      ...sample,
      guest: {
        ...sample.guest,
        rightSeats: [{ seatId: 2, name: 'Test', title: 'Role' }],
      },
    });
    const res3 = parseAndValidateSnapshotJson(badSeatId);
    expect(res3.ok).toBe(false);
    if (!res3.ok) expect(res3.error).toContain('guest.rightSeats[0].seatId');

    // invalid backdrop.type
    const badBackdrop = JSON.stringify({
      ...sample,
      backdrop: { type: 'unknown-type', customImageDataUrl: null },
    });
    const res4 = parseAndValidateSnapshotJson(badBackdrop);
    expect(res4.ok).toBe(false);
    if (!res4.ok) expect(res4.error).toContain('backdrop.type');

    // invalid showSeatChairs
    const badShowSeatChairs = JSON.stringify({
      ...sample,
      showSeatChairs: 'yes',
    });
    const res5 = parseAndValidateSnapshotJson(badShowSeatChairs);
    expect(res5.ok).toBe(false);
    if (!res5.ok) expect(res5.error).toContain('showSeatChairs');
  });

  it('Backward compatibility: defaults showSeatChairs to false when omitted and preserves true when set', () => {
    const sample = createSampleState();
    const legacyObj: Record<string, unknown> = { ...sample };
    delete legacyObj.showSeatChairs;

    const legacyRes = parseAndValidateSnapshotJson(JSON.stringify(legacyObj));
    expect(legacyRes.ok).toBe(true);
    if (legacyRes.ok) {
      expect(legacyRes.data.showSeatChairs).toBe(false);
    }

    const enabledRes = parseAndValidateSnapshotJson(
      JSON.stringify({ ...sample, showSeatChairs: true })
    );
    expect(enabledRes.ok).toBe(true);
    if (enabledRes.ok) {
      expect(enabledRes.data.showSeatChairs).toBe(true);
    }
  });

  it('Snapshot naming and JSON export helpers prioritize header.line2, fallback to header.line1, and trigger download', () => {
    const sample = createSampleState();
    const fixedDate = new Date(2026, 11, 9, 14, 5); // 2026-12-09 14:05

    // Prioritizes header.line2 ('VIỆT NAM - NHẬT BẢN')
    expect(buildDefaultSnapshotName(sample, fixedDate)).toBe(
      'VIỆT NAM - NHẬT BẢN (14:05 09/12/2026)'
    );
    expect(buildJsonFilename(sample, fixedDate)).toBe(
      'viet-nam-nhat-ban-20261209-1405.json'
    );

    // Falls back to header.line1 when header.line2 is blank
    const fallbackState: AppState = {
      ...sample,
      header: { ...sample.header, line2: '   ' },
    };
    expect(buildDefaultSnapshotName(fallbackState, fixedDate)).toBe(
      'HỘI ĐÀM SONG PHƯƠNG (14:05 09/12/2026)'
    );
    expect(buildJsonFilename(fallbackState, fixedDate)).toBe(
      'hoi-dam-song-phuong-20261209-1405.json'
    );

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const downloadedName = triggerJsonDownload(sample, 'custom-export.json');
    expect(downloadedName).toBe('custom-export.json');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    clickSpy.mockRestore();
  });
});

describe('Phase 4: Safe Dexie Service Fallbacks (no IndexedDB in jsdom)', () => {
  it('handles missing indexedDB gracefully without throwing', async () => {
    expect(isIndexedDbAvailable()).toBe(false);
    await expect(listMembers()).resolves.toEqual([]);
    await expect(
      upsertMember({ name: 'Nguyễn Văn A', title: 'Bộ trưởng', department: 'Bộ Ngoại giao' })
    ).resolves.toBeNull();
    await expect(deleteMember(1)).resolves.toBe(false);
    await expect(listSnapshots()).resolves.toEqual([]);
    await expect(saveSnapshot('Test', INITIAL_STATE)).resolves.toBeNull();
    await expect(deleteSnapshot(1)).resolves.toBe(false);
  });
});

describe('Phase 4: ParticipantEditor & ControlPanel UI Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ParticipantEditor renders Chọn từ danh bạ, filters & applies member while preserving seatId, and shows + Lưu vào danh bạ', () => {
    const sample = createSampleState();
    const mockMembers: DirectoryMember[] = [
      {
        id: 1,
        name: 'Phạm Minh D',
        title: 'Đại sứ đặc mệnh',
        department: 'Đại sứ quán',
        updatedAt: 1000,
      },
      {
        id: 2,
        name: 'Hoàng Thị E',
        title: 'Chánh Văn phòng',
        department: 'Văn phòng Bộ',
        updatedAt: 2000,
      },
    ];

    const onUpdateGroup = vi.fn();
    const onSaveToDirectory = vi.fn();

    render(
      <ParticipantEditor
        title="Bên Chủ Nhà (Host)"
        isHost={true}
        group={sample.host}
        onUpdateGroup={onUpdateGroup}
        directoryMembers={mockMembers}
        onSaveToDirectory={onSaveToDirectory}
      />
    );

    // Center seat has name 'Nguyễn Văn A' which is not in mockMembers -> '+ Lưu vào danh bạ' button renders
    const saveCenterBtn = screen.getByTestId('save-member-host-center');
    expect(saveCenterBtn).toHaveTextContent('+ Lưu vào danh bạ');
    fireEvent.click(saveCenterBtn);
    expect(onSaveToDirectory).toHaveBeenCalledWith({
      name: 'Nguyễn Văn A',
      title: 'Bộ trưởng',
    });

    // Open directory picker on left-0 seat (C3)
    const pickLeftBtn = screen.getByTestId('pick-member-host-left-0');
    expect(pickLeftBtn).toHaveTextContent('Chọn từ danh bạ');
    fireEvent.click(pickLeftBtn);

    const dropdown = screen.getByTestId('member-picker-dropdown-host-left-0');
    expect(dropdown).toBeInTheDocument();

    // Filter by title
    const searchInput = screen.getByPlaceholderText(/tìm tên, chức danh/i);
    fireEvent.change(searchInput, { target: { value: 'Đại sứ' } });
    expect(screen.getByText('Phạm Minh D')).toBeInTheDocument();
    expect(screen.queryByText('Hoàng Thị E')).not.toBeInTheDocument();

    // Select member -> fills name & title while keeping seatId 'C3'
    fireEvent.click(screen.getByText('Phạm Minh D'));
    expect(onUpdateGroup).toHaveBeenCalledTimes(1);
    const updatedGroup = onUpdateGroup.mock.calls[0][0];
    expect(updatedGroup.leftSeats[0]).toEqual({
      seatId: 'C3',
      name: 'Phạm Minh D',
      title: 'Đại sứ đặc mệnh',
    });
  });

  it('ControlPanel renders Snapshot, JSON Export/Import, Library section, and triggers 3x/2x high-DPI PNG & PDF export', async () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const TestHost = () => {
      const [appState, setAppState] = useState<AppState>(() => createSampleState());
      const previewRef = useRef<HTMLDivElement | null>(null);
      return (
        <div>
          <ControlPanel
            state={appState}
            setState={setAppState}
            previewRef={previewRef}
          />
          <div ref={previewRef} data-testid="mock-preview-canvas">
            {appState.header.line1}
          </div>
        </div>
      );
    };

    render(<TestHost />);

    // Pinned footer controls always rendered
    expect(screen.getByTestId('footer-save-snapshot-btn')).toHaveTextContent(/lưu bản lưu/i);
    expect(screen.getByRole('button', { name: /xuất pdf/i })).toBeInTheDocument();

    // Default export scale is 3x (selector moved to Tab Trang trí & In A4)
    const exportPngBtn = screen.getByRole('button', { name: /tải png \(3x\)/i });
    fireEvent.click(exportPngBtn);

    await waitFor(() => {
      expect(toPng).toHaveBeenCalledWith(
        expect.any(HTMLElement),
        expect.objectContaining({
          pixelRatio: 3,
          cacheBust: true,
        })
      );
    });

    // Switch to Tab 3 (Trang trí & In A4) to change export scale 3x -> 2x
    fireEvent.click(screen.getByTestId('tab-appearance'));
    const scale3xBtn = screen.getByTestId('export-scale-3x');
    const scale2xBtn = screen.getByTestId('export-scale-2x');
    expect(scale3xBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(scale2xBtn);
    expect(scale2xBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /tải png \(2x\)/i }));

    await waitFor(() => {
      expect(toPng).toHaveBeenLastCalledWith(
        expect.any(HTMLElement),
        expect.objectContaining({
          pixelRatio: 2,
          cacheBust: true,
        })
      );
    });

    // Open Tab 4 (Thư viện) for LibraryPanel & JSON Export/Import
    fireEvent.click(screen.getByTestId('tab-library'));
    expect(screen.getAllByRole('button', { name: /xuất json/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('button', { name: /nhập json/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('button', { name: /lưu bản lưu/i }).length).toBeGreaterThanOrEqual(1);

    // Switch to Directory sub-tab inside LibraryPanel
    fireEvent.click(screen.getByRole('button', { name: /danh bạ \(0\)/i }));
    expect(screen.getByRole('button', { name: /thêm nhân sự/i })).toBeInTheDocument();

    // Switch back to Bản lưu & JSON sub-tab to test JSON import
    fireEvent.click(screen.getByRole('button', { name: /bản lưu & json/i }));

    // Test invalid JSON import shows alert banner without crashing
    const libraryFileInput = screen.getByTestId('library-json-file-input') as HTMLInputElement;
    const badFile = new File(['{ invalid json'], 'bad.json', { type: 'application/json' });
    Object.defineProperty(badFile, 'text', {
      value: () => Promise.resolve('{ invalid json'),
    });

    fireEvent.change(libraryFileInput, { target: { files: [badFile] } });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/cú pháp/i);
    });

    // Test valid JSON import updates state cleanly
    const importedState = createSampleState();
    importedState.header.line1 = 'CHÀO ĐÓN ĐOÀN ĐẠI BIỂU MỚI';
    const goodJson = serializeSnapshotJson(importedState);
    const goodFile = new File([goodJson], 'good.json', { type: 'application/json' });
    Object.defineProperty(goodFile, 'text', {
      value: () => Promise.resolve(goodJson),
    });

    fireEvent.change(libraryFileInput, { target: { files: [goodFile] } });

    await waitFor(() => {
      expect(screen.getByTestId('mock-preview-canvas')).toHaveTextContent(
        'CHÀO ĐÓN ĐOÀN ĐẠI BIỂU MỚI'
      );
    });

    clickSpy.mockRestore();
  });
});
