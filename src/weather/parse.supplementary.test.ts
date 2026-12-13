import { describe, expect, it } from 'vitest';
import { InvalidWeatherDataError, parseWeatherResponse } from './parse';
import type { WeatherReading } from './types';

/**
 * Independent verification of the supplementary part of the provider contract.
 *
 * The fixtures mirror a live Open-Meteo response for Bielsko-Biała
 * (current_units exactly as the API returns them: "wmo code", "seconds",
 * "mm", "km/h", "°C" and an empty is_day unit).
 */
const NOW_MS = Date.UTC(2026, 0, 15, 11, 35);
const OBSERVED_SECONDS = Math.floor(Date.UTC(2026, 0, 15, 11, 30) / 1000);
const GRID_POINT = { latitude: 49.81663, longitude: 19.039642 };

const VALID_UNITS = {
  time: 'unixtime',
  interval: 'seconds',
  temperature_2m: '°C',
  apparent_temperature: '°C',
  weather_code: 'wmo code',
  precipitation: 'mm',
  wind_speed_10m: 'km/h',
  is_day: '',
};

const VALID_CURRENT = {
  time: OBSERVED_SECONDS,
  interval: 900,
  temperature_2m: 2.4,
  apparent_temperature: -1.2,
  weather_code: 61,
  precipitation: 0.2,
  wind_speed_10m: 12.6,
  is_day: 1,
};

const DOCUMENTED_WMO_CODES = [
  0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86,
  95, 96, 97, 99,
];

function parse(
  current: Record<string, unknown> = {},
  units: Record<string, unknown> = {},
  nowMs: number = NOW_MS,
): WeatherReading {
  return parseWeatherResponse(
    {
      ...GRID_POINT,
      current: { ...VALID_CURRENT, ...current },
      current_units: { ...VALID_UNITS, ...units },
    },
    nowMs,
  );
}

