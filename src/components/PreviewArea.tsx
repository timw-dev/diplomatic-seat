import React, { useState, useRef, useEffect, useCallback } from 'react';
import { AppState, SeatDragMode, SeatPerson } from '../types';
import { FlowerIcon } from './FlowerIcon';
import {
  SeatRef,
  isSameSeatRef,
  parseSeatRef,
  serializeSeatRef,
} from '../utils/seatSwap';
import { Info, Monitor, Projector, Camera, Mic, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 1.5;
export const ZOOM_STEP = 0.1;

const DND_MIME = 'application/x-diplomatic-seat';

function clampZoom(value: number): number {
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)) * 100) / 100;
}

/**
 * Architectural top-down conference chair SVG with backrest & armrests.
 * `direction` specifies which way the seat faces (towards the table).
 */
export const ConferenceChairIcon: React.FC<{
  color: string;
  direction?: 'left' | 'right' | 'up' | 'down';
  isCenter?: boolean;
}> = ({ color, direction = 'right', isCenter = false }) => {
  const rotationMap: Record<'left' | 'right' | 'up' | 'down', string | undefined> = {
    right: undefined,
    left: 'rotate(180 12 12)',
    down: 'rotate(90 12 12)',
    up: 'rotate(-90 12 12)',
  };
  const rotation = rotationMap[direction];
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      data-testid="conference-chair-icon"
      className="shrink-0"
    >
      <g transform={rotation}>
        {/* Chair seat cushion */}
        <rect
          x="7"
          y="5.5"
          width="11"
          height="13"
          rx="2.5"
          fill={isCenter ? `${color}28` : '#F8FAFC'}
          stroke={isCenter ? color : '#64748B'}
          strokeWidth="1.5"
        />
        {/* Curved backrest (outer side) */}
        <path
          d="M5 6.5 C3.5 9, 3.5 15, 5 17.5"
          stroke={color}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Left & right armrests */}
        <path
          d="M8.5 4.2 H15.5 M8.5 19.8 H15.5"
          stroke={isCenter ? color : '#475569'}
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
};

interface PreviewAreaProps {
  state: AppState;
  previewRef: React.RefObject<HTMLDivElement | null>;
  onSwapSeats?: (source: SeatRef, target: SeatRef) => void;
  onReorderSeats?: (source: SeatRef, target: SeatRef) => void;
  dragMode?: SeatDragMode;
  canvasWidth?: number;
}

interface SeatRowItem {
  person: SeatPerson;
  isCenter: boolean;
  seatRef: SeatRef;
}

