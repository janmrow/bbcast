// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getForecastRowNotes } from './forecastRow';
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

  it('keeps only the significant-gust cue as a second-line note without repeating condition or interval', () => {
    const notes = getForecastRowNotes(
      point({
        atUnixSeconds: HOUR_13,
        weatherCode: 71,
        windGustsKmh: 40,
      }),
    );
    // The condition and its interval are primary cells now, not notes.
    expect(notes).toEqual([{ kind: 'gust', text: 'Porywy do 40 km/h' }]);
  });

  it('does not duplicate DST, missing-weather, fog or precipitation-condition facts as notes', () => {
    const repeatedHour = Date.UTC(2026, 9, 25, 1, 0) / 1000; // 02:00 CET
    // DST qualifiers belong to the interval/endpoint labels, fog to the
    // condition cell and a missing code to the condition cell's
    // "Brak opisu pogody" — none of them is a second-line note.
    expect(getForecastRowNotes(point({ atUnixSeconds: repeatedHour }))).toEqual([]);
    expect(getForecastRowNotes(point({ weatherCode: null }))).toEqual([]);
    expect(getForecastRowNotes(point({ weatherCode: 45 }))).toEqual([]);
    expect(
      getForecastRowNotes(point({ atUnixSeconds: HOUR_13, weatherCode: 71 })),
    ).toEqual([]);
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

  it('does not repeat thunderstorm or freezing conditions as notes while clear weather stays quiet', () => {
    // Thunderstorm/freezing conditions are shown by the primary condition
    // cell (icon + concise text); only genuinely additional facts are notes.
    expect(getForecastRowNotes(point({ weatherCode: 95 }))).toEqual([]);
    expect(getForecastRowNotes(point({ weatherCode: 66 }))).toEqual([]);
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
