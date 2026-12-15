// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isWeatherStale, STALE_AFTER_MS } from './freshness';
import type { WeatherReading } from './types';

const OBSERVED_SECONDS = Date.UTC(2026, 0, 15, 11, 30) / 1000;
const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const reading: WeatherReading = {
  temperatureCelsius: 2.4,
  observedAtUnixSeconds: OBSERVED_SECONDS,
  apparentTemperatureCelsius: null,
  precipitation: null,
  windSpeedKmh: null,
  weatherCode: null,
  isDay: null,
};

describe('isWeatherStale', () => {
  it('uses a 30-minute freshness threshold', () => {
    expect(STALE_AFTER_MS).toBe(THIRTY_MINUTES_MS);
  });

  it('treats a brand-new source timestamp as fresh', () => {
    expect(isWeatherStale(reading, OBSERVED_SECONDS * 1000)).toBe(false);
  });

  it('treats exactly 30 minutes as fresh', () => {
    expect(isWeatherStale(reading, OBSERVED_SECONDS * 1000 + THIRTY_MINUTES_MS)).toBe(false);
  });

  it('treats data older than 30 minutes as stale', () => {
    expect(isWeatherStale(reading, OBSERVED_SECONDS * 1000 + THIRTY_MINUTES_MS + 1)).toBe(true);
  });

  it('does not mark a small clock-skew future timestamp as stale', () => {
    expect(isWeatherStale(reading, OBSERVED_SECONDS * 1000 - 60_000)).toBe(false);
  });
});
