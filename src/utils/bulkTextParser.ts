import { GroupState, SeatPerson } from '../types';

export interface ParsedParticipantRow {
  name: string;
  title: string;
}

export type BulkApplyMode = 'replace' | 'fill-empty';

const LEADING_INDEX_PATTERN = /^(?:#\s*\d+(?:[.):]\s*|-\s+|\s+|$)|\d+(?:[.):]\s*|-\s+|\s+|$))/;
const DASH_SEPARATOR_PATTERN = /\s+[-–]\s+/;

function stripLeadingIndex(line: string): string {
  return line.replace(LEADING_INDEX_PATTERN, '').trim();
}

function splitNameAndTitle(line: string): ParsedParticipantRow | null {
  if (!line) return null;

  for (const separator of [/\t+/, '|', /\s{2,}/] as const) {
    const hasMatch =
      typeof separator === 'string' ? line.includes(separator) : separator.test(line);
    if (hasMatch) {
      const parts = line
        .split(separator)
        .map((part) => part.trim())
        .filter(Boolean);
      if (parts.length === 0) return null;
      return {
        name: parts[0],
        title: parts.slice(1).join(' - '),
      };
    }
  }

  const dashMatch = line.match(DASH_SEPARATOR_PATTERN);
  if (dashMatch && dashMatch.index !== undefined) {
    const name = line.slice(0, dashMatch.index).trim();
    const title = line.slice(dashMatch.index + dashMatch[0].length).trim();
    if (!name) return null;
    return { name, title };
  }

  return { name: line, title: '' };
}

/**
 * Parses pasted multi-line participant text (Excel, Word, plain text) into `{ name, title }[]`.
 * - Ignores blank/whitespace-only lines
 * - Strips leading ordinal/STT columns (`1\t`, `1.`, `2)`, `03 `, `#4 `, ...)
 * - Splits `name` and `title` by priority: `\t`, `|`, `\s{2,}`, or ` - ` / ` – `
 */
export function parseBulkParticipantText(rawText: string): ParsedParticipantRow[] {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    return [];
  }

  const rows: ParsedParticipantRow[] = [];
  const lines = rawText.split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const cleaned = stripLeadingIndex(trimmed);
    if (!cleaned) continue;

    const parsed = splitNameAndTitle(cleaned);
    if (parsed && parsed.name) {
      rows.push(parsed);
    }
  }

  return rows;
}

function isSeatEmpty(seat: SeatPerson): boolean {
  return seat.name.trim().length === 0 && seat.title.trim().length === 0;
}

/**
 * Allocates parsed participants into a GroupState in diplomatic priority order:
 * center (#1), rightSeats[0] (#2), leftSeats[0] (#3), rightSeats[1] (#4), leftSeats[1] (#5), ...
 * Auto-creates seats (`${prefix}1`, `${prefix}2`, ...) if the list exceeds existing seats,
 * or keeps trailing seats empty if shorter.
 */
export function applyParsedParticipantsToGroup(
  group: GroupState,
  rows: ParsedParticipantRow[],
  mode: BulkApplyMode
): GroupState {
  const prefix = group.prefix;
  const clearSeat = (seat: SeatPerson): SeatPerson =>
    mode === 'replace' ? { ...seat, name: '', title: '' } : { ...seat };

  let nextCenter: SeatPerson = clearSeat(group.center);
  const nextRightSeats: SeatPerson[] = group.rightSeats.map(clearSeat);
  const nextLeftSeats: SeatPerson[] = group.leftSeats.map(clearSeat);

  const usedSeatIds = new Set<string>([
    nextCenter.seatId,
    ...nextRightSeats.map((s) => s.seatId),
    ...nextLeftSeats.map((s) => s.seatId),
  ]);

  const generateSeatId = (startNumber: number, step: number): string => {
    let num = startNumber;
    while (usedSeatIds.has(`${prefix}${num}`)) {
      num += step;
    }
    const seatId = `${prefix}${num}`;
    usedSeatIds.add(seatId);
    return seatId;
  };

  let rowIdx = 0;
  let priorityPos = 1;

  while (rowIdx < rows.length) {
    const row = rows[rowIdx];

    if (priorityPos === 1) {
      if (isSeatEmpty(nextCenter)) {
        nextCenter = { ...nextCenter, name: row.name, title: row.title };
        rowIdx++;
      }
    } else {
      const isRight = priorityPos % 2 === 0;
      const targetList = isRight ? nextRightSeats : nextLeftSeats;
      const listIdx = isRight ? priorityPos / 2 - 1 : (priorityPos - 3) / 2;

      if (listIdx < targetList.length) {
        if (isSeatEmpty(targetList[listIdx])) {
          targetList[listIdx] = {
            ...targetList[listIdx],
            name: row.name,
            title: row.title,
          };
          rowIdx++;
        }
      } else {
        targetList.push({
          seatId: generateSeatId(priorityPos, 2),
          name: row.name,
          title: row.title,
        });
        rowIdx++;
      }
    }

    priorityPos++;
  }

  return {
    ...group,
    center: nextCenter,
    rightSeats: nextRightSeats,
    leftSeats: nextLeftSeats,
  };
}
