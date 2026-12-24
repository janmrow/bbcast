// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  civilDayNumber,
  dailyForecast,
  FIXED_NOW_MS as NOW_MS,
  openMeteoDailyTimestamp,
  weatherPayload,
} from '../test/weatherFixtures';
import { parseWeatherResponse } from './parse';

const TODAY_AT = Date.UTC(2026, 0, 15, 23, 0) / 1000 - 24 * 3600; // Jan 15 00:00 CET
const TOMORROW_AT = Date.UTC(2026, 0, 15, 23, 0) / 1000; // Jan 16 00:00 CET
const DAY_AFTER_AT = TOMORROW_AT + 24 * 3600;

describe('daily forecast parsing', () => {
  it('parses valid daily values independently and keeps zero/negative values', () => {
    const snapshot = parseWeatherResponse(
      weatherPayload({
        daily: dailyForecast([
          { at: TODAY_AT, min: -5.5, max: 0, code: 71 },
          { at: TOMORROW_AT, min: 0, max: 4.25, code: 3 },
          { at: DAY_AFTER_AT, min: null, max: null, code: null },
        ]),
      }),
      NOW_MS,
    );

    expect(snapshot.daily).toEqual([
      {
        dateUnixSeconds: TODAY_AT,
        dayNumber: civilDayNumber('2026-01-15'),
        temperatureMinCelsius: -5.5,
        temperatureMaxCelsius: 0,
        weatherCode: 71,
      },
      {
        dateUnixSeconds: TOMORROW_AT,
        dayNumber: civilDayNumber('2026-01-16'),
        temperatureMinCelsius: 0,
        temperatureMaxCelsius: 4.25,
        weatherCode: 3,
      },
      {
        dateUnixSeconds: DAY_AFTER_AT,
        dayNumber: civilDayNumber('2026-01-17'),
        temperatureMinCelsius: null,
        temperatureMaxCelsius: null,
        weatherCode: null,
      },
    ]);
  });

  it.each([
    {
      label: 'autumn DST transition with fixed UTC+2',
      offsetSeconds: 7200,
      nowMs: Date.UTC(2026, 9, 25, 11, 0), // Oct 25 12:00 CET
      dates: ['2026-10-25', '2026-10-26', '2026-10-27'],
      mins: [5.1, 2.2, -1.3],
      maxs: [11.4, 8.6, 4.8],
      codes: [3, 61, 71],
    },
    {
      label: 'spring DST transition with fixed UTC+1',
      offsetSeconds: 3600,
      nowMs: Date.UTC(2026, 2, 29, 10, 0), // Mar 29 12:00 CEST
      dates: ['2026-03-29', '2026-03-30', '2026-03-31'],
      mins: [-2.4, 0.3, 4.7],
      maxs: [7.2, 10.5, 14.1],
      codes: [71, 2, 0],
    },
  ])(
    'recovers provider calendar days using the fixed response offset: $label',
    ({ offsetSeconds, nowMs, dates, mins, maxs, codes }) => {
      const snapshot = parseWeatherResponse(
        weatherPayload({
          utcOffsetSeconds: offsetSeconds,
          daily: dailyForecast(
            dates.map((date, index) => ({
              at: openMeteoDailyTimestamp(date, offsetSeconds),
              min: mins[index],
              max: maxs[index],
              code: codes[index],
            })),
          ),
        }),
        nowMs,
      );

      expect(snapshot.daily).toEqual(
        dates.map((date, index) => ({
          dateUnixSeconds: openMeteoDailyTimestamp(date, offsetSeconds),
          dayNumber: civilDayNumber(date),
          temperatureMinCelsius: mins[index],
          temperatureMaxCelsius: maxs[index],
          weatherCode: codes[index],
        })),
      );
    },
  );

  it('degrades individual daily fields and whole variables independently', () => {
    const snapshot = parseWeatherResponse(
      weatherPayload({
        daily: {
          time: [TODAY_AT, TOMORROW_AT],
          temperature_2m_max: [5, null],
          temperature_2m_min: [1, 2],
          weather_code: [3, 99],
        },
        dailyUnits: { weather_code: 'code' },
      }),
      NOW_MS,
    );

    expect(snapshot.daily).toEqual([
      {
        dateUnixSeconds: TODAY_AT,
        dayNumber: civilDayNumber('2026-01-15'),
        temperatureMinCelsius: 1,
        temperatureMaxCelsius: 5,
        weatherCode: null,
      },
      {
        dateUnixSeconds: TOMORROW_AT,
        dayNumber: civilDayNumber('2026-01-16'),
        temperatureMinCelsius: 2,
        temperatureMaxCelsius: null,
        weatherCode: null,
      },
    ]);
  });

  it('makes daily unavailable for malformed containers, units, offset, alignment, order or bounds without hiding current/hourly', () => {
    const malformedCases = [
      weatherPayload({ daily: dailyForecast([]) }),
      weatherPayload({
        daily: dailyForecast([{ at: TOMORROW_AT, min: 1, max: 2, code: 3 }]),
        dailyUnits: { time: 'iso8601' },
      }),
      weatherPayload({
        daily: dailyForecast([{ at: TOMORROW_AT, min: 1, max: 2, code: 3 }]),
        omit: { top: ['utc_offset_seconds'] },
      }),
      weatherPayload({
        daily: dailyForecast([{ at: TOMORROW_AT, min: 1, max: 2, code: 3 }]),
        utcOffsetSeconds: null,
      }),
      weatherPayload({
        daily: dailyForecast([{ at: TOMORROW_AT, min: 1, max: 2, code: 3 }]),
        utcOffsetSeconds: '3600',
      }),
      weatherPayload({
        daily: dailyForecast([{ at: TOMORROW_AT, min: 1, max: 2, code: 3 }]),
        utcOffsetSeconds: 3600.5,
      }),
      weatherPayload({
        daily: dailyForecast([{ at: TOMORROW_AT, min: 1, max: 2, code: 3 }]),
        utcOffsetSeconds: 90_000,
      }),
      weatherPayload({
        daily: dailyForecast([
          { at: TOMORROW_AT + 60, min: 1, max: 2, code: 3 },
        ]),
      }),
      weatherPayload({
        daily: dailyForecast([
          { at: TOMORROW_AT, min: 1, max: 2, code: 3 },
          { at: TOMORROW_AT, min: 1, max: 2, code: 3 },
        ]),
      }),
      weatherPayload({
        daily: dailyForecast([
          { at: TOMORROW_AT, min: 1, max: 2, code: 3 },
          { at: TODAY_AT, min: 1, max: 2, code: 3 },
        ]),
      }),
      weatherPayload({
        daily: dailyForecast([
          {
            at: Math.floor((NOW_MS + 5 * 24 * 3600 * 1000) / 1000),
            min: 1,
            max: 2,
            code: 3,
          },
        ]),
      }),
      weatherPayload({
        daily: dailyForecast([
          {
            at: Math.floor((NOW_MS - 3 * 24 * 3600 * 1000) / 1000),
            min: 1,
            max: 2,
            code: 3,
          },
        ]),
      }),
      weatherPayload({
        omit: { top: ['daily_units'] },
        daily: dailyForecast([
          { at: TOMORROW_AT, min: 1, max: 2, code: 3 },
        ]),
      }),
    ];

    for (const payload of malformedCases) {
      const snapshot = parseWeatherResponse(payload, NOW_MS);
      expect(snapshot.current.temperatureCelsius).toBe(2.4);
      expect(snapshot.current.observedAtUnixSeconds).toBe(
        Math.floor(Date.UTC(2026, 0, 15, 11, 30) / 1000),
      );
      expect(snapshot.daily).toBeNull();
    }
  });
});
