import type { AirQualitySnapshot } from './types';

/**
 * The source supplies hourly model values. Two hours (two source intervals
 * plus slack) keeps the panel honest without reusing the 30-minute weather
 * freshness threshold.
 */
export const AIR_QUALITY_STALE_AFTER_MS = 2 * 60 * 60 * 1000;

export function isAirQualityStale(
  snapshot: AirQualitySnapshot,
  nowMs: number,
): boolean {
  const ageMs = nowMs - snapshot.observedAtUnixSeconds * 1000;
  return ageMs > AIR_QUALITY_STALE_AFTER_MS;
}

export function getAirQualityStaleAtMs(snapshot: AirQualitySnapshot): number {
  return snapshot.observedAtUnixSeconds * 1000 + AIR_QUALITY_STALE_AFTER_MS + 1;
}
