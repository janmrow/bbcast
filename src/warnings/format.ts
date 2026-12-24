import {
  formatHourlyTimeWithZoneQualifier,
  getHourlyTimeZoneQualifier,
  getWarsawDayNumber,
} from '../weather/format';

const warningMomentFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const warningDateFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export interface WarningTextSegment {
  text: string;
  isRestriction: boolean;
}

export interface WarningRestrictionMatch {
  text: string;
  start: number;
  end: number;
}

const ALTITUDE_RESTRICTION_PATTERN =
  /(?:na\s+(?:obszarach|terenie)\s+(?:położonych\s+)?)?(?:powyżej|poniżej|na\s+wysokości)\s+\d+(?:[.,]\d+)?\s*m\s+n\.p\.m\.?/gi;

/**
 * Returns every explicit altitude phrase from official text with its exact
 * source offsets. Callers only emphasise or select these substrings; no
 * restriction is inferred beyond what IMGW supplied.
 */
export function findWarningAltitudeRestrictions(
  text: string,
): WarningRestrictionMatch[] {
  const pattern = new RegExp(ALTITUDE_RESTRICTION_PATTERN.source, 'gi');
  const matches: WarningRestrictionMatch[] = [];
  for (const match of text.matchAll(pattern)) {
    const index = match.index;
    if (index === undefined) {
      continue;
    }
    matches.push({
      text: match[0],
      start: index,
      end: index + match[0].length,
    });
  }
  return matches;
}

export function splitWarningAltitudeRestrictions(
  text: string,
): WarningTextSegment[] {
  const matches = findWarningAltitudeRestrictions(text);
  if (matches.length === 0) {
    return [{ text, isRestriction: false }];
  }
  const segments: WarningTextSegment[] = [];
  let lastIndex = 0;
  for (const match of matches) {
    if (match.start > lastIndex) {
      segments.push({
        text: text.slice(lastIndex, match.start),
        isRestriction: false,
      });
    }
    segments.push({ text: match.text, isRestriction: true });
    lastIndex = match.end;
  }
  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), isRestriction: false });
  }
  return segments;
}

function formatWarningClock(epochMs: number): string {
  return formatHourlyTimeWithZoneQualifier(Math.floor(epochMs / 1000));
}

function formatWarningDayLabel(
  epochMs: number,
  nowMs: number,
): string | null {
  const dayDifference =
    getWarsawDayNumber(epochMs) - getWarsawDayNumber(nowMs);
  if (dayDifference === 0) {
    return null;
  }
  if (dayDifference === 1) {
    return 'jutro';
  }
  return warningDateFormatter.format(new Date(epochMs));
}

/** Exact date-time with Warsaw offset qualifier when the clock hour repeats. */
export function formatWarningMoment(epochMs: number): string {
  const formatted = warningMomentFormatter.format(new Date(epochMs));
  const qualifier = getHourlyTimeZoneQualifier(Math.floor(epochMs / 1000));
  return qualifier === null ? formatted : `${formatted} (${qualifier})`;
}

/**
 * Compact end moment for the default warning card: natural relative day for
 * today/tomorrow, explicit date otherwise, always in Europe/Warsaw. The full
 * original timestamp stays available in warning details.
 */
export function formatWarningEndCompact(
  endsAtMs: number,
  nowMs: number,
): string {
  const time = formatWarningClock(endsAtMs);
  const dayLabel = formatWarningDayLabel(endsAtMs, nowMs);
  return dayLabel === null ? time : `${dayLabel}, ${time}`;
}

/**
 * Compact complete validity window for an upcoming warning. Same-day windows
 * stay short; tomorrow/other days name the day on the relevant endpoint.
 */
export function formatWarningRangeCompact(
  startsAtMs: number,
  endsAtMs: number,
  nowMs: number,
): string {
  const startTime = formatWarningClock(startsAtMs);
  const endTime = formatWarningClock(endsAtMs);
  const startDay = formatWarningDayLabel(startsAtMs, nowMs);
  const endDay = formatWarningDayLabel(endsAtMs, nowMs);

  if (startDay === null && endDay === null) {
    return `od ${startTime} do ${endTime}`;
  }
  if (startDay !== null && startDay === endDay) {
    return `${startDay}, ${startTime}–${endTime}`;
  }
  const start = startDay === null ? startTime : `${startDay}, ${startTime}`;
  const end = endDay === null ? endTime : `${endDay}, ${endTime}`;
  return `od ${start} do ${end}`;
}
