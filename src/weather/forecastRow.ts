import {
  getWeatherCondition,
  type WeatherIconFamily,
} from './conditions';
import { isPrecedingHourPartiallyElapsed, getPrecedingHourRange } from './forecast';
import {
  formatForecastRangeLabels,
  formatHourlyDayMarker,
  formatHourlyTime,
  formatMeasurementValue,
  getHourlyTimeZoneQualifier,
} from './format';
import { OUTLOOK_DRY_PROBABILITY_PERCENT, OUTLOOK_GUST_KMH } from './outlook';
import type { HourlyForecast } from './types';

export const FORECAST_ONGOING_LABEL = 'W trakcie · pełna godzina';
export const FORECAST_MISSING_CONDITION_LABEL = 'Brak opisu pogody';

export type ForecastRowNoteKind =
  | 'ongoing'
  | 'day'
  | 'qualifier'
  | 'condition'
  | 'missing-condition'
  | 'amount'
  | 'gust';

export interface ForecastRowNote {
  kind: ForecastRowNoteKind;
  text: string;
}

const NOTEWORTHY_CONDITION_FAMILIES: ReadonlySet<WeatherIconFamily> = new Set([
  'fog',
  'drizzle',
  'freezing',
  'rain',
  'snow',
  'thunderstorm',
]);

/**
 * Concise second-line context for a collapsed upcoming-hour row. Routine
 * clear/cloud conditions stay quiet; unusual weather, significant gusts,
 * tomorrow, local-time ambiguity and the complete-hour qualifier remain
 * visible even when the outlook highlights another hour.
 */
export function getForecastRowNotes(
  point: HourlyForecast,
  nowMs: number,
): ForecastRowNote[] {
  const notes: ForecastRowNote[] = [];

  if (isPrecedingHourPartiallyElapsed(point.atUnixSeconds, nowMs)) {
    notes.push({ kind: 'ongoing', text: FORECAST_ONGOING_LABEL });
  }

  const dayMarker = formatHourlyDayMarker(point.atUnixSeconds, nowMs);
  if (dayMarker !== null) {
    notes.push({ kind: 'day', text: dayMarker });
  }

  const qualifier = getHourlyTimeZoneQualifier(point.atUnixSeconds);
  if (qualifier !== null) {
    notes.push({ kind: 'qualifier', text: qualifier });
  }

  const condition = getWeatherCondition(point.weatherCode);
  if (condition === null) {
    notes.push({
      kind: 'missing-condition',
      text: FORECAST_MISSING_CONDITION_LABEL,
    });
  } else if (NOTEWORTHY_CONDITION_FAMILIES.has(condition.family)) {
    if (condition.family === 'fog') {
      notes.push({
        kind: 'condition',
        text: `${condition.label} o ${formatHourlyTime(point.atUnixSeconds)}`,
      });
    } else {
      const precedingRange = getPrecedingHourRange(point.atUnixSeconds);
      const range = formatForecastRangeLabels(
        precedingRange.startUnixSeconds,
        precedingRange.endUnixSeconds,
      );
      notes.push({
        kind: 'condition',
        text: `${condition.label} (${range.full})`,
      });
    }
  }

  const probability = point.precipitationProbabilityPercent;
  const amount = point.precipitationMillimetres;
  if (
    amount !== null &&
    (probability === null ||
      (probability <= OUTLOOK_DRY_PROBABILITY_PERCENT && amount > 0))
  ) {
    notes.push({
      kind: 'amount',
      text: `Suma opadów ${formatMeasurementValue(amount)} mm`,
    });
  }

  if (
    point.windGustsKmh !== null &&
    point.windGustsKmh >= OUTLOOK_GUST_KMH
  ) {
    notes.push({
      kind: 'gust',
      text: `Porywy do ${formatMeasurementValue(point.windGustsKmh)} km/h`,
    });
  }

  return notes;
}
