// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { InvalidWeatherDataError, parseWeatherResponse } from './parse';
import type { WeatherReading } from './types';
import {
  DOCUMENTED_WMO_CODES,
  FIXED_NOW_MS as NOW_MS,
  OBSERVED_UNIX_SECONDS as OBSERVED_SECONDS,
  weatherPayload,
  type WeatherPayloadOptions,
} from '../test/weatherFixtures';

const FUTURE_TOLERANCE_MS = 10 * 60 * 1000;
const REFERENCE_LATITUDE = 49.82;
const REFERENCE_LONGITUDE = 19.04;
const LOCATION_TOLERANCE_DEGREES = 0.25;

const COMPLETE_READING: WeatherReading = {
  temperatureCelsius: 2.4,
  observedAtUnixSeconds: OBSERVED_SECONDS,
  apparentTemperatureCelsius: -1.2,
  precipitationMillimetres: 0.2,
  reportingIntervalSeconds: 900,
  windSpeedKmh: 12.6,
  weatherCode: 61,
  isDay: true,
};

function parseSnapshot(options: WeatherPayloadOptions = {}) {
  return parseWeatherResponse(weatherPayload(options), NOW_MS);
}

function parse(options: WeatherPayloadOptions = {}): WeatherReading {
  return parseSnapshot(options).current;
}

describe('provider response contract', () => {
  it('accepts an Open-Meteo shaped response with independent expected values', () => {
    const payload = {
      latitude: 49.81663,
      longitude: 19.039642,
      timezone: 'Europe/Warsaw',
      current_units: {
        time: 'unixtime',
        interval: 'seconds',
        temperature_2m: '°C',
        apparent_temperature: '°C',
        weather_code: 'wmo code',
        precipitation: 'mm',
        wind_speed_10m: 'km/h',
        is_day: '',
      },
      current: {
        time: OBSERVED_SECONDS,
        interval: 900,
        temperature_2m: 2.4,
        apparent_temperature: -1.2,
        weather_code: 61,
        precipitation: 0.2,
        wind_speed_10m: 12.6,
        is_day: 1,
      },
    };

    expect(parseWeatherResponse(payload, NOW_MS)).toEqual({
      current: COMPLETE_READING,
      hourly: null,
      daily: null,
    });
  });
});

