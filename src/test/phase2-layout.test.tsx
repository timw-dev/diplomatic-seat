import React, { useRef } from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App, {
  SIDEBAR_WIDTH_STORAGE_KEY,
  MIN_SIDEBAR_WIDTH,
  MAX_SIDEBAR_RATIO,
} from '../App';
import { PreviewArea } from '../components/PreviewArea';
import { INITIAL_STATE } from '../constants';

function dispatchWindowPointer(
  type: 'pointermove' | 'pointerup',
  coords: { clientX?: number; clientY?: number; pointerId?: number; pointerType?: string } = {}
) {
  const event = new window.PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: coords.clientX ?? 0,
    clientY: coords.clientY ?? 0,
    pointerId: coords.pointerId ?? 1,
    pointerType: coords.pointerType ?? 'mouse',
  });
  fireEvent(window, event);
}

describe('Phase 2: Resizable Split Pane & Sidebar Collapse', () => {
  beforeEach(() => {
    window.localStorage.clear();
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 1200,
    });
  });

  it('renders separator with grip handle, touch-action: none, and toggles sidebar collapse/expand', () => {
    render(<App />);

    const sidebar = screen.getByTestId('control-sidebar');
    const separator = screen.getByRole('separator', {
      name: /thay đổi chiều rộng bảng điều khiển/i,
    });
    const toggleButton = screen.getByTestId('sidebar-toggle');

    expect(sidebar).toBeVisible();
    expect(separator).toBeInTheDocument();
    expect(separator).toHaveStyle({ touchAction: 'none' });
    expect(separator.querySelector('svg')).toBeInTheDocument();
    expect(toggleButton).toHaveAttribute('aria-expanded', 'true');

    // Collapse sidebar
    fireEvent.click(toggleButton);
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    expect(sidebar).not.toBeVisible();
    expect(screen.queryByRole('separator')).not.toBeInTheDocument();

    // Expand sidebar back
    fireEvent.click(toggleButton);
    expect(toggleButton).toHaveAttribute('aria-expanded', 'true');
    expect(sidebar).toBeVisible();
    expect(screen.getByRole('separator')).toBeInTheDocument();
  });

  it('resizes sidebar via pointer drag, clamps min/max bounds, and persists width to localStorage', () => {
    render(<App />);

    const sidebar = screen.getByTestId('control-sidebar');
    const separator = screen.getByRole('separator');

    // Initial default width (360px)
    expect(sidebar).toHaveStyle({ width: '360px' });

    // Start dragging from x=360
    fireEvent.pointerDown(separator, {
      button: 0,
      clientX: 360,
      pointerId: 1,
      pointerType: 'mouse',
    });

    // Drag to x=480 (+120px -> 480px)
    dispatchWindowPointer('pointermove', { clientX: 480, pointerId: 1 });
    expect(sidebar).toHaveStyle({ width: '480px' });
    expect(window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY)).toBe('480');

    // Drag far left -> clamped to MIN_SIDEBAR_WIDTH (260px)
    dispatchWindowPointer('pointermove', { clientX: 50, pointerId: 1 });
    expect(sidebar).toHaveStyle({ width: `${MIN_SIDEBAR_WIDTH}px` });
    expect(window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY)).toBe(String(MIN_SIDEBAR_WIDTH));

    // Drag far right -> clamped to 55% of 1200 (660px)
    const maxExpected = Math.floor(1200 * MAX_SIDEBAR_RATIO);
    dispatchWindowPointer('pointermove', { clientX: 1100, pointerId: 1 });
    expect(sidebar).toHaveStyle({ width: `${maxExpected}px` });
    expect(window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY)).toBe(String(maxExpected));

    dispatchWindowPointer('pointerup', { pointerId: 1 });
  });

  it('restores persisted sidebar width from localStorage on mount', () => {
    window.localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, '425');
    render(<App />);

    const sidebar = screen.getByTestId('control-sidebar');
    expect(sidebar).toHaveStyle({ width: '425px' });
  });
});

