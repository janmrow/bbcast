import { describe, expect, it } from 'vitest';
import {
  MAX_LOCATION_OFFSET_DEGREES,
  WEATHER_REFERENCE_LOCATION,
} from './location';
import { InvalidWeatherDataError, parseWeatherResponse } from './parse';

const NOW_MS = Date.UTC(2026, 0, 15, 11, 35);
const OBSERVED_SECONDS = Math.floor(Date.UTC(2026, 0, 15, 11, 30) / 1000);
const FUTURE_TOLERANCE_MS = 10 * 60 * 1000;
const NEARBY_GRID_POINT = { latitude: 49.81663, longitude: 19.039642 };

const VALID_CURRENT = {
  temperature_2m: 2.4,
  apparent_temperature: -1.2,
  weather_code: 61,
  precipitation: 0.2,
  wind_speed_10m: 12.6,
  is_day: 1,
  time: OBSERVED_SECONDS,
  interval: 900,
};

const VALID_UNITS = {
  temperature_2m: '°C',
  apparent_temperature: '°C',
  weather_code: 'wmo code',
  precipitation: 'mm',
  wind_speed_10m: 'km/h',
  interval: 'seconds',
  is_day: '',
};

const EXPECTED_READING = {
  temperatureCelsius: 2.4,
  observedAtUnixSeconds: OBSERVED_SECONDS,
  apparentTemperatureCelsius: -1.2,
  precipitation: { millimetres: 0.2, intervalSeconds: 900 },
  windSpeedKmh: 12.6,
  weatherCode: 61,
  isDay: true,
};

function makeCurrent(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...VALID_CURRENT, ...overrides };
}

function makeUnits(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...VALID_UNITS, ...overrides };
}

function makePayload(
  current: Record<string, unknown> = makeCurrent(),
  units: unknown = makeUnits(),
  location: Record<string, unknown> = NEARBY_GRID_POINT,
): unknown {
  return { ...location, current, current_units: units };
}

function parse(
  current: Record<string, unknown> = makeCurrent(),
  units: unknown = makeUnits(),
): ReturnType<typeof parseWeatherResponse> {
  return parseWeatherResponse(makePayload(current, units), NOW_MS);
}

