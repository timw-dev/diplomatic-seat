import { INITIAL_STATE } from '../constants';
import {
  AppState,
  BackdropState,
  BackdropType,
  ColorState,
  DoorState,
  GroupState,
  HeaderState,
  LayoutDensity,
  SeatAlignment,
  SeatPerson,
} from '../types';

export type JsonValidationResult =
  | { ok: true; data: AppState; error?: undefined }
  | { ok: false; error: string; data?: undefined };

type FieldResult<T> =
  | { ok: true; value: T; error?: undefined }
  | { ok: false; error: string; value?: undefined };

const VALID_BACKDROP_TYPES: ReadonlySet<BackdropType> = new Set([
  'flower',
  'table',
  'projector',
  'custom',
]);

const VALID_LAYOUT_DENSITIES: ReadonlySet<LayoutDensity> = new Set([
  'comfortable',
  'compact',
]);

const VALID_SEAT_ALIGNMENTS: ReadonlySet<SeatAlignment> = new Set([
  'center',
  'top',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateSeatPerson(
  raw: unknown,
  path: string
): FieldResult<SeatPerson> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: `Trường "${path}" phải là một đối tượng hợp lệ.` };
  }

  if (typeof raw.seatId !== 'string') {
    return { ok: false, error: `Trường "${path}.seatId" phải là chuỗi ký tự (string).` };
  }
  if (typeof raw.name !== 'string') {
    return { ok: false, error: `Trường "${path}.name" phải là chuỗi ký tự (string).` };
  }
  if (typeof raw.title !== 'string') {
    return { ok: false, error: `Trường "${path}.title" phải là chuỗi ký tự (string).` };
  }

  return {
    ok: true,
    value: {
      seatId: raw.seatId,
      name: raw.name,
      title: raw.title,
    },
  };
}

function validateHeader(
  raw: unknown
): FieldResult<HeaderState> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Trường "header" phải là đối tượng hợp lệ.' };
  }

  const lines: (keyof HeaderState)[] = ['line1', 'line2', 'line3', 'line4'];
  for (const key of lines) {
    if (key === 'line1') {
      if (typeof raw.line1 !== 'string') {
        return { ok: false, error: 'Trường "header.line1" bắt buộc phải là chuỗi ký tự.' };
      }
    } else if (raw[key] !== undefined && typeof raw[key] !== 'string') {
      return { ok: false, error: `Trường "header.${key}" phải là chuỗi ký tự.` };
    }
  }

  return {
    ok: true,
    value: {
      line1: raw.line1 as string,
      line2: typeof raw.line2 === 'string' ? raw.line2 : '',
      line3: typeof raw.line3 === 'string' ? raw.line3 : '',
      line4: typeof raw.line4 === 'string' ? raw.line4 : '',
    },
  };
}

function validateGroup(
  raw: unknown,
  groupName: 'host' | 'guest'
): FieldResult<GroupState> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: `Trường "${groupName}" phải là đối tượng hợp lệ.` };
  }

  if (typeof raw.columnLabel !== 'string') {
    return { ok: false, error: `Trường "${groupName}.columnLabel" phải là chuỗi ký tự.` };
  }
  if (typeof raw.prefix !== 'string') {
    return { ok: false, error: `Trường "${groupName}.prefix" phải là chuỗi ký tự.` };
  }

  const centerResult = validateSeatPerson(raw.center, `${groupName}.center`);
  if (!centerResult.ok) {
    return { ok: false, error: centerResult.error };
  }

  if (!Array.isArray(raw.rightSeats)) {
    return { ok: false, error: `Trường "${groupName}.rightSeats" phải là một mảng (array).` };
  }
  if (!Array.isArray(raw.leftSeats)) {
    return { ok: false, error: `Trường "${groupName}.leftSeats" phải là một mảng (array).` };
  }

  const rightSeats: SeatPerson[] = [];
  for (let i = 0; i < raw.rightSeats.length; i++) {
    const res = validateSeatPerson(raw.rightSeats[i], `${groupName}.rightSeats[${i}]`);
    if (!res.ok) return { ok: false, error: res.error };
    rightSeats.push(res.value);
  }

  const leftSeats: SeatPerson[] = [];
  for (let i = 0; i < raw.leftSeats.length; i++) {
    const res = validateSeatPerson(raw.leftSeats[i], `${groupName}.leftSeats[${i}]`);
    if (!res.ok) return { ok: false, error: res.error };
    leftSeats.push(res.value);
  }

  return {
    ok: true,
    value: {
      columnLabel: raw.columnLabel,
      prefix: raw.prefix,
      center: centerResult.value,
      rightSeats,
      leftSeats,
    },
  };
}

