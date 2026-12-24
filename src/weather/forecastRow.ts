import { formatMeasurementValue } from './format';
import { OUTLOOK_DRY_PROBABILITY_PERCENT, OUTLOOK_GUST_KMH } from './outlook';
import type { HourlyForecast } from './types';

export const FORECAST_MISSING_CONDITION_LABEL = 'Brak opisu pogody';

export type ForecastRowNoteKind = 'amount' | 'gust';

export interface ForecastRowNote {
  kind: ForecastRowNoteKind;
  text: string;
}

/**
 * Concise second-line context for a collapsed upcoming-hour row. The primary
 * cells already show the time interval, weather condition, precipitation
 * chance and endpoint temperature, so only genuinely additional facts remain
 * here: an amount when probability is unavailable or contradictory, and
 * significant gusts. Day markers attach to the endpoint temperature cell.
 */
export function getForecastRowNotes(point: HourlyForecast): ForecastRowNote[] {
  const notes: ForecastRowNote[] = [];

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
