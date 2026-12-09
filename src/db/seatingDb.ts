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
