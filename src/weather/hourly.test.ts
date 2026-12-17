// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseWeatherResponse } from './parse';
import {
  buildUpcomingForecastTimeline,
  getLeadingForecastGapEndUnixSeconds,
  getNextForecastChangeMs,
  isPrecedingHourPartiallyElapsed,
  selectUpcomingHourlyForecast,
} from './forecast';
import type { HourlyForecast } from './types';
import {
  FIXED_NOW_MS as NOW_MS,
  OBSERVED_UNIX_SECONDS,
  weatherPayload,
  type WeatherPayloadOptions,
} from '../test/weatherFixtures';

const HOUR_12_WARSAW = Math.floor(Date.UTC(2026, 0, 15, 11, 0) / 1000);
const HOUR_13_WARSAW = HOUR_12_WARSAW + 3600;

function hourlyPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    time: [
      HOUR_12_WARSAW,
      HOUR_13_WARSAW,
      HOUR_13_WARSAW + 3600,
      HOUR_13_WARSAW + 7200,
      HOUR_13_WARSAW + 10800,
      HOUR_13_WARSAW + 14400,
      HOUR_13_WARSAW + 18000,
    ],
    temperature_2m: [2.4, 1.5, 0, -1.25, -2, -3.5, -4],
    apparent_temperature: [-3.2, -4.5, -6, -8, -9.5, -10, -11],
    weather_code: [61, 71, 73, 3, 2, 0, 45],
    precipitation_probability: [0, 40, 70, 100, 20, 0, 5],
    precipitation: [0, 0.2, 1.2, 0, 0, 0, 0],
    wind_speed_10m: [8.5, 12, 14, 18, 22, 26, 9],
    wind_gusts_10m: [15, 24, 30, 45, 38, 20, 12],
    is_day: [1, 1, 1, 1, 0, 0, 0],
    ...overrides,
  };
}

/**
 * Builds parallel hourly arrays whose length matches any supplied `time`
 * value, so a malformed timestamp case isolates only the timestamp defect and
 * leaves every other input valid.
 */
function hourlyWithTimes(
  times: unknown,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  const length = Array.isArray(times) ? times.length : 0;
  const repeat = (value: unknown) => Array.from({ length }, () => value);

  return {
    time: times,
    temperature_2m: repeat(2.4),
    apparent_temperature: repeat(-1.5),
    weather_code: repeat(61),
    precipitation_probability: repeat(40),
    precipitation: repeat(0.5),
    wind_speed_10m: repeat(10),
    wind_gusts_10m: repeat(20),
    is_day: repeat(1),
    ...overrides,
  };
}

function parseHourly(
  hourly: unknown,
  options: WeatherPayloadOptions = {},
) {
  return parseWeatherResponse(weatherPayload({ hourly, ...options }), NOW_MS);
}

