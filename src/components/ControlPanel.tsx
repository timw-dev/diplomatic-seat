import React, { useState } from 'react';
import { AppState, HeaderState, GroupState, BackdropState } from '../types';
import { HeaderEditor } from './HeaderEditor';
import { ParticipantEditor } from './ParticipantEditor';
import { BackdropEditor } from './BackdropEditor';
import { ColorEditor } from './ColorEditor';
import { INITIAL_STATE } from '../constants';
import { toPng } from 'html-to-image';
import {
  Download,
  RotateCcw,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Sliders,
  FileText,
  Users,
  Layout,
  Palette,
  Sparkles,
  Check,
} from 'lucide-react';

interface ControlPanelProps {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  previewRef: React.RefObject<HTMLDivElement | null>;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  state,
  setState,
  previewRef,
}) => {
  const [openSection, setOpenSection] = useState<string>('header');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportSuccess, setExportSuccess] = useState<boolean>(false);

  const toggleSection = (section: string) => {
    setOpenSection((prev) => (prev === section ? '' : section));
  };

  // Handlers
  const handleUpdateHeader = (field: keyof HeaderState, value: string) => {
    setState((prev) => ({
      ...prev,
      header: { ...prev.header, [field]: value },
    }));
  };

  const handleUpdateDoor = (label: string) => {
    setState((prev) => ({
      ...prev,
      door: { label },
    }));
  };

  const handleUpdateFooterNote = (footerNote: string) => {
    setState((prev) => ({ ...prev, footerNote }));
  };

  const handleUpdateHost = (host: GroupState) => {
    setState((prev) => ({ ...prev, host }));
  };

  const handleUpdateGuest = (guest: GroupState) => {
    setState((prev) => ({ ...prev, guest }));
  };

  const handleUpdateBackdrop = (backdrop: BackdropState) => {
    setState((prev) => ({ ...prev, backdrop }));
  };

  const handleUpdateColors = (colors: any) => {
    setState((prev) => ({ ...prev, colors }));
  };

  const handleResetDefault = () => {
    if (window.confirm('Khôi phục dữ liệu mẫu ban đầu?')) {
      setState(INITIAL_STATE);
    }
  };

  const handleSwapHostGuest = () => {
    setState((prev) => ({
      ...prev,
      host: { ...prev.guest, columnLabel: `${prev.guest.columnLabel} (CHỦ NHÀ)` },
      guest: { ...prev.host, columnLabel: `${prev.host.columnLabel} (KHÁCH)` },
    }));
  };

  const handleExportPNG = async () => {
    if (!previewRef.current) return;
    setIsExporting(true);
    setExportSuccess(false);

    try {
      // Small delay to ensure rendering is complete
      await new Promise((res) => setTimeout(res, 100));

      const dataUrl = await toPng(previewRef.current, {
        quality: 1,
        pixelRatio: 2.5, // High DPI capture
        cacheBust: true,
      });

      const link = document.createElement('a');
      link.download = 'so-do-cho-ngoi.png';
      link.href = dataUrl;
      link.click();

      setExportSuccess(true);
      setTimeout(() => setExportSuccess(false), 3000);
    } catch (err) {
      console.error('Lỗi khi xuất sơ đồ PNG:', err);
      alert('Không thể xuất file PNG. Vui lòng thử lại.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="w-full h-full bg-[#1a1c1e] text-slate-100 flex flex-col border-r border-[#2d2f33] shadow-2xl overflow-hidden font-sans">
      {/* Sidebar Header */}
      <div className="p-4 bg-[#242629] border-b border-[#2d2f33] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#CC0000] flex items-center justify-center font-black text-white text-sm shadow-md">
            C1
          </div>
          <div>
            <h2 className="font-bold text-sm tracking-wide text-white">Quản Lý Sơ Đồ Chỗ Ngồi</h2>
            <p className="text-[10px] text-[#8e9299] uppercase tracking-widest">DIPLOMATIC SEATING CHART v1.0</p>
          </div>
        </div>

        <button
          onClick={handleResetDefault}
          className="p-1.5 text-[#8e9299] hover:text-red-400 hover:bg-[#2a2d32] rounded transition-colors"
          title="Khôi phục mặc định"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Accordion Sections Container */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
        {/* Section 1: Header & Footer */}
        <div className="bg-[#242629] border border-[#2d2f33] rounded-lg overflow-hidden shadow-xs">
          <button
            onClick={() => toggleSection('header')}
            className="w-full p-3 bg-[#242629] hover:bg-[#2a2d32] flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center gap-2 font-bold text-xs text-slate-200">
              <FileText className="w-4 h-4 text-red-500" />
              <span>1. Tiêu Đề & Thông Tin Chung</span>
            </div>
            {openSection === 'header' ? (
              <ChevronUp className="w-4 h-4 text-[#8e9299]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#8e9299]" />
            )}
          </button>
          {openSection === 'header' && (
            <div className="p-3 bg-[#1a1c1e] border-t border-[#2d2f33]">
              <HeaderEditor
                header={state.header}
                door={state.door}
                footerNote={state.footerNote}
                onUpdateHeader={handleUpdateHeader}
                onUpdateDoor={handleUpdateDoor}
                onUpdateFooterNote={handleUpdateFooterNote}
              />
            </div>
          )}
        </div>

        {/* Section 2: Host Participants */}
        <div className="bg-[#242629] border border-[#2d2f33] rounded-lg overflow-hidden shadow-xs">
          <button
            onClick={() => toggleSection('host')}
            className="w-full p-3 bg-[#242629] hover:bg-[#2a2d32] flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center gap-2 font-bold text-xs text-slate-200">
              <Users className="w-4 h-4 text-red-500" />
              <span>2. Thành Phần Bên Chủ Nhà (VIETTEL)</span>
            </div>
            {openSection === 'host' ? (
              <ChevronUp className="w-4 h-4 text-[#8e9299]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#8e9299]" />
            )}
          </button>
          {openSection === 'host' && (
            <div className="p-3 bg-[#1a1c1e] border-t border-[#2d2f33]">
              <ParticipantEditor
                title="Bên Chủ Nhà (Host)"
                isHost={true}
                group={state.host}
                onUpdateGroup={handleUpdateHost}
              />
            </div>
          )}
        </div>

        {/* Section 3: Guest Participants */}
        <div className="bg-[#242629] border border-[#2d2f33] rounded-lg overflow-hidden shadow-xs">
          <button
            onClick={() => toggleSection('guest')}
            className="w-full p-3 bg-[#242629] hover:bg-[#2a2d32] flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center gap-2 font-bold text-xs text-slate-200">
              <Users className="w-4 h-4 text-blue-400" />
              <span>3. Thành Phần Bên Khách (QUALCOMM)</span>
            </div>
            {openSection === 'guest' ? (
              <ChevronUp className="w-4 h-4 text-[#8e9299]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#8e9299]" />
            )}
          </button>
          {openSection === 'guest' && (
            <div className="p-3 bg-[#1a1c1e] border-t border-[#2d2f33]">
              <ParticipantEditor
                title="Bên Khách (Guest)"
                isHost={false}
                group={state.guest}
                onUpdateGroup={handleUpdateGuest}
              />
            </div>
          )}
        </div>

        {/* Section 4: Backdrop / Center Table */}
        <div className="bg-[#242629] border border-[#2d2f33] rounded-lg overflow-hidden shadow-xs">
          <button
            onClick={() => toggleSection('backdrop')}
            className="w-full p-3 bg-[#242629] hover:bg-[#2a2d32] flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center gap-2 font-bold text-xs text-slate-200">
              <Layout className="w-4 h-4 text-amber-400" />
              <span>4. Trang Trí Bàn Giữa (Backdrop)</span>
            </div>
            {openSection === 'backdrop' ? (
              <ChevronUp className="w-4 h-4 text-[#8e9299]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#8e9299]" />
            )}
          </button>
          {openSection === 'backdrop' && (
            <div className="p-3 bg-[#1a1c1e] border-t border-[#2d2f33]">
              <BackdropEditor
                backdrop={state.backdrop}
                onUpdateBackdrop={handleUpdateBackdrop}
              />
            </div>
          )}
        </div>

        {/* Section 5: Colors */}
        <div className="bg-[#242629] border border-[#2d2f33] rounded-lg overflow-hidden shadow-xs">
          <button
            onClick={() => toggleSection('colors')}
            className="w-full p-3 bg-[#242629] hover:bg-[#2a2d32] flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center gap-2 font-bold text-xs text-slate-200">
              <Palette className="w-4 h-4 text-purple-400" />
              <span>5. Tùy Chỉnh Màu Sắc (Colors)</span>
            </div>
            {openSection === 'colors' ? (
              <ChevronUp className="w-4 h-4 text-[#8e9299]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#8e9299]" />
            )}
          </button>
          {openSection === 'colors' && (
            <div className="p-3 bg-[#1a1c1e] border-t border-[#2d2f33]">
              <ColorEditor
                colors={state.colors || {
                  hostAccent: '#CC0000',
                  guestAccent: '#1A3A6E',
                  titleColor: '#CC0000',
                  previewBg: '#FFFFFF',
                }}
                onUpdateColors={handleUpdateColors}
              />
            </div>
          )}
        </div>

        {/* Quick Utility Tools */}
        <div className="pt-2 flex items-center justify-between">
          <button
            onClick={handleSwapHostGuest}
            className="flex items-center gap-1.5 text-xs text-slate-300 bg-[#242629] hover:bg-[#2a2d32] border border-[#3f4144] px-3 py-1.5 rounded transition-colors"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-red-500" />
            <span>Đổi vị trí Chủ ↔ Khách</span>
          </button>
        </div>
      </div>

      {/* Export Footer */}
      <div className="p-4 bg-[#242629] border-t border-[#2d2f33] shrink-0 space-y-2">
        <button
          onClick={handleExportPNG}
          disabled={isExporting}
          className={`w-full py-3 px-4 rounded-lg font-bold text-sm shadow-lg flex items-center justify-center gap-2 transition-all ${
            exportSuccess
              ? 'bg-emerald-600 text-white'
              : 'bg-[#CC0000] hover:bg-[#b30000] active:scale-[0.99] text-white'
          } disabled:opacity-50 disabled:cursor-not-allowed`}
        >
          {isExporting ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Đang tạo ảnh PNG...</span>
            </>
          ) : exportSuccess ? (
            <>
              <Check className="w-5 h-5" />
              <span>Đã tải xuống sơ đồ!</span>
            </>
          ) : (
            <>
              <Download className="w-5 h-5" />
              <span>📥 Tải xuống PNG</span>
            </>
          )}
        </button>

        <p className="text-[10px] text-[#8e9299] text-center">
          Xuất hình ảnh độ phân giải cao phục vụ in ấn & báo cáo
        </p>
      </div>
    </div>
  );
};
