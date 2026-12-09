import { AppState, GroupState, SeatPerson } from '../types';

export type SeatGroupKey = 'host' | 'guest';
export type SeatSlotKey = 'center' | 'leftSeats' | 'rightSeats';

export interface SeatRef {
  group: SeatGroupKey;
  slot: SeatSlotKey;
  index?: number;
}

function isValidGroupKey(group: unknown): group is SeatGroupKey {
  return group === 'host' || group === 'guest';
}

function isValidSlotKey(slot: unknown): slot is SeatSlotKey {
  return slot === 'center' || slot === 'leftSeats' || slot === 'rightSeats';
}

export function isSameSeatRef(a: SeatRef | null | undefined, b: SeatRef | null | undefined): boolean {
  if (!a || !b) return false;
  if (a.group !== b.group || a.slot !== b.slot) return false;
  if (a.slot === 'center') return true;
  return a.index === b.index;
}

export function getSeatPerson(state: AppState, ref: SeatRef): SeatPerson | null {
  if (!state || !ref || !isValidGroupKey(ref.group) || !isValidSlotKey(ref.slot)) {
    return null;
  }

  const group: GroupState | undefined = state[ref.group];
  if (!group) return null;

  if (ref.slot === 'center') {
    return group.center ?? null;
  }

  const list = group[ref.slot];
  if (!Array.isArray(list)) return null;
  if (typeof ref.index !== 'number' || !Number.isInteger(ref.index)) return null;
  if (ref.index < 0 || ref.index >= list.length) return null;

  return list[ref.index] ?? null;
}

function updateSeatOccupantInGroup(
  group: GroupState,
  slot: SeatSlotKey,
  index: number | undefined,
  occupant: Pick<SeatPerson, 'name' | 'title'>
): GroupState {
  if (slot === 'center') {
    return {
      ...group,
      center: {
        ...group.center,
        name: occupant.name,
        title: occupant.title,
      },
    };
  }

  const list = group[slot];
  if (typeof index !== 'number' || index < 0 || index >= list.length) {
    return group;
  }

  const nextList = list.map((seat, i) =>
    i === index
      ? {
          ...seat,
          name: occupant.name,
          title: occupant.title,
        }
      : seat
  );

  return {
    ...group,
    [slot]: nextList,
  };
}

/**
 * Pure helper that swaps only `name` and `title` between any two seats
 * while preserving each seat's `seatId` and position/order.
 */
export function swapSeatOccupants(
  state: AppState,
  sourceSeatKey: SeatRef,
  targetSeatKey: SeatRef
): AppState {
  if (!state || isSameSeatRef(sourceSeatKey, targetSeatKey)) {
    return state;
  }

  const sourcePerson = getSeatPerson(state, sourceSeatKey);
  const targetPerson = getSeatPerson(state, targetSeatKey);

  if (!sourcePerson || !targetPerson) {
    return state;
  }

  const sourceOccupant = {
    name: sourcePerson.name ?? '',
    title: sourcePerson.title ?? '',
  };
  const targetOccupant = {
    name: targetPerson.name ?? '',
    title: targetPerson.title ?? '',
  };

  let nextHost = state.host;
  let nextGuest = state.guest;

  if (sourceSeatKey.group === 'host') {
    nextHost = updateSeatOccupantInGroup(nextHost, sourceSeatKey.slot, sourceSeatKey.index, targetOccupant);
  } else {
    nextGuest = updateSeatOccupantInGroup(nextGuest, sourceSeatKey.slot, sourceSeatKey.index, targetOccupant);
  }

  if (targetSeatKey.group === 'host') {
    nextHost = updateSeatOccupantInGroup(nextHost, targetSeatKey.slot, targetSeatKey.index, sourceOccupant);
  } else {
    nextGuest = updateSeatOccupantInGroup(nextGuest, targetSeatKey.slot, targetSeatKey.index, sourceOccupant);
  }

  return {
    ...state,
    host: nextHost,
    guest: nextGuest,
  };
}

