// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { DailyForecast } from './types';
import { selectTomorrowForecast } from './tomorrow';

function day(
  dateUnixSeconds: number,
  label: number,
): DailyForecast {
  return {
    dateUnixSeconds,
    temperatureMinCelsius: label,
    temperatureMaxCelsius: label + 1,
    weatherCode: 3,
  };
}

describe('selectTomorrowForecast', () => {
  const jan15 = Date.UTC(2026, 0, 14, 23, 0) / 1000;
  const jan16 = Date.UTC(2026, 0, 15, 23, 0) / 1000;
  const jan17 = Date.UTC(2026, 0, 16, 23, 0) / 1000;
  const daily = [day(jan15, 15), day(jan16, 16), day(jan17, 17)];

  it('selects tomorrow by Europe/Warsaw calendar day, not browser timezone', () => {
    // 12:35 Warsaw = 11:35 UTC.
    const now = Date.UTC(2026, 0, 15, 11, 35);
    expect(selectTomorrowForecast(daily, now)).toEqual(day(jan16, 16));
  });

  it('changes at Warsaw midnight rather than at UTC midnight', () => {
    // 23:59:59 Warsaw on Jan 15 = 22:59:59 UTC.
    expect(
      selectTomorrowForecast(daily, Date.UTC(2026, 0, 15, 22, 59, 59)),
    ).toEqual(day(jan16, 16));
    // 00:00:00 Warsaw on Jan 16 = 23:00 UTC on Jan 15.
    expect(
      selectTomorrowForecast(daily, Date.UTC(2026, 0, 15, 23, 0, 0)),
    ).toEqual(day(jan17, 17));
  });

  it('handles spring and autumn daylight-saving day lengths', () => {
    const mar29Midnight = Date.UTC(2026, 2, 28, 23, 0) / 1000;
    const mar30Midnight = Date.UTC(2026, 2, 29, 22, 0) / 1000;
    const oct25Midnight = Date.UTC(2026, 9, 24, 22, 0) / 1000;
    const oct26Midnight = Date.UTC(2026, 9, 25, 23, 0) / 1000;

    expect(
      selectTomorrowForecast(
        [day(mar29Midnight, 29), day(mar30Midnight, 30)],
        Date.UTC(2026, 2, 28, 22, 30), // 23:30 Warsaw on Mar 28 (CET)
      ),
    ).toEqual(day(mar29Midnight, 29));
    expect(
      selectTomorrowForecast(
        [day(mar29Midnight, 29), day(mar30Midnight, 30)],
        Date.UTC(2026, 2, 29, 21, 30), // 23:30 Warsaw on Mar 29 (CEST)
      ),
    ).toEqual(day(mar30Midnight, 30));
    expect(
      selectTomorrowForecast(
        [day(oct25Midnight, 25), day(oct26Midnight, 26)],
        Date.UTC(2026, 9, 24, 21, 30), // 23:30 Warsaw on Oct 24 (CEST)
      ),
    ).toEqual(day(oct25Midnight, 25));
    expect(
      selectTomorrowForecast(
        [day(oct25Midnight, 25), day(oct26Midnight, 26)],
        Date.UTC(2026, 9, 25, 22, 30), // 23:30 Warsaw on Oct 25 (CET)
      ),
    ).toEqual(day(oct26Midnight, 26));
  });

  it('returns null for unavailable or missing tomorrow data', () => {
    expect(selectTomorrowForecast(null, Date.UTC(2026, 0, 15, 11, 35))).toBeNull();
    expect(
      selectTomorrowForecast([day(jan15, 15)], Date.UTC(2026, 0, 15, 11, 35)),
    ).toBeNull();
  });
});
