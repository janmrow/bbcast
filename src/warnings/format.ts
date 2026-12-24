import { getHourlyTimeZoneQualifier } from '../weather/format';

const warningMomentFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export interface WarningTextSegment {
  text: string;
  isRestriction: boolean;
}

const ALTITUDE_RESTRICTION_PATTERN =
  /(?:na\s+(?:obszarach|terenie)\s+(?:położonych\s+)?)?(?:powyżej|poniżej|na\s+wysokości)\s+\d+(?:[.,]\d+)?\s*m\s+n\.p\.m\.?/gi;

/**
 * Marks only explicit altitude phrases already present in official text.
 * Returns exact source segments so the full warning wording stays unchanged
 * and no restriction is inferred beyond what IMGW supplied.
 */
export function splitWarningAltitudeRestrictions(
  text: string,
): WarningTextSegment[] {
  const pattern = new RegExp(ALTITUDE_RESTRICTION_PATTERN.source, 'gi');
  const segments: WarningTextSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const index = match.index;
    if (index === undefined) {
      continue;
    }
    if (index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, index), isRestriction: false });
    }
    segments.push({ text: match[0], isRestriction: true });
    lastIndex = index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), isRestriction: false });
  }

  return segments.length === 0 ? [{ text, isRestriction: false }] : segments;
}

export function formatWarningMoment(epochMs: number): string {
  const formatted = warningMomentFormatter.format(new Date(epochMs));
  const qualifier = getHourlyTimeZoneQualifier(Math.floor(epochMs / 1000));
  return qualifier === null ? formatted : `${formatted} (${qualifier})`;
}
