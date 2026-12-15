import type { HourlyForecast } from './types';

export const MAX_HOURLY_FORECAST_POINTS = 6;

export function isUsefulHourlyForecast(point: HourlyForecast): boolean {
  return (
    point.temperatureCelsius !== null ||
    point.weatherCode !== null ||
    point.precipitationProbabilityPercent !== null
  );
}

/**
 * Selects upcoming forecast points from the validated source-order list.
 * A forecast timestamp equal to or before the current instant represents an
 * hour that has already started, so only strictly future points are shown.
 */
export function getNextHourlyExpiryMs(
  hourly: readonly HourlyForecast[] | null,
  nowMs: number,
): number | null {
  const nextPoint = selectUpcomingHourlyForecast(hourly, nowMs)[0];
  return nextPoint === undefined ? null : nextPoint.atUnixSeconds * 1000;
}

export function selectUpcomingHourlyForecast(
  hourly: readonly HourlyForecast[] | null,
  nowMs: number,
): HourlyForecast[] {
  if (hourly === null) {
    return [];
  }

  const upcoming: HourlyForecast[] = [];
  for (const point of hourly) {
    if (point.atUnixSeconds * 1000 <= nowMs || !isUsefulHourlyForecast(point)) {
      continue;
    }
    upcoming.push(point);
    if (upcoming.length === MAX_HOURLY_FORECAST_POINTS) {
      break;
    }
  }
  return upcoming;
}