/**
 * Returns a group's existing seat references ordered by diplomatic priority:
 * center (#1), rightSeats[0] (#2), leftSeats[0] (#3), rightSeats[1] (#4), leftSeats[1] (#5), ...
 */
export function getOrderedGroupSeatRefs(group: GroupState, groupKey: SeatGroupKey): SeatRef[] {
  if (!group) return [];

  const ordered: SeatRef[] = [];
  if (group.center) {
    ordered.push({ group: groupKey, slot: 'center' });
  }

  const rightLen = Array.isArray(group.rightSeats) ? group.rightSeats.length : 0;
  const leftLen = Array.isArray(group.leftSeats) ? group.leftSeats.length : 0;
  const maxLen = Math.max(rightLen, leftLen);

  for (let i = 0; i < maxLen; i++) {
    if (i < rightLen) {
      ordered.push({ group: groupKey, slot: 'rightSeats', index: i });
    }
    if (i < leftLen) {
      ordered.push({ group: groupKey, slot: 'leftSeats', index: i });
    }
  }

  return ordered;
}

/**
 * Inserts `sourceSeatKey`'s occupant into `targetSeatKey`'s priority position
 * and shifts intermediate occupants by 1 step while preserving every `seatId`.
 * Cross-group drags safely fall back to `swapSeatOccupants`.
 */
export function shiftSeatOccupants(
  state: AppState,
  sourceSeatKey: SeatRef,
  targetSeatKey: SeatRef
): AppState {
  if (!state || isSameSeatRef(sourceSeatKey, targetSeatKey)) {
    return state;
  }

  const sourcePerson = getSeatPerson(state, sourceSeatKey);
  const targetPerson = getSeatPerson(state, targetSeatKey);
  if (!sourcePerson || !targetPerson) {
    return state;
  }

  if (sourceSeatKey.group !== targetSeatKey.group) {
    return swapSeatOccupants(state, sourceSeatKey, targetSeatKey);
  }

  const groupKey = sourceSeatKey.group;
  const group = state[groupKey];
  const orderedRefs = getOrderedGroupSeatRefs(group, groupKey);

  const sourceIdx = orderedRefs.findIndex((ref) => isSameSeatRef(ref, sourceSeatKey));
  const targetIdx = orderedRefs.findIndex((ref) => isSameSeatRef(ref, targetSeatKey));

  if (sourceIdx === -1 || targetIdx === -1 || sourceIdx === targetIdx) {
    return state;
  }

  const occupants = orderedRefs.map((ref) => {
    const person = getSeatPerson(state, ref);
    return {
      name: person?.name ?? '',
      title: person?.title ?? '',
    };
  });

  const nextOccupants = [...occupants];
  const [moved] = nextOccupants.splice(sourceIdx, 1);
  nextOccupants.splice(targetIdx, 0, moved);

  let nextGroup = group;
  for (let i = 0; i < orderedRefs.length; i++) {
    const ref = orderedRefs[i];
    nextGroup = updateSeatOccupantInGroup(nextGroup, ref.slot, ref.index, nextOccupants[i]);
  }

  return {
    ...state,
    [groupKey]: nextGroup,
  };
}

export function serializeSeatRef(ref: SeatRef): string {
  return JSON.stringify(ref);
}

export function parseSeatRef(raw: string | null | undefined): SeatRef | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SeatRef>;
    if (!isValidGroupKey(parsed.group) || !isValidSlotKey(parsed.slot)) {
      return null;
    }
    if (parsed.slot !== 'center') {
      if (typeof parsed.index !== 'number' || !Number.isInteger(parsed.index) || parsed.index < 0) {
        return null;
      }
    }
    return {
      group: parsed.group,
      slot: parsed.slot,
      ...(parsed.slot !== 'center' ? { index: parsed.index } : {}),
    };
  } catch {
    return null;
  }
}