export const PreviewArea: React.FC<PreviewAreaProps> = ({
  state,
  previewRef,
  onSwapSeats,
  onReorderSeats,
  dragMode = 'swap',
  canvasWidth = 1100,
}) => {
  const { header, host, guest, backdrop, footerNote, door, colors } = state;
  const isCompact = state.density === 'compact';
  const seatAlignment = state.seatAlignment ?? 'center';
  const isCenterAligned = seatAlignment === 'center';
  const rowOffset = isCenterAligned ? 2 : 1;

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [isTrackingPan, setIsTrackingPan] = useState<boolean>(false);

  const [dragSource, setDragSource] = useState<SeatRef | null>(null);
  const [dropTarget, setDropTarget] = useState<SeatRef | null>(null);
  const dragSourceRef = useRef<SeatRef | null>(null);

  const panStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const handleZoomOut = useCallback(() => {
    setZoom((prev) => clampZoom(prev - ZOOM_STEP));
  }, []);

  const handleZoomIn = useCallback(() => {
    setZoom((prev) => clampZoom(prev + ZOOM_STEP));
  }, []);

  const handleResetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    if (!isTrackingPan) return;

    const handlePointerMove = (ev: PointerEvent) => {
      const current = panStateRef.current;
      if (!current || ev.pointerId !== current.pointerId) return;

      const dx = ev.clientX - current.startX;
      const dy = ev.clientY - current.startY;

      if (!current.moved && Math.hypot(dx, dy) > 3) {
        current.moved = true;
        setIsPanning(true);
      }

      if (current.moved) {
        setPan({
          x: current.originX + dx,
          y: current.originY + dy,
        });
      }
    };

    const handlePointerEnd = (ev: PointerEvent) => {
      const current = panStateRef.current;
      if (!current || ev.pointerId !== current.pointerId) return;
      panStateRef.current = null;
      setIsTrackingPan(false);
      setIsPanning(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, [isTrackingPan]);

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        '[data-zoom-controls="true"], [data-seat-card="true"], button, a, input, textarea, select, [role="button"]'
      )
    ) {
      return;
    }

    // Preserve text selection with mouse on headings/labels/name cards
    if (
      e.pointerType === 'mouse' &&
      target?.closest('h1, h2, h3, p, span, [data-selectable="true"]')
    ) {
      return;
    }

    panStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    };
    setIsTrackingPan(true);
  };

  const handleViewportWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      setZoom((prev) => clampZoom(prev + delta));
      return;
    }
    setPan((prev) => ({
      x: prev.x - e.deltaX,
      y: prev.y - e.deltaY,
    }));
  };

  // Drag & Drop handlers for seat cards
  const readDraggedSeatRef = (e: React.DragEvent): SeatRef | null => {
    try {
      const raw = e.dataTransfer?.getData(DND_MIME) || e.dataTransfer?.getData('text/plain');
      const parsed = parseSeatRef(raw);
      if (parsed) return parsed;
    } catch {
      // Ignore dataTransfer read issues
    }
    return dragSourceRef.current;
  };

  const handleSeatDragStart = (e: React.DragEvent, seatRef: SeatRef) => {
    dragSourceRef.current = seatRef;
    setDragSource(seatRef);
    const payload = serializeSeatRef(seatRef);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      try {
        e.dataTransfer.setData(DND_MIME, payload);
        e.dataTransfer.setData('text/plain', payload);
      } catch {
        // Ignore restricted dataTransfer writes
      }
    }
  };

  const handleSeatDragOver = (e: React.DragEvent, targetSeatRef: SeatRef) => {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    const source = readDraggedSeatRef(e);
    if (source && isSameSeatRef(source, targetSeatRef)) {
      return;
    }
    if (!isSameSeatRef(dropTarget, targetSeatRef)) {
      setDropTarget(targetSeatRef);
    }
  };

  const handleSeatDragLeave = (e: React.DragEvent, targetSeatRef: SeatRef) => {
    if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget as Node)) {
      return;
    }
    if (isSameSeatRef(dropTarget, targetSeatRef)) {
      setDropTarget(null);
    }
  };

  const handleSeatDrop = (e: React.DragEvent, targetSeatRef: SeatRef) => {
    e.preventDefault();
    const source = readDraggedSeatRef(e);
    dragSourceRef.current = null;
    setDragSource(null);
    setDropTarget(null);

    if (!source || isSameSeatRef(source, targetSeatRef)) {
      return;
    }
    if (onReorderSeats) {
      onReorderSeats(source, targetSeatRef);
    } else {
      onSwapSeats?.(source, targetSeatRef);
    }
  };

  const handleSeatDragEnd = () => {
    dragSourceRef.current = null;
    setDragSource(null);
    setDropTarget(null);
  };

  const hostAccent = colors?.hostAccent || '#CC0000';
  const guestAccent = colors?.guestAccent || '#CC0000';
  const titleColor = colors?.titleColor || '#CC0000';
  const previewBg = colors?.previewBg || '#FFFFFF';

  // Prepare ordered card lists with accurate original indices for Swap D&D
  const hostLeftReversed: SeatRowItem[] = [...host.leftSeats]
    .map((person, index) => ({
      person,
      isCenter: false,
      seatRef: { group: 'host' as const, slot: 'leftSeats' as const, index },
    }))
    .reverse();

  const guestRightReversed: SeatRowItem[] = [...guest.rightSeats]
    .map((person, index) => ({
      person,
      isCenter: false,
      seatRef: { group: 'guest' as const, slot: 'rightSeats' as const, index },
    }))
    .reverse();

  const H_left = hostLeftReversed.length;
  const G_left = guestRightReversed.length;
  const maxLeft = Math.max(H_left, G_left);

  const H_right = host.rightSeats.length;
  const G_right = guest.leftSeats.length;
  const maxRight = Math.max(H_right, G_right);

  // Build rows with explicit spacers so C1 & K1 are aligned at row index `maxLeft`
  const hostRows: (SeatRowItem | null)[] = [
    ...Array.from({ length: maxLeft - H_left }).map(() => null),
    ...hostLeftReversed,
    {
      person: host.center,
      isCenter: true,
      seatRef: { group: 'host', slot: 'center' },
    },
    ...host.rightSeats.map((person, index) => ({
      person,
      isCenter: false,
      seatRef: { group: 'host' as const, slot: 'rightSeats' as const, index },
    })),
    ...Array.from({ length: maxRight - H_right }).map(() => null),
  ];

  const guestRows: (SeatRowItem | null)[] = [
    ...Array.from({ length: maxLeft - G_left }).map(() => null),
    ...guestRightReversed,
    {
      person: guest.center,
      isCenter: true,
      seatRef: { group: 'guest', slot: 'center' },
    },
    ...guest.leftSeats.map((person, index) => ({
      person,
      isCenter: false,
      seatRef: { group: 'guest' as const, slot: 'leftSeats' as const, index },
    })),
    ...Array.from({ length: maxRight - G_right }).map(() => null),
  ];

  const totalRows = maxLeft + 1 + maxRight;
  const gridColumnsClass = isCompact ? 'grid-cols-[1fr_280px_1fr]' : 'grid-cols-[1fr_320px_1fr]';
  const seatActionTitle =
    dragMode === 'shift'
      ? 'Kéo thả để chèn & đẩy thứ tự người ngồi (giữ nguyên số ghế)'
      : 'Kéo thả để hoán đổi người ngồi (giữ nguyên số ghế)';

  const renderSeatCell = (
    item: SeatRowItem | null,
    side: 'host' | 'guest',
    rowIndex: number
  ) => {
    const isHost = side === 'host';
    const gridColumn = isHost ? 1 : 3;
    const gridRow = rowIndex + rowOffset;

    if (!item) {
      return (
        <div
          key={`${side}-spacer-${rowIndex}`}
          aria-hidden="true"
          className={`${isCompact ? 'min-h-[42px]' : 'min-h-[52px]'} w-full`}
          style={{ gridColumn, gridRow }}
        />
      );
    }

    const { person, isCenter, seatRef } = item;
    const accentColor = isHost ? hostAccent : guestAccent;
    const prefix = isHost ? host.prefix || 'C' : guest.prefix || 'K';
    const isDraggingThis = isSameSeatRef(dragSource, seatRef);
    const isDropTargetThis = isSameSeatRef(dropTarget, seatRef);

    return (
      <div
        key={`${side}-${seatRef.slot}-${seatRef.index ?? 'center'}-${rowIndex}`}
        data-seat-card="true"
        data-drop-target={isDropTargetThis ? 'true' : 'false'}
        data-testid={`preview-seat-card-${seatRef.group}-${seatRef.slot}-${seatRef.index ?? 'center'}`}
        draggable
        onPointerDown={(e) => e.stopPropagation()}
        onDragStart={(e) => handleSeatDragStart(e, seatRef)}
        onDragOver={(e) => handleSeatDragOver(e, seatRef)}
        onDragLeave={(e) => handleSeatDragLeave(e, seatRef)}
        onDrop={(e) => handleSeatDrop(e, seatRef)}
        onDragEnd={handleSeatDragEnd}
        title={seatActionTitle}
        className={`flex ${isHost ? 'flex-row' : 'flex-row-reverse'} items-center w-full min-w-0 ${
          isCompact ? 'min-h-[42px] py-1' : 'min-h-[52px]'
        } h-full group cursor-grab active:cursor-grabbing transition-opacity ${
          isDraggingThis ? 'opacity-55' : ''
        }`}
        style={{ gridColumn, gridRow }}
      >
        {/* OUTSIDE BADGE PILL */}
        <div className={`${isHost ? 'mr-2' : 'ml-2'} shrink-0 pointer-events-none`}>
          <div
            className="min-w-[36px] h-7 px-2 text-white font-bold text-xs rounded-md flex items-center justify-center shadow-2xs border font-mono tracking-tight"
            style={{
              backgroundColor: accentColor,
              borderColor: accentColor,
            }}
          >
            {person.seatId || `${prefix}?`}
          </div>
        </div>

        {/* CONFERENCE NAMEPLATE CARD */}
        <div
          className={`flex-1 min-w-0 h-full ${
            isCompact ? 'px-2.5 py-1' : 'px-3 py-1.5'
          } border rounded-md flex flex-col justify-center transition-all duration-150 shadow-2xs relative overflow-hidden ${
            isDropTargetThis ? 'ring-2 ring-amber-400 border-amber-500 bg-amber-50/70' : ''
          }`}
          style={
            isDropTargetThis
              ? undefined
              : {
                  borderColor: isCenter ? accentColor : `${accentColor}88`,
                  borderWidth: isCenter ? '2px' : '1px',
                  backgroundColor: isCenter ? `${accentColor}10` : '#FFFFFF',
                }
          }
        >
          {isDropTargetThis && (
            <span
              data-testid={`drop-action-badge-${seatRef.group}-${seatRef.slot}-${seatRef.index ?? 'center'}`}
              className={`pointer-events-none absolute top-1 ${
                isHost ? 'right-1.5' : 'left-1.5'
              } z-10 px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px] font-bold leading-none shadow-xs transition-all duration-150`}
            >
              {dragMode === 'shift' ? 'Chèn vào đây' : 'Hoán đổi'}
            </span>
          )}
          {/* Subtle side desk accent stripe */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute ${isHost ? 'left-0' : 'right-0'} top-0 bottom-0 w-1`}
            style={{ backgroundColor: accentColor, opacity: isCenter ? 1 : 0.6 }}
          />
          <div
            data-selectable="true"
            className={`text-[13px] leading-snug break-words line-clamp-2 ${
              isHost ? 'pl-1' : 'pr-1'
            } ${dragSource ? 'pointer-events-none' : ''} ${
              person.name ? 'font-bold' : 'font-normal italic text-slate-400'
            }`}
            style={person.name ? { color: isCenter ? accentColor : '#1e293b' } : undefined}
          >
            {person.name || 'Chưa nhập họ tên'}
          </div>
          {person.title ? (
            <div
              data-selectable="true"
              className={`text-[11px] leading-snug text-slate-500 break-words line-clamp-2 mt-0.5 ${
                isHost ? 'pl-1' : 'pr-1'
              } ${dragSource ? 'pointer-events-none' : ''}`}
            >
              {person.title}
            </div>
          ) : !person.name ? (
            <div
              data-selectable="true"
              className={`text-[11px] leading-snug text-slate-300 italic break-words line-clamp-2 mt-0.5 ${
                isHost ? 'pl-1' : 'pr-1'
              } ${dragSource ? 'pointer-events-none' : ''}`}
            >
              Chức danh / Vị trí
            </div>
          ) : null}
        </div>

        {/* OPTIONAL CONFERENCE CHAIR ICON BETWEEN NAMEPLATE AND CONNECTOR */}
        {state.showSeatChairs && (
          <div
            data-testid={`seat-chair-${seatRef.group}-${seatRef.slot}-${seatRef.index ?? 'center'}`}
            className={`shrink-0 flex items-center pointer-events-none ${isHost ? 'ml-1.5' : 'mr-1.5'}`}
          >
            <ConferenceChairIcon
              color={accentColor}
              direction={isHost ? 'right' : 'left'}
              isCenter={isCenter}
            />
          </div>
        )}

        {/* CLEAN CONNECTOR DOT + LINE */}
        <div
          className={`flex ${isHost ? 'flex-row' : 'flex-row-reverse'} items-center shrink-0 pointer-events-none ${
            isHost ? 'ml-2' : 'mr-2'
          }`}
        >
          <div
            className={`w-1.5 h-1.5 rounded-full ${isCenter ? 'scale-125' : ''}`}
            style={{ backgroundColor: isCenter ? accentColor : '#94A3B8' }}
          />
          <div
            className="w-2.5"
            style={{
              backgroundColor: isCenter ? accentColor : '#CBD5E1',
              height: isCenter ? '2px' : '1px',
            }}
          />
        </div>
      </div>
    );
  };

  // Render Backdrop/Table Content
  const renderBackdropContent = () => {
    switch (backdrop.type) {
      case 'flower': {
        const count = Math.max(1, Math.min(18, Math.floor(backdrop.flowerCount || 3)));
        const items = Array.from({ length: count });

        if (count <= 3) {
          const size = count <= 2 ? 62 : 52;
          return (
            <div className="flex flex-col items-center justify-evenly h-full py-4 w-full">
              {items.map((_, i) => (
                <FlowerIcon key={i} size={size} />
              ))}
            </div>
          );
        }

        if (count === 4) {
          return (
            <div
              data-testid="backdrop-flower-grid"
              className="grid grid-cols-2 grid-rows-2 w-full h-full place-items-center p-5 gap-3"
            >
              {items.map((_, i) => (
                <FlowerIcon key={i} size={46} />
              ))}
            </div>
          );
        }

        if (count === 5 || count === 6) {
          return (
            <div
              data-testid="backdrop-flower-grid"
              className="grid grid-cols-2 grid-rows-3 w-full h-full place-items-center p-4 gap-3"
            >
              {items.map((_, i) => (
                <FlowerIcon key={i} size={40} />
              ))}
            </div>
          );
        }

        if (count <= 9) {
          return (
            <div
              data-testid="backdrop-flower-grid"
              className="grid grid-cols-3 grid-rows-3 w-full h-full place-items-center p-4 gap-2"
            >
              {items.map((_, i) => (
                <FlowerIcon key={i} size={34} />
              ))}
            </div>
          );
        }

        return (
          <div
            data-testid="backdrop-flower-grid"
            className="grid grid-cols-3 auto-rows-fr w-full h-full place-items-center p-3 gap-2"
          >
            {items.map((_, i) => (
              <FlowerIcon key={i} size={30} />
            ))}
          </div>
        );
      }
      case 'table': {
        const sideChairCount = Math.max(4, Math.min(totalRows, 8));
        return (
          <div
            data-testid="backdrop-table-view"
            className="flex flex-col items-center justify-between h-full w-full py-5 px-4"
          >
            {/* Top Executive Head Chairs */}
            <div className="flex items-center gap-3 opacity-85">
              <ConferenceChairIcon color="#7C4A2D" direction="down" />
              <ConferenceChairIcon color="#7C4A2D" direction="down" />
            </div>

            {/* Middle Row: Left Side Chairs + Mahogany/Walnut Executive Conference Table + Right Side Chairs */}
            <div className="flex items-stretch justify-center gap-2.5 flex-1 w-full my-2.5">
              {/* Left Side Chairs (facing table rightwards) */}
              <div
                data-testid="table-side-chairs-left"
                className="flex flex-col items-center justify-around py-3 opacity-85"
              >
                {Array.from({ length: sideChairCount }).map((_, idx) => (
                  <ConferenceChairIcon
                    key={`left-chair-${idx}`}
                    color="#7C4A2D"
                    direction="right"
                  />
                ))}
              </div>

              {/* Mahogany/Walnut Executive Conference Table Plan */}
              <div className="relative w-40 rounded-xl bg-gradient-to-b from-[#9c6b43] via-[#8b5a34] to-[#7a4b29] border-2 border-[#5c361a] shadow-inner flex flex-col items-center justify-center px-3 py-4">
                {/* Table inlay runner */}
                <div className="w-12 h-full rounded-lg border border-[#d6b899]/50 bg-[#b07d52]/35 flex flex-col items-center justify-around py-3">
                  <div className="w-5 h-5 rounded-full bg-[#f5efe6] border border-[#c4a484] shadow-2xs" />
                  <div className="px-2.5 py-1 rounded bg-[#f8f3eb]/95 border border-[#c4a484] shadow-xs text-center">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#5c361a] whitespace-nowrap">
                      Bàn Khánh Tiết
                    </span>
                  </div>
                  <div className="w-5 h-5 rounded-full bg-[#f5efe6] border border-[#c4a484] shadow-2xs" />
                </div>
              </div>

              {/* Right Side Chairs (facing table leftwards) */}
              <div
                data-testid="table-side-chairs-right"
                className="flex flex-col items-center justify-around py-3 opacity-85"
              >
                {Array.from({ length: sideChairCount }).map((_, idx) => (
                  <ConferenceChairIcon
                    key={`right-chair-${idx}`}
                    color="#7C4A2D"
                    direction="left"
                  />
                ))}
              </div>
            </div>

            {/* Bottom Executive Head Chairs */}
            <div className="flex items-center gap-3 opacity-85">
              <ConferenceChairIcon color="#7C4A2D" direction="up" />
              <ConferenceChairIcon color="#7C4A2D" direction="up" />
            </div>
          </div>
        );
      }
      case 'projector':
        return (
          <div
            data-testid="backdrop-projector-view"
            className="flex flex-col items-center justify-between h-full w-full py-6 px-5 text-slate-700"
          >
            {/* Motorized Screen Casing & Screen */}
            <div className="w-full max-w-[220px] flex flex-col items-center">
              <div className="w-full h-2.5 bg-slate-700 rounded-t-sm border border-slate-800 shadow-xs" />
              <div className="w-[94%] bg-white border border-slate-300 shadow-sm rounded-b-sm p-3 flex flex-col items-center gap-2">
                <div className="w-full h-16 rounded bg-gradient-to-br from-slate-50 to-blue-50/70 border border-slate-200 flex flex-col items-center justify-center gap-1">
                  <Monitor className="w-5 h-5 text-slate-700" />
                  <div className="flex gap-1.5">
                    <span className="w-8 h-1 rounded-full bg-slate-300" />
                    <span className="w-5 h-1 rounded-full bg-blue-300" />
                  </div>
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-800">
                  Màn Chiếu Thuyết Trình
                </span>
              </div>
            </div>

            {/* Subtle projection beam */}
            <div
              aria-hidden="true"
              className="w-36 flex-1 my-2 opacity-40"
              style={{
                background: 'linear-gradient(to top, rgba(59,130,246,0.22), rgba(59,130,246,0.02))',
                clipPath: 'polygon(35% 100%, 65% 100%, 100% 0%, 0% 0%)',
              }}
            />

            {/* Ceiling/Table Projector Unit */}
            <div className="flex items-center gap-2 bg-slate-100 border border-slate-300 px-3 py-1.5 rounded-full shadow-2xs">
              <Projector className="w-4 h-4 text-slate-700" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                Máy Chiếu
              </span>
            </div>
          </div>
        );
      case 'custom':
        return backdrop.customImageDataUrl ? (
          <div className="flex items-center justify-center h-full p-4">
            <img
              src={backdrop.customImageDataUrl}
              alt="Custom Backdrop"
              className="max-h-full max-w-full object-contain rounded"
            />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full p-4 text-slate-400 text-xs text-center">
            <span>(Chưa tải ảnh nền lên)</span>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div
      data-testid="preview-viewport"
      onPointerDown={handleViewportPointerDown}
      onWheel={handleViewportWheel}
      style={{ touchAction: 'none' }}
      className={`relative w-full h-full flex justify-center items-start bg-slate-200/60 p-4 sm:p-8 overflow-hidden ${
        isPanning ? 'cursor-grabbing select-none' : 'cursor-grab'
      }`}
    >
      {/* Floating Zoom & Reset Controls (strictly outside previewRef) */}
      <div
        data-testid="zoom-controls"
        data-zoom-controls="true"
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute bottom-4 right-4 z-30 flex items-center gap-1 rounded-xl bg-slate-900/90 text-white px-2 py-1.5 shadow-xl border border-slate-700/80 backdrop-blur-md select-none"
      >
        <button
          type="button"
          onClick={handleZoomOut}
          disabled={zoom <= MIN_ZOOM}
          aria-label="Thu nhỏ"
          title="Thu nhỏ (-)"
          className="p-1.5 rounded-lg hover:bg-slate-700/80 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          <ZoomOut className="w-4 h-4" />
        </button>

        <span
          data-testid="zoom-percentage"
          className="min-w-[46px] text-center text-xs font-semibold tabular-nums px-1"
        >
          {Math.round(zoom * 100)}%
        </span>

        <button
          type="button"
          onClick={handleZoomIn}
          disabled={zoom >= MAX_ZOOM}
          aria-label="Phóng to"
          title="Phóng to (+)"
          className="p-1.5 rounded-lg hover:bg-slate-700/80 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        <div className="h-4 w-px bg-slate-700 mx-0.5" />

        <button
          type="button"
          onClick={handleResetView}
          aria-label="Fit / Reset (100%)"
          title="Fit / Reset (100%)"
          className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-700/80 text-xs font-medium transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>

      {/* Outer Zoom & Pan Transform Wrapper (outside previewRef so html-to-image captures at 100% scale) */}
      <div
        data-testid="preview-transform-wrapper"
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          transformOrigin: 'top center',
          transition: isPanning ? 'none' : 'transform 120ms ease-out',
        }}
        className="shrink-0"
      >
        {/* Captured Canvas Div */}
        <div
          ref={previewRef}
          id="preview-area-canvas"
          className="text-slate-900 p-8 pr-36 shadow-xl rounded-md flex flex-col justify-between shrink-0 font-sans border border-slate-200 transition-colors"
          style={{ width: `${canvasWidth}px`, minWidth: '960px', backgroundColor: previewBg }}
        >
          {/* A. CHART HEADER */}
          <div className="text-center mb-6 space-y-1.5">
            <h1
              className="text-2xl sm:text-3xl font-extrabold tracking-tight uppercase"
              style={{ color: titleColor }}
            >
              {header.line1 || 'SƠ ĐỒ CHỖ NGỒI DỰ KIẾN'}
            </h1>
            {header.line2 && (
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-wide">
                {header.line2}
              </h2>
            )}
            {header.line3 && (
              <p className="text-sm font-medium text-slate-600">{header.line3}</p>
            )}
            {header.line4 && (
              <div className="pt-1">
                <span
                  className="inline-block px-4 py-0.5 rounded-full border text-xs font-semibold"
                  style={{
                    color: hostAccent,
                    borderColor: hostAccent,
                    backgroundColor: `${hostAccent}10`,
                  }}
                >
                  {header.line4}
                </span>
              </div>
            )}
          </div>

          {/* B. COLUMN HEADERS ROW */}
          <div className={`grid ${gridColumnsClass} gap-4 items-center mb-5`}>
            {/* Host Header Bar */}
            <div
              className="text-white font-bold text-xs sm:text-sm py-2 px-3 text-center rounded-sm shadow-2xs tracking-wider uppercase"
              style={{ backgroundColor: hostAccent }}
            >
              {host.columnLabel || 'BÊN CHỦ NHÀ'}
            </div>

            {/* Center Header Bar */}
            <div
              className="text-white font-bold text-xs sm:text-sm py-2 px-3 text-center rounded-sm shadow-2xs tracking-wider uppercase"
              style={{ backgroundColor: hostAccent }}
            >
              MÀN HÌNH / BACKDROP
            </div>

            {/* Guest Header Bar */}
            <div
              className="text-white font-bold text-xs sm:text-sm py-2 px-3 text-center rounded-sm shadow-2xs tracking-wider uppercase"
              style={{ backgroundColor: guestAccent }}
            >
              {guest.columnLabel || 'BÊN KHÁCH'}
            </div>
          </div>

          {/* OVERHEAD EQUIPMENT ICONS ROW ABOVE CENTER TABLE */}
          <div className={`grid ${gridColumnsClass} gap-4 items-center mt-0 mb-4`}>
            <div />
            <div
              data-testid="equipment-icons-bar"
              className="grid grid-cols-3 items-center justify-items-center w-full py-1.5 px-3 bg-[#f4f2ec] border border-[#dcd7cc] rounded-lg shadow-2xs text-slate-700"
            >
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-700">
                <Camera className="w-4 h-4 text-slate-700 shrink-0" />
                <span>Camera</span>
              </div>
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-700">
                <Mic className="w-4 h-4 text-slate-700 shrink-0" />
                <span>Micro</span>
              </div>
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-700">
                <Monitor className="w-4 h-4 text-slate-700 shrink-0" />
                <span>Màn Hình</span>
              </div>
            </div>
            <div />
          </div>

          {/* C. MAIN AREA (Synchronized Row-by-Row 3-Column CSS Grid + Door) */}
          <div
            data-testid="preview-main-grid"
            className={`relative grid ${gridColumnsClass} gap-x-4 ${
              isCompact ? 'gap-y-[4px]' : 'gap-y-[6px]'
            } items-stretch mb-6`}
            style={{
              minHeight: '270px',
              gridTemplateRows: isCenterAligned
                ? `minmax(0, 1fr) repeat(${totalRows}, auto) minmax(0, 1fr)`
                : `repeat(${totalRows}, auto) minmax(0, 1fr)`,
            }}
          >
            {/* C2. CENTER TABLE / BACKDROP COLUMN */}
            <div
              data-testid="preview-center-backdrop"
              className="w-full h-full bg-[#f6f4ef] border border-[#d8d2c5] rounded-2xl shadow-inner relative flex items-center justify-center overflow-hidden"
              style={{
                gridColumn: 2,
                gridRow: isCenterAligned
                  ? `1 / span ${totalRows + 2}`
                  : `1 / span ${totalRows + 1}`,
              }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-2 rounded-xl border border-[#e6e1d6]"
              />
              {renderBackdropContent()}
            </div>

            {/* RED DASHED MAIN AXIS LINE (C1 ↔ K1) aligned directly to center row */}
            <div
              data-testid="preview-main-axis-line"
              className="-mx-4 border-t-2 border-dashed pointer-events-none z-10 self-center"
              style={{
                gridColumn: 2,
                gridRow: maxLeft + rowOffset,
                borderColor: hostAccent,
              }}
            />

            {/* C1 & C3. SYNCHRONIZED HOST (COL 1) & GUEST (COL 3) SEAT ROWS */}
            {Array.from({ length: totalRows }).map((_, idx) => (
              <React.Fragment key={`seat-row-${idx}`}>
                {renderSeatCell(hostRows[idx], 'host', idx)}
                {renderSeatCell(guestRows[idx], 'guest', idx)}
              </React.Fragment>
            ))}

            {/* C4. DOOR INDICATOR (FAR RIGHT OUTSIDE GUEST COLUMN) */}
            <div
              data-testid="preview-door-indicator"
              className="absolute -right-28 top-1/2 -translate-y-1/2 flex flex-col items-center shrink-0"
            >
              <div className="relative flex items-center gap-2">
                {/* Curved Movement Path Arrow SVG */}
                <svg width="42" height="64" viewBox="0 0 42 64" fill="none" aria-hidden="true">
                  <path
                    d="M 36 52 C 20 52 10 38 10 16"
                    stroke={hostAccent}
                    strokeWidth="2.2"
                    strokeDasharray="4 3"
                    fill="none"
                  />
                  <path
                    d="M 4.5 22 L 10 12 L 15.5 22"
                    fill="none"
                    stroke={hostAccent}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>

                {/* Architectural Reception Door SVG (fine linework, no heavy outer frame) */}
                <svg
                  data-testid="preview-door-svg"
                  width="32"
                  height="88"
                  viewBox="0 0 32 88"
                  fill="none"
                  aria-hidden="true"
                >
                  {/* Slim door leaf */}
                  <rect
                    x="2"
                    y="2"
                    width="28"
                    height="84"
                    rx="1.5"
                    stroke="#64748B"
                    strokeWidth="1.4"
                    fill="#F3EFE8"
                  />
                  {/* Upper & lower recessed architectural panels */}
                  <rect
                    x="6"
                    y="8"
                    width="20"
                    height="31"
                    rx="1"
                    stroke="#94A3B8"
                    strokeWidth="1"
                    fill="#FAF8F4"
                  />
                  <rect
                    x="6"
                    y="45"
                    width="20"
                    height="35"
                    rx="1"
                    stroke="#94A3B8"
                    strokeWidth="1"
                    fill="#FAF8F4"
                  />
                  {/* Minimalist lever handle */}
                  <circle cx="7" cy="42" r="1.2" fill="#475569" />
                  <path
                    d="M7 42 H13.5"
                    stroke="#475569"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <span
                data-testid="preview-door-label"
                className="text-[13px] font-extrabold tracking-wider uppercase mt-1.5"
                style={{ color: hostAccent }}
              >
                {door.label || 'CỬA VÀO'}
              </span>
            </div>
          </div>

          {/* D. FOOTER NOTE */}
          {footerNote && (
            <div className="w-full max-w-2xl mx-auto bg-slate-100 border border-slate-200 rounded-lg px-5 py-2.5 text-xs text-slate-700 flex items-center justify-center gap-2 shadow-2xs text-center mt-2">
              <Info className="w-4 h-4 text-red-600 shrink-0" />
              <span>
                {footerNote.includes('C1 ↔ K1') ? (
                  <>
                    {footerNote.split('C1 ↔ K1')[0]}
                    <span className="font-extrabold text-red-600">C1 ↔ K1</span>
                    {footerNote.split('C1 ↔ K1')[1]}
                  </>
                ) : (
                  footerNote
                )}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