describe('Phase 2: PreviewArea Zoom, Pan & Export Ref Isolation', () => {
  it('zooms in/out within 50%-150% bounds, resets to 100%, and excludes zoom controls & transform from previewRef', () => {
    let capturedRef: React.RefObject<HTMLDivElement | null> | null = null;

    const TestHarness = () => {
      const ref = useRef<HTMLDivElement | null>(null);
      capturedRef = ref;
      return (
        <div className="w-[1000px] h-[800px]">
          <PreviewArea state={INITIAL_STATE} previewRef={ref} />
        </div>
      );
    };

    render(<TestHarness />);

    const zoomReadout = screen.getByTestId('zoom-percentage');
    const zoomInBtn = screen.getByRole('button', { name: /phóng to/i });
    const zoomOutBtn = screen.getByRole('button', { name: /thu nhỏ/i });
    const resetBtn = screen.getByRole('button', { name: /fit \/ reset/i });
    const zoomControls = screen.getByTestId('zoom-controls');
    const transformWrapper = screen.getByTestId('preview-transform-wrapper');

    expect(zoomReadout).toHaveTextContent('100%');
    expect(transformWrapper).toHaveStyle({
      transform: 'translate3d(0px, 0px, 0) scale(1)',
    });

    // Zoom in up to 150% max (5 clicks from 100% -> 150%, plus extra click stays 150%)
    for (let i = 0; i < 6; i++) {
      fireEvent.click(zoomInBtn);
    }
    expect(zoomReadout).toHaveTextContent('150%');
    expect(zoomInBtn).toBeDisabled();
    expect(transformWrapper).toHaveStyle({
      transform: 'translate3d(0px, 0px, 0) scale(1.5)',
    });

    // Zoom out down to 50% min (10 clicks from 150% -> 50%, plus extra click stays 50%)
    for (let i = 0; i < 12; i++) {
      fireEvent.click(zoomOutBtn);
    }
    expect(zoomReadout).toHaveTextContent('50%');
    expect(zoomOutBtn).toBeDisabled();
    expect(transformWrapper).toHaveStyle({
      transform: 'translate3d(0px, 0px, 0) scale(0.5)',
    });

    // Pan on preview background
    const viewport = screen.getByTestId('preview-viewport');
    fireEvent.pointerDown(viewport, {
      button: 0,
      clientX: 100,
      clientY: 100,
      pointerId: 2,
      pointerType: 'mouse',
    });
    dispatchWindowPointer('pointermove', { clientX: 180, clientY: 140, pointerId: 2 });
    dispatchWindowPointer('pointerup', { pointerId: 2 });

    expect(transformWrapper).toHaveStyle({
      transform: 'translate3d(80px, 40px, 0) scale(0.5)',
    });

    // Reset restores zoom to 100% and pan to (0, 0)
    fireEvent.click(resetBtn);
    expect(zoomReadout).toHaveTextContent('100%');
    expect(transformWrapper).toHaveStyle({
      transform: 'translate3d(0px, 0px, 0) scale(1)',
    });

    // Verify previewRef isolation: zoomControls NOT inside previewRef, and previewRef has NO transform
    expect(capturedRef?.current).not.toBeNull();
    expect(capturedRef!.current!.contains(zoomControls)).toBe(false);
    expect(capturedRef!.current!.style.transform).toBe('');
  });

  it('allows mouse text selection on chart text without panning, and supports touch panning', () => {
    const TestHarness = () => {
      const ref = useRef<HTMLDivElement | null>(null);
      return (
        <div className="w-[1000px] h-[800px]">
          <PreviewArea state={INITIAL_STATE} previewRef={ref} />
        </div>
      );
    };

    render(<TestHarness />);

    const transformWrapper = screen.getByTestId('preview-transform-wrapper');
    const heading = screen.getByRole('heading', { level: 1 });

    // Mouse drag starting on heading should NOT trigger pan (preserves text selection)
    fireEvent.pointerDown(heading, {
      button: 0,
      clientX: 200,
      clientY: 200,
      pointerId: 3,
      pointerType: 'mouse',
    });
    dispatchWindowPointer('pointermove', { clientX: 260, clientY: 240, pointerId: 3, pointerType: 'mouse' });
    dispatchWindowPointer('pointerup', { pointerId: 3, pointerType: 'mouse' });

    expect(transformWrapper).toHaveStyle({
      transform: 'translate3d(0px, 0px, 0) scale(1)',
    });

    // Touch drag on chart area SHOULD pan
    fireEvent.pointerDown(heading, {
      clientX: 200,
      clientY: 200,
      pointerId: 4,
      pointerType: 'touch',
    });
    dispatchWindowPointer('pointermove', { clientX: 250, clientY: 230, pointerId: 4, pointerType: 'touch' });
    dispatchWindowPointer('pointerup', { pointerId: 4, pointerType: 'touch' });

    expect(transformWrapper).toHaveStyle({
      transform: 'translate3d(50px, 30px, 0) scale(1)',
    });
  });
});
