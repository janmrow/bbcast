// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  civilDayNumber,
  openMeteoDailyTimestamp,
} from '../test/weatherFixtures';
import { selectTomorrowForecast } from './tomorrow';
import type { DailyForecast } from './types';

function day(
  date: string,
  label: number,
  utcOffsetSeconds = 3600,
  weatherCode = 3,
): DailyForecast {
  return {
    dateUnixSeconds: openMeteoDailyTimestamp(date, utcOffsetSeconds),
    dayNumber: civilDayNumber(date),
    temperatureMinCelsius: label,
    temperatureMaxCelsius: label + 1,
    weatherCode,
  };
}

describe('selectTomorrowForecast', () => {
  it('selects tomorrow by Europe/Warsaw calendar day, not browser timezone', () => {
    const daily = [
      day('2026-01-15', 15),
      day('2026-01-16', 16),
      day('2026-01-17', 17),
    ];
    const now = Date.UTC(2026, 0, 15, 11, 35); // 12:35 Warsaw

    expect(selectTomorrowForecast(daily, now)).toEqual(day('2026-01-16', 16));
  });

  it('changes at Warsaw midnight rather than at UTC midnight', () => {
    const daily = [
      day('2026-01-15', 15),
      day('2026-01-16', 16),
      day('2026-01-17', 17),
    ];

    // 23:59:59 Warsaw on Jan 15 = 22:59:59 UTC.
    expect(
      selectTomorrowForecast(daily, Date.UTC(2026, 0, 15, 22, 59, 59)),
    ).toEqual(day('2026-01-16', 16));
    // 00:00:00 Warsaw on Jan 16 = 23:00 UTC on Jan 15.
    expect(
      selectTomorrowForecast(daily, Date.UTC(2026, 0, 15, 23, 0, 0)),
    ).toEqual(day('2026-01-17', 17));
  });

  it('selects the intended values across the autumn DST transition with fixed UTC+2', () => {
    const daily = [
      day('2026-10-25', 25.1, 7200, 3),
      day('2026-10-26', 26.2, 7200, 61),
      day('2026-10-27', 27.3, 7200, 71),
    ];

    // Before the transition: 12:00 Warsaw on Oct 24 is 10:00 UTC (CEST).
    expect(
      selectTomorrowForecast(daily, Date.UTC(2026, 9, 24, 10, 0)),
    ).toEqual(day('2026-10-25', 25.1, 7200, 3));
    // After the transition: 12:00 Warsaw on Oct 25 is 11:00 UTC (CET).
    // The fixed UTC+2 provider day for Oct 26 must win over the Oct 27 entry,
    // whose timestamp would look like Oct 26 in actual Warsaw time.
    expect(
      selectTomorrowForecast(daily, Date.UTC(2026, 9, 25, 11, 0)),
    ).toEqual(day('2026-10-26', 26.2, 7200, 61));
  });

  it('selects the intended values across the spring DST transition with fixed UTC+1', () => {
    const daily = [
      day('2026-03-28', 28.4, 3600, 3),
      day('2026-03-29', 29.5, 3600, 71),
      day('2026-03-30', 30.6, 3600, 0),
    ];

    // Before the transition: 12:00 Warsaw on Mar 28 is 11:00 UTC (CET).
    expect(
      selectTomorrowForecast(daily, Date.UTC(2026, 2, 28, 11, 0)),
    ).toEqual(day('2026-03-29', 29.5, 3600, 71));
    // After the transition: 12:00 Warsaw on Mar 29 is 10:00 UTC (CEST).
    expect(
      selectTomorrowForecast(daily, Date.UTC(2026, 2, 29, 10, 0)),
    ).toEqual(day('2026-03-30', 30.6, 3600, 0));
  });

  it('rolls over correctly at Warsaw midnight after the autumn transition', () => {
    const daily = [
      day('2026-10-25', 25.1, 7200, 3),
      day('2026-10-26', 26.2, 7200, 61),
      day('2026-10-27', 27.3, 7200, 71),
    ];

    expect(
      selectTomorrowForecast(daily, Date.UTC(2026, 9, 25, 22, 59, 59)),
    ).toEqual(day('2026-10-26', 26.2, 7200, 61));
    expect(
      selectTomorrowForecast(daily, Date.UTC(2026, 9, 25, 23, 0, 0)),
    ).toEqual(day('2026-10-27', 27.3, 7200, 71));
  });

  it('returns null for unavailable or missing tomorrow data', () => {
    expect(selectTomorrowForecast(null, Date.UTC(2026, 0, 15, 11, 35))).toBeNull();
    expect(
      selectTomorrowForecast([day('2026-01-15', 15)], Date.UTC(2026, 0, 15, 11, 35)),
    ).toBeNull();
    expect(
      selectTomorrowForecast(
        [day('2026-10-25', 25, 7200), day('2026-10-27', 27, 7200)],
        Date.UTC(2026, 9, 25, 11, 0),
      ),
    ).toBeNull();
  });
});
