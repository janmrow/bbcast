import { describe, expect, it } from 'vitest';
import { InvalidWeatherDataError, parseWeatherResponse } from './parse';

const NOW_MS = Date.UTC(2026, 0, 15, 11, 35);
const OBSERVED_SECONDS = Math.floor(Date.UTC(2026, 0, 15, 11, 30) / 1000);
const FUTURE_TOLERANCE_MS = 10 * 60 * 1000;

function makePayload(
  current: Record<string, unknown>,
  units: unknown = { temperature_2m: '°C' },
): unknown {
  return { current, current_units: units };
}

function makeCurrent(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    temperature_2m: 2.4,
    time: OBSERVED_SECONDS,
    ...overrides,
  };
}

describe('parseWeatherResponse', () => {
  it.each([2.4, -5.2, 0, 0.5])('accepts a finite temperature of %s °C', (temperature) => {
    const result = parseWeatherResponse(
      makePayload(makeCurrent({ temperature_2m: temperature })),
      NOW_MS,
    );

    expect(result).toEqual({
      temperatureCelsius: temperature,
      observedAtUnixSeconds: OBSERVED_SECONDS,
    });
  });

  it('preserves fractional precision', () => {
    const result = parseWeatherResponse(
      makePayload(makeCurrent({ temperature_2m: 12.34567 })),
      NOW_MS,
    );

    expect(result.temperatureCelsius).toBe(12.34567);
  });

  it.each([
    ['missing temperature', makeCurrent({ temperature_2m: undefined })],
    ['null temperature', makeCurrent({ temperature_2m: null })],
    ['string temperature', makeCurrent({ temperature_2m: '2.4' })],
    ['NaN temperature', makeCurrent({ temperature_2m: Number.NaN })],
    ['positive infinity', makeCurrent({ temperature_2m: Number.POSITIVE_INFINITY })],
    ['negative infinity', makeCurrent({ temperature_2m: Number.NEGATIVE_INFINITY })],
  ])('rejects a %s', (_label, current) => {
    expect(() => parseWeatherResponse(makePayload(current), NOW_MS)).toThrow(
      InvalidWeatherDataError,
    );
  });

  it.each([undefined, null, '°F', 'C', 'celsius'])(
    'rejects an unexpected temperature unit: %s',
    (unit) => {
      expect(() =>
        parseWeatherResponse(makePayload(makeCurrent(), { temperature_2m: unit }), NOW_MS),
      ).toThrow(InvalidWeatherDataError);
    },
  );

  it.each([
    ['missing timestamp', makeCurrent({ time: undefined })],
    ['null timestamp', makeCurrent({ time: null })],
    ['string timestamp', makeCurrent({ time: String(OBSERVED_SECONDS) })],
    ['NaN timestamp', makeCurrent({ time: Number.NaN })],
    ['infinite timestamp', makeCurrent({ time: Number.POSITIVE_INFINITY })],
    ['fractional timestamp', makeCurrent({ time: OBSERVED_SECONDS + 0.5 })],
  ])('rejects a %s', (_label, current) => {
    expect(() => parseWeatherResponse(makePayload(current), NOW_MS)).toThrow(
      InvalidWeatherDataError,
    );
  });

  it('rejects timestamps expressed in milliseconds', () => {
    expect(() =>
      parseWeatherResponse(makePayload(makeCurrent({ time: NOW_MS })), NOW_MS),
    ).toThrow(InvalidWeatherDataError);
  });

  it('rejects a materially future timestamp', () => {
    const futureSeconds = Math.floor((NOW_MS + FUTURE_TOLERANCE_MS + 60_000) / 1000);

    expect(() =>
      parseWeatherResponse(makePayload(makeCurrent({ time: futureSeconds })), NOW_MS),
    ).toThrow(InvalidWeatherDataError);
  });

  it('accepts small clock skew at the future boundary', () => {
    const nearFutureSeconds = Math.floor((NOW_MS + FUTURE_TOLERANCE_MS) / 1000);

    expect(
      parseWeatherResponse(makePayload(makeCurrent({ time: nearFutureSeconds })), NOW_MS)
        .observedAtUnixSeconds,
    ).toBe(nearFutureSeconds);
  });

  it('accepts an old timestamp and leaves staleness to the freshness layer', () => {
    const oldSeconds = OBSERVED_SECONDS - 2 * 60 * 60;

    expect(
      parseWeatherResponse(makePayload(makeCurrent({ time: oldSeconds })), NOW_MS)
        .observedAtUnixSeconds,
    ).toBe(oldSeconds);
  });

  it.each([
    ['null payload', null],
    ['array payload', []],
    ['string payload', '{"current":{}}'],
    ['missing current', { current_units: { temperature_2m: '°C' } }],
    ['null current', { current: null, current_units: { temperature_2m: '°C' } }],
    ['array current', { current: [], current_units: { temperature_2m: '°C' } }],
    ['missing units', { current: makeCurrent() }],
    ['null units', { current: makeCurrent(), current_units: null }],
  ])('rejects invalid response structure: %s', (_label, payload) => {
    expect(() => parseWeatherResponse(payload, NOW_MS)).toThrow(InvalidWeatherDataError);
  });

  it('accepts a response from a model grid point that differs from the requested coordinates', () => {
    const gridPoint = { latitude: 49.81663, longitude: 19.039642 };

    // The returned model grid point legitimately differs from the requested 49,82 / 19,04.
    expect(gridPoint.latitude).not.toBe(49.82);
    expect(gridPoint.longitude).not.toBe(19.04);

    const result = parseWeatherResponse(
      {
        ...gridPoint,
        timezone: 'Europe/Warsaw',
        current_units: { temperature_2m: '°C', time: 'unixtime' },
        current: { temperature_2m: 2.4, time: OBSERVED_SECONDS, interval: 900 },
      },
      NOW_MS,
    );

    expect(result).toEqual({
      temperatureCelsius: 2.4,
      observedAtUnixSeconds: OBSERVED_SECONDS,
    });
  });
});
