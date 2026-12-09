import Dexie, { Table } from 'dexie';
import { AppState } from '../types';

export interface DirectoryMember {
  id?: number;
  name: string;
  title: string;
  department: string;
  updatedAt: number;
}

export interface SeatingSnapshot {
  id?: number;
  name: string;
  createdAt: number;
  state: AppState;
}

export interface UpsertMemberInput {
  id?: number;
  name: string;
  title: string;
  department?: string;
}

export class SeatingDatabase extends Dexie {
  members!: Table<DirectoryMember, number>;
  snapshots!: Table<SeatingSnapshot, number>;

  constructor() {
    super('diplomatic-seating-db');
    this.version(1).stores({
      members: '++id, name, title, department, updatedAt',
      snapshots: '++id, name, createdAt',
    });
  }
}

let dbInstance: SeatingDatabase | null = null;

export function isIndexedDbAvailable(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

export function getSeatingDb(): SeatingDatabase | null {
  if (!isIndexedDbAvailable()) {
    return null;
  }
  if (!dbInstance) {
    try {
      dbInstance = new SeatingDatabase();
    } catch (err) {
      console.error('Không thể khởi tạo SeatingDatabase:', err);
      return null;
    }
  }
  return dbInstance;
}

function cloneAppState(state: AppState): AppState {
  if (typeof structuredClone === 'function') {
    return structuredClone(state);
  }
  return JSON.parse(JSON.stringify(state)) as AppState;
}

export async function listMembers(): Promise<DirectoryMember[]> {
  const db = getSeatingDb();
  if (!db) return [];

  try {
    const items = await db.members.orderBy('updatedAt').reverse().toArray();
    return items;
  } catch (err) {
    console.error('Lỗi đọc danh bạ từ IndexedDB:', err);
    return [];
  }
}

export async function upsertMember(
  input: UpsertMemberInput
): Promise<DirectoryMember | null> {
  const db = getSeatingDb();
  if (!db) return null;

  const trimmedName = input.name.trim();
  const trimmedTitle = input.title.trim();
  const trimmedDept = (input.department ?? '').trim();

  if (!trimmedName) {
    return null;
  }

  try {
    const now = Date.now();

    if (typeof input.id === 'number') {
      const existing = await db.members.get(input.id);
      if (existing) {
        const updated: DirectoryMember = {
          id: input.id,
          name: trimmedName,
          title: trimmedTitle,
          department: trimmedDept,
          updatedAt: now,
        };
        await db.members.put(updated);
        return updated;
      }
    }

    // Avoid duplicate entries with identical normalized name + title
    const allMembers = await db.members.toArray();
    const duplicate = allMembers.find(
      (m) =>
        m.name.trim().toLowerCase() === trimmedName.toLowerCase() &&
        m.title.trim().toLowerCase() === trimmedTitle.toLowerCase()
    );

    if (duplicate && typeof duplicate.id === 'number') {
      const updated: DirectoryMember = {
        id: duplicate.id,
        name: trimmedName,
        title: trimmedTitle,
        department: trimmedDept || duplicate.department,
        updatedAt: now,
      };
      await db.members.put(updated);
      return updated;
    }

    const record: DirectoryMember = {
      name: trimmedName,
      title: trimmedTitle,
      department: trimmedDept,
      updatedAt: now,
    };
    const newId = await db.members.add(record);
    return { ...record, id: newId };
  } catch (err) {
    console.error('Lỗi lưu nhân sự vào danh bạ:', err);
    return null;
  }
}

export async function deleteMember(id: number): Promise<boolean> {
  const db = getSeatingDb();
  if (!db) return false;

  try {
    await db.members.delete(id);
    return true;
  } catch (err) {
    console.error('Lỗi xóa nhân sự khỏi danh bạ:', err);
    return false;
  }
}

export interface BulkUpsertResult {
  added: number;
  skipped: number;
  members: DirectoryMember[];
}

export interface SeatingDbMembersLike {
  members: {
    toArray: () => Promise<DirectoryMember[]>;
    add: (item: DirectoryMember) => Promise<number>;
    get?: (id: number) => Promise<DirectoryMember | undefined>;
    put?: (item: DirectoryMember) => Promise<number>;
    orderBy?: (index: string) => {
      reverse: () => {
        toArray: () => Promise<DirectoryMember[]>;
      };
    };
  };
}

function normalizeMemberKey(name: string, title: string): string {
  return `${name.trim().toLowerCase()}::${title.trim().toLowerCase()}`;
}

export function extractDepartmentFromColumnLabel(columnLabel: string): string {
  return (columnLabel ?? '')
    .replace(/\s*\((?:CHỦ NHÀ|KHÁCH)\)\s*/gi, ' ')
    .trim();
}

export function extractUniqueDepartments(members: DirectoryMember[]): string[] {
  const seen = new Map<string, string>();
  for (const member of members) {
    const trimmed = (member.department ?? '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, trimmed);
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'vi'));
}

export async function updateMember(
  id: number,
  patch: Partial<Omit<DirectoryMember, 'id'>>,
  dbOverride?: SeatingDbMembersLike | null
): Promise<DirectoryMember | null> {
  const db = dbOverride !== undefined ? dbOverride : getSeatingDb();
  if (!db || typeof id !== 'number' || !Number.isFinite(id)) return null;
  if (!db.members.get || !db.members.put) return null;

  try {
    const existing = await db.members.get(id);
    if (!existing) return null;

    const nextName =
      patch.name !== undefined ? patch.name.trim() : existing.name.trim();
    if (!nextName) {
      return null;
    }

    const nextTitle =
      patch.title !== undefined ? patch.title.trim() : existing.title.trim();
    const nextDept =
      patch.department !== undefined
        ? patch.department.trim()
        : existing.department.trim();

    const updated: DirectoryMember = {
      id,
      name: nextName,
      title: nextTitle,
      department: nextDept,
      updatedAt:
        typeof patch.updatedAt === 'number' ? patch.updatedAt : Date.now(),
    };
    await db.members.put(updated);
    return updated;
  } catch (err) {
    console.error('Lỗi cập nhật nhân sự trong danh bạ:', err);
    return null;
  }
}

export async function bulkUpsertMembers(
  items: Array<{ name: string; title: string; department?: string }>,
  dbOverride?: SeatingDbMembersLike | null
): Promise<BulkUpsertResult> {
  const db = dbOverride !== undefined ? dbOverride : getSeatingDb();
  if (!db) {
    return { added: 0, skipped: items.length, members: [] };
  }

  try {
    const existingMembers = await db.members.toArray();
    const seenKeys = new Set<string>(
      existingMembers.map((m) => normalizeMemberKey(m.name, m.title))
    );

    let added = 0;
    let skipped = 0;
    const baseTime = Date.now();

    for (const item of items) {
      const trimmedName = (item.name ?? '').trim();
      const trimmedTitle = (item.title ?? '').trim();
      const trimmedDept = (item.department ?? '').trim();

      if (!trimmedName) {
        skipped += 1;
        continue;
      }

      const key = normalizeMemberKey(trimmedName, trimmedTitle);
      if (seenKeys.has(key)) {
        skipped += 1;
        continue;
      }

      seenKeys.add(key);
      const record: DirectoryMember = {
        name: trimmedName,
        title: trimmedTitle,
        department: trimmedDept,
        updatedAt: baseTime + added,
      };
      await db.members.add(record);
      added += 1;
    }

    const members = db.members.orderBy
      ? await db.members.orderBy('updatedAt').reverse().toArray()
      : (await db.members.toArray()).sort((a, b) => b.updatedAt - a.updatedAt);

    return { added, skipped, members };
  } catch (err) {
    console.error('Lỗi lưu hàng loạt nhân sự vào danh bạ:', err);
    return { added: 0, skipped: items.length, members: [] };
  }
}

export async function listSnapshots(): Promise<SeatingSnapshot[]> {
  const db = getSeatingDb();
  if (!db) return [];

  try {
    const items = await db.snapshots.orderBy('createdAt').reverse().toArray();
    return items;
  } catch (err) {
    console.error('Lỗi đọc danh sách bản lưu:', err);
    return [];
  }
}

export async function saveSnapshot(
  name: string,
  state: AppState
): Promise<SeatingSnapshot | null> {
  const db = getSeatingDb();
  if (!db) return null;

  const trimmedName = name.trim() || `Bản lưu ${new Date().toLocaleString('vi-VN')}`;

  try {
    const record: SeatingSnapshot = {
      name: trimmedName,
      createdAt: Date.now(),
      state: cloneAppState(state),
    };
    const newId = await db.snapshots.add(record);
    return { ...record, id: newId };
  } catch (err) {
    console.error('Lỗi lưu snapshot vào IndexedDB:', err);
    return null;
  }
}

export async function deleteSnapshot(id: number): Promise<boolean> {
  const db = getSeatingDb();
  if (!db) return false;

  try {
    await db.snapshots.delete(id);
    return true;
  } catch (err) {
    console.error('Lỗi xóa bản lưu:', err);
    return false;
  }
}
