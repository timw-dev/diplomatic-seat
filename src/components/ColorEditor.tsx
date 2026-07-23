import React from 'react';
import { Palette, RotateCcw } from 'lucide-react';
import { ColorState } from '../types';

interface ColorEditorProps {
  colors: ColorState;
  onUpdateColors: (colors: ColorState) => void;
}

export const DEFAULT_COLORS: ColorState = {
  hostAccent: '#CC0000',
  guestAccent: '#1A3A6E',
  titleColor: '#CC0000',
  previewBg: '#FFFFFF',
};

export const ColorEditor: React.FC<ColorEditorProps> = ({ colors, onUpdateColors }) => {
  const handleChange = (key: keyof ColorState, value: string) => {
    onUpdateColors({
      ...colors,
      [key]: value,
    });
  };

  const handleResetColors = () => {
    onUpdateColors(DEFAULT_COLORS);
  };

  return (
    <div className="space-y-4 text-slate-200">
      <div className="flex items-center justify-between border-b border-[#2d2f33] pb-2">
        <div className="flex items-center gap-2 text-red-500 font-bold text-xs uppercase tracking-wider">
          <Palette className="w-4 h-4" />
          <span>Tùy Chỉnh Màu Sắc (Colors)</span>
        </div>
        <button
          onClick={handleResetColors}
          className="text-[10px] text-[#8e9299] hover:text-red-400 flex items-center gap-1 transition-colors"
          title="Khôi phục màu mặc định"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Mặc định</span>
        </button>
      </div>

      <div className="space-y-3 text-xs">
        {/* Host Accent Color */}
        <div className="flex items-center justify-between bg-[#242629] p-2 rounded border border-[#3f4144]">
          <div>
            <div className="font-bold text-xs text-white">Màu bên Chủ nhà (Host)</div>
            <div className="text-[10px] text-[#8e9299]">Header, viền thẻ & thẻ C1</div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={colors.hostAccent || '#CC0000'}
              onChange={(e) => handleChange('hostAccent', e.target.value)}
              className="w-8 h-8 rounded border-0 cursor-pointer bg-transparent"
            />
            <span className="font-mono text-[11px] text-gray-300 uppercase w-16 text-right">
              {colors.hostAccent || '#CC0000'}
            </span>
          </div>
        </div>

        {/* Guest Accent Color */}
        <div className="flex items-center justify-between bg-[#242629] p-2 rounded border border-[#3f4144]">
          <div>
            <div className="font-bold text-xs text-white">Màu bên Khách (Guest)</div>
            <div className="text-[10px] text-[#8e9299]">Header, viền thẻ & thẻ K1</div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={colors.guestAccent || '#1A3A6E'}
              onChange={(e) => handleChange('guestAccent', e.target.value)}
              className="w-8 h-8 rounded border-0 cursor-pointer bg-transparent"
            />
            <span className="font-mono text-[11px] text-gray-300 uppercase w-16 text-right">
              {colors.guestAccent || '#1A3A6E'}
            </span>
          </div>
        </div>

        {/* Title Color */}
        <div className="flex items-center justify-between bg-[#242629] p-2 rounded border border-[#3f4144]">
          <div>
            <div className="font-bold text-xs text-white">Màu Tiêu Đề Chính</div>
            <div className="text-[10px] text-[#8e9299]">Tiêu đề Dòng 1 (Sơ đồ...)</div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={colors.titleColor || '#CC0000'}
              onChange={(e) => handleChange('titleColor', e.target.value)}
              className="w-8 h-8 rounded border-0 cursor-pointer bg-transparent"
            />
            <span className="font-mono text-[11px] text-gray-300 uppercase w-16 text-right">
              {colors.titleColor || '#CC0000'}
            </span>
          </div>
        </div>

        {/* Preview Background Color */}
        <div className="flex items-center justify-between bg-[#242629] p-2 rounded border border-[#3f4144]">
          <div>
            <div className="font-bold text-xs text-white">Màu Nền Khung Sơ Đồ</div>
            <div className="text-[10px] text-[#8e9299]">Nền giấy in/trình chiếu</div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={colors.previewBg || '#FFFFFF'}
              onChange={(e) => handleChange('previewBg', e.target.value)}
              className="w-8 h-8 rounded border-0 cursor-pointer bg-transparent"
            />
            <span className="font-mono text-[11px] text-gray-300 uppercase w-16 text-right">
              {colors.previewBg || '#FFFFFF'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
