import { describe, expect, it } from 'vitest';
import {
  compareWeatherSnapshots,
  describeRefreshOutcome,
} from './refresh';
import type { HourlyForecast, WeatherSnapshot } from './types';

const OBSERVED = Date.UTC(2026, 0, 15, 11, 30) / 1000;

function hourly(overrides: Partial<HourlyForecast> = {}): HourlyForecast[] {
  return [
    {
      atUnixSeconds: OBSERVED + 1800,
      temperatureCelsius: 2.4,
      apparentTemperatureCelsius: -1.2,
      windSpeedKmh: 12.6,
      precipitationProbabilityPercent: 40,
      precipitationMillimetres: 0.2,
      windGustsKmh: 24,
      weatherCode: 61,
      isDay: true,
      ...overrides,
    },
  ];
}

function snapshot(overrides: Partial<WeatherSnapshot> = {}): WeatherSnapshot {
  return {
    current: {
      temperatureCelsius: 2.4,
      observedAtUnixSeconds: OBSERVED,
      apparentTemperatureCelsius: -1.2,
      precipitation: { millimetres: 0.2, intervalSeconds: 900 },
      windSpeedKmh: 12.6,
      weatherCode: 61,
      isDay: true,
    },
    hourly: hourly(),
    ...overrides,
  };
}

describe('compareWeatherSnapshots', () => {
  it('reports unchanged only for a fully identical snapshot', () => {
    expect(compareWeatherSnapshots(snapshot(), snapshot())).toBe('unchanged');
    expect(describeRefreshOutcome('unchanged')).toBe(
      'Sprawdzono. Brak nowszych danych.',
    );
  });

  it('reports a newer source reading when the observation timestamp advances', () => {
    const next = snapshot({
      current: { ...snapshot().current, observedAtUnixSeconds: OBSERVED + 180 },
    });

    expect(compareWeatherSnapshots(snapshot(), next)).toBe('newer-reading');
    expect(describeRefreshOutcome('newer-reading')).toBe('Pobrano nowszy odczyt.');
  });

  it('detects a forecast-only change with the same current source timestamp', () => {
    const next = snapshot({ hourly: hourly({ precipitationProbabilityPercent: 70 }) });

    expect(compareWeatherSnapshots(snapshot(), next)).toBe('forecast-updated');
    expect(describeRefreshOutcome('forecast-updated')).toBe(
      'Zaktualizowano prognozę.',
    );
  });

  it('detects a change in a new supplementary forecast variable', () => {
    const next = snapshot({ hourly: hourly({ windGustsKmh: 46 }) });

    expect(compareWeatherSnapshots(snapshot(), next)).toBe('forecast-updated');
  });

  it('detects unavailable forecast appearing or disappearing with the same current reading', () => {
    expect(compareWeatherSnapshots(snapshot(), snapshot({ hourly: null }))).toBe(
      'forecast-updated',
    );
    expect(
      compareWeatherSnapshots(snapshot({ hourly: null }), snapshot()),
    ).toBe('forecast-updated');
  });

  it('detects current-value changes with the same source timestamp', () => {
    const next = snapshot({
      current: { ...snapshot().current, apparentTemperatureCelsius: -2.5 },
    });

    expect(compareWeatherSnapshots(snapshot(), next)).toBe('data-updated');
    expect(describeRefreshOutcome('data-updated')).toBe(
      'Zaktualizowano dane.',
    );
  });

  it('distinguishes changes to both current data and the forecast', () => {
    const next = snapshot({
      current: { ...snapshot().current, windSpeedKmh: 18 },
      hourly: hourly({ temperatureCelsius: 5 }),
    });

    expect(compareWeatherSnapshots(snapshot(), next)).toBe(
      'data-and-forecast-updated',
    );
    expect(describeRefreshOutcome('data-and-forecast-updated')).toBe(
      'Zaktualizowano dane i prognozę.',
    );
  });

  it('does not claim newer data when an identical reading has an older timestamp', () => {
    const next = snapshot({
      current: { ...snapshot().current, observedAtUnixSeconds: OBSERVED - 60 },
    });

    expect(compareWeatherSnapshots(snapshot(), next)).toBe('unchanged');
    expect(describeRefreshOutcome('unchanged')).toBe(
      'Sprawdzono. Brak nowszych danych.',
    );
  });

  it('detects forecast ordering or point changes', () => {
    const next = snapshot({
      hourly: [
        ...hourly(),
        {
          ...hourly()[0],
          atUnixSeconds: OBSERVED + 5400,
        },
      ],
    });

    expect(compareWeatherSnapshots(snapshot(), next)).toBe('forecast-updated');
  });
});
