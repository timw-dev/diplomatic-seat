import React from 'react';
import { HeaderState, DoorState } from '../types';
import { FileText, DoorOpen } from 'lucide-react';

interface HeaderEditorProps {
  header: HeaderState;
  door: DoorState;
  footerNote: string;
  onUpdateHeader: (field: keyof HeaderState, value: string) => void;
  onUpdateDoor: (label: string) => void;
  onUpdateFooterNote: (value: string) => void;
}

export const HeaderEditor: React.FC<HeaderEditorProps> = ({
  header,
  door,
  footerNote,
  onUpdateHeader,
  onUpdateDoor,
  onUpdateFooterNote,
}) => {
  return (
    <div className="space-y-4 text-slate-200">
      <div className="flex items-center gap-2 text-red-500 font-bold text-xs uppercase tracking-wider border-b border-[#2d2f33] pb-2">
        <FileText className="w-4 h-4" />
        <span>Tiêu Đề & Nguồn Tin (Header & Footer)</span>
      </div>

      <div className="space-y-3 text-xs">
        <div>
          <label className="block text-[#8e9299] mb-1 text-[10px] uppercase font-bold tracking-wider">Dòng 1 (TIÊU ĐỀ CHÍNH)</label>
          <input
            type="text"
            value={header.line1}
            onChange={(e) => onUpdateHeader('line1', e.target.value)}
            className="w-full bg-[#242629] border border-[#3f4144] rounded p-2 text-xs text-white focus:outline-none focus:border-[#CC0000] font-bold"
            placeholder="VD: SƠ ĐỒ CHỖ NGỒI DỰ KIẾN"
          />
        </div>

        <div>
          <label className="block text-[#8e9299] mb-1 text-[10px] uppercase font-bold tracking-wider">Dòng 2 (TÊN CUỘC HỌP)</label>
          <input
            type="text"
            value={header.line2}
            onChange={(e) => onUpdateHeader('line2', e.target.value)}
            className="w-full bg-[#242629] border border-[#3f4144] rounded p-2 text-xs text-white focus:outline-none focus:border-[#CC0000]"
            placeholder="VD: ĐOÀN ĐỐI TÁC LÀM VIỆC VỚI ĐƠN VỊ CHỦ TRÌ"
          />
        </div>

        <div>
          <label className="block text-[#8e9299] mb-1 text-[10px] uppercase font-bold tracking-wider">Dòng 3 (THỜI GIAN / ĐỊA ĐIỂM)</label>
          <input
            type="text"
            value={header.line3}
            onChange={(e) => onUpdateHeader('line3', e.target.value)}
            className="w-full bg-[#242629] border border-[#3f4144] rounded p-2 text-xs text-white focus:outline-none focus:border-[#CC0000]"
            placeholder="VD: Sáng 15/08 • Phòng họp A • Cửa vào bên phải"
          />
        </div>

        <div>
          <label className="block text-[#8e9299] mb-1 text-[10px] uppercase font-bold tracking-wider">Dòng 4 (NHÃN PHỤ)</label>
          <input
            type="text"
            value={header.line4}
            onChange={(e) => onUpdateHeader('line4', e.target.value)}
            className="w-full bg-[#242629] border border-[#3f4144] rounded p-2 text-xs text-white focus:outline-none focus:border-[#CC0000]"
            placeholder="VD: Bản dự kiến – thành phần dự kiến"
          />
        </div>

        <div>
          <label className="block text-[#8e9299] mb-1 text-[10px] uppercase font-bold tracking-wider">CHÚ THÍCH CHÂN SƠ ĐỒ</label>
          <textarea
            rows={2}
            value={footerNote}
            onChange={(e) => onUpdateFooterNote(e.target.value)}
            className="w-full bg-[#242629] border border-[#3f4144] rounded p-2 text-xs text-white focus:outline-none focus:border-[#CC0000] resize-none"
            placeholder="VD: Nguyên tắc xếp chỗ: C1 ↔ K1 là trục chính..."
          />
        </div>

        <div>
          <label className="block text-[#8e9299] mb-1 text-[10px] uppercase font-bold tracking-wider flex items-center gap-1">
            <DoorOpen className="w-3.5 h-3.5 text-amber-400" />
            <span>NHÃN CỬA VÀO</span>
          </label>
          <input
            type="text"
            value={door.label}
            onChange={(e) => onUpdateDoor(e.target.value)}
            className="w-full bg-[#242629] border border-[#3f4144] rounded p-2 text-xs text-white focus:outline-none focus:border-[#CC0000]"
            placeholder="VD: CỬA VÀO"
          />
        </div>
      </div>
    </div>
  );
};
