import { describe, expect, it } from 'vitest';
import { isWeatherStale, STALE_AFTER_MS } from './freshness';

const OBSERVED_SECONDS = Date.UTC(2026, 0, 15, 11, 30) / 1000;
const reading = {
  temperatureCelsius: 2.4,
  observedAtUnixSeconds: OBSERVED_SECONDS,
};

describe('isWeatherStale', () => {
  it('treats a brand-new source timestamp as fresh', () => {
    expect(isWeatherStale(reading, OBSERVED_SECONDS * 1000)).toBe(false);
  });

  it('treats exactly 30 minutes as fresh', () => {
    expect(isWeatherStale(reading, OBSERVED_SECONDS * 1000 + STALE_AFTER_MS)).toBe(false);
  });

  it('treats data older than 30 minutes as stale', () => {
    expect(isWeatherStale(reading, OBSERVED_SECONDS * 1000 + STALE_AFTER_MS + 1)).toBe(true);
  });

  it('does not mark a small clock-skew future timestamp as stale', () => {
    expect(isWeatherStale(reading, OBSERVED_SECONDS * 1000 - 60_000)).toBe(false);
  });
});