describe('required core reading', () => {
  it.each([2.4, -5.2, 0, 0.5, 12.34567])(
    'accepts core temperature %s °C without rounding source precision',
    (temperature) => {
      expect(parse({ current: { temperature_2m: temperature } }).temperatureCelsius).toBe(
        temperature,
      );
    },
  );

  const invalidTemperatureCases: ReadonlyArray<[string, WeatherPayloadOptions]> = [
    ['missing', { omit: { current: ['temperature_2m'] } }],
    ['undefined', { current: { temperature_2m: undefined } }],
    ['null', { current: { temperature_2m: null } }],
    ['string', { current: { temperature_2m: '2.4' } }],
    ['NaN', { current: { temperature_2m: Number.NaN } }],
    ['positive infinity', { current: { temperature_2m: Number.POSITIVE_INFINITY } }],
    ['negative infinity', { current: { temperature_2m: Number.NEGATIVE_INFINITY } }],
  ];

  it.each(invalidTemperatureCases)('rejects a %s core temperature', (_label, options) => {
    expect(() => parse(options)).toThrow(InvalidWeatherDataError);
  });

  const invalidTemperatureUnitCases: ReadonlyArray<[string, WeatherPayloadOptions]> = [
    ['missing', { omit: { currentUnits: ['temperature_2m'] } }],
    ['undefined', { currentUnits: { temperature_2m: undefined } }],
    ['null', { currentUnits: { temperature_2m: null } }],
    ['°F', { currentUnits: { temperature_2m: '°F' } }],
    ['C', { currentUnits: { temperature_2m: 'C' } }],
    ['celsius', { currentUnits: { temperature_2m: 'celsius' } }],
  ];

  it.each(invalidTemperatureUnitCases)(
    'rejects a %s core temperature unit',
    (_label, options) => {
      expect(() => parse(options)).toThrow(InvalidWeatherDataError);
    },
  );

  const invalidTimestampCases: ReadonlyArray<[string, WeatherPayloadOptions]> = [
    ['missing', { omit: { current: ['time'] } }],
    ['undefined', { current: { time: undefined } }],
    ['null', { current: { time: null } }],
    ['string', { current: { time: String(OBSERVED_SECONDS) } }],
    ['NaN', { current: { time: Number.NaN } }],
    ['infinite', { current: { time: Number.POSITIVE_INFINITY } }],
    ['fractional', { current: { time: OBSERVED_SECONDS + 0.5 } }],
    // Only the representable-range bound rejects this value; every other
    // timestamp condition stays valid and the reading is in the past.
    ['unrepresentable', { current: { time: -8_640_000_000_001 } }],
  ];

  it.each(invalidTimestampCases)('rejects a %s source timestamp', (_label, options) => {
    expect(() => parse(options)).toThrow(InvalidWeatherDataError);
  });

  it('rejects timestamps expressed in milliseconds', () => {
    expect(() => parse({ current: { time: NOW_MS } })).toThrow(InvalidWeatherDataError);
  });

  it('accepts small clock skew at the exact future boundary', () => {
    const nearFutureSeconds = Math.floor((NOW_MS + FUTURE_TOLERANCE_MS) / 1000);

    expect(parse({ current: { time: nearFutureSeconds } }).observedAtUnixSeconds).toBe(
      nearFutureSeconds,
    );
  });

  it('rejects a timestamp one second beyond the future tolerance', () => {
    const justTooFutureSeconds = Math.floor((NOW_MS + FUTURE_TOLERANCE_MS) / 1000) + 1;

    expect(() => parse({ current: { time: justTooFutureSeconds } })).toThrow(
      InvalidWeatherDataError,
    );
  });

  it('accepts an old timestamp and leaves staleness to the freshness layer', () => {
    const oldSeconds = OBSERVED_SECONDS - 2 * 60 * 60;

    expect(parse({ current: { time: oldSeconds } }).observedAtUnixSeconds).toBe(oldSeconds);
  });

  it.each([
    ['null payload', null],
    ['array payload', []],
    ['string payload', '{"current":{}}'],
    ['missing current', weatherPayload({ omit: { top: ['current'] } })],
    ['null current', weatherPayload({ current: null })],
    ['array current', weatherPayload({ current: [] })],
    ['missing units', weatherPayload({ omit: { top: ['current_units'] } })],
    ['null units', weatherPayload({ currentUnits: null })],
    ['array units', weatherPayload({ currentUnits: [] })],
  ])('rejects invalid response structure: %s', (_label, payload) => {
    expect(() => parseWeatherResponse(payload, NOW_MS)).toThrow(InvalidWeatherDataError);
  });
});

describe('location plausibility', () => {
  it.each([
    ['north-east', 1, 1],
    ['north-west', 1, -1],
    ['south-east', -1, 1],
    ['south-west', -1, -1],
  ] as ReadonlyArray<[string, number, number]>)(
    'accepts %s coordinates at the exact model-grid tolerance boundary',
    (_label, latitudeSign, longitudeSign) => {
      const result = parse({
        latitude: REFERENCE_LATITUDE + latitudeSign * LOCATION_TOLERANCE_DEGREES,
        longitude: REFERENCE_LONGITUDE + longitudeSign * LOCATION_TOLERANCE_DEGREES,
      });

      expect(result.temperatureCelsius).toBe(2.4);
    },
  );

  it.each([
    ['Warsaw', { latitude: 52.2297, longitude: 21.0122 }],
    ['missing latitude', { omit: { top: ['latitude'] } }],
    ['missing longitude', { omit: { top: ['longitude'] } }],
    ['null coordinates', { latitude: null, longitude: null }],
    ['string coordinates', { latitude: '49.82', longitude: '19.04' }],
    ['NaN latitude', { latitude: Number.NaN, longitude: 19.04 }],
    ['infinite longitude', { latitude: 49.82, longitude: Number.POSITIVE_INFINITY }],
    ['latitude out of geographic range', { latitude: 91, longitude: 19.04 }],
    ['longitude out of geographic range', { latitude: 49.82, longitude: 181 }],
    ['north latitude outside the tolerance', { latitude: 50.0701, longitude: 19.04 }],
    ['south latitude outside the tolerance', { latitude: 49.5699, longitude: 19.04 }],
    ['east longitude outside the tolerance', { latitude: 49.82, longitude: 19.2901 }],
    ['west longitude outside the tolerance', { latitude: 49.82, longitude: 18.7899 }],
  ])('rejects %s coordinates', (_label, options) => {
    expect(() => parse(options as WeatherPayloadOptions)).toThrow(InvalidWeatherDataError);
  });
});

