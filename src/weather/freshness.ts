import type { WeatherReading } from './types';

export const STALE_AFTER_MS = 30 * 60 * 1000;

/**
 * Freshness is derived from the weather timestamp, never from fetch time.
 * Exactly 30 minutes old is still fresh; anything older is stale.
 */
export function isWeatherStale(reading: WeatherReading, nowMs: number): boolean {
  const ageMs = nowMs - reading.observedAtUnixSeconds * 1000;
  return ageMs > STALE_AFTER_MS;
}
