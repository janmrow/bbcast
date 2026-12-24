export const WARSAW_TIME_ZONE = 'Europe/Warsaw';

const warsawPartsFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: WARSAW_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const LOCAL_DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;
const MIN_WARSAW_LOCAL_YEAR = 1970;
const MAX_WARSAW_LOCAL_YEAR = 2100;

interface WarsawDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function getWarsawDateTimeParts(epochMs: number): WarsawDateTimeParts {
  const parts = warsawPartsFormatter.formatToParts(new Date(epochMs));
  const read = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value);

  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour'),
    minute: read('minute'),
    second: read('second'),
  };
}

/** Civil day number in Europe/Warsaw; used for calendar-day selection. */
export function getWarsawDayNumber(epochMs: number): number {
  const { year, month, day } = getWarsawDateTimeParts(epochMs);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

function partsMatch(
  actual: WarsawDateTimeParts,
  expected: WarsawDateTimeParts,
): boolean {
  return (
    actual.year === expected.year &&
    actual.month === expected.month &&
    actual.day === expected.day &&
    actual.hour === expected.hour &&
    actual.minute === expected.minute &&
    actual.second === expected.second
  );
}

/**
 * Parses an unzoned Polish local datetime string as Europe/Warsaw. Poland
 * uses CET (UTC+1) and CEST (UTC+2). During the autumn fold a wall-clock time
 * occurs twice, so callers choose the earlier or later instant explicitly;
 * callers can keep warning validity conservative by starting no later than
 * the earlier occurrence and ending no earlier than the later occurrence.
 */
export function parseWarsawLocalDateTime(
  value: unknown,
  ambiguity: 'earlier' | 'later' = 'earlier',
): number | null {
  if (typeof value !== 'string') {
    return null;
  }

  const match = LOCAL_DATE_TIME_PATTERN.exec(value);
  if (match === null) {
    return null;
  }

  const expected: WarsawDateTimeParts = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
    second: Number(match[6]),
  };

  if (
    expected.year < MIN_WARSAW_LOCAL_YEAR ||
    expected.year > MAX_WARSAW_LOCAL_YEAR ||
    expected.month < 1 ||
    expected.month > 12 ||
    expected.day < 1 ||
    expected.day > 31 ||
    expected.hour > 23 ||
    expected.minute > 59 ||
    expected.second > 59
  ) {
    return null;
  }

  const naiveUtcMs = Date.UTC(
    expected.year,
    expected.month - 1,
    expected.day,
    expected.hour,
    expected.minute,
    expected.second,
  );
  if (!Number.isFinite(naiveUtcMs)) {
    return null;
  }

  // Reject normalized invalid calendar dates such as 31 February.
  const naive = new Date(naiveUtcMs);
  if (
    naive.getUTCFullYear() !== expected.year ||
    naive.getUTCMonth() !== expected.month - 1 ||
    naive.getUTCDate() !== expected.day
  ) {
    return null;
  }

  const candidates: number[] = [];
  for (const offsetMinutes of [60, 120]) {
    const candidate = naiveUtcMs - offsetMinutes * 60_000;
    if (partsMatch(getWarsawDateTimeParts(candidate), expected)) {
      candidates.push(candidate);
    }
  }

  if (candidates.length === 0) {
    // The wall-clock time falls inside a spring-forward gap.
    return null;
  }
  candidates.sort((a, b) => a - b);
  return ambiguity === 'earlier'
    ? candidates[0]
    : candidates[candidates.length - 1];
}

export function getWarsawMidnightMsForDayNumber(dayNumber: number): number {
  const civilDate = new Date(dayNumber * 86_400_000);
  const year = civilDate.getUTCFullYear();
  const month = civilDate.getUTCMonth() + 1;
  const day = civilDate.getUTCDate();
  const pad = (value: number) => String(value).padStart(2, '0');
  const midnight = parseWarsawLocalDateTime(
    `${year}-${pad(month)}-${pad(day)} 00:00:00`,
  );
  if (midnight === null) {
    throw new RangeError('Could not resolve Warsaw midnight.');
  }
  return midnight;
}

export function getNextWarsawMidnightMs(nowMs: number): number {
  return getWarsawMidnightMsForDayNumber(getWarsawDayNumber(nowMs) + 1);
}
