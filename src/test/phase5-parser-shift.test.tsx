import { describe, it, expect } from 'vitest';
import { INITIAL_STATE } from '../constants';
import { AppState, GroupState } from '../types';
import {
  parseBulkParticipantText,
  applyParsedParticipantsToGroup,
} from '../utils/bulkTextParser';
import { shiftSeatOccupants, SeatRef } from '../utils/seatSwap';
import {
  parseAndValidateSnapshotJson,
  serializeSnapshotJson,
} from '../utils/jsonSnapshot';

function createHost6SeatState(): AppState {
  return {
    ...INITIAL_STATE,
    host: {
      columnLabel: 'CHỦ NHÀ',
      prefix: 'C',
      center: { seatId: 'C1', name: 'Người 1', title: 'Chức danh 1' },
      rightSeats: [
        { seatId: 'C2', name: 'Người 2', title: 'Chức danh 2' },
        { seatId: 'C4', name: 'Người 4', title: 'Chức danh 4' },
        { seatId: 'C6', name: 'Người 6', title: 'Chức danh 6' },
      ],
      leftSeats: [
        { seatId: 'C3', name: 'Người 3', title: 'Chức danh 3' },
        { seatId: 'C5', name: 'Người 5', title: 'Chức danh 5' },
      ],
    },
    guest: {
      columnLabel: 'KHÁCH',
      prefix: 'K',
      center: { seatId: 'K1', name: 'Khách 1', title: 'Chức danh K1' },
      rightSeats: [{ seatId: 'K2', name: 'Khách 2', title: 'Chức danh K2' }],
      leftSeats: [{ seatId: 'K3', name: 'Khách 3', title: 'Chức danh K3' }],
    },
  };
}

describe('Phase 5A: Bulk Text Parser (parseBulkParticipantText)', () => {
  it('parses Excel tab-separated input with various STT prefixes and ignores blank lines', () => {
    const raw = [
      '',
      '1\tNguyễn Văn A\tBộ trưởng',
      '  ',
      '2.\tTrần Thị B\tThứ trưởng',
      '3)\tLê Văn C\tVụ trưởng',
      '04\tPhạm Thị D\tPhó Vụ trưởng',
      '#5\tHoàng Văn E\tChuyên viên',
      '',
    ].join('\n');

    const parsed = parseBulkParticipantText(raw);

    expect(parsed).toEqual([
      { name: 'Nguyễn Văn A', title: 'Bộ trưởng' },
      { name: 'Trần Thị B', title: 'Thứ trưởng' },
      { name: 'Lê Văn C', title: 'Vụ trưởng' },
      { name: 'Phạm Thị D', title: 'Phó Vụ trưởng' },
      { name: 'Hoàng Văn E', title: 'Chuyên viên' },
    ]);
  });

  it('parses multi-space, pipe (|), dash (- / –), and name-only lines by priority', () => {
    const raw = [
      '1. Nguyễn Văn A | Cục trưởng - Cục Đối ngoại',
      '2) Trần Thị B    Phó Cục trưởng',
      '03 Lê Văn C - Trưởng phòng',
      '#4 Phạm Thị D – Phó Trưởng phòng',
      '5. Hoàng Văn E',
    ].join('\n');

    const parsed = parseBulkParticipantText(raw);

    expect(parsed).toEqual([
      { name: 'Nguyễn Văn A', title: 'Cục trưởng - Cục Đối ngoại' },
      { name: 'Trần Thị B', title: 'Phó Cục trưởng' },
      { name: 'Lê Văn C', title: 'Trưởng phòng' },
      { name: 'Phạm Thị D', title: 'Phó Trưởng phòng' },
      { name: 'Hoàng Văn E', title: '' },
    ]);
  });

  it('returns empty array for empty, whitespace-only, or index-only input', () => {
    expect(parseBulkParticipantText('')).toEqual([]);
    expect(parseBulkParticipantText('   \n\t\n   ')).toEqual([]);
    expect(parseBulkParticipantText('1.\n2)\n#3')).toEqual([]);
  });
});

