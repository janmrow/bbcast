import {
  getWeatherCondition,
  type WeatherIconFamily,
} from './conditions';
import { getPrecedingHourRange } from './forecast';
import {
  formatForecastRangeLabels,
  formatMeasurementValue,
  getHourlyTimeZoneQualifier,
} from './format';
import { OUTLOOK_DRY_PROBABILITY_PERCENT, OUTLOOK_GUST_KMH } from './outlook';
import type { HourlyForecast } from './types';

export const FORECAST_MISSING_CONDITION_LABEL = 'Brak opisu pogody';

export type ForecastRowNoteKind =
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
  'drizzle',
  'freezing',
  'rain',
  'snow',
  'thunderstorm',
]);

/**
 * Concise second-line context for a collapsed upcoming-hour row. Routine
 * clear, cloud and fog conditions stay quiet; notable precipitation,
 * missing weather, significant gusts, contradictory amounts and local-time
 * ambiguity remain visible even when the outlook highlights another hour.
 * Day markers and fog labels are grouped with the endpoint in the row itself.
 */
export function getForecastRowNotes(point: HourlyForecast): ForecastRowNote[] {
  const notes: ForecastRowNote[] = [];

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
