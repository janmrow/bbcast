import { describe, expect, it } from 'vitest';
import { describeRefreshOutcome, getRefreshOutcome } from './refresh';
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
      precipitationMillimetres: 0.2,
      reportingIntervalSeconds: 900,
      windSpeedKmh: 12.6,
      weatherCode: 61,
      isDay: true,
    },
    hourly: hourly(),
    daily: null,
    ...overrides,
  };
}

describe('manual refresh outcome', () => {
  it('reports a newer source reading only when the validated source timestamp advances', () => {
    const next = snapshot({
      current: { ...snapshot().current, observedAtUnixSeconds: OBSERVED + 180 },
      hourly: null,
    });

    expect(getRefreshOutcome(snapshot(), next)).toBe('newer-reading');
    expect(describeRefreshOutcome('newer-reading')).toBe('Pobrano nowszy odczyt.');
  });

  it('uses the neutral check confirmation for identical or same-timestamp snapshots', () => {
    const changedForecast = snapshot({
      hourly: hourly({ precipitationProbabilityPercent: 70 }),
    });
    const changedCurrentValues = snapshot({
      current: { ...snapshot().current, apparentTemperatureCelsius: -2.5 },
    });
    const unavailableForecast = snapshot({ hourly: null });
    const expiredForecast = snapshot({
      hourly: [
        {
          ...hourly()[0],
          atUnixSeconds: OBSERVED - 3600,
        },
      ],
    });

    for (const next of [
      snapshot(),
      changedForecast,
      changedCurrentValues,
      unavailableForecast,
      expiredForecast,
    ]) {
      expect(getRefreshOutcome(snapshot(), next)).toBe('checked');
    }
    expect(describeRefreshOutcome('checked')).toBe('Sprawdzono dane.');
  });

  it('does not claim a newer reading when the source timestamp is older or unchanged', () => {
    const older = snapshot({
      current: { ...snapshot().current, observedAtUnixSeconds: OBSERVED - 60 },
      hourly: hourly({ temperatureCelsius: 5 }),
    });

    expect(getRefreshOutcome(snapshot(), older)).toBe('checked');
    expect(getRefreshOutcome(snapshot({ hourly: null }), snapshot())).toBe('checked');
  });
});