describe('supplementary validation is independent per value', () => {
  it('keeps every other supplementary value when the apparent temperature is invalid', () => {
    const result = parse({ apparent_temperature: 'nie-liczba' });

    expect(result.apparentTemperatureCelsius).toBeNull();
    expect(result.precipitation).toEqual({ millimetres: 0.2, intervalSeconds: 900 });
    expect(result.windSpeedKmh).toBe(12.6);
    expect(result.weatherCode).toBe(61);
    expect(result.isDay).toBe(true);
    expect(result.temperatureCelsius).toBe(2.4);
    expect(result.observedAtUnixSeconds).toBe(OBSERVED_SECONDS);
  });

  it('keeps every other supplementary value when the precipitation amount is invalid', () => {
    const result = parse({ precipitation: -0.1 });

    expect(result.precipitation).toBeNull();
    expect(result.apparentTemperatureCelsius).toBe(-1.2);
    expect(result.windSpeedKmh).toBe(12.6);
    expect(result.weatherCode).toBe(61);
    expect(result.isDay).toBe(true);
    expect(result.temperatureCelsius).toBe(2.4);
  });

  it('keeps every other supplementary value when the reporting interval is invalid', () => {
    const result = parse({ interval: 0 });

    expect(result.precipitation).toBeNull();
    expect(result.apparentTemperatureCelsius).toBe(-1.2);
    expect(result.windSpeedKmh).toBe(12.6);
    expect(result.weatherCode).toBe(61);
    expect(result.isDay).toBe(true);
    expect(result.temperatureCelsius).toBe(2.4);
  });

  it('keeps every other supplementary value when the wind speed is invalid', () => {
    const result = parse({ wind_speed_10m: -1 });

    expect(result.windSpeedKmh).toBeNull();
    expect(result.apparentTemperatureCelsius).toBe(-1.2);
    expect(result.precipitation).toEqual({ millimetres: 0.2, intervalSeconds: 900 });
    expect(result.weatherCode).toBe(61);
    expect(result.isDay).toBe(true);
    expect(result.temperatureCelsius).toBe(2.4);
  });

  it('keeps every other supplementary value when the weather code is invalid', () => {
    const result = parse({ weather_code: 4 });

    expect(result.weatherCode).toBeNull();
    expect(result.apparentTemperatureCelsius).toBe(-1.2);
    expect(result.precipitation).toEqual({ millimetres: 0.2, intervalSeconds: 900 });
    expect(result.windSpeedKmh).toBe(12.6);
    expect(result.isDay).toBe(true);
    expect(result.temperatureCelsius).toBe(2.4);
  });

  it('keeps every other supplementary value when the day/night flag is invalid', () => {
    const result = parse({ is_day: 7 });

    expect(result.isDay).toBeNull();
    expect(result.apparentTemperatureCelsius).toBe(-1.2);
    expect(result.precipitation).toEqual({ millimetres: 0.2, intervalSeconds: 900 });
    expect(result.windSpeedKmh).toBe(12.6);
    expect(result.weatherCode).toBe(61);
    expect(result.temperatureCelsius).toBe(2.4);
  });

  it('keeps the core reading when every supplementary value is invalid', () => {
    const result = parse(
      {
        apparent_temperature: null,
        precipitation: null,
        wind_speed_10m: -1,
        weather_code: 4,
        is_day: 3,
      },
      {
        apparent_temperature: '°F',
        precipitation: 'inch',
        wind_speed_10m: 'm/s',
        weather_code: '',
      },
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

describe('precipitation interval coupling', () => {
  it.each([
    ['the smallest positive interval', 1, true],
    ['a whole minute', 60, true],
    ['the default fifteen minutes', 900, true],
    ['the reporting boundary of one day', 86_400, true],
    ['one second beyond the boundary', 86_401, false],
    ['zero', 0, false],
    ['a negative interval', -900, false],
    ['a fractional interval', 900.5, false],
    ['a string interval', '900', false],
    ['a NaN interval', Number.NaN, false],
    ['an infinite interval', Number.POSITIVE_INFINITY, false],
  ])('treats %s as %s', (_label, interval, available) => {
    const result = parse({ interval });

    if (available) {
      expect(result.precipitation).toEqual({ millimetres: 0.2, intervalSeconds: interval });
    } else {
      expect(result.precipitation).toBeNull();
    }
  });

  it.each([
    ['a missing interval unit', { interval: undefined }],
    ['a minutes interval unit', { interval: 'minutes' }],
    ['a milliseconds interval unit', { interval: 'milliseconds' }],
    ['an empty interval unit', { interval: '' }],
  ])('makes precipitation unavailable for %s', (_label, units) => {
    const result = parse({}, units);

    expect(result.precipitation).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
  });

  it('makes precipitation unavailable when the amount has no reporting interval', () => {
    const result = parse({ precipitation: 1.4, interval: undefined });

    expect(result.precipitation).toBeNull();
  });

  it('never returns a partially filled precipitation reading', () => {
    const result = parse({ precipitation: 1.4, interval: 'minutes' });

    expect(result.precipitation).toBeNull();
  });
});

describe('zero is a value, never an absence', () => {
  it('keeps a zero amount together with its reporting interval', () => {
    expect(parse({ precipitation: 0 }).precipitation).toEqual({
      millimetres: 0,
      intervalSeconds: 900,
    });
  });

  it('accepts a zero apparent temperature, wind speed, amount and clear-sky code', () => {
    const result = parse({
      apparent_temperature: 0,
      precipitation: 0,
      wind_speed_10m: 0,
      weather_code: 0,
      is_day: 0,
    });

    expect(result.apparentTemperatureCelsius).toBe(0);
    expect(result.windSpeedKmh).toBe(0);
    expect(result.precipitation).toEqual({ millimetres: 0, intervalSeconds: 900 });
    expect(result.weatherCode).toBe(0);
    expect(result.isDay).toBe(false);
  });

  it('rejects a zero apparent temperature carrying an unexpected unit', () => {
    const result = parse({ apparent_temperature: 0 }, { apparent_temperature: '°F' });

    expect(result.apparentTemperatureCelsius).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
  });

  it('rejects a zero wind speed carrying an unexpected unit', () => {
    const result = parse({ wind_speed_10m: 0 }, { wind_speed_10m: 'm/s' });

    expect(result.windSpeedKmh).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
  });

  it('rejects a zero precipitation amount carrying an unexpected unit', () => {
    const result = parse({ precipitation: 0 }, { precipitation: 'inch' });

    expect(result.precipitation).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
  });

  it('never turns a clear-sky code with an unexpected unit into clear weather', () => {
    const result = parse({ weather_code: 0 }, { weather_code: '' });

    expect(result.weatherCode).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
  });
});

describe('weather codes', () => {
  it('supports exactly the documented code set', () => {
    for (let code = 0; code <= 100; code += 1) {
      const result = parse({ weather_code: code });

      if (DOCUMENTED_WMO_CODES.includes(code)) {
        expect(result.weatherCode, `code ${code}`).toBe(code);
      } else {
        expect(result.weatherCode, `code ${code}`).toBeNull();
      }
    }
  });

  it.each([
    ['a gap between clear and fog', 4],
    ['a gap between drizzle and rain', 52],
    ['a gap between rain and snow', 68],
    ['a gap before thunderstorms', 94],
    ['a gap between thunderstorms', 98],
    ['a code beyond the documented range', 100],
    ['a negative code', -1],
  ])('never interprets %s as clear weather', (_label, code) => {
    const result = parse({ weather_code: code });

    expect(result.weatherCode).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
    expect(result.apparentTemperatureCelsius).toBe(-1.2);
    expect(result.precipitation).not.toBeNull();
    expect(result.windSpeedKmh).toBe(12.6);
  });

  it('keeps a clear sky distinct from an unknown code', () => {
    expect(parse({ weather_code: 0 }).weatherCode).toBe(0);
    expect(parse({ weather_code: 4 }).weatherCode).toBeNull();
    expect(parse({ weather_code: null }).weatherCode).toBeNull();
  });
});

describe('day and night flag', () => {
  it.each([
    [0, false],
    [1, true],
  ])('accepts the documented value %s', (value, expected) => {
    const result = parse({ is_day: value });

    expect(result.isDay).toBe(expected);
    expect(result.weatherCode).toBe(61);
    expect(result.temperatureCelsius).toBe(2.4);
  });

  it.each([
    ['an out-of-range integer', 2],
    ['a negative integer', -1],
    ['a fractional value', 0.5],
    ['a numeric string', '1'],
    ['a boolean', true],
    ['a null value', null],
    ['an undefined value', undefined],
    ['a NaN value', Number.NaN],
    ['an infinite value', Number.POSITIVE_INFINITY],
  ])('marks the day/night flag unavailable for %s', (_label, value) => {
    const result = parse({ is_day: value });

    expect(result.isDay).toBeNull();
    expect(result.weatherCode).toBe(61);
    expect(result.apparentTemperatureCelsius).toBe(-1.2);
    expect(result.precipitation).not.toBeNull();
    expect(result.windSpeedKmh).toBe(12.6);
  });
});

describe('core validation stays strict', () => {
  it.each([
    ['a missing temperature', { temperature_2m: undefined }],
    ['a null temperature', { temperature_2m: null }],
    ['a non-finite temperature', { temperature_2m: Number.NaN }],
    ['a missing timestamp', { time: undefined }],
    ['a fractional timestamp', { time: OBSERVED_SECONDS + 0.5 }],
  ])('rejects %s even when every supplementary value is valid', (_label, current) => {
    expect(() => parse(current)).toThrow(InvalidWeatherDataError);
  });

  it('rejects an unexpected core temperature unit even when every supplementary value is valid', () => {
    expect(() => parse({}, { temperature_2m: '°F' })).toThrow(InvalidWeatherDataError);
  });

  it('rejects coordinates outside the plausible neighbourhood', () => {
    expect(() =>
      parseWeatherResponse(
        {
          latitude: 52.2297,
          longitude: 21.0122,
          current: { ...VALID_CURRENT },
          current_units: { ...VALID_UNITS },
        },
        NOW_MS,
      ),
    ).toThrow(InvalidWeatherDataError);
  });
});