function validateBackdrop(
  raw: unknown
): FieldResult<BackdropState> {
  if (raw === undefined) {
    return { ok: true, value: { ...INITIAL_STATE.backdrop } };
  }
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Trường "backdrop" phải là đối tượng hợp lệ.' };
  }
  if (typeof raw.type !== 'string' || !VALID_BACKDROP_TYPES.has(raw.type as BackdropType)) {
    return {
      ok: false,
      error: 'Trường "backdrop.type" chỉ nhận giá trị: flower, table, projector hoặc custom.',
    };
  }
  if (
    raw.flowerCount !== undefined &&
    (typeof raw.flowerCount !== 'number' || !Number.isFinite(raw.flowerCount))
  ) {
    return { ok: false, error: 'Trường "backdrop.flowerCount" phải là số hợp lệ.' };
  }
  if (
    raw.customImageDataUrl !== undefined &&
    raw.customImageDataUrl !== null &&
    typeof raw.customImageDataUrl !== 'string'
  ) {
    return {
      ok: false,
      error: 'Trường "backdrop.customImageDataUrl" phải là chuỗi Data URL hoặc null.',
    };
  }

  return {
    ok: true,
    value: {
      type: raw.type as BackdropType,
      flowerCount:
        typeof raw.flowerCount === 'number'
          ? raw.flowerCount
          : INITIAL_STATE.backdrop.flowerCount,
      customImageDataUrl:
        typeof raw.customImageDataUrl === 'string' ? raw.customImageDataUrl : null,
    },
  };
}

function validateColors(
  raw: unknown
): FieldResult<ColorState> {
  if (raw === undefined) {
    return { ok: true, value: { ...INITIAL_STATE.colors } };
  }
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Trường "colors" phải là đối tượng hợp lệ.' };
  }
  const fields: (keyof ColorState)[] = [
    'hostAccent',
    'guestAccent',
    'titleColor',
    'previewBg',
  ];
  for (const field of fields) {
    if (raw[field] !== undefined && typeof raw[field] !== 'string') {
      return { ok: false, error: `Trường "colors.${field}" phải là chuỗi mã màu.` };
    }
  }

  return {
    ok: true,
    value: {
      hostAccent:
        typeof raw.hostAccent === 'string' ? raw.hostAccent : INITIAL_STATE.colors.hostAccent,
      guestAccent:
        typeof raw.guestAccent === 'string' ? raw.guestAccent : INITIAL_STATE.colors.guestAccent,
      titleColor:
        typeof raw.titleColor === 'string' ? raw.titleColor : INITIAL_STATE.colors.titleColor,
      previewBg:
        typeof raw.previewBg === 'string' ? raw.previewBg : INITIAL_STATE.colors.previewBg,
    },
  };
}

function validateDoor(
  raw: unknown
): FieldResult<DoorState> {
  if (raw === undefined) {
    return { ok: true, value: { ...INITIAL_STATE.door } };
  }
  if (!isPlainObject(raw) || typeof raw.label !== 'string') {
    return { ok: false, error: 'Trường "door.label" phải là chuỗi ký tự.' };
  }
  return { ok: true, value: { label: raw.label } };
}

