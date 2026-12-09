import React from 'react';
import { BackdropState, BackdropType } from '../types';
import { Layout, Upload, Flower2, Armchair, Projector, Image } from 'lucide-react';

interface BackdropEditorProps {
  backdrop: BackdropState;
  onUpdateBackdrop: (updatedBackdrop: BackdropState) => void;
  showSeatChairs?: boolean;
  onToggleSeatChairs?: (show: boolean) => void;
}

export const BackdropEditor: React.FC<BackdropEditorProps> = ({
  backdrop,
  onUpdateBackdrop,
  showSeatChairs = false,
  onToggleSeatChairs,
}) => {
  const handleTypeChange = (type: BackdropType) => {
    onUpdateBackdrop({ ...backdrop, type });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target?.result as string;
        onUpdateBackdrop({
          type: 'custom',
          customImageDataUrl: dataUrl,
        });
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="space-y-4 text-slate-200">
      <div className="flex items-center gap-2 text-red-500 font-bold text-xs uppercase tracking-wider border-b border-[#2d2f33] pb-2">
        <Layout className="w-4 h-4" />
        <span>Trang Trí Bàn Giữa / Phông Nền (Backdrop)</span>
      </div>

      <div className="space-y-3 text-xs">
        <label className="block text-[#8e9299] text-[10px] uppercase font-bold tracking-wider">Lựa chọn trang trí bàn khánh tiết:</label>

        <div className="grid grid-cols-2 gap-2">
          {/* Option 1: Flower */}
          <button
            type="button"
            onClick={() => handleTypeChange('flower')}
            className={`flex items-center gap-2 p-2.5 rounded border transition-all text-left ${
              backdrop.type === 'flower'
                ? 'bg-[#242629] border-[#CC0000] text-white shadow-xs'
                : 'bg-[#242629] border-[#3f4144] text-[#8e9299] hover:bg-[#2a2d32]'
            }`}
          >
            <Flower2 className="w-4 h-4 text-pink-400 shrink-0" />
            <div>
              <div className="font-bold text-xs text-white">🌸 Lẵng Hoa</div>
              <div className="text-[10px] text-[#8e9299]">Mặc định sang trọng</div>
            </div>
          </button>

          {/* Option 2: Table/Chairs */}
          <button
            type="button"
            onClick={() => handleTypeChange('table')}
            className={`flex items-center gap-2 p-2.5 rounded border transition-all text-left ${
              backdrop.type === 'table'
                ? 'bg-[#242629] border-[#CC0000] text-white shadow-xs'
                : 'bg-[#242629] border-[#3f4144] text-[#8e9299] hover:bg-[#2a2d32]'
            }`}
          >
            <Armchair className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <div className="font-bold text-xs text-white">🪑 Bàn Khánh Tiết</div>
              <div className="text-[10px] text-[#8e9299]">Sơ đồ biểu tượng ghế</div>
            </div>
          </button>

          {/* Option 3: Projector */}
          <button
            type="button"
            onClick={() => handleTypeChange('projector')}
            className={`flex items-center gap-2 p-2.5 rounded border transition-all text-left ${
              backdrop.type === 'projector'
                ? 'bg-[#242629] border-[#CC0000] text-white shadow-xs'
                : 'bg-[#242629] border-[#3f4144] text-[#8e9299] hover:bg-[#2a2d32]'
            }`}
          >
            <Projector className="w-4 h-4 text-blue-400 shrink-0" />
            <div>
              <div className="font-bold text-xs text-white">📽 Màn Chiếu</div>
              <div className="text-[10px] text-[#8e9299]">Màn hình thuyết trình</div>
            </div>
          </button>

          {/* Option 4: Custom upload */}
          <button
            type="button"
            onClick={() => handleTypeChange('custom')}
            className={`flex items-center gap-2 p-2.5 rounded border transition-all text-left ${
              backdrop.type === 'custom'
                ? 'bg-[#242629] border-[#CC0000] text-white shadow-xs'
                : 'bg-[#242629] border-[#3f4144] text-[#8e9299] hover:bg-[#2a2d32]'
            }`}
          >
            <Image className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <div className="font-bold text-xs text-white">📤 Tải Ảnh Lên</div>
              <div className="text-[10px] text-[#8e9299]">Tùy chọn logo/hình ảnh</div>
            </div>
          </button>
        </div>

        {/* Flower Count Input */}
        {backdrop.type === 'flower' && (
          <div className="pt-2 bg-[#242629] p-2.5 rounded border border-[#3f4144] space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-white font-bold text-xs">Số lượng lẵng hoa (Flowers):</label>
              <span className="font-mono font-bold text-red-400 bg-[#1a1c1e] px-2 py-0.5 rounded text-xs">
                {backdrop.flowerCount || 3}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={9}
                value={backdrop.flowerCount || 3}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(9, parseInt(e.target.value) || 1));
                  onUpdateBackdrop({ ...backdrop, flowerCount: val });
                }}
                className="w-20 bg-[#1a1c1e] border border-[#3f4144] rounded px-2 py-1 text-white font-mono text-center text-xs focus:outline-none focus:border-[#CC0000]"
              />
              <div className="flex gap-1 flex-1 overflow-x-auto custom-scrollbar pb-0.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onUpdateBackdrop({ ...backdrop, flowerCount: n })}
                    className={`px-2 py-1 text-[10px] rounded font-mono font-bold transition-colors ${
                      (backdrop.flowerCount || 3) === n
                        ? 'bg-[#CC0000] text-white'
                        : 'bg-[#1a1c1e] text-[#8e9299] hover:bg-[#2a2d32]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        {backdrop.type === 'custom' && (
          <div className="pt-2">
            <label className="block text-[#8e9299] mb-1 text-[10px] uppercase font-bold tracking-wider">Tải lên file ảnh (PNG, JPG, SVG):</label>
            <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-[#3f4144] hover:border-[#CC0000] bg-[#242629] rounded-lg cursor-pointer transition-colors group">
              <Upload className="w-6 h-6 text-[#8e9299] group-hover:text-red-400 mb-1" />
              <span className="text-xs text-slate-300 font-medium">Nhấp vào đây để chọn tệp</span>
              <span className="text-[10px] text-[#8e9299] mt-0.5">Hỗ trợ SVG, PNG, JPG (Dưới 5MB)</span>
              <input
                type="file"
                accept=".svg,.png,.jpg,.jpeg"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            {backdrop.customImageDataUrl && (
              <div className="mt-2 flex items-center justify-between bg-[#242629] p-2 rounded border border-[#3f4144]">
                <span className="text-[11px] text-emerald-400 font-medium truncate max-w-[200px]">
                  ✓ Đã tải ảnh lên thành công
                </span>
                <button
                  onClick={() => onUpdateBackdrop({ ...backdrop, customImageDataUrl: null })}
                  className="text-[10px] text-[#8e9299] hover:text-red-400 underline"
                >
                  Xóa ảnh
                </button>
              </div>
            )}
          </div>
        )}
        {/* Toggle Seat Chair Icons beside Nameplates */}
        {onToggleSeatChairs && (
          <div className="pt-2 border-t border-[#2d2f33]">
            <label className="flex items-center justify-between gap-3 bg-[#242629] hover:bg-[#2a2d32] border border-[#3f4144] rounded-md px-3 py-2 cursor-pointer transition-colors">
              <div className="flex items-center gap-2 min-w-0">
                <Armchair className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <div className="font-bold text-xs text-white">
                    Hiển thị icon ghế cạnh thẻ tên
                  </div>
                  <div className="text-[10px] text-[#8e9299]">
                    Tắt để thẻ tên rộng rãi hơn
                  </div>
                </div>
              </div>
              <span className="relative inline-flex items-center shrink-0">
                <input
                  type="checkbox"
                  data-testid="toggle-show-seat-chairs"
                  checked={showSeatChairs}
                  onChange={(e) => onToggleSeatChairs(e.target.checked)}
                  className="sr-only peer"
                />
                <span className="w-9 h-5 bg-[#1a1c1e] border border-[#3f4144] rounded-full peer-checked:bg-[#CC0000] peer-checked:border-[#CC0000] transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4" />
              </span>
            </label>
          </div>
        )}
      </div>
    </div>
  );
};