describe('supplementary values are independent', () => {
  it.each([0, 1, -1.2, -25])('accepts apparent temperature %s °C', (value) => {
    expect(
      parse({ current: { apparent_temperature: value } }).apparentTemperatureCelsius,
    ).toBe(value);
  });

  const invalidApparentCases: ReadonlyArray<[string, WeatherPayloadOptions]> = [
    ['missing', { omit: { current: ['apparent_temperature'] } }],
    ['undefined', { current: { apparent_temperature: undefined } }],
    ['null', { current: { apparent_temperature: null } }],
    ['string', { current: { apparent_temperature: '-1.2' } }],
    ['NaN', { current: { apparent_temperature: Number.NaN } }],
    ['infinite', { current: { apparent_temperature: Number.POSITIVE_INFINITY } }],
  ];

  it.each(invalidApparentCases)(
    'marks %s apparent temperature unavailable without hiding the core or siblings',
    (_label, options) => {
      const result = parse(options);

      expect(result).toMatchObject({
        temperatureCelsius: 2.4,
        apparentTemperatureCelsius: null,
        precipitationMillimetres: 0.2,
        reportingIntervalSeconds: 900,
        windSpeedKmh: 12.6,
        weatherCode: 61,
        isDay: true,
      });
    },
  );

  it('marks apparent temperature unavailable for an unexpected unit even at zero', () => {
    const result = parse({
      current: { apparent_temperature: 0 },
      currentUnits: { apparent_temperature: '°F' },
    });

    expect(result.apparentTemperatureCelsius).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
    expect(result.windSpeedKmh).toBe(12.6);
  });

  it.each([0, 0.1, 12.6])('accepts wind speed %s km/h', (value) => {
    expect(parse({ current: { wind_speed_10m: value } }).windSpeedKmh).toBe(value);
  });

  const invalidWindCases: ReadonlyArray<[string, WeatherPayloadOptions]> = [
    ['missing', { omit: { current: ['wind_speed_10m'] } }],
    ['undefined', { current: { wind_speed_10m: undefined } }],
    ['null', { current: { wind_speed_10m: null } }],
    ['string', { current: { wind_speed_10m: '12.6' } }],
    ['negative', { current: { wind_speed_10m: -0.1 } }],
    ['NaN', { current: { wind_speed_10m: Number.NaN } }],
    ['positive infinity', { current: { wind_speed_10m: Number.POSITIVE_INFINITY } }],
    ['negative infinity', { current: { wind_speed_10m: Number.NEGATIVE_INFINITY } }],
  ];

  it.each(invalidWindCases)(
    'marks %s wind speed unavailable without hiding the core or siblings',
    (_label, options) => {
      const result = parse(options);

      expect(result).toMatchObject({
        temperatureCelsius: 2.4,
        apparentTemperatureCelsius: -1.2,
        precipitationMillimetres: 0.2,
        reportingIntervalSeconds: 900,
        windSpeedKmh: null,
        weatherCode: 61,
        isDay: true,
      });
    },
  );

  it('marks wind speed unavailable for an unexpected unit even at zero', () => {
    const result = parse({
      current: { wind_speed_10m: 0 },
      currentUnits: { wind_speed_10m: 'm/s' },
    });

    expect(result.windSpeedKmh).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
    expect(result.apparentTemperatureCelsius).toBe(-1.2);
  });

  const intervalCases: ReadonlyArray<[string, unknown, boolean]> = [
    ['the smallest positive interval', 1, true],
    ['a whole minute', 60, true],
    ['the default fifteen minutes', 900, true],
    ['the reporting boundary of one day', 86_400, true],
    ['one second beyond the 24-hour boundary', 86_401, false],
    ['zero', 0, false],
    ['a negative interval', -900, false],
    ['a fractional interval', 900.5, false],
    ['a string interval', '900', false],
    ['NaN', Number.NaN, false],
    ['infinity', Number.POSITIVE_INFINITY, false],
  ];

  it.each(intervalCases)(
    'treats %s reporting interval as %s and keeps the core and amount valid',
    (_label, interval, available) => {
      const result = parse({ current: { interval } });

      expect(result.temperatureCelsius).toBe(2.4);
      expect(result.apparentTemperatureCelsius).toBe(-1.2);
      expect(result.windSpeedKmh).toBe(12.6);
      expect(result.weatherCode).toBe(61);
      expect(result.isDay).toBe(true);
      expect(result.precipitationMillimetres).toBe(0.2);
      expect(result.reportingIntervalSeconds).toBe(available ? interval : null);
    },
  );

  it.each([
    ['missing interval property', { omit: { current: ['interval'] } }],
    ['undefined interval', { current: { interval: undefined } }],
    ['null interval', { current: { interval: null } }],
  ] as ReadonlyArray<[string, WeatherPayloadOptions]>)(
    'marks reporting interval unavailable for a %s without hiding precipitation or siblings',
    (_label, options) => {
      const result = parse(options);

      expect(result.reportingIntervalSeconds).toBeNull();
      expect(result.precipitationMillimetres).toBe(0.2);
      expect(result.temperatureCelsius).toBe(2.4);
      expect(result.apparentTemperatureCelsius).toBe(-1.2);
      expect(result.windSpeedKmh).toBe(12.6);
      expect(result.weatherCode).toBe(61);
    },
  );

  it.each([
    ['a missing unit', { omit: { currentUnits: ['interval'] } }],
    ['an undefined unit', { currentUnits: { interval: undefined } }],
    ['a null unit', { currentUnits: { interval: null } }],
    ['a minutes unit', { currentUnits: { interval: 'minutes' } }],
    ['a milliseconds unit', { currentUnits: { interval: 'milliseconds' } }],
    ['an empty unit', { currentUnits: { interval: '' } }],
  ] as ReadonlyArray<[string, WeatherPayloadOptions]>)(
    'marks reporting interval unavailable for %s without hiding the valid amount',
    (_label, options) => {
      const result = parse(options);

      expect(result.reportingIntervalSeconds).toBeNull();
      expect(result.precipitationMillimetres).toBe(0.2);
      expect(result.temperatureCelsius).toBe(2.4);
      expect(result.apparentTemperatureCelsius).toBe(-1.2);
      expect(result.windSpeedKmh).toBe(12.6);
      expect(result.weatherCode).toBe(61);
    },
  );

  const invalidPrecipitationCases: ReadonlyArray<[string, WeatherPayloadOptions]> = [
    ['missing', { omit: { current: ['precipitation'] } }],
    ['undefined', { current: { precipitation: undefined } }],
    ['null', { current: { precipitation: null } }],
    ['string', { current: { precipitation: '0.2' } }],
    ['negative', { current: { precipitation: -0.1 } }],
    ['NaN', { current: { precipitation: Number.NaN } }],
    ['infinite', { current: { precipitation: Number.POSITIVE_INFINITY } }],
  ];

  it.each(invalidPrecipitationCases)(
    'marks %s precipitation unavailable without hiding the core, interval or siblings',
    (_label, options) => {
      const result = parse(options);

      expect(result).toMatchObject({
        temperatureCelsius: 2.4,
        apparentTemperatureCelsius: -1.2,
        precipitationMillimetres: null,
        reportingIntervalSeconds: 900,
        windSpeedKmh: 12.6,
        weatherCode: 61,
        isDay: true,
      });
    },
  );

  it('marks precipitation unavailable for an unexpected unit even at zero while preserving the interval', () => {
    const result = parse({
      current: { precipitation: 0 },
      currentUnits: { precipitation: 'inch' },
    });

    expect(result.precipitationMillimetres).toBeNull();
    expect(result.reportingIntervalSeconds).toBe(900);
    expect(result.temperatureCelsius).toBe(2.4);
    expect(result.windSpeedKmh).toBe(12.6);
  });

  it('supports exactly the documented WMO weather code set', () => {
    for (let code = 0; code <= 100; code += 1) {
      const result = parse({ current: { weather_code: code } });

      if (DOCUMENTED_WMO_CODES.includes(code)) {
        expect(result.weatherCode, `code ${code}`).toBe(code);
        expect(result.temperatureCelsius).toBe(2.4);
        expect(result.apparentTemperatureCelsius).toBe(-1.2);
        expect(result.precipitationMillimetres).toBe(0.2);
        expect(result.reportingIntervalSeconds).toBe(900);
        expect(result.windSpeedKmh).toBe(12.6);
      } else {
        expect(result.weatherCode, `code ${code}`).toBeNull();
        expect(result.temperatureCelsius).toBe(2.4);
        expect(result.apparentTemperatureCelsius).toBe(-1.2);
        expect(result.precipitationMillimetres).toBe(0.2);
        expect(result.reportingIntervalSeconds).toBe(900);
        expect(result.windSpeedKmh).toBe(12.6);
      }
    }
  });

  const invalidWeatherCodeCases: ReadonlyArray<[string, WeatherPayloadOptions]> = [
    ['missing', { omit: { current: ['weather_code'] } }],
    ['a negative code', { current: { weather_code: -1 } }],
    ['a fractional code', { current: { weather_code: 61.5 } }],
    ['a numeric string', { current: { weather_code: '61' } }],
    ['null', { current: { weather_code: null } }],
    ['NaN', { current: { weather_code: Number.NaN } }],
    ['infinity', { current: { weather_code: Number.POSITIVE_INFINITY } }],
  ];

  it.each(invalidWeatherCodeCases)(
    'marks conditions unavailable for %s without hiding the core or siblings',
    (_label, options) => {
      const result = parse(options);

      expect(result).toMatchObject({
        temperatureCelsius: 2.4,
        apparentTemperatureCelsius: -1.2,
        precipitationMillimetres: 0.2,
        reportingIntervalSeconds: 900,
        windSpeedKmh: 12.6,
        weatherCode: null,
        isDay: true,
      });
    },
  );

  it('marks conditions unavailable for an unexpected unit even at clear-sky code zero', () => {
    const result = parse({
      current: { weather_code: 0 },
      currentUnits: { weather_code: '' },
    });

    expect(result.weatherCode).toBeNull();
    expect(result.temperatureCelsius).toBe(2.4);
    expect(result.isDay).toBe(true);
  });

  it.each([
    [0, false],
    [1, true],
  ])('accepts the documented day/night value %s as %s', (value, expected) => {
    const result = parse({ current: { is_day: value } });

    expect(result.isDay).toBe(expected);
    expect(result.weatherCode).toBe(61);
    expect(result.temperatureCelsius).toBe(2.4);
  });

  const invalidDayNightCases: ReadonlyArray<[string, WeatherPayloadOptions]> = [
    ['missing', { omit: { current: ['is_day'] } }],
    ['undefined', { current: { is_day: undefined } }],
    ['out-of-range', { current: { is_day: 2 } }],
    ['negative', { current: { is_day: -1 } }],
    ['fractional', { current: { is_day: 0.5 } }],
    ['string', { current: { is_day: '1' } }],
    ['boolean', { current: { is_day: true } }],
    ['null', { current: { is_day: null } }],
    ['NaN', { current: { is_day: Number.NaN } }],
    ['infinite', { current: { is_day: Number.POSITIVE_INFINITY } }],
  ];

  it.each(invalidDayNightCases)(
    'marks the day/night flag unavailable for %s without hiding the core or siblings',
    (_label, options) => {
      const result = parse(options);

      expect(result).toMatchObject({
        temperatureCelsius: 2.4,
        apparentTemperatureCelsius: -1.2,
        precipitationMillimetres: 0.2,
        reportingIntervalSeconds: 900,
        windSpeedKmh: 12.6,
        weatherCode: 61,
        isDay: null,
      });
    },
  );

  it('accepts zero measurements as values instead of absences', () => {
    const result = parse({
      current: {
        apparent_temperature: 0,
        precipitation: 0,
        wind_speed_10m: 0,
        weather_code: 0,
        is_day: 0,
      },
    });

    expect(result).toEqual({
      temperatureCelsius: 2.4,
      observedAtUnixSeconds: OBSERVED_SECONDS,
      apparentTemperatureCelsius: 0,
      precipitationMillimetres: 0,
      reportingIntervalSeconds: 900,
      windSpeedKmh: 0,
      weatherCode: 0,
      isDay: false,
    });
  });

  it('keeps a valid core when every supplementary value is unavailable', () => {
    const result = parse({
      current: {
        apparent_temperature: null,
        precipitation: null,
        interval: null,
        wind_speed_10m: -1,
        weather_code: 4,
        is_day: 3,
      },
      currentUnits: {
        apparent_temperature: '°F',
        precipitation: 'inch',
        wind_speed_10m: 'm/s',
        weather_code: '',
      },
    });

    expect(result).toEqual({
      temperatureCelsius: 2.4,
      observedAtUnixSeconds: OBSERVED_SECONDS,
      apparentTemperatureCelsius: null,
      precipitationMillimetres: null,
      reportingIntervalSeconds: null,
      windSpeedKmh: null,
      weatherCode: null,
      isDay: null,
    });
  });
});
