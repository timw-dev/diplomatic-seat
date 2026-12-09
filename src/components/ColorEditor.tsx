import React from 'react';
import { Palette, RotateCcw, Sparkles } from 'lucide-react';
import { ColorState } from '../types';

interface ColorEditorProps {
  colors: ColorState;
  onUpdateColors: (colors: ColorState) => void;
}

export interface ColorPreset {
  id: string;
  name: string;
  description: string;
  colors: ColorState;
}

export const DEFAULT_COLORS: ColorState = {
  hostAccent: '#CC0000',
  guestAccent: '#CC0000',
  titleColor: '#CC0000',
  previewBg: '#FFFFFF',
};

export const OFFICE_COLOR_PRESETS: ColorPreset[] = [
  {
    id: 'formal-reception',
    name: 'Khánh tiết Trang trọng',
    description: 'Đỏ lễ tân & xanh ngoại giao trên nền kem ấm',
    colors: {
      hostAccent: '#B91C1C',
      guestAccent: '#1E3A8A',
      titleColor: '#991B1B',
      previewBg: '#FFFDF9',
    },
  },
  {
    id: 'modern-office',
    name: 'Văn phòng Hiện đại',
    description: 'Xanh navy & ghi xám chuyên nghiệp',
    colors: {
      hostAccent: '#0F4C81',
      guestAccent: '#334155',
      titleColor: '#0F172A',
      previewBg: '#F8FAFC',
    },
  },
  {
    id: 'warm-boardroom',
    name: 'Gỗ ấm Phòng họp',
    description: 'Nâu gỗ óc chó & đá tự nhiên thanh lịch',
    colors: {
      hostAccent: '#8B4513',
      guestAccent: '#475569',
      titleColor: '#5C2D0C',
      previewBg: '#FAF6F0',
    },
  },
];

function isSameColorState(a: ColorState, b: ColorState): boolean {
  return (
    (a.hostAccent || '').toUpperCase() === b.hostAccent.toUpperCase() &&
    (a.guestAccent || '').toUpperCase() === b.guestAccent.toUpperCase() &&
    (a.titleColor || '').toUpperCase() === b.titleColor.toUpperCase() &&
    (a.previewBg || '').toUpperCase() === b.previewBg.toUpperCase()
  );
}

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
          type="button"
          onClick={handleResetColors}
          className="text-[10px] text-[#8e9299] hover:text-red-400 flex items-center gap-1 transition-colors"
          title="Khôi phục màu mặc định"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Mặc định</span>
        </button>
      </div>

      {/* Office Environment Presets */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[10px] text-[#8e9299] uppercase font-bold tracking-wider">
          <Sparkles className="w-3 h-3 text-amber-400" />
          <span>Bộ màu văn phòng thực tế (1 chạm)</span>
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {OFFICE_COLOR_PRESETS.map((preset) => {
            const isActive = isSameColorState(colors, preset.colors);
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`color-preset-${preset.id}`}
                onClick={() => onUpdateColors({ ...preset.colors })}
                className={`flex items-center justify-between p-2 rounded border text-left transition-colors ${
                  isActive
                    ? 'bg-[#2a2d34] border-amber-400/80 text-white'
                    : 'bg-[#242629] border-[#3f4144] text-slate-200 hover:bg-[#2a2d32]'
                }`}
              >
                <div className="min-w-0 pr-2">
                  <div className="font-bold text-xs text-white truncate">{preset.name}</div>
                  <div className="text-[10px] text-[#8e9299] truncate">{preset.description}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/20"
                    style={{ backgroundColor: preset.colors.hostAccent }}
                  />
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/20"
                    style={{ backgroundColor: preset.colors.guestAccent }}
                  />
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-slate-500/50"
                    style={{ backgroundColor: preset.colors.previewBg }}
                  />
                </div>
              </button>
            );
          })}
        </div>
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
              value={colors.guestAccent || '#CC0000'}
              onChange={(e) => handleChange('guestAccent', e.target.value)}
              className="w-8 h-8 rounded border-0 cursor-pointer bg-transparent"
            />
            <span className="font-mono text-[11px] text-gray-300 uppercase w-16 text-right">
              {colors.guestAccent || '#CC0000'}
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