describe('hourly forecast parsing', () => {
  it('parses aligned hourly arrays while preserving source order, units and precision', () => {
    const snapshot = parseHourly(hourlyPayload());

    expect(snapshot.current.observedAtUnixSeconds).toBe(OBSERVED_UNIX_SECONDS);
    expect(snapshot.hourly).toEqual([
      {
        atUnixSeconds: HOUR_12_WARSAW,
        temperatureCelsius: 2.4,
        apparentTemperatureCelsius: -3.2,
        precipitationProbabilityPercent: 0,
        precipitationMillimetres: 0,
        windSpeedKmh: 8.5,
        windGustsKmh: 15,
        weatherCode: 61,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW,
        temperatureCelsius: 1.5,
        apparentTemperatureCelsius: -4.5,
        precipitationProbabilityPercent: 40,
        precipitationMillimetres: 0.2,
        windSpeedKmh: 12,
        windGustsKmh: 24,
        weatherCode: 71,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 3600,
        temperatureCelsius: 0,
        apparentTemperatureCelsius: -6,
        precipitationProbabilityPercent: 70,
        precipitationMillimetres: 1.2,
        windSpeedKmh: 14,
        windGustsKmh: 30,
        weatherCode: 73,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 7200,
        temperatureCelsius: -1.25,
        apparentTemperatureCelsius: -8,
        precipitationProbabilityPercent: 100,
        precipitationMillimetres: 0,
        windSpeedKmh: 18,
        windGustsKmh: 45,
        weatherCode: 3,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 10800,
        temperatureCelsius: -2,
        apparentTemperatureCelsius: -9.5,
        precipitationProbabilityPercent: 20,
        precipitationMillimetres: 0,
        windSpeedKmh: 22,
        windGustsKmh: 38,
        weatherCode: 2,
        isDay: false,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 14400,
        temperatureCelsius: -3.5,
        apparentTemperatureCelsius: -10,
        precipitationProbabilityPercent: 0,
        precipitationMillimetres: 0,
        windSpeedKmh: 26,
        windGustsKmh: 20,
        weatherCode: 0,
        isDay: false,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 18000,
        temperatureCelsius: -4,
        apparentTemperatureCelsius: -11,
        precipitationProbabilityPercent: 5,
        precipitationMillimetres: 0,
        windSpeedKmh: 9,
        windGustsKmh: 12,
        weatherCode: 45,
        isDay: false,
      },
    ]);
  });

  it.each([
    ['absent hourly', weatherPayload()],
    ['null hourly', weatherPayload({ hourly: null })],
    ['array hourly', weatherPayload({ hourly: [] })],
    ['missing hourly_units', weatherPayload({ hourly: hourlyPayload(), omit: { top: ['hourly_units'] } })],
    ['null hourly_units', weatherPayload({ hourly: hourlyPayload(), hourlyUnits: null })],
    ['array hourly_units', weatherPayload({ hourly: hourlyPayload(), hourlyUnits: [] })],
    ['ISO timestamp unit', weatherPayload({ hourly: hourlyPayload(), hourlyUnits: { time: 'iso8601' } })],
    ['millisecond timestamp unit', weatherPayload({ hourly: hourlyPayload(), hourlyUnits: { time: 'milliseconds' } })],
  ] as ReadonlyArray<[string, unknown]>)(
    'keeps the valid current reading and marks hourly unavailable for %s',
    (_label, payload) => {
      const snapshot = parseWeatherResponse(payload, NOW_MS);

      expect(snapshot.current.temperatureCelsius).toBe(2.4);
      expect(snapshot.hourly).toBeNull();
    },
  );

  const malformedTimeCases: ReadonlyArray<[string, () => Record<string, unknown>]> = [
    [
      'missing',
      () => {
        const hourly = hourlyWithTimes([HOUR_13_WARSAW]);
        delete hourly.time;
        return hourly;
      },
    ],
    ['not an array', () => hourlyWithTimes('not-a-list')],
    ['empty', () => hourlyWithTimes([])],
    ['string timestamp', () => hourlyWithTimes(['2026-01-15T12:00'])],
    ['fractional timestamp', () => hourlyWithTimes([HOUR_13_WARSAW + 0.5])],
    ['NaN timestamp', () => hourlyWithTimes([Number.NaN])],
    ['infinite timestamp', () => hourlyWithTimes([Number.POSITIVE_INFINITY])],
    ['unrepresentable timestamp', () => hourlyWithTimes([8_640_000_000_001])],
    // A past value outside the representable range is rejected only by the
    // range bound: the future plausibility bound and ordering accept it.
    ['unrepresentable past timestamp', () => hourlyWithTimes([-8_640_000_000_001])],
    ['duplicate timestamp', () => hourlyWithTimes([HOUR_13_WARSAW, HOUR_13_WARSAW])],
    [
      'descending timestamps',
      () => hourlyWithTimes([HOUR_13_WARSAW + 3600, HOUR_13_WARSAW]),
    ],
    [
      'implausible future timestamp',
      () =>
        hourlyWithTimes([
          Math.floor(NOW_MS / 1000) + 8 * 60 * 60 + 1,
        ]),
    ],
    [
      'milliseconds presented as seconds',
      () => hourlyWithTimes([HOUR_13_WARSAW * 1000]),
    ],
  ];

  it.each(malformedTimeCases)(
    'marks the whole hourly section unavailable for %s timestamps',
    (_label, buildHourly) => {
      expect(parseHourly(buildHourly())).toMatchObject({
        current: { temperatureCelsius: 2.4 },
        hourly: null,
      });
    },
  );

  it.each([
    ['temperature_2m', '°F', 'temperatureCelsius'],
    ['apparent_temperature', '°F', 'apparentTemperatureCelsius'],
    ['weather_code', '', 'weatherCode'],
    ['precipitation_probability', 'fraction', 'precipitationProbabilityPercent'],
    ['precipitation', 'inch', 'precipitationMillimetres'],
    ['wind_speed_10m', 'm/s', 'windSpeedKmh'],
    ['wind_gusts_10m', 'm/s', 'windGustsKmh'],
    ['is_day', 'boolean', 'isDay'],
  ] as ReadonlyArray<[string, string, keyof HourlyForecast]>)(
    'marks only the %s variable unavailable for an unexpected unit',
    (variable, unit, field) => {
      const snapshot = parseHourly(hourlyPayload(), { hourlyUnits: { [variable]: unit } });

      expect(snapshot.hourly).not.toBeNull();
      expect(snapshot.hourly?.every((point) => point[field] === null)).toBe(true);
      const otherFields = (
        [
          'temperatureCelsius',
          'apparentTemperatureCelsius',
          'weatherCode',
          'precipitationProbabilityPercent',
          'precipitationMillimetres',
          'windSpeedKmh',
          'windGustsKmh',
          'isDay',
        ] as Array<keyof HourlyForecast>
      ).filter((candidate) => candidate !== field);
      expect(
        snapshot.hourly?.some((point) =>
          otherFields.some((candidate) => point[candidate] !== null),
        ),
      ).toBe(true);
    },
  );

  it.each([
    ['missing temperature array', { omit: { hourly: ['temperature_2m'] } }, 'temperatureCelsius'],
    ['non-array probability', { hourly: { ...hourlyPayload(), precipitation_probability: '0,40' } }, 'precipitationProbabilityPercent'],
    ['shorter temperature array', { hourly: { ...hourlyPayload(), temperature_2m: [2.4, 1.5] } }, 'temperatureCelsius'],
    ['longer weather-code array', { hourly: { ...hourlyPayload(), weather_code: [61, 71, 73, 3, 2, 0, 45, 95] } }, 'weatherCode'],
    ['shorter is-day array', { hourly: { ...hourlyPayload(), is_day: [1, 1, 1] } }, 'isDay'],
  ] as ReadonlyArray<[string, WeatherPayloadOptions, keyof HourlyForecast]>)(
    'marks the whole %s variable unavailable without shifting other values',
    (_label, options, field) => {
      const snapshot = parseHourly(
        options.hourly ?? hourlyPayload(),
        Object.hasOwn(options, 'omit') ? { omit: options.omit } : {},
      );

      expect(snapshot.hourly).not.toBeNull();
      expect(snapshot.hourly?.every((point) => point[field] === null)).toBe(true);
      expect(snapshot.hourly?.[1]).toMatchObject(
        field === 'temperatureCelsius'
          ? { weatherCode: 71, precipitationProbabilityPercent: 40 }
          : field === 'weatherCode'
            ? { temperatureCelsius: 1.5, precipitationProbabilityPercent: 40 }
            : field === 'precipitationProbabilityPercent'
              ? { temperatureCelsius: 1.5, weatherCode: 71 }
              : { temperatureCelsius: 1.5, weatherCode: 71, precipitationProbabilityPercent: 40 },
      );
    },
  );

  it('keeps per-index missing values in place without shifting neighbouring measurements', () => {
    const snapshot = parseHourly({
      time: [HOUR_12_WARSAW, HOUR_13_WARSAW, HOUR_13_WARSAW + 3600],
      temperature_2m: [null, 1.5, 0],
      precipitation_probability: [0, null, 100],
      weather_code: [61, 71, null],
      is_day: [1, 1, 1],
    });

    expect(snapshot.hourly).toEqual([
      {
        atUnixSeconds: HOUR_12_WARSAW,
        temperatureCelsius: null,
        apparentTemperatureCelsius: null,
        precipitationProbabilityPercent: 0,
        precipitationMillimetres: null,
        windSpeedKmh: null,
        windGustsKmh: null,
        weatherCode: 61,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW,
        temperatureCelsius: 1.5,
        apparentTemperatureCelsius: null,
        precipitationProbabilityPercent: null,
        precipitationMillimetres: null,
        windSpeedKmh: null,
        windGustsKmh: null,
        weatherCode: 71,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 3600,
        temperatureCelsius: 0,
        apparentTemperatureCelsius: null,
        precipitationProbabilityPercent: 100,
        precipitationMillimetres: null,
        windSpeedKmh: null,
        windGustsKmh: null,
        weatherCode: null,
        isDay: true,
      },
    ]);
  });

  it.each([
    [
      'negative temperatures are valid',
      { temperature_2m: [-12.4, -0.5, 0] },
      (point: HourlyForecast) => point.temperatureCelsius,
      [-12.4, -0.5, 0],
    ],
    [
      'zero precipitation probability is valid',
      { precipitation_probability: [0, 0, 0] },
      (point: HourlyForecast) => point.precipitationProbabilityPercent,
      [0, 0, 0],
    ],
    [
      'one hundred percent precipitation probability is valid',
      { precipitation_probability: [100, 100, 100] },
      (point: HourlyForecast) => point.precipitationProbabilityPercent,
      [100, 100, 100],
    ],
  ] as ReadonlyArray<
    [string, Record<string, unknown>, (point: HourlyForecast) => unknown, unknown[]]
  >)('accepts %s', (_label, override, select, expected) => {
    const snapshot = parseHourly({
      time: [HOUR_12_WARSAW, HOUR_13_WARSAW, HOUR_13_WARSAW + 3600],
      temperature_2m: [1, 2, 3],
      weather_code: [61, 71, 73],
      precipitation_probability: [0, 40, 100],
      is_day: [1, 1, 1],
      ...override,
    });

    expect(snapshot.hourly).toHaveLength(3);
    expect(snapshot.hourly?.map(select)).toEqual(expected);
  });

  it.each([
    ['negative probability', -1],
    ['probability above 100', 101],
    ['null probability', null],
    ['NaN probability', Number.NaN],
    ['infinite probability', Number.POSITIVE_INFINITY],
    ['string probability', '40'],
  ])('marks a %s unavailable without hiding other fields or indices', (_label, value) => {
    const snapshot = parseHourly(
      hourlyPayload({
        time: [HOUR_12_WARSAW, HOUR_13_WARSAW],
        temperature_2m: [1, 2],
        weather_code: [61, 71],
        precipitation_probability: [value, 40],
        is_day: [1, 1],
      }),
    );

    expect(snapshot.hourly?.[0]).toMatchObject({
      temperatureCelsius: 1,
      weatherCode: 61,
      precipitationProbabilityPercent: null,
      isDay: true,
    });
    expect(snapshot.hourly?.[1]?.precipitationProbabilityPercent).toBe(40);
  });

  it.each([
    ['unsupported weather code', 4],
    ['fractional weather code', 61.5],
    ['string weather code', '61'],
    ['null weather code', null],
    ['NaN weather code', Number.NaN],
  ])('marks %s unavailable without inventing a condition', (_label, value) => {
    const snapshot = parseHourly(
      hourlyPayload({
        time: [HOUR_12_WARSAW, HOUR_13_WARSAW],
        temperature_2m: [1, 2],
        weather_code: [value, 71],
        precipitation_probability: [0, 40],
        is_day: [1, 1],
      }),
    );

    expect(snapshot.hourly?.[0]?.weatherCode).toBeNull();
    expect(snapshot.hourly?.[1]?.weatherCode).toBe(71);
  });

  it.each([
    ['missing at the start', [null, 1, 2]],
    ['missing in the middle', [1, null, 2]],
    ['missing at the end', [1, 2, null]],
  ] as ReadonlyArray<[string, unknown[]]>)(
    'keeps valid temperatures when a value is %s',
    (_label, temperatures) => {
      const snapshot = parseHourly({
        ...hourlyPayload(),
        time: [HOUR_12_WARSAW, HOUR_13_WARSAW, HOUR_13_WARSAW + 3600],
        temperature_2m: temperatures,
        weather_code: [61, 71, 73],
        precipitation_probability: [0, 40, 70],
        is_day: [1, 1, 1],
      });

      expect(snapshot.hourly?.map((point) => point.temperatureCelsius)).toEqual(
        temperatures as Array<number | null>,
      );
      expect(snapshot.hourly?.map((point) => point.weatherCode)).toEqual([61, 71, 73]);
    },
  );

  it.each([
    ['non-binary', [2, 3]],
    ['out of range', [2, -1]],
    ['fractional', [0.5, 1.5]],
    ['string', ['1', '0']],
    ['boolean', [true, false]],
    ['NaN', [Number.NaN, Number.NaN]],
    ['null', [null, null]],
  ] as ReadonlyArray<[string, unknown[]]>)(
    'marks day/night unavailable for %s flags while keeping condition text usable',
    (_label, isDay) => {
      const snapshot = parseHourly({
        ...hourlyPayload(),
        time: [HOUR_12_WARSAW, HOUR_13_WARSAW],
        temperature_2m: [1, 2],
        weather_code: [61, 71],
        precipitation_probability: [0, 40],
        is_day: isDay,
      });

      expect(snapshot.hourly?.map((point) => point.isDay)).toEqual([null, null]);
      expect(snapshot.hourly?.map((point) => point.weatherCode)).toEqual([61, 71]);
    },
  );

  it('omits rows without useful weather information and keeps partially available rows', () => {
    const snapshot = parseHourly({
      time: [
        HOUR_12_WARSAW,
        HOUR_13_WARSAW,
        HOUR_13_WARSAW + 3600,
        HOUR_13_WARSAW + 7200,
      ],
      temperature_2m: [null, 1.5, null, null],
      weather_code: [null, null, null, null],
      precipitation_probability: [null, null, 60, null],
      is_day: [1, 0, 0, 1],
    });

    expect(snapshot.hourly).toEqual([
      {
        atUnixSeconds: HOUR_13_WARSAW,
        temperatureCelsius: 1.5,
        apparentTemperatureCelsius: null,
        precipitationProbabilityPercent: null,
        precipitationMillimetres: null,
        windSpeedKmh: null,
        windGustsKmh: null,
        weatherCode: null,
        isDay: false,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 3600,
        temperatureCelsius: null,
        apparentTemperatureCelsius: null,
        precipitationProbabilityPercent: 60,
        precipitationMillimetres: null,
        windSpeedKmh: null,
        windGustsKmh: null,
        weatherCode: null,
        isDay: false,
      },
    ]);
  });

  it('accepts a partial forecast at the exact future plausibility boundary', () => {
    const boundarySeconds = Math.floor(NOW_MS / 1000) + 8 * 60 * 60;

    expect(parseHourly(hourlyWithTimes([boundarySeconds])).hourly).toEqual([
      {
        atUnixSeconds: boundarySeconds,
        temperatureCelsius: 2.4,
        apparentTemperatureCelsius: -1.5,
        precipitationProbabilityPercent: 40,
        precipitationMillimetres: 0.5,
        windSpeedKmh: 10,
        windGustsKmh: 20,
        weatherCode: 61,
        isDay: true,
      },
    ]);
  });

  it('preserves chronological points across Warsaw DST transitions within the horizon', () => {
    const fallBackStart = Math.floor(Date.UTC(2026, 9, 25, 0, 0) / 1000);
    const springForwardStart = Math.floor(Date.UTC(2026, 2, 29, 0, 0) / 1000);

    for (const [nowSeconds, points] of [
      [fallBackStart - 30 * 60, [fallBackStart, fallBackStart + 3600]],
      [springForwardStart - 30 * 60, [springForwardStart, springForwardStart + 3600]],
    ] as const) {
      const snapshot = parseWeatherResponse(
        weatherPayload({ hourly: hourlyWithTimes(points) }),
        nowSeconds * 1000,
      );

      expect(snapshot.hourly?.map((point) => point.atUnixSeconds)).toEqual([...points]);
    }
  });

  it('marks hourly unavailable when no row contains useful weather information', () => {
    const snapshot = parseHourly({
      time: [HOUR_12_WARSAW, HOUR_13_WARSAW],
      temperature_2m: [null, null],
      weather_code: [null, null],
      precipitation_probability: [null, null],
      is_day: [1, 0],
    });

    expect(snapshot.hourly).toBeNull();
    expect(snapshot.current.temperatureCelsius).toBe(2.4);
  });

  it('marks hourly unavailable for a malformed hourly container while keeping current valid', () => {
    const snapshot = parseHourly('not-an-object');

    expect(snapshot.current.temperatureCelsius).toBe(2.4);
    expect(snapshot.hourly).toBeNull();
  });

  it('accepts zero and negative values while rejecting only invalid supplemental cells', () => {
    const times = [
      HOUR_12_WARSAW,
      HOUR_13_WARSAW,
      HOUR_13_WARSAW + 3600,
      HOUR_13_WARSAW + 7200,
      HOUR_13_WARSAW + 10800,
    ];
    const snapshot = parseHourly({
      time: times,
      temperature_2m: [1, 2, 3, 4, 5],
      apparent_temperature: [-5, 0, 1.5, null, '1'],
      weather_code: [3, 3, 3, 3, 3],
      precipitation_probability: [0, 10, 20, 30, 40],
      precipitation: [0, 0, 0.2, -0.1, null],
      wind_speed_10m: [0, 5, 10, -1, 11],
      wind_gusts_10m: [0, 10, 20, 30, 40],
      is_day: [1, 1, 1, 1, 1],
    });

    expect(snapshot.hourly?.map((point) => point.apparentTemperatureCelsius)).toEqual([
      -5, 0, 1.5, null, null,
    ]);
    expect(snapshot.hourly?.map((point) => point.precipitationMillimetres)).toEqual([
      0, 0, 0.2, null, null,
    ]);
    expect(snapshot.hourly?.map((point) => point.windSpeedKmh)).toEqual([
      0, 5, 10, null, 11,
    ]);
    expect(snapshot.hourly?.map((point) => point.windGustsKmh)).toEqual([
      0, 10, 20, 30, 40,
    ]);
    expect(snapshot.hourly?.every((point) => point.temperatureCelsius !== null)).toBe(true);
  });

  it.each([
    ['missing apparent-temperature array', { omit: { hourly: ['apparent_temperature'] } }, 'apparentTemperatureCelsius'],
    ['missing precipitation array', { omit: { hourly: ['precipitation'] } }, 'precipitationMillimetres'],
    ['string wind-speed array', { hourly: { ...hourlyPayload(), wind_speed_10m: '10' } }, 'windSpeedKmh'],
    ['short wind-gusts array', { hourly: { ...hourlyPayload(), wind_gusts_10m: [10, 20] } }, 'windGustsKmh'],
    ['long apparent-temperature array', { hourly: { ...hourlyPayload(), apparent_temperature: [1, 2, 3, 4, 5, 6, 7, 8] } }, 'apparentTemperatureCelsius'],
  ] as ReadonlyArray<[string, WeatherPayloadOptions, keyof HourlyForecast]>)(
    'degrades only the affected new variable for %s without shifting aligned values',
    (_label, options, field) => {
      const snapshot = parseHourly(options.hourly ?? hourlyPayload(), {
        omit: options.omit,
      });

      expect(snapshot.current.temperatureCelsius).toBe(2.4);
      expect(snapshot.hourly).not.toBeNull();
      expect(snapshot.hourly?.every((point) => point[field] === null)).toBe(true);
      expect(snapshot.hourly?.[1]).toMatchObject({
        atUnixSeconds: HOUR_13_WARSAW,
        temperatureCelsius: 1.5,
        weatherCode: 71,
        precipitationProbabilityPercent: 40,
      });
    },
  );

  it('keeps rows whose only useful content is a new hourly variable and omits content-free rows', () => {
    const times = [
      HOUR_12_WARSAW,
      HOUR_13_WARSAW,
      HOUR_13_WARSAW + 3600,
      HOUR_13_WARSAW + 7200,
      HOUR_13_WARSAW + 10800,
    ];
    const snapshot = parseHourly({
      time: times,
      temperature_2m: [null, null, null, null, null],
      apparent_temperature: [-2, null, null, null, null],
      weather_code: [null, null, null, null, null],
      precipitation_probability: [null, null, null, null, null],
      precipitation: [null, 0.6, null, null, null],
      wind_speed_10m: [null, null, 15, null, null],
      wind_gusts_10m: [null, null, null, 45, null],
      is_day: [1, 1, 1, 0, 1],
    });

    expect(snapshot.hourly).toEqual([
      {
        atUnixSeconds: HOUR_12_WARSAW,
        temperatureCelsius: null,
        apparentTemperatureCelsius: -2,
        windSpeedKmh: null,
        precipitationProbabilityPercent: null,
        precipitationMillimetres: null,
        windGustsKmh: null,
        weatherCode: null,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW,
        temperatureCelsius: null,
        apparentTemperatureCelsius: null,
        windSpeedKmh: null,
        precipitationProbabilityPercent: null,
        precipitationMillimetres: 0.6,
        windGustsKmh: null,
        weatherCode: null,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 3600,
        temperatureCelsius: null,
        apparentTemperatureCelsius: null,
        windSpeedKmh: 15,
        precipitationProbabilityPercent: null,
        precipitationMillimetres: null,
        windGustsKmh: null,
        weatherCode: null,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 7200,
        temperatureCelsius: null,
        apparentTemperatureCelsius: null,
        windSpeedKmh: null,
        precipitationProbabilityPercent: null,
        precipitationMillimetres: null,
        windGustsKmh: 45,
        weatherCode: null,
        isDay: false,
      },
    ]);
  });
});

