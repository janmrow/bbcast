import type { HourlyForecast } from './types';

export const MAX_HOURLY_FORECAST_POINTS = 6;
export const HOURLY_INTERVAL_SECONDS = 3600;

export interface PrecedingHourRange {
  startUnixSeconds: number;
  endUnixSeconds: number;
}

/**
 * Provider contract: precipitation probability, precipitation sum and maximum
 * gusts at timestamp T describe the hour immediately preceding T. The range is
 * derived from the absolute timestamp, never from whichever earlier row
 * happens to be available.
 */
export function getPrecedingHourRange(atUnixSeconds: number): PrecedingHourRange {
  return {
    startUnixSeconds: atUnixSeconds - HOURLY_INTERVAL_SECONDS,
    endUnixSeconds: atUnixSeconds,
  };
}

export function isPrecedingHourPartiallyElapsed(
  atUnixSeconds: number,
  nowMs: number,
): boolean {
  return getPrecedingHourRange(atUnixSeconds).startUnixSeconds * 1000 < nowMs;
}

export function isUsefulHourlyForecast(point: HourlyForecast): boolean {
  return (
    point.temperatureCelsius !== null ||
    point.apparentTemperatureCelsius !== null ||
    point.weatherCode !== null ||
    point.precipitationProbabilityPercent !== null ||
    point.precipitationMillimetres !== null ||
    point.windSpeedKmh !== null ||
    point.windGustsKmh !== null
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

export type UpcomingForecastEntry =
  | { kind: 'point'; point: HourlyForecast }
  | { kind: 'gap'; startUnixSeconds: number; endUnixSeconds: number };

/**
 * Marks internal missing hourly periods between selected useful points using
 * absolute Unix timestamps. A gap produces at most one bounded marker instead
 * of synthetic weather rows, and daylight-saving clock changes remain ordinary
 * 3600-second steps. Non-hour-aligned jumps are not interpreted as provider
 * hourly periods; leading and trailing absences are likewise left unmarked.
 */
export function buildUpcomingForecastTimeline(
  upcoming: readonly HourlyForecast[],
): UpcomingForecastEntry[] {
  const entries: UpcomingForecastEntry[] = [];

  for (let index = 0; index < upcoming.length; index += 1) {
    const point = upcoming[index];
    entries.push({ kind: 'point', point });

    const next = upcoming[index + 1];
    if (next === undefined) {
      continue;
    }

    const differenceSeconds = next.atUnixSeconds - point.atUnixSeconds;
    if (
      differenceSeconds <= HOURLY_INTERVAL_SECONDS ||
      differenceSeconds % HOURLY_INTERVAL_SECONDS !== 0
    ) {
      continue;
    }

    const missingCount = differenceSeconds / HOURLY_INTERVAL_SECONDS - 1;
    entries.push({
      kind: 'gap',
      startUnixSeconds: point.atUnixSeconds + HOURLY_INTERVAL_SECONDS,
      endUnixSeconds:
        point.atUnixSeconds + missingCount * HOURLY_INTERVAL_SECONDS,
    });
  }

  return entries;
}
