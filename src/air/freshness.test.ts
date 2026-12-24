// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  AIR_QUALITY_STALE_AFTER_MS,
  getAirQualityStaleAtMs,
  isAirQualityStale,
} from './freshness';
import { describeAirQualityFailure } from './presentation';
import type { AirQualitySnapshot } from './types';

const OBSERVED_AT_MS = Date.UTC(2026, 0, 15, 11, 0);
const SNAPSHOT: AirQualitySnapshot = {
  observedAtUnixSeconds: OBSERVED_AT_MS / 1000,
  pm25MicrogramsPerCubicMetre: 6.4,
  pm10MicrogramsPerCubicMetre: 13.7,
  europeanAqi: 34,
};

describe('air-quality freshness and failures', () => {
  it('is fresh through exactly two hours and stale immediately after', () => {
    expect(
      isAirQualityStale(SNAPSHOT, OBSERVED_AT_MS + AIR_QUALITY_STALE_AFTER_MS),
    ).toBe(false);
    expect(
      isAirQualityStale(
        SNAPSHOT,
        OBSERVED_AT_MS + AIR_QUALITY_STALE_AFTER_MS + 1,
      ),
    ).toBe(true);
    expect(getAirQualityStaleAtMs(SNAPSHOT)).toBe(
      OBSERVED_AT_MS + AIR_QUALITY_STALE_AFTER_MS + 1,
    );
  });

  it('describes source-specific failures without hiding the provider', () => {
    expect(describeAirQualityFailure({ kind: 'network' })).toContain(
      'Open-Meteo',
    );
    expect(describeAirQualityFailure({ kind: 'timeout' })).toContain(
      'jakości powietrza',
    );
    expect(describeAirQualityFailure({ kind: 'invalid-data' })).toContain(
      'jakości powietrza',
    );
    expect(
      describeAirQualityFailure({
        kind: 'http',
        status: 429,
        retryAtMs: null,
      }),
    ).toContain('ogranicza liczbę zapytań');
    expect(
      describeAirQualityFailure({
        kind: 'http',
        status: 503,
        retryAtMs: null,
      }),
    ).toContain('HTTP 503');
  });
});
