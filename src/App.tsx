import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GripVertical, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { AppState, SeatDragMode } from './types';
import { INITIAL_STATE } from './constants';
import {
  ControlPanel,
  persistCanvasWidth,
  readStoredCanvasWidth,
} from './components/ControlPanel';
import { PreviewArea } from './components/PreviewArea';
import { SeatRef, shiftSeatOccupants, swapSeatOccupants } from './utils/seatSwap';

export const SIDEBAR_WIDTH_STORAGE_KEY = 'diplomatic-seat:sidebar-width';
export const MIN_SIDEBAR_WIDTH = 260;
export const DEFAULT_SIDEBAR_WIDTH = 360;
export const MAX_SIDEBAR_RATIO = 0.55;

function getMaxSidebarWidth(): number {
  if (typeof window === 'undefined') return 600;
  return Math.max(MIN_SIDEBAR_WIDTH, Math.floor(window.innerWidth * MAX_SIDEBAR_RATIO));
}

function clampSidebarWidth(width: number): number {
  return Math.min(Math.max(width, MIN_SIDEBAR_WIDTH), getMaxSidebarWidth());
}

function readInitialSidebarWidth(): number {
  if (typeof window === 'undefined') return DEFAULT_SIDEBAR_WIDTH;
  try {
    const saved = window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY);
    if (saved !== null) {
      const parsed = Number(saved);
      if (Number.isFinite(parsed) && parsed > 0) {
        return clampSidebarWidth(parsed);
      }
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return clampSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
}

export default function App() {
  const [state, setState] = useState<AppState>(INITIAL_STATE);
  const previewRef = useRef<HTMLDivElement>(null);

  const [sidebarWidth, setSidebarWidth] = useState<number>(readInitialSidebarWidth);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const [dragMode, setDragMode] = useState<SeatDragMode>('swap');
  const [canvasWidth, setCanvasWidth] = useState<number>(readStoredCanvasWidth);

  const dragStartRef = useRef<{ startX: number; startWidth: number }>({
    startX: 0,
    startWidth: DEFAULT_SIDEBAR_WIDTH,
  });

  const persistSidebarWidth = useCallback((width: number) => {
    try {
      window.localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(Math.round(width)));
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    const handleWindowResize = () => {
      setSidebarWidth((prev) => clampSidebarWidth(prev));
    };
    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, []);

  useEffect(() => {
    if (!isResizing) return;

    const handlePointerMove = (ev: PointerEvent) => {
      const deltaX = ev.clientX - dragStartRef.current.startX;
      const nextWidth = clampSidebarWidth(dragStartRef.current.startWidth + deltaX);
      setSidebarWidth(nextWidth);
      persistSidebarWidth(nextWidth);
    };

    const handlePointerUp = () => {
      setIsResizing(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isResizing, persistSidebarWidth]);

  const handleReorderSeats = useCallback(
    (source: SeatRef, target: SeatRef) => {
      setState((prev) =>
        dragMode === 'shift'
          ? shiftSeatOccupants(prev, source, target)
          : swapSeatOccupants(prev, source, target)
      );
    },
    [dragMode]
  );

  const handleChangeCanvasWidth = useCallback((width: number) => {
    persistCanvasWidth(width);
    setCanvasWidth(width);
  }, []);

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragStartRef.current = {
      startX: e.clientX,
      startWidth: sidebarWidth,
    };
    setIsResizing(true);
  };

  const handleResizeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 40 : 16;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = clampSidebarWidth(sidebarWidth - step);
      setSidebarWidth(next);
      persistSidebarWidth(next);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = clampSidebarWidth(sidebarWidth + step);
      setSidebarWidth(next);
      persistSidebarWidth(next);
    }
  };

  return (
    <div
      className={`flex h-screen w-screen overflow-hidden bg-slate-900 font-sans antialiased ${
        isResizing ? 'select-none cursor-col-resize' : ''
      }`}
    >
      {/* LEFT: Resizable Control Panel Sidebar */}
      <aside
        data-testid="control-sidebar"
        aria-hidden={isSidebarCollapsed}
        style={isSidebarCollapsed ? { display: 'none' } : { width: `${sidebarWidth}px` }}
        className={
          isSidebarCollapsed
            ? 'hidden'
            : 'shrink-0 h-full overflow-hidden'
        }
      >
        <ControlPanel
          state={state}
          setState={setState}
          previewRef={previewRef}
          onReorderSeats={handleReorderSeats}
          dragMode={dragMode}
          onChangeDragMode={setDragMode}
          canvasWidth={canvasWidth}
          onChangeCanvasWidth={handleChangeCanvasWidth}
        />
      </aside>

      {/* DRAG HANDLE: Resizable Split Divider */}
      {!isSidebarCollapsed && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Kéo để thay đổi chiều rộng bảng điều khiển"
          aria-valuemin={MIN_SIDEBAR_WIDTH}
          aria-valuemax={getMaxSidebarWidth()}
          aria-valuenow={Math.round(sidebarWidth)}
          tabIndex={0}
          data-testid="sidebar-resizer"
          onPointerDown={handleResizePointerDown}
          onKeyDown={handleResizeKeyDown}
          style={{ touchAction: 'none' }}
          title="Kéo để điều chỉnh độ rộng bảng điều khiển"
          className={`group relative w-3 sm:w-2.5 shrink-0 h-full cursor-col-resize flex items-center justify-center transition-colors z-20 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
            isResizing
              ? 'bg-blue-600/80'
              : 'bg-[#202225] hover:bg-blue-600/40 border-x border-[#2d2f33]'
          }`}
        >
          <div
            className={`flex items-center justify-center w-4 h-10 rounded-full border shadow-sm transition-colors pointer-events-none ${
              isResizing
                ? 'bg-blue-500 border-blue-300 text-white'
                : 'bg-[#2b2e33] border-[#3d4147] text-slate-400 group-hover:text-white group-hover:border-blue-400'
            }`}
          >
            <GripVertical className="w-3.5 h-3.5" />
          </div>
        </div>
      )}

      {/* RIGHT: Interactive Preview Area */}
      <div className="relative flex-1 h-full overflow-hidden bg-slate-200/80">
        <button
          type="button"
          data-testid="sidebar-toggle"
          onClick={() => setIsSidebarCollapsed((prev) => !prev)}
          aria-expanded={!isSidebarCollapsed}
          aria-label={isSidebarCollapsed ? 'Mở rộng bảng điều khiển' : 'Thu gọn bảng điều khiển'}
          title={isSidebarCollapsed ? 'Mở rộng bảng điều khiển' : 'Thu gọn bảng điều khiển'}
          className="absolute top-3 left-3 z-30 flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-white text-xs font-medium shadow-lg border border-slate-700/80 backdrop-blur-md transition-colors cursor-pointer"
        >
          {isSidebarCollapsed ? (
            <>
              <PanelLeftOpen className="w-4 h-4" />
              <span className="hidden sm:inline">Mở bảng điều khiển</span>
            </>
          ) : (
            <PanelLeftClose className="w-4 h-4" />
          )}
        </button>

        <PreviewArea
          state={state}
          previewRef={previewRef}
          onReorderSeats={handleReorderSeats}
          dragMode={dragMode}
          canvasWidth={canvasWidth}
        />
      </div>
    </div>
  );
}