describe('selectUpcomingHourlyForecast', () => {
  const point = (atUnixSeconds: number, overrides: Partial<HourlyForecast> = {}): HourlyForecast => ({
    atUnixSeconds,
    temperatureCelsius: 1,
    apparentTemperatureCelsius: -1,
    windSpeedKmh: 10,
    precipitationProbabilityPercent: 20,
    precipitationMillimetres: 0,
    windGustsKmh: 18,
    weatherCode: 3,
    isDay: true,
    ...overrides,
  });

  it('excludes the started hour and selects strictly future points up to six', () => {
    const hourly = [
      point(HOUR_12_WARSAW),
      point(HOUR_13_WARSAW),
      point(HOUR_13_WARSAW + 3600),
      point(HOUR_13_WARSAW + 7200),
      point(HOUR_13_WARSAW + 10800),
      point(HOUR_13_WARSAW + 14400),
      point(HOUR_13_WARSAW + 18000),
      point(HOUR_13_WARSAW + 21600),
    ];

    expect(selectUpcomingHourlyForecast(hourly, NOW_MS).map((item) => item.atUnixSeconds)).toEqual([
      HOUR_13_WARSAW,
      HOUR_13_WARSAW + 3600,
      HOUR_13_WARSAW + 7200,
      HOUR_13_WARSAW + 10800,
      HOUR_13_WARSAW + 14400,
      HOUR_13_WARSAW + 18000,
    ]);
  });

  it('excludes a point at the exact current instant and includes one millisecond later', () => {
    const boundary = HOUR_13_WARSAW;
    const hourly = [point(boundary), point(boundary + 3600)];

    expect(selectUpcomingHourlyForecast(hourly, boundary * 1000)).toEqual([
      point(boundary + 3600),
    ]);
    expect(selectUpcomingHourlyForecast(hourly, boundary * 1000 - 1)).toEqual(hourly);
  });

  it('returns only the available future points when fewer than six remain', () => {
    const hourly = [
      point(HOUR_12_WARSAW),
      point(HOUR_13_WARSAW),
      point(HOUR_13_WARSAW + 3600),
    ];

    expect(selectUpcomingHourlyForecast(hourly, NOW_MS)).toHaveLength(2);
  });

  it('returns an empty list for missing or fully elapsed forecasts', () => {
    expect(selectUpcomingHourlyForecast(null, NOW_MS)).toEqual([]);
    expect(
      selectUpcomingHourlyForecast([point(HOUR_12_WARSAW)], NOW_MS),
    ).toEqual([]);
  });

  it('skips rows without useful weather information and preserves chronological order', () => {
    const hourly = [
      point(HOUR_13_WARSAW, {
        temperatureCelsius: null,
        apparentTemperatureCelsius: null,
        windSpeedKmh: null,
        precipitationProbabilityPercent: null,
        precipitationMillimetres: null,
        windGustsKmh: null,
        weatherCode: null,
        isDay: true,
      }),
      point(HOUR_13_WARSAW + 3600, { temperatureCelsius: null }),
      point(HOUR_13_WARSAW + 7200),
    ];

    expect(
      selectUpcomingHourlyForecast(hourly, NOW_MS).map((item) => item.atUnixSeconds),
    ).toEqual([HOUR_13_WARSAW + 3600, HOUR_13_WARSAW + 7200]);
  });
});