describe('Phase 5A: Group Allocation (applyParsedParticipantsToGroup)', () => {
  it('allocates participants in priority order (C1, C2, C3, C4, C5, ...) and auto-creates missing seats in replace mode', () => {
    const baseGroup: GroupState = {
      ...INITIAL_STATE.host,
      center: { seatId: 'C1', name: 'Old 1', title: 'Old Title 1' },
      rightSeats: [{ seatId: 'C2', name: 'Old 2', title: 'Old Title 2' }],
      leftSeats: [{ seatId: 'C3', name: 'Old 3', title: 'Old Title 3' }],
    };

    const rows = [
      { name: 'P1', title: 'T1' },
      { name: 'P2', title: 'T2' },
      { name: 'P3', title: 'T3' },
      { name: 'P4', title: 'T4' },
      { name: 'P5', title: 'T5' },
    ];

    const next = applyParsedParticipantsToGroup(baseGroup, rows, 'replace');

    expect(next.center).toEqual({ seatId: 'C1', name: 'P1', title: 'T1' });
    expect(next.rightSeats).toEqual([
      { seatId: 'C2', name: 'P2', title: 'T2' },
      { seatId: 'C4', name: 'P4', title: 'T4' },
    ]);
    expect(next.leftSeats).toEqual([
      { seatId: 'C3', name: 'P3', title: 'T3' },
      { seatId: 'C5', name: 'P5', title: 'T5' },
    ]);
  });

  it('keeps trailing seats empty when input list is shorter in replace mode', () => {
    const baseGroup = createHost6SeatState().host;
    const next = applyParsedParticipantsToGroup(
      baseGroup,
      [
        { name: 'Mới 1', title: 'Chức 1' },
        { name: 'Mới 2', title: 'Chức 2' },
      ],
      'replace'
    );

    expect(next.center).toEqual({ seatId: 'C1', name: 'Mới 1', title: 'Chức 1' });
    expect(next.rightSeats).toEqual([
      { seatId: 'C2', name: 'Mới 2', title: 'Chức 2' },
      { seatId: 'C4', name: '', title: '' },
      { seatId: 'C6', name: '', title: '' },
    ]);
    expect(next.leftSeats).toEqual([
      { seatId: 'C3', name: '', title: '' },
      { seatId: 'C5', name: '', title: '' },
    ]);
  });

  it('preserves occupied seats and fills empty slots first before creating new seats in fill-empty mode', () => {
    const baseGroup: GroupState = {
      columnLabel: 'CHỦ NHÀ',
      prefix: 'C',
      center: { seatId: 'C1', name: 'Giữ nguyên 1', title: 'Bộ trưởng' },
      rightSeats: [{ seatId: 'C2', name: '', title: '' }],
      leftSeats: [{ seatId: 'C3', name: 'Giữ nguyên 3', title: 'Vụ trưởng' }],
    };

    const next = applyParsedParticipantsToGroup(
      baseGroup,
      [
        { name: 'Điền vào C2', title: 'Thứ trưởng' },
        { name: 'Tạo mới C4', title: 'Cục trưởng' },
      ],
      'fill-empty'
    );

    expect(next.center).toEqual({ seatId: 'C1', name: 'Giữ nguyên 1', title: 'Bộ trưởng' });
    expect(next.rightSeats).toEqual([
      { seatId: 'C2', name: 'Điền vào C2', title: 'Thứ trưởng' },
      { seatId: 'C4', name: 'Tạo mới C4', title: 'Cục trưởng' },
    ]);
    expect(next.leftSeats).toEqual([
      { seatId: 'C3', name: 'Giữ nguyên 3', title: 'Vụ trưởng' },
    ]);
  });
});

