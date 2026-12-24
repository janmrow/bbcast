import { parseWarsawLocalDateTime } from '../data/warsawTime';
import type { OfficialWarning, WarningSeverity } from './types';

export const BIELSKO_BIALA_CITY_TERYT = '2461';

export class InvalidWarningsDataError extends Error {
  constructor() {
    super('The IMGW warnings response does not match the expected contract.');
    this.name = 'InvalidWarningsDataError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parseSeverity(value: unknown): WarningSeverity | null {
  if (value === '1') {
    return 1;
  }
  if (value === '2') {
    return 2;
  }
  if (value === '3') {
    return 3;
  }
  return null;
}

function parseOptionalString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function parseOptionalProbability(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) {
    return null;
  }
  const probability = Number(value.trim());
  return Number.isSafeInteger(probability) && probability >= 0 && probability <= 100
    ? probability
    : null;
}

function parseAreas(value: unknown): readonly string[] | null {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }
  const areas: string[] = [];
  for (const area of value) {
    if (typeof area !== 'string' || !/^\d{4}$/.test(area)) {
      return null;
    }
    areas.push(area);
  }
  return areas;
}

function parseWarning(value: unknown): OfficialWarning {
  if (!isRecord(value)) {
    throw new InvalidWarningsDataError();
  }

  const id = value.id;
  const event = value.nazwa_zdarzenia;
  const severity = parseSeverity(value.stopien);
  const text = value.tresc;
  const areas = parseAreas(value.teryt);
  const startsAtMs = parseWarsawLocalDateTime(value.obowiazuje_od, 'earlier');
  const endsAtMs = parseWarsawLocalDateTime(value.obowiazuje_do, 'later');
  const publishedAtMs = parseWarsawLocalDateTime(value.opublikowano, 'earlier');

  if (
    !isNonEmptyString(id) ||
    !isNonEmptyString(event) ||
    severity === null ||
    !isNonEmptyString(text) ||
    areas === null ||
    startsAtMs === null ||
    endsAtMs === null ||
    startsAtMs >= endsAtMs
  ) {
    throw new InvalidWarningsDataError();
  }

  return {
    id,
    event,
    severity,
    probabilityPercent: parseOptionalProbability(value.prawdopodobienstwo),
    text,
    comment: parseOptionalString(value.komentarz),
    office: parseOptionalString(value.biuro),
    teryt: areas,
    startsAtMs,
    endsAtMs,
    publishedAtMs,
  };
}

/**
 * Validates every item in the untyped IMGW warnings array. Any malformed item
 * makes the whole response unusable: without a trustworthy area list we cannot
 * prove that the malformed warning is unrelated to Bielsko-Biała.
 */
export function parseWarningsResponse(payload: unknown): OfficialWarning[] {
  if (!Array.isArray(payload)) {
    throw new InvalidWarningsDataError();
  }
  const warnings = payload.map(parseWarning);
  const seenIds = new Set<string>();
  for (const warning of warnings) {
    if (seenIds.has(warning.id)) {
      throw new InvalidWarningsDataError();
    }
    seenIds.add(warning.id);
  }
  return warnings;
}

export function filterRelevantWarnings(
  warnings: readonly OfficialWarning[],
): readonly OfficialWarning[] {
  return warnings.filter((warning) =>
    warning.teryt.includes(BIELSKO_BIALA_CITY_TERYT),
  );
}
