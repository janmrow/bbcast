// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseWeatherResponse } from './parse';
import { selectUpcomingHourlyForecast } from './forecast';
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
    weather_code: [61, 71, 73, 3, 2, 0, 45],
    precipitation_probability: [0, 40, 70, 100, 20, 0, 5],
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
    weather_code: repeat(61),
    precipitation_probability: repeat(40),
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
        weatherCode: 61,
        precipitationProbabilityPercent: 0,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW,
        temperatureCelsius: 1.5,
        weatherCode: 71,
        precipitationProbabilityPercent: 40,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 3600,
        temperatureCelsius: 0,
        weatherCode: 73,
        precipitationProbabilityPercent: 70,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 7200,
        temperatureCelsius: -1.25,
        weatherCode: 3,
        precipitationProbabilityPercent: 100,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 10800,
        temperatureCelsius: -2,
        weatherCode: 2,
        precipitationProbabilityPercent: 20,
        isDay: false,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 14400,
        temperatureCelsius: -3.5,
        weatherCode: 0,
        precipitationProbabilityPercent: 0,
        isDay: false,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 18000,
        temperatureCelsius: -4,
        weatherCode: 45,
        precipitationProbabilityPercent: 5,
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
    ['weather_code', '', 'weatherCode'],
    ['precipitation_probability', 'fraction', 'precipitationProbabilityPercent'],
    ['is_day', 'boolean', 'isDay'],
  ] as ReadonlyArray<[string, string, keyof HourlyForecast]>)(
    'marks only the %s variable unavailable for an unexpected unit',
    (variable, unit, field) => {
      const snapshot = parseHourly(hourlyPayload(), { hourlyUnits: { [variable]: unit } });

      expect(snapshot.hourly).not.toBeNull();
      expect(snapshot.hourly?.every((point) => point[field] === null)).toBe(true);
      const otherFields = [
        'temperatureCelsius',
        'weatherCode',
        'precipitationProbabilityPercent',
        'isDay',
      ].filter((candidate) => candidate !== field);
      expect(
        snapshot.hourly?.some((point) =>
          otherFields.some((candidate) => point[candidate as keyof HourlyForecast] !== null),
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
        weatherCode: 61,
        precipitationProbabilityPercent: 0,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW,
        temperatureCelsius: 1.5,
        weatherCode: 71,
        precipitationProbabilityPercent: null,
        isDay: true,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 3600,
        temperatureCelsius: 0,
        weatherCode: null,
        precipitationProbabilityPercent: 100,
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
        weatherCode: null,
        precipitationProbabilityPercent: null,
        isDay: false,
      },
      {
        atUnixSeconds: HOUR_13_WARSAW + 3600,
        temperatureCelsius: null,
        weatherCode: null,
        precipitationProbabilityPercent: 60,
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
        weatherCode: 61,
        precipitationProbabilityPercent: 40,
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
});

describe('selectUpcomingHourlyForecast', () => {
  const point = (atUnixSeconds: number, overrides: Partial<HourlyForecast> = {}): HourlyForecast => ({
    atUnixSeconds,
    temperatureCelsius: 1,
    weatherCode: 3,
    precipitationProbabilityPercent: 20,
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
        weatherCode: null,
        precipitationProbabilityPercent: null,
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