describe('parseWeatherResponse', () => {
  it('accepts a complete coherent current reading', () => {
    expect(parse()).toEqual(EXPECTED_READING);
  });

  it.each([2.4, -5.2, 0, 0.5])('accepts a finite core temperature of %s °C', (temperature) => {
    expect(parse(makeCurrent({ temperature_2m: temperature })).temperatureCelsius).toBe(
      temperature,
    );
  });

  it('preserves fractional precision', () => {
    expect(parse(makeCurrent({ temperature_2m: 12.34567 })).temperatureCelsius).toBe(12.34567);
  });

  it.each([
    ['missing temperature', makeCurrent({ temperature_2m: undefined })],
    ['null temperature', makeCurrent({ temperature_2m: null })],
    ['string temperature', makeCurrent({ temperature_2m: '2.4' })],
    ['NaN temperature', makeCurrent({ temperature_2m: Number.NaN })],
    ['positive infinity', makeCurrent({ temperature_2m: Number.POSITIVE_INFINITY })],
    ['negative infinity', makeCurrent({ temperature_2m: Number.NEGATIVE_INFINITY })],
  ])('rejects a %s', (_label, current) => {
    expect(() => parse(current)).toThrow(InvalidWeatherDataError);
  });

  it.each([undefined, null, '°F', 'C', 'celsius'])(
    'rejects an unexpected core temperature unit: %s',
    (unit) => {
      expect(() => parse(makeCurrent(), makeUnits({ temperature_2m: unit }))).toThrow(
        InvalidWeatherDataError,
      );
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
    expect(() => parse(current)).toThrow(InvalidWeatherDataError);
  });

  it('rejects timestamps expressed in milliseconds', () => {
    expect(() => parse(makeCurrent({ time: NOW_MS }))).toThrow(InvalidWeatherDataError);
  });

  it('rejects a materially future timestamp', () => {
    const futureSeconds = Math.floor((NOW_MS + FUTURE_TOLERANCE_MS + 60_000) / 1000);

    expect(() => parse(makeCurrent({ time: futureSeconds }))).toThrow(InvalidWeatherDataError);
  });

  it('accepts small clock skew at the future boundary', () => {
    const nearFutureSeconds = Math.floor((NOW_MS + FUTURE_TOLERANCE_MS) / 1000);

    expect(parse(makeCurrent({ time: nearFutureSeconds })).observedAtUnixSeconds).toBe(
      nearFutureSeconds,
    );
  });

  it('accepts an old timestamp and leaves staleness to the freshness layer', () => {
    const oldSeconds = OBSERVED_SECONDS - 2 * 60 * 60;

    expect(parse(makeCurrent({ time: oldSeconds })).observedAtUnixSeconds).toBe(oldSeconds);
  });

  it.each([
    ['null payload', null],
    ['array payload', []],
    ['string payload', '{"current":{}}'],
    ['missing current', { ...NEARBY_GRID_POINT, current_units: VALID_UNITS }],
    ['null current', { ...NEARBY_GRID_POINT, current: null, current_units: VALID_UNITS }],
    ['array current', { ...NEARBY_GRID_POINT, current: [], current_units: VALID_UNITS }],
    ['missing units', { ...NEARBY_GRID_POINT, current: makeCurrent() }],
    ['null units', { ...NEARBY_GRID_POINT, current: makeCurrent(), current_units: null }],
  ])('rejects invalid response structure: %s', (_label, payload) => {
    expect(() => parseWeatherResponse(payload, NOW_MS)).toThrow(InvalidWeatherDataError);
  });

  it('accepts coordinates at the model-grid tolerance boundary', () => {
    const result = parseWeatherResponse(
      makePayload(makeCurrent(), makeUnits(), {
        latitude: WEATHER_REFERENCE_LOCATION.latitude + MAX_LOCATION_OFFSET_DEGREES,
        longitude: WEATHER_REFERENCE_LOCATION.longitude - MAX_LOCATION_OFFSET_DEGREES,
      }),
      NOW_MS,
    );

    expect(result.temperatureCelsius).toBe(2.4);
  });

  it.each([
    ['Warsaw', { latitude: 52.2297, longitude: 21.0122 }],
    ['missing latitude', { longitude: 19.04 }],
    ['missing longitude', { latitude: 49.82 }],
    ['null coordinates', { latitude: null, longitude: null }],
    ['string coordinates', { latitude: '49.82', longitude: '19.04' }],
    ['NaN latitude', { latitude: Number.NaN, longitude: 19.04 }],
    ['infinite longitude', { latitude: 49.82, longitude: Number.POSITIVE_INFINITY }],
    ['out-of-range coordinates', { latitude: 95, longitude: 200 }],
    [
      'latitude outside the tolerance',
      {
        latitude: WEATHER_REFERENCE_LOCATION.latitude + MAX_LOCATION_OFFSET_DEGREES + 0.0001,
        longitude: WEATHER_REFERENCE_LOCATION.longitude,
      },
    ],
    [
      'longitude outside the tolerance',
      {
        latitude: WEATHER_REFERENCE_LOCATION.latitude,
        longitude: WEATHER_REFERENCE_LOCATION.longitude + MAX_LOCATION_OFFSET_DEGREES + 0.0001,
      },
    ],
  ])('rejects %s coordinates', (_label, location) => {
    expect(() => parseWeatherResponse(makePayload(makeCurrent(), makeUnits(), location), NOW_MS)).toThrow(
      InvalidWeatherDataError,
    );
  });

  it('accepts a model grid point that differs from the requested coordinates', () => {
    const gridPoint = { latitude: 49.81663, longitude: 19.039642 };

    expect(gridPoint.latitude).not.toBe(49.82);
    expect(gridPoint.longitude).not.toBe(19.04);

    expect(
      parseWeatherResponse(
        {
          ...gridPoint,
          timezone: 'Europe/Warsaw',
          current_units: { ...VALID_UNITS, time: 'unixtime' },
          current: { ...makeCurrent(), interval: 900 },
        },
        NOW_MS,
      ),
    ).toEqual(EXPECTED_READING);
  });

  it('accepts valid zero values instead of treating them as missing', () => {
    const result = parse(
      makeCurrent({
        apparent_temperature: 0,
        precipitation: 0,
        wind_speed_10m: 0,
        weather_code: 0,
        is_day: 0,
      }),
    );

    expect(result).toMatchObject({
      temperatureCelsius: 2.4,
      apparentTemperatureCelsius: 0,
      precipitation: { millimetres: 0, intervalSeconds: 900 },
      windSpeedKmh: 0,
      weatherCode: 0,
      isDay: false,
    });
  });

  it.each([0, 1, -1.2, -25])('accepts a finite apparent temperature of %s °C', (value) => {
    expect(parse(makeCurrent({ apparent_temperature: value })).apparentTemperatureCelsius).toBe(
      value,
    );
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['string', '-1.2'],
    ['NaN', Number.NaN],
    ['positive infinity', Number.POSITIVE_INFINITY],
    ['negative infinity', Number.NEGATIVE_INFINITY],
  ])('marks a %s apparent temperature unavailable', (_label, value) => {
    const result = parse(makeCurrent({ apparent_temperature: value }));

    expect(result.apparentTemperatureCelsius).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
  });

  it('marks apparent temperature unavailable for an unexpected unit', () => {
    const result = parse(makeCurrent(), makeUnits({ apparent_temperature: '°F' }));

    expect(result.apparentTemperatureCelsius).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
    expect(result.windSpeedKmh).toBe(12.6);
  });

  it.each([0, 0.1, 12.6])('accepts a finite non-negative wind speed of %s km/h', (value) => {
    expect(parse(makeCurrent({ wind_speed_10m: value })).windSpeedKmh).toBe(value);
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['string', '12.6'],
    ['negative', -0.1],
    ['NaN', Number.NaN],
    ['positive infinity', Number.POSITIVE_INFINITY],
    ['negative infinity', Number.NEGATIVE_INFINITY],
  ])('marks a %s wind speed unavailable', (_label, value) => {
    const result = parse(makeCurrent({ wind_speed_10m: value }));

    expect(result.windSpeedKmh).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
    expect(result.apparentTemperatureCelsius).toBe(-1.2);
  });

  it('marks wind speed unavailable for an unexpected unit', () => {
    const result = parse(makeCurrent(), makeUnits({ wind_speed_10m: 'm/s' }));

    expect(result.windSpeedKmh).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
    expect(result.apparentTemperatureCelsius).toBe(-1.2);
  });

  it.each([
    ['a missing interval', makeCurrent({ interval: undefined }), makeUnits()],
    ['a null interval', makeCurrent({ interval: null }), makeUnits()],
    ['a string interval', makeCurrent({ interval: '900' }), makeUnits()],
    ['a zero interval', makeCurrent({ interval: 0 }), makeUnits()],
    ['a negative interval', makeCurrent({ interval: -900 }), makeUnits()],
    ['a fractional interval', makeCurrent({ interval: 900.5 }), makeUnits()],
    ['a NaN interval', makeCurrent({ interval: Number.NaN }), makeUnits()],
    ['an infinite interval', makeCurrent({ interval: Number.POSITIVE_INFINITY }), makeUnits()],
    ['an interval beyond one day', makeCurrent({ interval: 86_401 }), makeUnits()],
    ['a non-seconds interval unit', makeCurrent(), makeUnits({ interval: 'minutes' })],
  ])('marks precipitation unavailable for %s', (_label, current, units) => {
    const result = parse(current, units);

    expect(result.precipitation).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
    expect(result.apparentTemperatureCelsius).toBe(-1.2);
    expect(result.windSpeedKmh).toBe(12.6);
    expect(result.weatherCode).toBe(61);
  });

  it.each([
    ['a missing precipitation amount', undefined],
    ['a null precipitation amount', null],
    ['a string precipitation amount', '0.2'],
    ['a negative precipitation amount', -0.1],
    ['a NaN precipitation amount', Number.NaN],
    ['an infinite precipitation amount', Number.POSITIVE_INFINITY],
  ])('marks precipitation with %s unavailable', (_label, value) => {
    const result = parse(makeCurrent({ precipitation: value }));

    expect(result.precipitation).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
  });

  it('marks precipitation unavailable for an unexpected unit', () => {
    const result = parse(makeCurrent(), makeUnits({ precipitation: 'inch' }));

    expect(result.precipitation).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
    expect(result.windSpeedKmh).toBe(12.6);
  });

  it('accepts the reporting interval boundary of one day', () => {
    expect(parse(makeCurrent({ interval: 86_400 })).precipitation).toEqual({
      millimetres: 0.2,
      intervalSeconds: 86_400,
    });
  });

  it.each([
    ['an unknown gap code', 4],
    ['an unknown drizzle-to-rain code', 52],
    ['an unknown thunderstorm code', 98],
    ['an unknown out-of-range code', 100],
    ['a negative code', -1],
    ['a fractional code', 61.5],
    ['a numeric string code', '61'],
    ['a null code', null],
    ['a NaN code', Number.NaN],
  ])('marks conditions unavailable for %s', (_label, value) => {
    const result = parse(makeCurrent({ weather_code: value }));

    expect(result.weatherCode).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
    expect(result.apparentTemperatureCelsius).toBe(-1.2);
    expect(result.precipitation).not.toBeNull();
  });

  it('marks conditions unavailable for an unexpected weather code unit', () => {
    const result = parse(makeCurrent(), makeUnits({ weather_code: '' }));

    expect(result.weatherCode).toBeNull();
    expect(result.isDay).toBe(true);
  });

  it.each([
    [0, false],
    [1, true],
    [2, null],
    [-1, null],
    [0.5, null],
    ['1', null],
    [true, null],
    [null, null],
    [undefined, null],
  ])('normalizes is_day value %s to %s', (value, expected) => {
    const result = parse(makeCurrent({ is_day: value }));

    expect(result.isDay).toBe(expected);
    expect(result.weatherCode).toBe(61);
  });

  it('keeps a valid core when every supplementary value is unavailable', () => {
    const result = parse(
      makeCurrent({
        apparent_temperature: null,
        precipitation: null,
        wind_speed_10m: -1,
        weather_code: 4,
        is_day: 3,
      }),
      makeUnits({
        apparent_temperature: '°F',
        precipitation: 'inch',
        wind_speed_10m: 'm/s',
        weather_code: '',
      }),
    );

    expect(result).toEqual({
      temperatureCelsius: 2.4,
      observedAtUnixSeconds: OBSERVED_SECONDS,
      apparentTemperatureCelsius: null,
      precipitation: null,
      windSpeedKmh: null,
      weatherCode: null,
      isDay: null,
    });
  });
});
