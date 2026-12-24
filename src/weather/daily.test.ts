// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  dailyForecast,
  FIXED_NOW_MS as NOW_MS,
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
        temperatureMinCelsius: -5.5,
        temperatureMaxCelsius: 0,
        weatherCode: 71,
      },
      {
        dateUnixSeconds: TOMORROW_AT,
        temperatureMinCelsius: 0,
        temperatureMaxCelsius: 4.25,
        weatherCode: 3,
      },
      {
        dateUnixSeconds: DAY_AFTER_AT,
        temperatureMinCelsius: null,
        temperatureMaxCelsius: null,
        weatherCode: null,
      },
    ]);
  });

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
        temperatureMinCelsius: 1,
        temperatureMaxCelsius: 5,
        weatherCode: null,
      },
      {
        dateUnixSeconds: TOMORROW_AT,
        temperatureMinCelsius: 2,
        temperatureMaxCelsius: null,
        weatherCode: null,
      },
    ]);
  });

  it('makes daily unavailable for malformed containers, units, order or bounds without hiding current/hourly', () => {
    const malformedCases = [
      weatherPayload({ daily: dailyForecast([]) }),
      weatherPayload({
        daily: dailyForecast([{ at: TOMORROW_AT, min: 1, max: 2, code: 3 }]),
        dailyUnits: { time: 'iso8601' },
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
      expect(snapshot.daily).toBeNull();
    }
  });
});
