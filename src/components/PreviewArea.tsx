import React from 'react';
import { AppState, SeatPerson } from '../types';
import { FlowerIcon } from './FlowerIcon';
import { Info, Monitor, Projector, Armchair, Camera, Mic } from 'lucide-react';

interface PreviewAreaProps {
  state: AppState;
  previewRef: React.RefObject<HTMLDivElement | null>;
}

export const PreviewArea: React.FC<PreviewAreaProps> = ({ state, previewRef }) => {
  const { header, host, guest, backdrop, footerNote, door, colors } = state;

  const hostAccent = colors?.hostAccent || '#CC0000';
  const guestAccent = colors?.guestAccent || '#CC0000';
  const titleColor = colors?.titleColor || '#CC0000';
  const previewBg = colors?.previewBg || '#FFFFFF';

  // Prepare ordered card lists
  const hostLeftReversed = [...host.leftSeats].reverse(); // C9, C7, C5, C3
  const guestRightReversed = [...guest.rightSeats].reverse(); // K5, K3

  const H_left = hostLeftReversed.length;
  const G_left = guestRightReversed.length;
  const maxLeft = Math.max(H_left, G_left);

  const H_right = host.rightSeats.length;
  const G_right = guest.rightSeats.length;
  const maxRight = Math.max(H_right, G_right);

  const CARD_HEIGHT = 52; // px
  const CARD_GAP = 6; // px
  const ROW_STEP = CARD_HEIGHT + CARD_GAP; // 58px

  // Build rows with explicit spacers so C1 & K1 are aligned at row index `maxLeft`
  const hostRows: ({ person: SeatPerson; isCenter: boolean } | null)[] = [
    ...Array.from({ length: maxLeft - H_left }).map(() => null),
    ...hostLeftReversed.map((p) => ({ person: p, isCenter: false })),
    { person: host.center, isCenter: true },
    ...host.rightSeats.map((p) => ({ person: p, isCenter: false })),
    ...Array.from({ length: maxRight - H_right }).map(() => null),
  ];

  const guestRows: ({ person: SeatPerson; isCenter: boolean } | null)[] = [
    ...Array.from({ length: maxLeft - G_left }).map(() => null),
    ...guestRightReversed.map((p) => ({ person: p, isCenter: false })),
    { person: guest.center, isCenter: true },
    ...guest.leftSeats.map((p) => ({ person: p, isCenter: false })),
    ...Array.from({ length: maxRight - G_right }).map(() => null),
  ];

  const totalRows = maxLeft + 1 + maxRight;
  const mainContainerHeight = Math.max(totalRows * ROW_STEP - CARD_GAP, 380);
  const axisY = maxLeft * ROW_STEP + CARD_HEIGHT / 2;

  // Render Backdrop/Table Content
  const renderBackdropContent = () => {
    switch (backdrop.type) {
      case 'flower': {
        const count = Math.max(1, Math.min(9, backdrop.flowerCount || 3));
        const items = Array.from({ length: count });

        if (count <= 3) {
          const size = count <= 2 ? 60 : 52;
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
            <div className="grid grid-cols-2 gap-4 items-center justify-items-center w-full max-w-[200px] py-4">
              {items.map((_, i) => (
                <FlowerIcon key={i} size={46} />
              ))}
            </div>
          );
        }

        if (count <= 6) {
          return (
            <div className="grid grid-cols-2 gap-3 items-center justify-items-center w-full max-w-[200px] py-4">
              {items.map((_, i) => (
                <FlowerIcon key={i} size={40} />
              ))}
            </div>
          );
        }

        // 7 to 9 flowers
        return (
          <div className="grid grid-cols-3 gap-2 items-center justify-items-center w-full max-w-[220px] py-3">
            {items.map((_, i) => (
              <FlowerIcon key={i} size={34} />
            ))}
          </div>
        );
      }
      case 'table':
        return (
          <div className="flex flex-col items-center justify-around h-full py-6 text-slate-600">
            <Armchair className="w-10 h-10 text-amber-700" />
            <div className="text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-800 bg-amber-100 px-2 py-1 rounded">
                Bàn Khánh Tiết
              </span>
            </div>
            <Armchair className="w-10 h-10 text-amber-700" />
          </div>
        );
      case 'projector':
        return (
          <div className="flex flex-col items-center justify-around h-full py-6 text-slate-700">
            <Projector className="w-12 h-12 text-blue-600" />
            <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-md">
              <Monitor className="w-5 h-5 text-blue-600" />
              <span className="text-xs font-semibold text-blue-900">Màn Chiếu Thuyết Trình</span>
            </div>
            <Projector className="w-12 h-12 text-blue-600" />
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
    <div className="w-full flex justify-center bg-slate-200/60 p-4 sm:p-8 overflow-auto min-h-screen">
      {/* Captured Canvas Div */}
      <div
        ref={previewRef}
        id="preview-area-canvas"
        className="w-[1100px] text-slate-900 p-8 pr-36 shadow-xl rounded-md flex flex-col justify-between shrink-0 font-sans border border-slate-200 transition-colors"
        style={{ minWidth: '960px', backgroundColor: previewBg }}
      >
        {/* A. CHART HEADER */}
        <div className="text-center mb-6 space-y-1.5">
          <h1
            className="text-2xl sm:text-3xl font-extrabold tracking-tight uppercase"
            style={{ color: titleColor }}
          >
            {header.line1 || 'SƠ ĐỒ CHỖ NGỒI DỰ KIẾN'}
          </h1>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-wide">
            {header.line2}
          </h2>
          <p className="text-sm font-medium text-slate-600">
            {header.line3}
          </p>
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
        <div className="grid grid-cols-[1fr_320px_1fr] gap-4 items-center mb-3">
          {/* Host Header Bar */}
          <div
            className="text-white font-bold text-xs sm:text-sm py-2 px-3 text-center rounded-sm shadow-2xs tracking-wider uppercase"
            style={{ backgroundColor: hostAccent }}
          >
            {host.columnLabel || 'VIETTEL IDC (CHỦ NHÀ)'}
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
            {guest.columnLabel || 'QUALCOMM (KHÁCH)'}
          </div>
        </div>

        {/* OVERHEAD EQUIPMENT ICONS ROW ABOVE CENTER TABLE */}
        <div className="grid grid-cols-[1fr_320px_1fr] gap-4 items-center mb-2">
          <div />
          <div className="w-full flex items-center justify-around py-1.5 px-4 bg-slate-100/90 border border-slate-300 rounded-lg shadow-2xs text-slate-700">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Camera className="w-4 h-4 text-slate-800" />
              <span>Camera</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Mic className="w-4 h-4 text-slate-800" />
              <span>Micro</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Monitor className="w-4 h-4 text-slate-800" />
              <span>Màn Hình</span>
            </div>
          </div>
          <div />
        </div>

        {/* C. MAIN AREA (3 Columns + Door) */}
        <div
          className="relative grid grid-cols-[1fr_320px_1fr] gap-4 items-start mb-6"
          style={{ minHeight: `${mainContainerHeight}px` }}
        >
          {/* RED DASHED MAIN AXIS LINE (C1 ↔ K1) */}
          <div
            className="absolute left-[280px] right-[280px] border-t-2 border-dashed pointer-events-none z-10 flex items-center justify-between"
            style={{ top: `${axisY - 1}px`, borderColor: hostAccent }}
          >
            {/* <div className="w-2.5 h-2.5 rounded-full -ml-1 shadow-2xs" style={{ backgroundColor: hostAccent }} />
            <div className="w-2.5 h-2.5 rounded-full -mr-1 shadow-2xs" style={{ backgroundColor: guestAccent }} /> */}
          </div>

          {/* C1. HOST COLUMN (LEFT) */}
          <div
            className="flex flex-col items-end w-full"
            style={{ gap: `${CARD_GAP}px` }}
          >
            {hostRows.map((item, idx) => {
              if (!item) {
                return <div key={`host-spacer-${idx}`} style={{ height: `${CARD_HEIGHT}px`, width: '100%' }} />;
              }
              const { person, isCenter } = item;
              return (
                <div
                  key={person.seatId + idx}
                  className="flex items-center justify-end w-full group"
                  style={{ height: `${CARD_HEIGHT}px` }}
                >
                  {/* OUTSIDE BADGE PILL (LEFT) */}
                  <div className="mr-2 shrink-0">
                    <div
                      className="w-9 h-7 text-white font-bold text-xs rounded-full flex items-center justify-center shadow-2xs border font-mono"
                      style={{ backgroundColor: hostAccent, borderColor: hostAccent }}
                    >
                      {person.seatId}
                    </div>
                  </div>

                  {/* NAME CARD */}
                  <div
                    className={`w-[200px] flex-1 h-full px-3 py-1.5 bg-white border rounded-sm flex flex-col justify-center transition-colors shadow-2xs`}
                    style={{
                      borderColor: isCenter ? hostAccent : `${hostAccent}99`,
                      borderWidth: isCenter ? '2px' : '1px',
                      backgroundColor: isCenter ? `${hostAccent}12` : '#FFFFFF',
                    }}
                  >
                    <div
                      className={`text-[13px] leading-tight truncate font-bold`}
                      style={{ color: isCenter ? hostAccent : '#1a1a1a' }}
                    >
                      {person.name}
                    </div>
                    <div className="text-[11px] leading-tight text-gray-500 truncate mt-0.5">
                      {person.title}
                    </div>
                  </div>

                  {/* RIGHT CONNECTOR (DOT + LINE) */}
                  <div className="flex items-center shrink-0 ml-1">
                    <div
                      className={`w-1.5 h-1.5 rounded-full ${isCenter ? 'scale-125' : ''}`}
                      style={{ backgroundColor: isCenter ? hostAccent : '#94A3B8' }}
                    />
                    <div
                      className="w-3"
                      style={{
                        backgroundColor: isCenter ? hostAccent : '#CBD5E1',
                        height: isCenter ? '2px' : '1px',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* C2. CENTER TABLE / BACKDROP COLUMN */}
          <div
            className="w-full bg-[#f4f4f2] border border-gray-300 rounded-2xl shadow-2xs relative flex items-center justify-center overflow-hidden"
            style={{ height: `${mainContainerHeight}px` }}
          >
            {renderBackdropContent()}
          </div>

          {/* C3. GUEST COLUMN (RIGHT) */}
          <div className="relative w-full">
            <div
              className="flex flex-col items-start w-full"
              style={{ gap: `${CARD_GAP}px` }}
            >
              {guestRows.map((item, idx) => {
                if (!item) {
                  return <div key={`guest-spacer-${idx}`} style={{ height: `${CARD_HEIGHT}px`, width: '100%' }} />;
                }
                const { person, isCenter } = item;
                return (
                  <div
                    key={person.seatId + idx}
                    className="flex items-center justify-start w-full group"
                    style={{ height: `${CARD_HEIGHT}px` }}
                  >
                    {/* LEFT CONNECTOR (LINE + DOT) */}
                    <div className="flex items-center shrink-0 mr-1">
                      <div
                        className="w-3"
                        style={{
                          backgroundColor: isCenter ? guestAccent : '#CBD5E1',
                          height: isCenter ? '2px' : '1px',
                        }}
                      />
                      <div
                        className={`w-1.5 h-1.5 rounded-full ${isCenter ? 'scale-125' : ''}`}
                        style={{ backgroundColor: isCenter ? guestAccent : '#94A3B8' }}
                      />
                    </div>

                    {/* NAME CARD */}
                    <div
                      className={`w-[200px] flex-1 h-full px-3 py-1.5 bg-white border rounded-sm flex flex-col justify-center transition-colors shadow-2xs`}
                      style={{
                        borderColor: isCenter ? guestAccent : `${guestAccent}99`,
                        borderWidth: isCenter ? '2px' : '1px',
                        backgroundColor: isCenter ? `${guestAccent}12` : '#FFFFFF',
                      }}
                    >
                      <div
                        className={`text-[13px] leading-tight truncate font-bold`}
                        style={{ color: isCenter ? guestAccent : '#1a1a1a' }}
                      >
                        {person.name}
                      </div>
                      <div className="text-[11px] leading-tight text-gray-500 truncate mt-0.5">
                        {person.title}
                      </div>
                    </div>

                    {/* OUTSIDE BADGE PILL (RIGHT) */}
                    <div className="ml-2 shrink-0">
                      <div
                        className="w-9 h-7 text-white font-bold text-xs rounded-full flex items-center justify-center shadow-2xs border font-mono"
                        style={{ backgroundColor: guestAccent, borderColor: guestAccent }}
                      >
                        {person.seatId}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* C4. DOOR INDICATOR (FAR RIGHT OUTSIDE GUEST COLUMN) */}
            <div className="absolute -right-28 top-1/2 -translate-y-1/2 flex flex-col items-center shrink-0">
              <div className="relative flex items-center gap-2">
                {/* Curved Movement Path Arrow SVG */}
                <svg width="44" height="64" viewBox="0 0 44 64" fill="none">
                  <path
                    d="M 38 52 C 22 52 10 38 10 16"
                    stroke={hostAccent}
                    strokeWidth="2.5"
                    strokeDasharray="4 3"
                    fill="none"
                  />
                  <path
                    d="M 4 22 L 10 12 L 16 22"
                    fill="none"
                    stroke={hostAccent}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>

                {/* Taller Door Frame SVG */}
                <svg width="36" height="96" viewBox="0 0 36 96" fill="none">
                  <rect x="2" y="2" width="32" height="92" rx="2" stroke="#475569" strokeWidth="3" fill="#F8FAFC" />
                  <rect x="6" y="6" width="24" height="84" rx="1" stroke="#64748B" strokeWidth="1.5" fill="#E2E8F0" />
                  <rect x="9" y="10" width="18" height="34" rx="1" stroke="#94A3B8" strokeWidth="1" fill="#F1F5F9" />
                  <rect x="9" y="48" width="18" height="38" rx="1" stroke="#94A3B8" strokeWidth="1" fill="#F1F5F9" />
                  <circle cx="11" cy="50" r="2.5" fill="#334155" />
                </svg>
              </div>

              <span
                className="text-[11px] font-black tracking-wider uppercase mt-1 px-2.5 py-0.5 rounded shadow-2xs border"
                style={{
                  color: hostAccent,
                  backgroundColor: `${hostAccent}12`,
                  borderColor: `${hostAccent}40`,
                }}
              >
                {door.label || 'CỬA VÀO'}
              </span>
            </div>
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
  );
};

