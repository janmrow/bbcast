import type { HourlyForecast, WeatherReading, WeatherSnapshot } from './types';

export type RefreshOutcome =
  | 'newer-reading'
  | 'forecast-updated'
  | 'data-updated'
  | 'data-and-forecast-updated'
  | 'unchanged';

function equalCurrentValues(previous: WeatherReading, next: WeatherReading): boolean {
  return (
    previous.temperatureCelsius === next.temperatureCelsius &&
    previous.apparentTemperatureCelsius === next.apparentTemperatureCelsius &&
    previous.windSpeedKmh === next.windSpeedKmh &&
    previous.weatherCode === next.weatherCode &&
    previous.isDay === next.isDay &&
    previous.precipitation?.millimetres === next.precipitation?.millimetres &&
    previous.precipitation?.intervalSeconds === next.precipitation?.intervalSeconds
  );
}

function equalHourlyPoints(previous: HourlyForecast, next: HourlyForecast): boolean {
  return (
    previous.atUnixSeconds === next.atUnixSeconds &&
    previous.temperatureCelsius === next.temperatureCelsius &&
    previous.apparentTemperatureCelsius === next.apparentTemperatureCelsius &&
    previous.windSpeedKmh === next.windSpeedKmh &&
    previous.precipitationProbabilityPercent === next.precipitationProbabilityPercent &&
    previous.precipitationMillimetres === next.precipitationMillimetres &&
    previous.windGustsKmh === next.windGustsKmh &&
    previous.weatherCode === next.weatherCode &&
    previous.isDay === next.isDay
  );
}

function equalHourly(
  previous: readonly HourlyForecast[] | null,
  next: readonly HourlyForecast[] | null,
): boolean {
  if (previous === null || next === null) {
    return previous === next;
  }
  return (
    previous.length === next.length &&
    previous.every((point, index) => equalHourlyPoints(point, next[index]))
  );
}

/**
 * Compares the whole previous and new snapshots after a manual refresh. Full
 * equality is required before saying there is nothing newer: an unchanged
 * current source timestamp alone does not prove that the forecast is unchanged.
 */
export function compareWeatherSnapshots(
  previous: WeatherSnapshot,
  next: WeatherSnapshot,
): RefreshOutcome {
  const currentValuesChanged = !equalCurrentValues(previous.current, next.current);
  const forecastChanged = !equalHourly(previous.hourly, next.hourly);
  const timestampChanged =
    previous.current.observedAtUnixSeconds !== next.current.observedAtUnixSeconds;

  if (
    !currentValuesChanged &&
    !forecastChanged &&
    !timestampChanged
  ) {
    return 'unchanged';
  }

  if (next.current.observedAtUnixSeconds > previous.current.observedAtUnixSeconds) {
    return 'newer-reading';
  }

  if (forecastChanged && currentValuesChanged) {
    return 'data-and-forecast-updated';
  }
  if (forecastChanged) {
    return 'forecast-updated';
  }
  if (currentValuesChanged) {
    return 'data-updated';
  }

  // The source timestamp moved backwards without different weather values:
  // the check completed, but no newer source reading was obtained.
  return 'unchanged';
}

export function describeRefreshOutcome(outcome: RefreshOutcome): string {
  switch (outcome) {
    case 'newer-reading':
      return 'Pobrano nowszy odczyt.';
    case 'forecast-updated':
      return 'Zaktualizowano prognozę.';
    case 'data-updated':
      return 'Zaktualizowano dane.';
    case 'data-and-forecast-updated':
      return 'Zaktualizowano dane i prognozę.';
    case 'unchanged':
      return 'Sprawdzono. Brak nowszych danych.';
  }
}