describe('buildUpcomingForecastTimeline', () => {
  const point = (atUnixSeconds: number): HourlyForecast => ({
    atUnixSeconds,
    temperatureCelsius: 1,
    apparentTemperatureCelsius: -1,
    windSpeedKmh: 10,
    precipitationProbabilityPercent: 20,
    precipitationMillimetres: 0,
    windGustsKmh: 18,
    weatherCode: 3,
    isDay: true,
  });

  it('leaves contiguous points unmarked, including across daylight-saving transitions', () => {
    const springHour = Math.floor(Date.UTC(2026, 2, 29, 1, 0) / 1000);
    const fallHour = Math.floor(Date.UTC(2026, 9, 25, 1, 0) / 1000);

    for (const start of [HOUR_13_WARSAW, springHour, fallHour]) {
      const timeline = buildUpcomingForecastTimeline([
        point(start),
        point(start + 3600),
        point(start + 7200),
      ]);

      expect(timeline.map((entry) => entry.kind)).toEqual([
        'point',
        'point',
        'point',
      ]);
    }
  });

  it('marks single and multi-hour internal jumps with bounded absolute time ranges', () => {
    const single = buildUpcomingForecastTimeline([
      point(HOUR_13_WARSAW),
      point(HOUR_13_WARSAW + 7200),
    ]);
    const multiple = buildUpcomingForecastTimeline([
      point(HOUR_13_WARSAW),
      point(HOUR_13_WARSAW + 10800),
    ]);

    expect(single).toEqual([
      { kind: 'point', point: point(HOUR_13_WARSAW) },
      {
        kind: 'gap',
        startUnixSeconds: HOUR_13_WARSAW + 3600,
        endUnixSeconds: HOUR_13_WARSAW + 3600,
      },
      { kind: 'point', point: point(HOUR_13_WARSAW + 7200) },
    ]);
    expect(multiple[1]).toEqual({
      kind: 'gap',
      startUnixSeconds: HOUR_13_WARSAW + 3600,
      endUnixSeconds: HOUR_13_WARSAW + 7200,
    });
  });

  it('does not treat non-hour-aligned jumps or a single huge jump as multiple synthetic rows', () => {
    const nonHourly = buildUpcomingForecastTimeline([
      point(HOUR_13_WARSAW),
      point(HOUR_13_WARSAW + 5400),
    ]);
    const huge = buildUpcomingForecastTimeline([
      point(HOUR_13_WARSAW),
      point(HOUR_13_WARSAW + 30 * 24 * 3600),
    ]);

    expect(nonHourly.map((entry) => entry.kind)).toEqual(['point', 'point']);
    expect(huge).toHaveLength(3);
    expect(huge[1]).toEqual({
      kind: 'gap',
      startUnixSeconds: HOUR_13_WARSAW + 3600,
      endUnixSeconds: HOUR_13_WARSAW + 29 * 24 * 3600 + 23 * 3600,
    });
  });
});

