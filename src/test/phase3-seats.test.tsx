import React, { useRef, useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { INITIAL_STATE } from '../constants';
import { AppState } from '../types';
import { swapSeatOccupants, SeatRef } from '../utils/seatSwap';
import { ParticipantEditor } from '../components/ParticipantEditor';
import { PreviewArea } from '../components/PreviewArea';
import { BackdropEditor } from '../components/BackdropEditor';
import { FlowerIcon } from '../components/FlowerIcon';
import { ColorEditor, OFFICE_COLOR_PRESETS } from '../components/ColorEditor';

function createPopulatedState(): AppState {
  return {
    ...INITIAL_STATE,
    host: {
      columnLabel: 'CHỦ NHÀ',
      prefix: 'C',
      center: { seatId: 'C1', name: 'Nguyễn Văn A', title: 'Bộ trưởng' },
      rightSeats: [
        { seatId: 'C2', name: 'Trần Thị B', title: 'Thứ trưởng' },
        { seatId: 'C4', name: '', title: '' },
      ],
      leftSeats: [
        { seatId: 'C3', name: 'Lê Văn C', title: 'Vụ trưởng' },
      ],
    },
    guest: {
      columnLabel: 'KHÁCH',
      prefix: 'K',
      center: { seatId: 'K1', name: 'Mr. Smith', title: 'Ambassador' },
      rightSeats: [
        { seatId: 'K2', name: 'Ms. Jane', title: 'Counselor' },
      ],
      leftSeats: [
        { seatId: 'K3', name: '', title: '' },
      ],
    },
  };
}

describe('Phase 3: swapSeatOccupants pure logic', () => {
  it('Happy path: swaps name & title between two occupied seats while strictly preserving seatId and positions', () => {
    const state = createPopulatedState();

    const next = swapSeatOccupants(
      state,
      { group: 'host', slot: 'center' },
      { group: 'host', slot: 'leftSeats', index: 0 }
    );

    expect(next).not.toBe(state);
    expect(next.host.center).toEqual({
      seatId: 'C1',
      name: 'Lê Văn C',
      title: 'Vụ trưởng',
    });
    expect(next.host.leftSeats[0]).toEqual({
      seatId: 'C3',
      name: 'Nguyễn Văn A',
      title: 'Bộ trưởng',
    });
    // Original state must remain immutable
    expect(state.host.center.name).toBe('Nguyễn Văn A');
    expect(state.host.leftSeats[0].name).toBe('Lê Văn C');
  });

  it('Cross-group: swaps occupant between host (center/leftSeats) and guest (rightSeats) while preserving seatId on both sides', () => {
    const state = createPopulatedState();

    const next = swapSeatOccupants(
      state,
      { group: 'host', slot: 'leftSeats', index: 0 },
      { group: 'guest', slot: 'rightSeats', index: 0 }
    );

    expect(next.host.leftSeats[0]).toEqual({
      seatId: 'C3',
      name: 'Ms. Jane',
      title: 'Counselor',
    });
    expect(next.guest.rightSeats[0]).toEqual({
      seatId: 'K2',
      name: 'Lê Văn C',
      title: 'Vụ trưởng',
    });

    // Also test center host <-> rightSeats guest
    const nextFromCenter = swapSeatOccupants(
      state,
      { group: 'host', slot: 'center' },
      { group: 'guest', slot: 'rightSeats', index: 0 }
    );
    expect(nextFromCenter.host.center).toEqual({
      seatId: 'C1',
      name: 'Ms. Jane',
      title: 'Counselor',
    });
    expect(nextFromCenter.guest.rightSeats[0]).toEqual({
      seatId: 'K2',
      name: 'Nguyễn Văn A',
      title: 'Bộ trưởng',
    });
  });

  it('Occupied to empty seat: moves occupant to empty seat, clears old seat, and keeps seatIds intact', () => {
    const state = createPopulatedState();

    const next = swapSeatOccupants(
      state,
      { group: 'host', slot: 'rightSeats', index: 0 },
      { group: 'host', slot: 'rightSeats', index: 1 }
    );

    expect(next.host.rightSeats[0]).toEqual({
      seatId: 'C2',
      name: '',
      title: '',
    });
    expect(next.host.rightSeats[1]).toEqual({
      seatId: 'C4',
      name: 'Trần Thị B',
      title: 'Thứ trưởng',
    });
  });

  it('Invalid / Same seat / Missing seat: returns state safely without throwing', () => {
    const state = createPopulatedState();

    // Same center seat
    expect(
      swapSeatOccupants(
        state,
        { group: 'host', slot: 'center' },
        { group: 'host', slot: 'center' }
      )
    ).toBe(state);

    // Same indexed seat
    expect(
      swapSeatOccupants(
        state,
        { group: 'guest', slot: 'rightSeats', index: 0 },
        { group: 'guest', slot: 'rightSeats', index: 0 }
      )
    ).toBe(state);

    // Out-of-bounds index
    expect(
      swapSeatOccupants(
        state,
        { group: 'host', slot: 'leftSeats', index: 99 },
        { group: 'host', slot: 'center' }
      )
    ).toBe(state);

    // Negative index
    expect(
      swapSeatOccupants(
        state,
        { group: 'host', slot: 'center' },
        { group: 'guest', slot: 'rightSeats', index: -1 }
      )
    ).toBe(state);

    // Missing index for array slot
    expect(
      swapSeatOccupants(
        state,
        { group: 'host', slot: 'leftSeats' },
        { group: 'host', slot: 'center' }
      )
    ).toBe(state);

    // Invalid group / slot cast
    expect(
      swapSeatOccupants(
        state,
        { group: 'unknown' as SeatRef['group'], slot: 'center' },
        { group: 'host', slot: 'center' }
      )
    ).toBe(state);
  });
});

describe('Phase 3: Drag & Drop UI and Office Environment Icons/Colors', () => {
  it('ParticipantEditor renders GripVertical draggable handles and supports drag-drop swapping while preserving seatId', () => {
    const onSwapSeats = vi.fn();
    const state = createPopulatedState();

    render(
      <ParticipantEditor
        title="Bên Chủ Nhà (Host)"
        isHost={true}
        group={state.host}
        onUpdateGroup={vi.fn()}
        onSwapSeats={onSwapSeats}
      />
    );

    const centerHandle = screen.getByTestId('editor-seat-drag-host-center');
    const leftHandle = screen.getByTestId('editor-seat-drag-host-left-0');
    const rightRow = screen.getByTestId('editor-seat-row-host-right-0');

    expect(centerHandle).toHaveAttribute('draggable', 'true');
    expect(leftHandle).toHaveAttribute('draggable', 'true');
    expect(centerHandle.querySelector('svg')).toBeInTheDocument();

    fireEvent.dragStart(leftHandle);
    fireEvent.dragOver(rightRow);
    fireEvent.drop(rightRow);

    expect(onSwapSeats).toHaveBeenCalledTimes(1);
    expect(onSwapSeats).toHaveBeenCalledWith(
      { group: 'host', slot: 'leftSeats', index: 0 },
      { group: 'host', slot: 'rightSeats', index: 0 }
    );
  });

  it('PreviewArea renders FlowerIcon planter, clean door label without rounded-full, 3-col equipment bar, synchronized CSS Grid rows, draggable seat cards, swaps on drop, and prevents background pan on seat pointerDown', () => {
    const TestHarness = () => {
      const [appState, setAppState] = useState<AppState>(() => {
        const populated = createPopulatedState();
        populated.host.center.name =
          'Nguyễn Văn A - Phó Tổng Giám Đốc Thường Trực Tập Đoàn Viễn Thông';
        populated.host.center.title =
          'Ủy viên Hội đồng Quản trị kiêm Giám đốc Khối Công nghệ';
        return populated;
      });
      const previewRef = useRef<HTMLDivElement | null>(null);

      const handleSwap = (source: SeatRef, target: SeatRef) => {
        setAppState((prev) => swapSeatOccupants(prev, source, target));
      };

      return (
        <div className="w-[1100px] h-[800px]">
          <PreviewArea
            state={appState}
            previewRef={previewRef}
            onSwapSeats={handleSwap}
          />
        </div>
      );
    };

    render(<TestHarness />);

    // Renders redesigned FlowerIcon reception planter, and NO chair icons inside seat rows
    expect(screen.getAllByLabelText('Bồn hoa lễ tân').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryAllByTestId('conference-chair-icon')).toHaveLength(0);

    // Door label has no rounded-full or border badge framing
    const doorIndicator = screen.getByTestId('preview-door-indicator');
    const doorLabel = screen.getByTestId('preview-door-label');
    expect(doorIndicator).toContainElement(doorLabel);
    expect(doorLabel).toHaveTextContent('CỬA VÀO');
    expect(doorLabel.className).not.toContain('rounded-full');
    expect(doorLabel.className).not.toContain('border');

    // Overhead equipment bar uses 3-column CSS Grid
    const equipmentBar = screen.getByTestId('equipment-icons-bar');
    expect(equipmentBar.className).toContain('grid-cols-3');

    // Synchronized CSS Grid rows & axis line aligned on center row (default center alignment: maxLeft + 2 = 3)
    const mainGrid = screen.getByTestId('preview-main-grid');
    expect(mainGrid.className).toContain('grid-cols-[1fr_320px_1fr]');
    const axisLine = screen.getByTestId('preview-main-axis-line');
    expect(axisLine).toHaveStyle({ gridColumn: '2', gridRow: '3' });

    const hostCenterCard = screen.getByTestId('preview-seat-card-host-center-center');
    const guestCenterCard = screen.getByTestId('preview-seat-card-guest-center-center');
    const guestRightCard = screen.getByTestId('preview-seat-card-guest-rightSeats-0');
    const transformWrapper = screen.getByTestId('preview-transform-wrapper');

    expect(hostCenterCard).toHaveStyle({ gridColumn: '1', gridRow: '3' });
    expect(guestCenterCard).toHaveStyle({ gridColumn: '3', gridRow: '3' });
    expect(hostCenterCard).toHaveAttribute('draggable', 'true');
    expect(guestRightCard).toHaveAttribute('draggable', 'true');

    // Long name/title wraps naturally (line-clamp-2 + break-words, not single-line truncate)
    const longNameEl = screen.getByText(
      'Nguyễn Văn A - Phó Tổng Giám Đốc Thường Trực Tập Đoàn Viễn Thông'
    );
    expect(longNameEl.className).toContain('break-words');
    expect(longNameEl.className).toContain('line-clamp-2');
    expect(longNameEl.className).not.toContain('truncate');

    // PointerDown + move starting on seat card must NOT trigger background pan
    fireEvent.pointerDown(hostCenterCard, {
      button: 0,
      clientX: 150,
      clientY: 150,
      pointerId: 10,
      pointerType: 'mouse',
    });
    fireEvent(
      window,
      new window.PointerEvent('pointermove', {
        bubbles: true,
        clientX: 250,
        clientY: 220,
        pointerId: 10,
        pointerType: 'mouse',
      })
    );
    fireEvent(
      window,
      new window.PointerEvent('pointerup', {
        bubbles: true,
        pointerId: 10,
        pointerType: 'mouse',
      })
    );

    expect(transformWrapper).toHaveStyle({
      transform: 'translate3d(0px, 0px, 0) scale(1)',
    });

    // Drag host C1 onto guest K2 -> swaps names/titles while keeping C1 & K2 badges
    fireEvent.dragStart(hostCenterCard);
    fireEvent.dragOver(guestRightCard);
    fireEvent.drop(guestRightCard);

    expect(hostCenterCard).toHaveTextContent('C1');
    expect(hostCenterCard).toHaveTextContent('Ms. Jane');
    expect(guestRightCard).toHaveTextContent('K2');
    expect(guestRightCard).toHaveTextContent(
      'Nguyễn Văn A - Phó Tổng Giám Đốc Thường Trực Tập Đoàn Viễn Thông'
    );
  });

  it('PreviewArea renders side conference chairs along both flanks and head/foot of Bàn Khánh Tiết in table backdrop mode', () => {
    const tableState = createPopulatedState();
    tableState.backdrop = {
      type: 'table',
      flowerCount: 2,
      customImageDataUrl: null,
    };

    const TestHarness = () => {
      const previewRef = useRef<HTMLDivElement | null>(null);
      return <PreviewArea state={tableState} previewRef={previewRef} />;
    };

    render(<TestHarness />);

    const tableView = screen.getByTestId('backdrop-table-view');
    const leftSideChairs = screen.getByTestId('table-side-chairs-left');
    const rightSideChairs = screen.getByTestId('table-side-chairs-right');

    expect(tableView).toBeInTheDocument();
    expect(leftSideChairs.querySelectorAll('[data-testid="conference-chair-icon"]').length).toBeGreaterThanOrEqual(4);
    expect(rightSideChairs.querySelectorAll('[data-testid="conference-chair-icon"]').length).toBeGreaterThanOrEqual(4);
    expect(screen.getAllByTestId('conference-chair-icon').length).toBeGreaterThanOrEqual(12);
  });

  it('FlowerIcon renders realistic planter SVG and ColorEditor applies 1-click office presets', () => {
    const { container } = render(<FlowerIcon size={56} />);
    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('aria-label', 'Bồn hoa lễ tân');

    const onUpdateColors = vi.fn();
    render(
      <ColorEditor
        colors={INITIAL_STATE.colors}
        onUpdateColors={onUpdateColors}
      />
    );

    const preset = OFFICE_COLOR_PRESETS[0];
    const presetBtn = screen.getByTestId(`color-preset-${preset.id}`);
    expect(presetBtn).toHaveTextContent(preset.name);

    fireEvent.click(presetBtn);
    expect(onUpdateColors).toHaveBeenCalledWith(preset.colors);
  });

  it('Toggles ConferenceChairIcon beside seat nameplates via showSeatChairs and renders slim architectural door SVG', () => {
    const TestHarness = () => {
      const [appState, setAppState] = useState<AppState>(() => createPopulatedState());
      const previewRef = useRef<HTMLDivElement | null>(null);
      return (
        <div>
          <BackdropEditor
            backdrop={appState.backdrop}
            onUpdateBackdrop={(backdrop) => setAppState((prev) => ({ ...prev, backdrop }))}
            showSeatChairs={Boolean(appState.showSeatChairs)}
            onToggleSeatChairs={(showSeatChairs) =>
              setAppState((prev) => ({ ...prev, showSeatChairs }))
            }
          />
          <PreviewArea state={appState} previewRef={previewRef} />
        </div>
      );
    };

    render(<TestHarness />);

    // Default showSeatChairs is false -> no chair icons beside seat cards
    expect(screen.queryAllByTestId('conference-chair-icon')).toHaveLength(0);

    // Door SVG uses slim architectural strokeWidth="1.4" without heavy 2.5 outer frame
    const doorSvg = screen.getByTestId('preview-door-svg');
    expect(doorSvg.querySelector('rect[stroke-width="2.5"]')).toBeNull();
    expect(doorSvg.querySelector('rect[stroke-width="1.4"]')).not.toBeNull();

    // Toggle "Hiển thị icon ghế cạnh thẻ tên" ON -> renders 7 chairs (4 host + 3 guest)
    const toggle = screen.getByLabelText(/hiển thị icon ghế cạnh thẻ tên/i);
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();

    expect(screen.getAllByTestId('conference-chair-icon')).toHaveLength(7);
    expect(screen.getByTestId('seat-chair-host-center-center')).toBeInTheDocument();
    expect(screen.getByTestId('seat-chair-guest-center-center')).toBeInTheDocument();

    // Toggle OFF again -> chair icons disappear
    fireEvent.click(toggle);
    expect(screen.queryAllByTestId('conference-chair-icon')).toHaveLength(0);
  });
});