export function parseAndValidateSnapshotJson(rawJson: string): JsonValidationResult {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return { ok: false, error: 'Nội dung tệp JSON đang trống.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      error: 'Tệp JSON không đúng cú pháp. Vui lòng kiểm tra lại định dạng.',
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      error: 'Cấu trúc JSON gốc phải là một đối tượng (JSON Object).',
    };
  }

  const missingRequired: string[] = [];
  if (!('header' in parsed) || parsed.header === undefined || parsed.header === null) {
    missingRequired.push('header');
  }
  if (!('host' in parsed) || parsed.host === undefined || parsed.host === null) {
    missingRequired.push('host');
  }
  if (!('guest' in parsed) || parsed.guest === undefined || parsed.guest === null) {
    missingRequired.push('guest');
  }

  if (missingRequired.length > 0) {
    return {
      ok: false,
      error: `Thiếu trường bắt buộc trong tệp JSON: ${missingRequired.join(', ')}.`,
    };
  }

  const headerRes = validateHeader(parsed.header);
  if (!headerRes.ok) return { ok: false, error: headerRes.error };

  const hostRes = validateGroup(parsed.host, 'host');
  if (!hostRes.ok) return { ok: false, error: hostRes.error };

  const guestRes = validateGroup(parsed.guest, 'guest');
  if (!guestRes.ok) return { ok: false, error: guestRes.error };

  const backdropRes = validateBackdrop(parsed.backdrop);
  if (!backdropRes.ok) return { ok: false, error: backdropRes.error };

  const colorsRes = validateColors(parsed.colors);
  if (!colorsRes.ok) return { ok: false, error: colorsRes.error };

  const doorRes = validateDoor(parsed.door);
  if (!doorRes.ok) return { ok: false, error: doorRes.error };

  if (parsed.footerNote !== undefined && typeof parsed.footerNote !== 'string') {
    return { ok: false, error: 'Trường "footerNote" phải là chuỗi ký tự.' };
  }

  if (parsed.showSeatChairs !== undefined && typeof parsed.showSeatChairs !== 'boolean') {
    return { ok: false, error: 'Trường "showSeatChairs" phải là kiểu boolean (true/false).' };
  }

  if (
    parsed.density !== undefined &&
    (typeof parsed.density !== 'string' ||
      !VALID_LAYOUT_DENSITIES.has(parsed.density as LayoutDensity))
  ) {
    return {
      ok: false,
      error: 'Trường "density" chỉ nhận giá trị "comfortable" hoặc "compact".',
    };
  }

  if (
    parsed.seatAlignment !== undefined &&
    (typeof parsed.seatAlignment !== 'string' ||
      !VALID_SEAT_ALIGNMENTS.has(parsed.seatAlignment as SeatAlignment))
  ) {
    return {
      ok: false,
      error: 'Trường "seatAlignment" chỉ nhận giá trị "center" hoặc "top".',
    };
  }

  return {
    ok: true,
    data: {
      header: headerRes.value,
      host: hostRes.value,
      guest: guestRes.value,
      backdrop: backdropRes.value,
      colors: colorsRes.value,
      footerNote: typeof parsed.footerNote === 'string' ? parsed.footerNote : '',
      door: doorRes.value,
      showSeatChairs:
        typeof parsed.showSeatChairs === 'boolean' ? parsed.showSeatChairs : false,
      density:
        typeof parsed.density === 'string' &&
        VALID_LAYOUT_DENSITIES.has(parsed.density as LayoutDensity)
          ? (parsed.density as LayoutDensity)
          : INITIAL_STATE.density,
      seatAlignment:
        typeof parsed.seatAlignment === 'string' &&
        VALID_SEAT_ALIGNMENTS.has(parsed.seatAlignment as SeatAlignment)
          ? (parsed.seatAlignment as SeatAlignment)
          : INITIAL_STATE.seatAlignment,
    },
  };
}

export function serializeSnapshotJson(state: AppState): string {
  return JSON.stringify(state, null, 2);
}

export function getPreferredChartTitle(state: AppState): string {
  return (
    state.header.line2.trim() ||
    state.header.line1.trim() ||
    'Sơ đồ chỗ ngồi'
  );
}

export function buildDefaultSnapshotName(state: AppState, now: Date = new Date()): string {
  const title = getPreferredChartTitle(state);
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${pad(now.getHours())}:${pad(now.getMinutes())} ${pad(now.getDate())}/${pad(
    now.getMonth() + 1
  )}/${now.getFullYear()}`;
  return `${title} (${stamp})`;
}

export function buildExportFilename(
  state: AppState,
  extension: 'json' | 'png' | 'pdf',
  now: Date = new Date()
): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(
    now.getHours()
  )}${pad(now.getMinutes())}`;
  const rawSlug = getPreferredChartTitle(state)
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '');
  return `${rawSlug || 'so-do-cho-ngoi'}-${datePart}.${extension}`;
}

export function buildJsonFilename(state: AppState, now: Date = new Date()): string {
  return buildExportFilename(state, 'json', now);
}

export function triggerJsonDownload(state: AppState, customFilename?: string): string {
  const filename = customFilename || buildJsonFilename(state);
  const jsonContent = serializeSnapshotJson(state);
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });

  const canUseObjectUrl =
    typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
  const href = canUseObjectUrl
    ? URL.createObjectURL(blob)
    : `data:application/json;charset=utf-8,${encodeURIComponent(jsonContent)}`;

  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.click();

  if (canUseObjectUrl && typeof URL.revokeObjectURL === 'function') {
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  return filename;
}
