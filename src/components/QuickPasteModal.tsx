import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardPaste, X, Users, Check, AlertCircle } from 'lucide-react';
import { AppState } from '../types';
import {
  BulkApplyMode,
  applyParsedParticipantsToGroup,
  parseBulkParticipantText,
} from '../utils/bulkTextParser';
import { SeatGroupKey } from '../utils/seatSwap';

interface QuickPasteModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  initialTargetGroup?: SeatGroupKey;
  onApplied?: (targetGroup: SeatGroupKey, count: number, mode: BulkApplyMode) => void;
}

export const QuickPasteModal: React.FC<QuickPasteModalProps> = ({
  isOpen,
  onClose,
  state,
  setState,
  initialTargetGroup = 'host',
  onApplied,
}) => {
  const [targetGroup, setTargetGroup] = useState<SeatGroupKey>(initialTargetGroup);
  const [applyMode, setApplyMode] = useState<BulkApplyMode>('replace');
  const [rawText, setRawText] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const parsedRows = useMemo(() => parseBulkParticipantText(rawText), [rawText]);

  if (!isOpen) return null;

  const currentGroup = state[targetGroup];
  const prefix = currentGroup.prefix || (targetGroup === 'host' ? 'C' : 'K');

  const handleApply = () => {
    if (parsedRows.length === 0) return;

    setState((prev) => ({
      ...prev,
      [targetGroup]: applyParsedParticipantsToGroup(
        prev[targetGroup],
        parsedRows,
        applyMode
      ),
    }));

    onApplied?.(targetGroup, parsedRows.length, applyMode);
    setRawText('');
    onClose();
  };

  return (
    <div
      data-testid="quick-paste-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-paste-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-[#1a1c1e] border border-[#3f4144] rounded-xl shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-4 py-3 bg-[#242629] border-b border-[#2d2f33] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#CC0000]/20 border border-[#CC0000]/50 flex items-center justify-center text-red-400">
              <ClipboardPaste className="w-4 h-4" />
            </div>
            <div>
              <h3 id="quick-paste-modal-title" className="text-sm font-bold text-white">
                Dán nhanh danh sách (Excel / Text)
              </h3>
              <p className="text-[11px] text-[#8e9299]">
                Tự động tách STT, Họ tên, Chức danh và xếp theo thứ tự lễ tân ({prefix}1, {prefix}2, {prefix}3...)
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="quick-paste-close-btn"
            onClick={onClose}
            aria-label="Đóng hộp thoại dán nhanh"
            className="p-1.5 rounded-lg text-[#8e9299] hover:text-white hover:bg-[#2f3237] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 overflow-y-auto custom-scrollbar flex-1">
          {/* Target & Mode Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Target Group */}
            <div className="space-y-1.5">
              <label className="block text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
                Áp dụng cho bên
              </label>
              <div className="grid grid-cols-2 gap-1 bg-[#242629] p-1 rounded-lg border border-[#3f4144]">
                <button
                  type="button"
                  data-testid="quick-paste-target-host"
                  aria-pressed={targetGroup === 'host'}
                  onClick={() => setTargetGroup('host')}
                  className={`py-1.5 px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    targetGroup === 'host'
                      ? 'bg-[#CC0000] text-white shadow-sm'
                      : 'text-[#8e9299] hover:text-white'
                  }`}
                >
                  Chủ nhà ({state.host.prefix || 'C'})
                </button>
                <button
                  type="button"
                  data-testid="quick-paste-target-guest"
                  aria-pressed={targetGroup === 'guest'}
                  onClick={() => setTargetGroup('guest')}
                  className={`py-1.5 px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    targetGroup === 'guest'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-[#8e9299] hover:text-white'
                  }`}
                >
                  Khách ({state.guest.prefix || 'K'})
                </button>
              </div>
            </div>

            {/* Apply Mode */}
            <div className="space-y-1.5">
              <label className="block text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
                Chế độ áp dụng
              </label>
              <div className="grid grid-cols-2 gap-1 bg-[#242629] p-1 rounded-lg border border-[#3f4144]">
                <button
                  type="button"
                  data-testid="quick-paste-mode-replace"
                  aria-pressed={applyMode === 'replace'}
                  onClick={() => setApplyMode('replace')}
                  className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    applyMode === 'replace'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'text-[#8e9299] hover:text-white'
                  }`}
                >
                  Thay thế danh sách
                </button>
                <button
                  type="button"
                  data-testid="quick-paste-mode-fill"
                  aria-pressed={applyMode === 'fill-empty'}
                  onClick={() => setApplyMode('fill-empty')}
                  className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    applyMode === 'fill-empty'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-[#8e9299] hover:text-white'
                  }`}
                >
                  Điền vào ghế trống
                </button>
              </div>
            </div>
          </div>

          {/* Textarea Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="quick-paste-textarea"
                className="block text-[10px] uppercase font-bold tracking-wider text-[#8e9299]"
              >
                Nội dung danh sách (mỗi người một dòng)
              </label>
              <span
                data-testid="quick-paste-preview-count"
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  parsedRows.length > 0
                    ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700/60'
                    : 'bg-[#242629] text-[#8e9299] border border-[#3f4144]'
                }`}
              >
                Nhận diện: {parsedRows.length} người
              </span>
            </div>
            <textarea
              id="quick-paste-textarea"
              data-testid="quick-paste-textarea"
              rows={6}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Copy trực tiếp từ Excel / Google Sheets / Word / Zalo, ví dụ:\n1  Nguyễn Văn A  Giám đốc\n2. Trần Thị B | Phó Giám đốc\n3) Lê Văn C - Trưởng phòng Đối ngoại`}
              className="w-full bg-[#131517] border border-[#3f4144] rounded-lg p-3 text-xs text-white font-mono leading-relaxed focus:outline-none focus:border-[#CC0000] resize-y"
              autoFocus
            />
          </div>

          {/* Realtime Preview Table */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-wider text-[#8e9299]">
              <Users className="w-3.5 h-3.5 text-amber-400" />
              <span>Bảng xem trước dữ liệu tách tự động</span>
            </div>

            {parsedRows.length === 0 ? (
              <div className="p-4 rounded-lg bg-[#242629]/60 border border-dashed border-[#3f4144] text-center text-xs text-[#8e9299] flex flex-col items-center gap-1">
                <AlertCircle className="w-4 h-4 text-[#8e9299]" />
                <span>Dán danh sách vào ô phía trên để xem trước họ tên và chức danh.</span>
              </div>
            ) : (
              <div className="border border-[#3f4144] rounded-lg overflow-hidden bg-[#242629]/60">
                <div className="max-h-48 overflow-y-auto custom-scrollbar">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#242629] text-[10px] uppercase tracking-wider text-[#8e9299] sticky top-0 border-b border-[#3f4144]">
                      <tr>
                        <th className="py-2 px-3 w-14 text-center">#</th>
                        <th className="py-2 px-3">Họ tên</th>
                        <th className="py-2 px-3">Chức danh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2d2f33]">
                      {parsedRows.map((row, idx) => (
                        <tr key={`${idx}-${row.name}`} className="hover:bg-[#2a2d32]/70">
                          <td className="py-1.5 px-3 text-center font-mono text-[11px] font-bold text-amber-400">
                            {idx + 1}
                          </td>
                          <td className="py-1.5 px-3 font-semibold text-white">
                            {row.name}
                          </td>
                          <td className="py-1.5 px-3 text-slate-300">
                            {row.title || <span className="italic text-[#8e9299]">(Trống)</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 bg-[#242629] border-t border-[#2d2f33] flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#8e9299]">
            Giữ nguyên mã ghế ({prefix}1, {prefix}2, {prefix}3...) và tự tạo thêm ghế nếu thiếu.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-[#1a1c1e] hover:bg-[#2a2d32] border border-[#3f4144] text-xs font-medium text-slate-300 transition-colors cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              data-testid="quick-paste-apply-btn"
              disabled={parsedRows.length === 0}
              onClick={handleApply}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#CC0000] hover:bg-[#b30000] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-white shadow-md transition-colors cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Áp dụng ({parsedRows.length})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
