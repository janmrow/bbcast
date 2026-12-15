import { formatWarsawTime } from './format';
import { isWeatherStale } from './freshness';
import type { WeatherFailure, WeatherReading } from './types';

export type WeatherStatusTone = 'error' | 'loading' | 'fresh' | 'partial' | 'stale' | 'muted';

export interface WeatherPresentationInput {
  reading: WeatherReading | null;
  failure: WeatherFailure | null;
  isBusy: boolean;
  now: number;
}

export interface WeatherPresentation {
  isUnavailable: boolean;
  isUnavailableState: boolean;
  retryNote: string | null;
  statusText: string;
  statusTone: WeatherStatusTone;
  buttonLabel: string;
  failureMessage: string | null;
}

export function describeWeatherFailure(failure: WeatherFailure): string {
  switch (failure.kind) {
    case 'network':
      return 'Nie udało się połączyć z Open-Meteo. Sprawdź połączenie z internetem i spróbuj ponownie.';
    case 'timeout':
      return 'Pobieranie danych trwało zbyt długo. Spróbuj ponownie.';
    case 'invalid-data':
      return 'Nie udało się potwierdzić poprawności danych z Open-Meteo.';
    case 'http':
      if (failure.status === 429) {
        return 'Open-Meteo ogranicza liczbę zapytań. Spróbuj ponownie później.';
      }
      return `Serwer Open-Meteo zwrócił błąd HTTP ${failure.status}. Spróbuj ponownie później.`;
  }
}

export function getWeatherPresentation({
  reading,
  failure,
  isBusy,
  now,
}: WeatherPresentationInput): WeatherPresentation {
  const retryAt = failure?.kind === 'http' ? failure.retryAtMs : null;
  const stale = reading !== null && isWeatherStale(reading, now);
  const coolingDown = retryAt !== null && now < retryAt;
  const isUnavailable = isBusy || coolingDown;
  const retryNote =
    retryAt !== null && now < retryAt
      ? `Możesz spróbować ponownie po godz. ${formatWarsawTime(retryAt)}.`
      : null;

  const hasUnavailableSupplementary =
    reading !== null &&
    (reading.apparentTemperatureCelsius === null ||
      reading.precipitation === null ||
      reading.windSpeedKmh === null ||
      reading.weatherCode === null);

  let statusText: string;
  let statusTone: WeatherStatusTone;

  if (reading === null) {
    if (failure === null && isBusy) {
      statusText = 'Pobieranie danych…';
      statusTone = 'loading';
    } else {
      statusText = 'Brak aktualnych danych';
      statusTone = 'error';
    }
  } else if (stale) {
    statusText = 'Dane są nieaktualne. Mają ponad 30 minut.';
    statusTone = 'stale';
  } else if (hasUnavailableSupplementary) {
    statusText = 'Część danych jest niedostępna';
    statusTone = 'partial';
  } else {
    statusText = 'Dane aktualne';
    statusTone = 'fresh';
  }

  if (failure !== null && reading !== null && statusTone === 'fresh') {
    statusTone = 'muted';
  }

  let buttonLabel = 'Odśwież';
  if (coolingDown) {
    buttonLabel = 'Poczekaj chwilę…';
  } else if (isBusy) {
    buttonLabel = reading === null ? 'Pobieranie…' : 'Odświeżanie…';
  } else if (failure !== null) {
    buttonLabel = 'Spróbuj ponownie';
  }

  return {
    isUnavailable,
    isUnavailableState: reading === null && failure !== null,
    retryNote,
    statusText,
    statusTone,
    buttonLabel,
    failureMessage: failure === null ? null : describeWeatherFailure(failure),
  };
}
