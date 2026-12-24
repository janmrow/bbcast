// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { airQualityPayload, FIXED_NOW_MS } from '../test/airQualityFixtures';
import {
  InvalidAirQualityDataError,
  parseAirQualityResponse,
} from './parse';

const NOW_MS = FIXED_NOW_MS;

describe('parseAirQualityResponse', () => {
  it('accepts a model snapshot and preserves zero values', () => {
    expect(
      parseAirQualityResponse(
        airQualityPayload({
          current: { pm10: 0, pm2_5: 0, european_aqi: 0 },
        }),
        NOW_MS,
      ),
    ).toEqual({
      observedAtUnixSeconds: Math.floor(Date.UTC(2026, 0, 15, 11, 0) / 1000),
      pm10MicrogramsPerCubicMetre: 0,
      pm25MicrogramsPerCubicMetre: 0,
      europeanAqi: 0,
    });
  });

  it('degrades each value independently and never infers an overall index', () => {
    const missingIndex = parseAirQualityResponse(
      airQualityPayload({
        current: { european_aqi: null, pm10: 12.5, pm2_5: 0 },
      }),
      NOW_MS,
    );
    expect(missingIndex.europeanAqi).toBeNull();
    expect(missingIndex.pm10MicrogramsPerCubicMetre).toBe(12.5);
    expect(missingIndex.pm25MicrogramsPerCubicMetre).toBe(0);

    const wrongIndexUnit = parseAirQualityResponse(
      airQualityPayload({
        currentUnits: { european_aqi: 'AQI' },
      }),
      NOW_MS,
    );
    expect(wrongIndexUnit.europeanAqi).toBeNull();
    expect(wrongIndexUnit.pm10MicrogramsPerCubicMetre).toBe(13.7);

    const wrongPmUnits = parseAirQualityResponse(
      airQualityPayload({
        currentUnits: { pm10: 'mg/m³', pm2_5: 'μg/m3' },
      }),
      NOW_MS,
    );
    expect(wrongPmUnits.pm10MicrogramsPerCubicMetre).toBeNull();
    expect(wrongPmUnits.pm25MicrogramsPerCubicMetre).toBeNull();
    expect(wrongPmUnits.europeanAqi).toBe(34);

    const invalidValues = parseAirQualityResponse(
      airQualityPayload({
        current: { pm10: -1, pm2_5: Number.NaN, european_aqi: '28' },
      }),
      NOW_MS,
    );
    expect(invalidValues).toEqual({
      observedAtUnixSeconds: Math.floor(Date.UTC(2026, 0, 15, 11, 0) / 1000),
      pm10MicrogramsPerCubicMetre: null,
      pm25MicrogramsPerCubicMetre: null,
      europeanAqi: null,
    });
  });

  it.each([
    ['null payload', null],
    ['missing current', airQualityPayload({ omit: { top: ['current'] } })],
    [
      'missing current_units',
      airQualityPayload({ omit: { top: ['current_units'] } }),
    ],
    ['wrong time unit', airQualityPayload({ currentUnits: { time: 'iso8601' } })],
    [
      'missing time',
      airQualityPayload({ omit: { current: ['time'] } }),
    ],
    ['string time', airQualityPayload({ current: { time: '1768474800' } })],
    ['future time', airQualityPayload({ current: { time: Math.floor((NOW_MS + 11 * 60 * 1000) / 1000) } })],
    ['unrelated latitude', airQualityPayload({ latitude: 52.2297, longitude: 21.0122 })],
    ['out-of-range longitude', airQualityPayload({ longitude: 200 })],
  ])('rejects %s', (_label, payload) => {
    expect(() => parseAirQualityResponse(payload, NOW_MS)).toThrow(
      InvalidAirQualityDataError,
    );
  });
});
