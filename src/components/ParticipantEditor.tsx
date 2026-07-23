import React from 'react';
import { GroupState, SeatPerson } from '../types';
import { Users, Plus, Trash2, Crown } from 'lucide-react';

interface ParticipantEditorProps {
  title: string;
  isHost: boolean;
  group: GroupState;
  onUpdateGroup: (updatedGroup: GroupState) => void;
}

export const ParticipantEditor: React.FC<ParticipantEditorProps> = ({
  title,
  isHost,
  group,
  onUpdateGroup,
}) => {
  const badgeBg = isHost ? 'bg-red-600' : 'bg-slate-800';

  const updateColumnLabel = (label: string) => {
    onUpdateGroup({ ...group, columnLabel: label });
  };

  const updatePrefix = (prefix: string) => {
    onUpdateGroup({ ...group, prefix });
  };

  const updateCenterPerson = (field: keyof SeatPerson, val: string) => {
    onUpdateGroup({
      ...group,
      center: { ...group.center, [field]: val },
    });
  };

  // Helper to update item in array
  const updateSeatItem = (
    listName: 'leftSeats' | 'rightSeats',
    index: number,
    field: keyof SeatPerson,
    val: string
  ) => {
    const list = [...group[listName]];
    list[index] = { ...list[index], [field]: val };
    onUpdateGroup({ ...group, [listName]: list });
  };

  // Helper to delete item
  const deleteSeatItem = (listName: 'leftSeats' | 'rightSeats', index: number) => {
    const list = group[listName].filter((_, i) => i !== index);
    onUpdateGroup({ ...group, [listName]: list });
  };

  // Add new odd seat to leftSeats
  const addLeftSeat = () => {
    const existingOdds = group.leftSeats
      .map((s) => parseInt(s.seatId.replace(/\D/g, ''), 10))
      .filter((num) => !isNaN(num) && num % 2 === 1);
    
    const maxOdd = existingOdds.length > 0 ? Math.max(...existingOdds) : 1;
    const nextOdd = maxOdd + 2;
    const newSeatId = `${group.prefix}${nextOdd}`;

    const newPerson: SeatPerson = {
      seatId: newSeatId,
      name: 'Người Mới',
      title: 'Chức Danh / Vị Trí',
    };

    onUpdateGroup({
      ...group,
      leftSeats: [...group.leftSeats, newPerson],
    });
  };

  // Add new even seat to rightSeats
  const addRightSeat = () => {
    const existingEvens = group.rightSeats
      .map((s) => parseInt(s.seatId.replace(/\D/g, ''), 10))
      .filter((num) => !isNaN(num) && num % 2 === 0);

    const maxEven = existingEvens.length > 0 ? Math.max(...existingEvens) : 0;
    const nextEven = maxEven + 2;
    const newSeatId = `${group.prefix}${nextEven}`;

    const newPerson: SeatPerson = {
      seatId: newSeatId,
      name: 'Người Mới',
      title: 'Chức Danh / Vị Trí',
    };

    onUpdateGroup({
      ...group,
      rightSeats: [...group.rightSeats, newPerson],
    });
  };

  return (
    <div className="space-y-4 text-slate-200">
      <div className="flex items-center gap-2 text-red-500 font-bold text-xs uppercase tracking-wider border-b border-[#2d2f33] pb-2">
        <Users className="w-4 h-4" />
        <span>{title}</span>
      </div>

      <div className="space-y-3 text-xs">
        {/* Column Label & Prefix */}
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label className="block text-[#8e9299] mb-1 text-[10px] uppercase font-bold tracking-wider">Tên Cột / Đoàn</label>
            <input
              type="text"
              value={group.columnLabel}
              onChange={(e) => updateColumnLabel(e.target.value)}
              className="w-full bg-[#242629] border border-[#3f4144] rounded p-2 text-xs text-white focus:outline-none focus:border-[#CC0000] font-bold"
            />
          </div>
          <div>
            <label className="block text-[#8e9299] mb-1 text-[10px] uppercase font-bold tracking-wider">Tiền tố</label>
            <input
              type="text"
              value={group.prefix}
              onChange={(e) => updatePrefix(e.target.value)}
              className="w-full bg-[#242629] border border-[#3f4144] rounded p-2 text-xs text-white focus:outline-none focus:border-[#CC0000] text-center font-mono uppercase"
            />
          </div>
        </div>

        {/* Center Leader (Trưởng đoàn - C1/K1) */}
        <div className="p-2.5 bg-[#242629] border border-[#CC0000]/60 rounded-md space-y-2">
          <div className="flex items-center gap-1.5 text-amber-400 font-bold text-[10px] uppercase tracking-wider">
            <Crown className="w-3.5 h-3.5" />
            <span>Trưởng Đoàn / Vị Trí Trung Tâm (Trục chính)</span>
          </div>
          <div className="grid grid-cols-[60px_1fr_1fr] gap-1.5">
            <input
              type="text"
              value={group.center.seatId}
              onChange={(e) => updateCenterPerson('seatId', e.target.value)}
              className={`w-full ${badgeBg} text-white font-bold text-center rounded px-1 py-1 font-mono`}
              placeholder="C1"
            />
            <input
              type="text"
              value={group.center.name}
              onChange={(e) => updateCenterPerson('name', e.target.value)}
              className="w-full bg-[#1a1c1e] border border-[#3f4144] rounded px-2 py-1 text-white font-semibold"
              placeholder="Họ và Tên"
            />
            <input
              type="text"
              value={group.center.title}
              onChange={(e) => updateCenterPerson('title', e.target.value)}
              className="w-full bg-[#1a1c1e] border border-[#3f4144] rounded px-2 py-1 text-[#8e9299]"
              placeholder="Chức danh"
            />
          </div>
        </div>

        {/* Left Seats (Odd numbers: C3, C5, C7...) */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-[#8e9299] font-bold text-[10px] uppercase tracking-wider">
            <span>Dãy bên trái (Số Lẻ: {group.prefix}3, {group.prefix}5, {group.prefix}7...)</span>
            <button
              onClick={addLeftSeat}
              className="flex items-center gap-1 bg-[#242629] hover:bg-[#2a2d32] text-red-500 hover:text-red-400 px-2 py-0.5 rounded text-[10px] transition-colors border border-[#3f4144]"
            >
              <Plus className="w-3 h-3" />
              <span>Thêm vị trí lẻ</span>
            </button>
          </div>

          <div className="space-y-1.5">
            {group.leftSeats.map((person, idx) => (
              <div key={idx} className="grid grid-cols-[55px_1fr_1fr_28px] gap-1.5 items-center">
                <input
                  type="text"
                  value={person.seatId}
                  onChange={(e) => updateSeatItem('leftSeats', idx, 'seatId', e.target.value)}
                  className="w-full bg-[#242629] text-red-400 font-bold text-center rounded px-1 py-1 font-mono border border-[#3f4144]"
                />
                <input
                  type="text"
                  value={person.name}
                  onChange={(e) => updateSeatItem('leftSeats', idx, 'name', e.target.value)}
                  className="w-full bg-[#242629] border border-[#3f4144] rounded px-2 py-1 text-white"
                  placeholder="Họ tên"
                />
                <input
                  type="text"
                  value={person.title}
                  onChange={(e) => updateSeatItem('leftSeats', idx, 'title', e.target.value)}
                  className="w-full bg-[#242629] border border-[#3f4144] rounded px-2 py-1 text-[#8e9299]"
                  placeholder="Chức danh"
                />
                <button
                  onClick={() => deleteSeatItem('leftSeats', idx)}
                  className="p-1 text-[#8e9299] hover:text-red-400 hover:bg-[#2a2d32] rounded transition-colors flex items-center justify-center"
                  title="Xóa vị trí này"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {group.leftSeats.length === 0 && (
              <div className="text-[#8e9299] italic text-[11px] py-1 text-center">Chưa có vị trí bên trái</div>
            )}
          </div>
        </div>

        {/* Right Seats (Even numbers: C2, C4, C6...) */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between text-[#8e9299] font-bold text-[10px] uppercase tracking-wider">
            <span>Dãy bên phải (Số Chẵn: {group.prefix}2, {group.prefix}4, {group.prefix}6...)</span>
            <button
              onClick={addRightSeat}
              className="flex items-center gap-1 bg-[#242629] hover:bg-[#2a2d32] text-red-500 hover:text-red-400 px-2 py-0.5 rounded text-[10px] transition-colors border border-[#3f4144]"
            >
              <Plus className="w-3 h-3" />
              <span>Thêm vị trí chẵn</span>
            </button>
          </div>

          <div className="space-y-1.5">
            {group.rightSeats.map((person, idx) => (
              <div key={idx} className="grid grid-cols-[55px_1fr_1fr_28px] gap-1.5 items-center">
                <input
                  type="text"
                  value={person.seatId}
                  onChange={(e) => updateSeatItem('rightSeats', idx, 'seatId', e.target.value)}
                  className="w-full bg-[#242629] text-red-400 font-bold text-center rounded px-1 py-1 font-mono border border-[#3f4144]"
                />
                <input
                  type="text"
                  value={person.name}
                  onChange={(e) => updateSeatItem('rightSeats', idx, 'name', e.target.value)}
                  className="w-full bg-[#242629] border border-[#3f4144] rounded px-2 py-1 text-white"
                  placeholder="Họ tên"
                />
                <input
                  type="text"
                  value={person.title}
                  onChange={(e) => updateSeatItem('rightSeats', idx, 'title', e.target.value)}
                  className="w-full bg-[#242629] border border-[#3f4144] rounded px-2 py-1 text-[#8e9299]"
                  placeholder="Chức danh"
                />
                <button
                  onClick={() => deleteSeatItem('rightSeats', idx)}
                  className="p-1 text-[#8e9299] hover:text-red-400 hover:bg-[#2a2d32] rounded transition-colors flex items-center justify-center"
                  title="Xóa vị trí này"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {group.rightSeats.length === 0 && (
              <div className="text-[#8e9299] italic text-[11px] py-1 text-center">Chưa có vị trí bên phải</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
