import { findWarningAltitudeRestrictions } from './format';

export interface WarningLeadSegment {
  text: string;
  isRestriction: boolean;
}

export type WarningLead =
  | {
      kind: 'concise';
      text: string;
      segments: readonly WarningLeadSegment[];
    }
  | {
      kind: 'verbatim';
      text: string;
    };

/**
 * Only a narrow set of explicit, measurable effects is lifted into a concise
 * lead. Wind effects reuse the exact official phrase; snow accumulation is
 * formatted only from the source's quantified range (`20 do 30 cm` ->
 * `20–30 cm śniegu`). Explicit altitude phrases are kept from the source.
 * Every other warning keeps its official wording verbatim, and the complete
 * official text always remains available in the card's details when a concise
 * lead is used.
 */
interface EffectMatch {
  kind: 'snow' | 'wind';
  start: number;
  end: number;
  displayText: string;
}

function formatSnowAccumulation(match: RegExpExecArray): string {
  const prefix = match[1]?.toLowerCase() ?? '';
  const low = match[2];
  const high = match[3];
  if (high !== undefined) {
    return `${low}–${high} cm śniegu`;
  }
  if (prefix === 'do') {
    return `do ${low} cm śniegu`;
  }
  if (prefix === 'od') {
    return `od ${low} cm śniegu`;
  }
  if (prefix === 'około') {
    return `około ${low} cm śniegu`;
  }
  return `${low} cm śniegu`;
}

function findEffectMatch(text: string): EffectMatch | null {
  const snowPattern =
    /przyrost\s+pokrywy\s+śnieżnej(?:\s+(o|od|do|około))?\s+(\d+(?:[.,]\d+)?)(?:\s*(?:cm)?\s*(?:do|[-–])\s*(\d+(?:[.,]\d+)?))?\s*cm/i;
  const snow = snowPattern.exec(text);
  if (snow !== null && snow.index !== undefined) {
    return {
      kind: 'snow',
      start: snow.index,
      end: snow.index + snow[0].length,
      displayText: formatSnowAccumulation(snow),
    };
  }

  const windPattern =
    /(?:w\s+porywach\s+do|porywy\s+(?:wiatru\s+)?do|wiatr\s+do)\s+\d+(?:[.,]\d+)?\s*km\/h/i;
  const wind = windPattern.exec(text);
  if (wind !== null && wind.index !== undefined) {
    return {
      kind: 'wind',
      start: wind.index,
      end: wind.index + wind[0].length,
      displayText: wind[0],
    };
  }
  return null;
}

/** Other hazards made only of otherwise-allowed words that must fall back. */
const SIDE_HAZARD_PATTERNS: Record<EffectMatch['kind'], RegExp> = {
  snow: /(?:wiatr|wichur|burz|mgł|gołoled|mróz|mrozu|upal|deszcz|powódź|podtop)/i,
  wind: /(?:śnieg|śnież|opad|deszcz|burz|mgł|gołoled|mróz|mrozu|upal|powódź|podtop)/i,
};

/**
 * Any remaining word outside the selected effect and explicit altitude phrase
 * must be neutral framing vocabulary from these known templates. This is an
 * allowlist on purpose: an unknown qualifier, time, place, uncertainty or
 * second hazard forces the verbatim fallback rather than risking a dropped
 * restriction.
 */
const ALLOWED_FRAMING_WORDS: ReadonlySet<string> = new Set([
  'prognozowane',
  'prognozowany',
  'prognozowana',
  'prognozuje',
  'się',
  'są',
  'jest',
  'opady',
  'opad',
  'opadów',
  'śniegu',
  'śnieżne',
  'śnieżny',
  'śnieżna',
  'śnieżnej',
  'intensywne',
  'intensywny',
  'silne',
  'silny',
  'silna',
  'umiarkowane',
  'umiarkowany',
  'umiarkowana',
  'słabe',
  'słaby',
  'słaba',
  'okresami',
  'o',
  'natężeniu',
  'umiarkowanym',
  'silnym',
  'słabym',
  'powodujące',
  'powodujący',
  'powodująca',
  'powodować',
  'mogące',
  'mogący',
  'skutkujące',
  'skutkujący',
  'wywołujące',
  'wywołujący',
  'wichury',
  'wichura',
  'wiatr',
  'wiatru',
  'wiatry',
]);

function hasOnlyExpectedFraming(leftover: string): boolean {
  const words = leftover
    .toLocaleLowerCase('pl-PL')
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length > 0);
  return words.every((word) => ALLOWED_FRAMING_WORDS.has(word));
}

interface SourceRange {
  start: number;
  end: number;
  isRestriction: boolean;
  displayText: string;
}

function capitalizeFirst(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function isSingleStatement(text: string): boolean {
  return (
    !text.includes('\n') &&
    !text.includes(';') &&
    !/[.!?]\s+(?=\S)/u.test(text)
  );
}

function overlaps(a: SourceRange, b: SourceRange): boolean {
  return a.start < b.end && b.start < a.end;
}

export function getWarningLead(text: string): WarningLead {
  const trimmed = text.trim();
  const effectMatch = findEffectMatch(trimmed);
  if (effectMatch === null || !isSingleStatement(trimmed)) {
    return { kind: 'verbatim', text };
  }
  const effect: SourceRange = {
    start: effectMatch.start,
    end: effectMatch.end,
    isRestriction: false,
    displayText: effectMatch.displayText,
  };

  const restrictions: SourceRange[] = findWarningAltitudeRestrictions(trimmed).map(
    (restriction) => ({
      start: restriction.start,
      end: restriction.end,
      isRestriction: true,
      displayText: restriction.text,
    }),
  );
  if (restrictions.some((restriction) => overlaps(effect, restriction))) {
    return { kind: 'verbatim', text };
  }

  const selected = [effect, ...restrictions];
  const leftover = selected
    .slice()
    .sort((a, b) => b.start - a.start)
    .reduce(
      (remaining, range) =>
        remaining.slice(0, range.start) + ' ' + remaining.slice(range.end),
      trimmed,
    );
  if (
    !hasOnlyExpectedFraming(leftover) ||
    SIDE_HAZARD_PATTERNS[effectMatch.kind].test(leftover)
  ) {
    return { kind: 'verbatim', text };
  }

  const segments: WarningLeadSegment[] = selected.map((range, index) => {
    let segmentText = range.displayText.trim();
    if (index === 0) {
      segmentText = capitalizeFirst(segmentText);
      if (restrictions.length > 0) {
        segmentText += ',';
      }
    }
    return { text: segmentText, isRestriction: range.isRestriction };
  });
  const lastSegment = segments[segments.length - 1];
  if (lastSegment !== undefined && !/[.!?]$/.test(lastSegment.text)) {
    lastSegment.text = `${lastSegment.text}.`;
  }

  return {
    kind: 'concise',
    segments,
    text: segments.map((segment) => segment.text).join(' '),
  };
}
