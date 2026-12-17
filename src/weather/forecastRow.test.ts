// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  FORECAST_MISSING_CONDITION_LABEL,
  FORECAST_ONGOING_LABEL,
  getForecastRowNotes,
} from './forecastRow';
import type { HourlyForecast } from './types';

const NOW_MS = Date.UTC(2026, 0, 15, 11, 35); // 12:35 Warsaw
const HOUR_13 = Date.UTC(2026, 0, 15, 12, 0) / 1000;
const HOUR_14 = HOUR_13 + 3600;

function point(overrides: Partial<HourlyForecast> = {}): HourlyForecast {
  return {
    atUnixSeconds: HOUR_14,
    temperatureCelsius: 1,
    apparentTemperatureCelsius: -1,
    windSpeedKmh: 10,
    precipitationProbabilityPercent: 20,
    precipitationMillimetres: 0,
    windGustsKmh: 18,
    weatherCode: 3,
    isDay: true,
    ...overrides,
  };
}

describe('getForecastRowNotes', () => {
  it('keeps an ordinary future cloud hour quiet', () => {
    expect(getForecastRowNotes(point(), NOW_MS)).toEqual([]);
  });

  it('keeps ongoing, condition and significant-gust cues visible in order', () => {
    const notes = getForecastRowNotes(
      point({
        atUnixSeconds: HOUR_13,
        weatherCode: 71,
        windGustsKmh: 40,
      }),
      NOW_MS,
    );
    expect(notes.map((note) => note.text)).toEqual([
      FORECAST_ONGOING_LABEL,
      'Słabe opady śniegu (12:00–13:00)',
      'Porywy do 40 km/h',
    ]);
  });

  it('marks next-day rows, keeps DST ambiguity and distinguishes missing weather', () => {
    const nextDayNow = Date.UTC(2026, 0, 15, 22, 30); // 23:30 Warsaw, 15 Jan
    const nextDayPoint = Date.UTC(2026, 0, 16, 0, 0) / 1000; // 01:00 Warsaw, 16 Jan
    expect(
      getForecastRowNotes(point({ atUnixSeconds: nextDayPoint }), nextDayNow).map(
        (note) => note.text,
      ),
    ).toEqual(['Jutro']);

    const repeatedHour = Date.UTC(2026, 9, 25, 1, 0) / 1000; // 02:00 CET
    expect(
      getForecastRowNotes(
        point({ atUnixSeconds: repeatedHour }),
        Date.UTC(2026, 9, 24, 22, 0),
      ).map((note) => note.text),
    ).toEqual(['czas zimowy']);

    expect(
      getForecastRowNotes(point({ weatherCode: null }), NOW_MS).map(
        (note) => note.text,
      ),
    ).toEqual([FORECAST_MISSING_CONDITION_LABEL]);
  });

  it('keeps a meaningful or contradictory amount visible when probability is unavailable', () => {
    expect(
      getForecastRowNotes(
        point({ precipitationProbabilityPercent: null, precipitationMillimetres: 2.4 }),
        NOW_MS,
      ).map((note) => note.text),
    ).toEqual(['Suma opadów 2,4 mm']);
    expect(
      getForecastRowNotes(
        point({ precipitationProbabilityPercent: null, precipitationMillimetres: 0 }),
        NOW_MS,
      ).map((note) => note.text),
    ).toEqual(['Suma opadów 0 mm']);
    expect(
      getForecastRowNotes(
        point({ precipitationProbabilityPercent: null, precipitationMillimetres: null }),
        NOW_MS,
      ).map((note) => note.text),
    ).toEqual([]);
    expect(
      getForecastRowNotes(
        point({ precipitationProbabilityPercent: 0, precipitationMillimetres: 1.2 }),
        NOW_MS,
      ).map((note) => note.text),
    ).toEqual(['Suma opadów 1,2 mm']);
    expect(
      getForecastRowNotes(
        point({ precipitationProbabilityPercent: 20, precipitationMillimetres: 1.2 }),
        NOW_MS,
      ).map((note) => note.text),
    ).toEqual([]);
  });

  it('keeps thunderstorm, freezing and fog cues visible while clear weather stays quiet', () => {
    expect(
      getForecastRowNotes(point({ weatherCode: 95 }), NOW_MS).map((note) => note.text),
    ).toEqual(['Burza (13:00–14:00)']);
    expect(
      getForecastRowNotes(point({ weatherCode: 66 }), NOW_MS).map((note) => note.text),
    ).toEqual(['Słaby marznący deszcz (13:00–14:00)']);
    expect(
      getForecastRowNotes(point({ weatherCode: 45 }), NOW_MS).map((note) => note.text),
    ).toEqual(['Mgła o 14:00']);
    expect(getForecastRowNotes(point({ weatherCode: 0 }), NOW_MS)).toEqual([]);
    // The amount stays visible at the inclusive low-probability boundary,
    // where the evidence is contradictory, not only at exactly zero chance.
    expect(
      getForecastRowNotes(
        point({ precipitationProbabilityPercent: 10, precipitationMillimetres: 1.2 }),
        NOW_MS,
      ).map((note) => note.text),
    ).toEqual(['Suma opadów 1,2 mm']);
  });

  it('keeps gusts below the current threshold out of the collapsed note', () => {
    expect(getForecastRowNotes(point({ windGustsKmh: 39.9 }), NOW_MS)).toEqual([]);
    expect(
      getForecastRowNotes(point({ windGustsKmh: 40 }), NOW_MS).map(
        (note) => note.text,
      ),
    ).toEqual(['Porywy do 40 km/h']);
  });
});
