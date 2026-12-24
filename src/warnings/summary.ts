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
 * Only two explicit, narrowly supported IMGW templates are shortened:
 * wind-gust warnings and snow-cover accumulation warnings. The effect text is
 * derived from official source values/phrasing (snow ranges are normalized and
 * approximation qualifiers such as `około` are preserved), followed by any
 * explicit altitude phrase. Unmatched wording, modal uncertainty such as
 * `mogące powodować`, numeric/time qualifiers, extra hazards or ambiguous
 * scopes keep the complete official warning verbatim. When a concise lead is
 * shown, the complete official text remains available in the card details.
 */
interface ConciseLeadMatch {
  displayText: string;
  restrictionText: string | null;
}

const ALTITUDE_MARKER = '\uE000';
const NUMBER = String.raw`\d+(?:[.,]\d+)?`;
const ALTITUDE_BEFORE = String.raw`(?:${ALTITUDE_MARKER}\s+)?`;
const ALTITUDE_AFTER = String.raw`(?:\s*,?\s*${ALTITUDE_MARKER})?`;

const SNOW_EFFECT_SOURCE =
  String.raw`przyrost\s+pokrywy\s+śnieżnej\s+` +
  String.raw`(?:(?<qualifier>około|od|do|o)\s+)?` +
  String.raw`(?<low>${NUMBER})` +
  String.raw`(?:\s*(?:cm)?\s*(?:do|[-–])\s*(?<high>${NUMBER}))?` +
  String.raw`\s*cm`;

const SNOWFALL_TEMPLATE = new RegExp(
  String.raw`^Prognozowane\s+są\s+opady\s+śniegu` +
    String.raw`(?:,\s*okresami\s+o\s+natężeniu\s+(?:słabym|umiarkowanym|silnym))?` +
    ALTITUDE_AFTER +
    String.raw`(?:,\s*|\s+)powodujące\s+` +
    ALTITUDE_BEFORE +
    SNOW_EFFECT_SOURCE +
    ALTITUDE_AFTER +
    String.raw`\.?$`,
  'iu',
);

const SNOW_ACCUMULATION_TEMPLATE = new RegExp(
  String.raw`^(?:Prognozowany\s+(?:jest\s+)?)?` +
    ALTITUDE_BEFORE +
    SNOW_EFFECT_SOURCE +
    ALTITUDE_AFTER +
    String.raw`\.?$`,
  'iu',
);

const WIND_GUST_TEMPLATE = new RegExp(
  String.raw`^Prognozowany\s+(?:jest\s+)?(?:silny\s+)?wiatr` +
    ALTITUDE_AFTER +
    String.raw`(?:,\s*|\s+)` +
    String.raw`(?<effect>w\s+porywach\s+do\s+${NUMBER}\s*km\/h)` +
    ALTITUDE_AFTER +
    String.raw`\.?$`,
  'iu',
);

const WIND_GUST_NOUN_TEMPLATE = new RegExp(
  String.raw`^Prognozowane\s+(?:są\s+)?(?:silne\s+)?` +
    ALTITUDE_BEFORE +
    String.raw`(?<effect>porywy\s+(?:wiatru\s+)?do\s+${NUMBER}\s*km\/h)` +
    ALTITUDE_AFTER +
    String.raw`\.?$`,
  'iu',
);

const WIND_SPEED_TEMPLATE = new RegExp(
  String.raw`^Prognozowany\s+(?:jest\s+)?(?:silny\s+)?` +
    ALTITUDE_BEFORE +
    String.raw`(?<effect>wiatr\s+do\s+${NUMBER}\s*km\/h)` +
    ALTITUDE_AFTER +
    String.raw`\.?$`,
  'iu',
);

function formatSnowAccumulation(match: RegExpExecArray): string | null {
  const qualifier = match.groups?.qualifier?.toLocaleLowerCase('pl-PL') ?? '';
  const low = match.groups?.low;
  const high = match.groups?.high;
  if (low === undefined) {
    return null;
  }
  let amount: string;
  if (high !== undefined) {
    if (qualifier === 'od') {
      amount = `od ${low} do ${high} cm`;
    } else {
      const prefix = qualifier.length > 0 ? `${qualifier} ` : '';
      amount = `${prefix}${low}–${high} cm`;
    }
  } else {
    const prefix = qualifier.length > 0 ? `${qualifier} ` : '';
    amount = `${prefix}${low} cm`;
  }
  return `przyrost pokrywy śnieżnej ${amount}`;
}

const ALTITUDE_ABBREVIATION_CONTINUATION = /\bn\.p\.m\.(?=\s+\p{Ll})/gu;

/**
 * `n.p.m.` followed by a lowercase continuation is an abbreviation inside one
 * sentence, not a sentence boundary. Genuine sentence breaks elsewhere still
 * force verbatim fallback.
 */
function isSingleStatement(text: string): boolean {
  if (text.includes('\n') || text.includes('\r') || text.includes(';')) {
    return false;
  }
  const withoutAbbreviationPeriod = text.replace(
    ALTITUDE_ABBREVIATION_CONTINUATION,
    'n.p.m',
  );
  return !/[.!?]\s+(?=\S)/u.test(withoutAbbreviationPeriod);
}

function capitalizeFirst(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function findExplicitLead(trimmed: string): ConciseLeadMatch | null {
  if (!isSingleStatement(trimmed) || trimmed.includes(ALTITUDE_MARKER)) {
    return null;
  }
  const restrictions = findWarningAltitudeRestrictions(trimmed);
  if (restrictions.length > 1) {
    return null;
  }
  const restriction = restrictions[0] ?? null;
  const normalized =
    restriction === null
      ? trimmed
      : `${trimmed.slice(0, restriction.start)}${ALTITUDE_MARKER}${trimmed.slice(restriction.end)}`;

  const snowMatch =
    SNOWFALL_TEMPLATE.exec(normalized) ??
    SNOW_ACCUMULATION_TEMPLATE.exec(normalized);
  if (snowMatch !== null) {
    const displayText = formatSnowAccumulation(snowMatch);
    if (displayText !== null) {
      return {
        displayText,
        restrictionText: restriction?.text ?? null,
      };
    }
  }

  for (const template of [
    WIND_GUST_TEMPLATE,
    WIND_GUST_NOUN_TEMPLATE,
    WIND_SPEED_TEMPLATE,
  ]) {
    const match = template.exec(normalized);
    if (match !== null) {
      const effect = match.groups?.effect;
      if (effect !== undefined && effect.length > 0) {
        return {
          displayText: effect,
          restrictionText: restriction?.text ?? null,
        };
      }
    }
  }
  return null;
}

export function getWarningLead(text: string): WarningLead {
  const trimmed = text.trim();
  const matched = findExplicitLead(trimmed);
  if (matched === null) {
    return { kind: 'verbatim', text };
  }

  const segments: WarningLeadSegment[] = [];
  const effectText = capitalizeFirst(matched.displayText.trim());
  segments.push({
    text: matched.restrictionText === null ? effectText : `${effectText},`,
    isRestriction: false,
  });
  if (matched.restrictionText !== null) {
    segments.push({
      text: matched.restrictionText.trim(),
      isRestriction: true,
    });
  }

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
