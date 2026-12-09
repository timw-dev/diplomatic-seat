export interface SeatPerson {
  seatId: string;
  name: string;
  title: string;
}

export type BackdropType = 'flower' | 'table' | 'projector' | 'custom';
export type LayoutDensity = 'comfortable' | 'compact';
export type SeatAlignment = 'center' | 'top';
export type SeatDragMode = 'swap' | 'shift';

export interface HeaderState {
  line1: string;
  line2: string;
  line3: string;
  line4: string;
}

export interface GroupState {
  columnLabel: string;
  prefix: string;
  center: SeatPerson;
  rightSeats: SeatPerson[];
  leftSeats: SeatPerson[];
}

export interface ColorState {
  hostAccent: string;
  guestAccent: string;
  titleColor: string;
  previewBg: string;
}

export interface BackdropState {
  type: BackdropType;
  flowerCount?: number;
  customImageDataUrl: string | null;
}

export interface DoorState {
  label: string;
}

export interface AppState {
  header: HeaderState;
  host: GroupState;
  guest: GroupState;
  backdrop: BackdropState;
  colors: ColorState;
  footerNote: string;
  door: DoorState;
  showSeatChairs?: boolean;
  density?: LayoutDensity;
  seatAlignment?: SeatAlignment;
}