describe('Phase 5A: Seat Shift Ordering (shiftSeatOccupants)', () => {
  it('shifts up from even to odd seat on same side (C4 -> C3) while preserving all seatIds', () => {
    const state = createHost6SeatState();

    const next = shiftSeatOccupants(
      state,
      { group: 'host', slot: 'rightSeats', index: 1 }, // C4 (#4)
      { group: 'host', slot: 'leftSeats', index: 0 }   // C3 (#3)
    );

    expect(next.host.center).toEqual({ seatId: 'C1', name: 'Người 1', title: 'Chức danh 1' });
    expect(next.host.rightSeats).toEqual([
      { seatId: 'C2', name: 'Người 2', title: 'Chức danh 2' },
      { seatId: 'C4', name: 'Người 3', title: 'Chức danh 3' },
      { seatId: 'C6', name: 'Người 6', title: 'Chức danh 6' },
    ]);
    expect(next.host.leftSeats).toEqual([
      { seatId: 'C3', name: 'Người 4', title: 'Chức danh 4' },
      { seatId: 'C5', name: 'Người 5', title: 'Chức danh 5' },
    ]);
  });

  it('shifts up from bottom to top (C6 -> C2) across intermediate even & odd seats', () => {
    const state = createHost6SeatState();

    const next = shiftSeatOccupants(
      state,
      { group: 'host', slot: 'rightSeats', index: 2 }, // C6 (#6)
      { group: 'host', slot: 'rightSeats', index: 0 }  // C2 (#2)
    );

    expect(next.host.center).toEqual({ seatId: 'C1', name: 'Người 1', title: 'Chức danh 1' });
    expect(next.host.rightSeats).toEqual([
      { seatId: 'C2', name: 'Người 6', title: 'Chức danh 6' },
      { seatId: 'C4', name: 'Người 3', title: 'Chức danh 3' },
      { seatId: 'C6', name: 'Người 5', title: 'Chức danh 5' },
    ]);
    expect(next.host.leftSeats).toEqual([
      { seatId: 'C3', name: 'Người 2', title: 'Chức danh 2' },
      { seatId: 'C5', name: 'Người 4', title: 'Chức danh 4' },
    ]);
  });

  it('shifts down from top to bottom (C2 -> C6) across intermediate even & odd seats', () => {
    const state = createHost6SeatState();

    const next = shiftSeatOccupants(
      state,
      { group: 'host', slot: 'rightSeats', index: 0 }, // C2 (#2)
      { group: 'host', slot: 'rightSeats', index: 2 }  // C6 (#6)
    );

    expect(next.host.center).toEqual({ seatId: 'C1', name: 'Người 1', title: 'Chức danh 1' });
    expect(next.host.rightSeats).toEqual([
      { seatId: 'C2', name: 'Người 3', title: 'Chức danh 3' },
      { seatId: 'C4', name: 'Người 5', title: 'Chức danh 5' },
      { seatId: 'C6', name: 'Người 2', title: 'Chức danh 2' },
    ]);
    expect(next.host.leftSeats).toEqual([
      { seatId: 'C3', name: 'Người 4', title: 'Chức danh 4' },
      { seatId: 'C5', name: 'Người 6', title: 'Chức danh 6' },
    ]);
  });

  it('supports shifting into center (C1) and out of center (C1 -> C4)', () => {
    const state = createHost6SeatState();

    // C5 (#5) -> C1 (#1)
    const intoCenter = shiftSeatOccupants(
      state,
      { group: 'host', slot: 'leftSeats', index: 1 }, // C5 (#5)
      { group: 'host', slot: 'center' }                // C1 (#1)
    );
    expect(intoCenter.host.center).toEqual({ seatId: 'C1', name: 'Người 5', title: 'Chức danh 5' });
    expect(intoCenter.host.rightSeats).toEqual([
      { seatId: 'C2', name: 'Người 1', title: 'Chức danh 1' },
      { seatId: 'C4', name: 'Người 3', title: 'Chức danh 3' },
      { seatId: 'C6', name: 'Người 6', title: 'Chức danh 6' },
    ]);
    expect(intoCenter.host.leftSeats).toEqual([
      { seatId: 'C3', name: 'Người 2', title: 'Chức danh 2' },
      { seatId: 'C5', name: 'Người 4', title: 'Chức danh 4' },
    ]);

    // C1 (#1) -> C4 (#4)
    const outOfCenter = shiftSeatOccupants(
      state,
      { group: 'host', slot: 'center' },               // C1 (#1)
      { group: 'host', slot: 'rightSeats', index: 1 }  // C4 (#4)
    );
    expect(outOfCenter.host.center).toEqual({ seatId: 'C1', name: 'Người 2', title: 'Chức danh 2' });
    expect(outOfCenter.host.rightSeats).toEqual([
      { seatId: 'C2', name: 'Người 3', title: 'Chức danh 3' },
      { seatId: 'C4', name: 'Người 1', title: 'Chức danh 1' },
      { seatId: 'C6', name: 'Người 6', title: 'Chức danh 6' },
    ]);
    expect(outOfCenter.host.leftSeats).toEqual([
      { seatId: 'C3', name: 'Người 4', title: 'Chức danh 4' },
      { seatId: 'C5', name: 'Người 5', title: 'Chức danh 5' },
    ]);
  });

  it('falls back to swapSeatOccupants when shifting across host <-> guest groups', () => {
    const state = createHost6SeatState();

    const next = shiftSeatOccupants(
      state,
      { group: 'host', slot: 'rightSeats', index: 0 }, // C2
      { group: 'guest', slot: 'leftSeats', index: 0 }  // K3
    );

    expect(next.host.rightSeats[0]).toEqual({
      seatId: 'C2',
      name: 'Khách 3',
      title: 'Chức danh K3',
    });
    expect(next.guest.leftSeats[0]).toEqual({
      seatId: 'K3',
      name: 'Người 2',
      title: 'Chức danh 2',
    });
    // Other seats remain untouched
    expect(next.host.center.name).toBe('Người 1');
    expect(next.guest.center.name).toBe('Khách 1');
  });

  it('returns original state safely on same seat or invalid refs without crashing', () => {
    const state = createHost6SeatState();

    expect(
      shiftSeatOccupants(
        state,
        { group: 'host', slot: 'center' },
        { group: 'host', slot: 'center' }
      )
    ).toBe(state);

    expect(
      shiftSeatOccupants(
        state,
        { group: 'host', slot: 'rightSeats', index: 99 },
        { group: 'host', slot: 'center' }
      )
    ).toBe(state);

    expect(
      shiftSeatOccupants(
        state,
        { group: 'host', slot: 'center' },
        { group: 'invalid' as unknown as SeatRef['group'], slot: 'center' }
      )
    ).toBe(state);
  });
});

describe('Phase 5A: JSON Snapshot density compatibility', () => {
  it('defaults missing density to comfortable and preserves compact when set', () => {
    const legacy = JSON.parse(serializeSnapshotJson(INITIAL_STATE)) as Record<string, unknown>;
    delete legacy.density;

    const legacyRes = parseAndValidateSnapshotJson(JSON.stringify(legacy));
    expect(legacyRes.ok).toBe(true);
    if (legacyRes.ok) {
      expect(legacyRes.data.density).toBe('comfortable');
    }

    const compactRes = parseAndValidateSnapshotJson(
      serializeSnapshotJson({ ...INITIAL_STATE, density: 'compact' })
    );
    expect(compactRes.ok).toBe(true);
    if (compactRes.ok) {
      expect(compactRes.data.density).toBe('compact');
    }

    const invalidRes = parseAndValidateSnapshotJson(
      JSON.stringify({ ...INITIAL_STATE, density: 'ultra-dense' })
    );
    expect(invalidRes.ok).toBe(false);
    if (!invalidRes.ok) {
      expect(invalidRes.error).toContain('density');
    }
  });
});