describe('isPrecedingHourPartiallyElapsed', () => {
  it('starts at the exact preceding-hour boundary and covers every later instant up to the point', () => {
    const boundaryStart = (HOUR_13_WARSAW - 3600) * 1000;

    expect(isPrecedingHourPartiallyElapsed(HOUR_13_WARSAW, boundaryStart)).toBe(false);
    expect(isPrecedingHourPartiallyElapsed(HOUR_13_WARSAW, boundaryStart + 1)).toBe(true);
    expect(isPrecedingHourPartiallyElapsed(HOUR_13_WARSAW, HOUR_13_WARSAW * 1000 - 1)).toBe(
      true,
    );
  });
});

describe('leading forecast coverage', () => {
  const point = (atUnixSeconds: number, overrides: Partial<HourlyForecast> = {}): HourlyForecast => ({
    atUnixSeconds,
    temperatureCelsius: 2,
    apparentTemperatureCelsius: 0,
    windSpeedKmh: 8,
    precipitationProbabilityPercent: 10,
    precipitationMillimetres: 0,
    windGustsKmh: 12,
    weatherCode: 3,
    isDay: true,
    ...overrides,
  });
  const NOW_1245_MS = Date.UTC(2026, 0, 15, 11, 45);
  const HOUR_14_WARSAW = Math.floor(Date.UTC(2026, 0, 15, 13, 0) / 1000);
  const HOUR_15_WARSAW = HOUR_14_WARSAW + 3600;

  it('reports the uncovered start when the first available interval begins after now', () => {
    expect(getLeadingForecastGapEndUnixSeconds([point(HOUR_14_WARSAW)], NOW_1245_MS)).toBe(
      HOUR_14_WARSAW - 3600,
    );
    expect(getLeadingForecastGapEndUnixSeconds([point(HOUR_13_WARSAW)], NOW_1245_MS)).toBeNull();
    expect(getLeadingForecastGapEndUnixSeconds(null, NOW_1245_MS)).toBeNull();
    expect(getLeadingForecastGapEndUnixSeconds([], NOW_1245_MS)).toBeNull();
    expect(
      getLeadingForecastGapEndUnixSeconds(
        [point(HOUR_14_WARSAW)],
        (HOUR_14_WARSAW - 3600) * 1000,
      ),
    ).toBeNull();
    expect(
      getLeadingForecastGapEndUnixSeconds(
        [point(HOUR_14_WARSAW)],
        (HOUR_14_WARSAW - 3600) * 1000 - 1,
      ),
    ).toBe(HOUR_14_WARSAW - 3600);
  });

  it('schedules the coverage start before the point expiry, or the next expiry when coverage is continuous', () => {
    expect(
      getNextForecastChangeMs([point(HOUR_14_WARSAW), point(HOUR_15_WARSAW)], NOW_1245_MS),
    ).toBe((HOUR_14_WARSAW - 3600) * 1000);
    expect(
      getNextForecastChangeMs([point(HOUR_13_WARSAW), point(HOUR_14_WARSAW)], NOW_1245_MS),
    ).toBe(HOUR_13_WARSAW * 1000);
    expect(getNextForecastChangeMs(null, NOW_1245_MS)).toBeNull();
    expect(getNextForecastChangeMs([point(HOUR_13_WARSAW)], HOUR_13_WARSAW * 1000)).toBeNull();
    // After the first point expires, a jump to 15:00 leaves 13:00–14:00 uncovered.
    expect(
      getNextForecastChangeMs([point(HOUR_13_WARSAW), point(HOUR_15_WARSAW)], HOUR_13_WARSAW * 1000),
    ).toBe((HOUR_15_WARSAW - 3600) * 1000);
  });
});
