// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  FORECAST_MISSING_CONDITION_LABEL,
  getForecastRowNotes,
} from './forecastRow';
import type { HourlyForecast } from './types';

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
    expect(getForecastRowNotes(point())).toEqual([]);
  });

  it('keeps precipitation and significant-gust cues visible in order without an ongoing note', () => {
    const notes = getForecastRowNotes(
      point({
        atUnixSeconds: HOUR_13,
        weatherCode: 71,
        windGustsKmh: 40,
      }),
    );
    expect(notes.map((note) => note.text)).toEqual([
      'Słabe opady śniegu (12:00–13:00)',
      'Porywy do 40 km/h',
    ]);
    expect(notes.map((note) => note.text)).not.toContain('W trakcie · pełna godzina');
  });

  it('keeps DST ambiguity and missing weather distinct while fog and day cues belong to the endpoint', () => {
    const repeatedHour = Date.UTC(2026, 9, 25, 1, 0) / 1000; // 02:00 CET
    expect(
      getForecastRowNotes(point({ atUnixSeconds: repeatedHour })).map(
        (note) => note.text,
      ),
    ).toEqual(['czas zimowy']);

    expect(
      getForecastRowNotes(point({ weatherCode: null })).map((note) => note.text),
    ).toEqual([FORECAST_MISSING_CONDITION_LABEL]);

    expect(getForecastRowNotes(point({ weatherCode: 45 }))).toEqual([]);
    expect(getForecastRowNotes(point({ atUnixSeconds: HOUR_13, weatherCode: 71 }))).toEqual([
      { kind: 'condition', text: 'Słabe opady śniegu (12:00–13:00)' },
    ]);
  });

  it('keeps a meaningful or contradictory amount visible when probability is unavailable', () => {
    expect(
      getForecastRowNotes(
        point({ precipitationProbabilityPercent: null, precipitationMillimetres: 2.4 }),
      ).map((note) => note.text),
    ).toEqual(['Suma opadów 2,4 mm']);
    expect(
      getForecastRowNotes(
        point({ precipitationProbabilityPercent: null, precipitationMillimetres: 0 }),
      ).map((note) => note.text),
    ).toEqual(['Suma opadów 0 mm']);
    expect(
      getForecastRowNotes(
        point({ precipitationProbabilityPercent: null, precipitationMillimetres: null }),
      ).map((note) => note.text),
    ).toEqual([]);
    expect(
      getForecastRowNotes(
        point({ precipitationProbabilityPercent: 0, precipitationMillimetres: 1.2 }),
      ).map((note) => note.text),
    ).toEqual(['Suma opadów 1,2 mm']);
    expect(
      getForecastRowNotes(
        point({ precipitationProbabilityPercent: 20, precipitationMillimetres: 1.2 }),
      ).map((note) => note.text),
    ).toEqual([]);
  });

  it('keeps thunderstorm and freezing cues visible while clear weather stays quiet', () => {
    expect(
      getForecastRowNotes(point({ weatherCode: 95 })).map((note) => note.text),
    ).toEqual(['Burza (13:00–14:00)']);
    expect(
      getForecastRowNotes(point({ weatherCode: 66 })).map((note) => note.text),
    ).toEqual(['Słaby marznący deszcz (13:00–14:00)']);
    expect(getForecastRowNotes(point({ weatherCode: 0 }))).toEqual([]);
    // The amount stays visible at the inclusive low-probability boundary,
    // where the evidence is contradictory, not only at exactly zero chance.
    expect(
      getForecastRowNotes(
        point({ precipitationProbabilityPercent: 10, precipitationMillimetres: 1.2 }),
      ).map((note) => note.text),
    ).toEqual(['Suma opadów 1,2 mm']);
  });

  it('keeps gusts below the current threshold out of the collapsed note', () => {
    expect(getForecastRowNotes(point({ windGustsKmh: 39.9 }))).toEqual([]);
    expect(
      getForecastRowNotes(point({ windGustsKmh: 40 })).map((note) => note.text),
    ).toEqual(['Porywy do 40 km/h']);
  });
});
