// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { describeWeatherFailure, getWeatherPresentation } from './presentation';
import type { WeatherFailure, WeatherReading } from './types';
import { FIXED_NOW_MS, OBSERVED_UNIX_SECONDS } from '../test/weatherFixtures';

const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const READING: WeatherReading = {
  temperatureCelsius: 2.4,
  observedAtUnixSeconds: OBSERVED_UNIX_SECONDS,
  apparentTemperatureCelsius: -1.2,
  precipitationMillimetres: 0.2,
  reportingIntervalSeconds: 900,
  windSpeedKmh: 12.6,
  weatherCode: 61,
  isDay: true,
};
const PARTIAL_READING: WeatherReading = {
  ...READING,
  apparentTemperatureCelsius: null,
  precipitationMillimetres: null,
  reportingIntervalSeconds: null,
  windSpeedKmh: null,
  weatherCode: null,
};
const RETRY_AT = FIXED_NOW_MS + 60_000;

function present(
  overrides: Partial<{
    reading: WeatherReading | null;
    failure: WeatherFailure | null;
    isBusy: boolean;
    now: number;
  }> = {},
) {
  return getWeatherPresentation({
    reading: READING,
    failure: null,
    isBusy: false,
    now: FIXED_NOW_MS,
    ...overrides,
  });
}

describe('getWeatherPresentation', () => {
  it('describes initial loading without a reading', () => {
    expect(present({ reading: null, isBusy: true })).toEqual({
      isUnavailable: true,
      isUnavailableState: false,
      retryNote: null,
      statusText: 'Pobieranie danych…',
      statusTone: 'loading',
      failureMessage: null,
    });
  });

  it('describes complete unavailability after an initial failure', () => {
    const failure: WeatherFailure = { kind: 'invalid-data' };

    expect(present({ reading: null, failure })).toEqual({
      isUnavailable: false,
      isUnavailableState: true,
      retryNote: null,
      statusText: 'Brak aktualnych danych',
      statusTone: 'error',
      failureMessage: 'Nie udało się potwierdzić poprawności danych z Open-Meteo.',
    });
  });

  it('describes a complete fresh reading without routine status copy', () => {
    expect(present()).toEqual({
      isUnavailable: false,
      isUnavailableState: false,
      retryNote: null,
      statusText: null,
      statusTone: 'fresh',
      failureMessage: null,
    });
  });

  it('describes a fresh partial reading when all supplementaries are unavailable', () => {
    expect(present({ reading: PARTIAL_READING })).toMatchObject({
      statusText: 'Część odczytu jest niedostępna',
      statusTone: 'partial',
    });
  });

  it.each([
    ['apparent temperature', 'apparentTemperatureCelsius'],
    ['precipitation sum', 'precipitationMillimetres'],
    ['reporting interval', 'reportingIntervalSeconds'],
    ['wind speed', 'windSpeedKmh'],
    ['weather code', 'weatherCode'],
  ] as const)(
    'describes a fresh reading missing only the %s as partial',
    (_label, field) => {
      expect(present({ reading: { ...READING, [field]: null } })).toMatchObject({
        statusText: 'Część odczytu jest niedostępna',
        statusTone: 'partial',
      });
    },
  );

  it('keeps a reading fresh at exactly 30 minutes and stale immediately after', () => {
    const observedMs = OBSERVED_UNIX_SECONDS * 1000;

    expect(present({ now: observedMs + THIRTY_MINUTES_MS }).statusTone).toBe('fresh');
    expect(present({ now: observedMs + THIRTY_MINUTES_MS + 1 })).toMatchObject({
      statusText: 'Dane sprzed ponad 30 min',
      statusTone: 'stale',
    });
  });

  it('keeps the stale warning and tone while refreshing', () => {
    const observedMs = OBSERVED_UNIX_SECONDS * 1000;

    expect(present({ now: observedMs + THIRTY_MINUTES_MS + 1, isBusy: true })).toMatchObject({
      isUnavailable: true,
      statusText: 'Dane sprzed ponad 30 min',
      statusTone: 'stale',
    });
  });

  it.each([
    ['complete', READING, null, 'fresh'],
    ['partial', PARTIAL_READING, 'Część odczytu jest niedostępna', 'partial'],
  ] as ReadonlyArray<[string, WeatherReading, string | null, string]>)(
    'keeps the %s freshness text and tone while refreshing',
    (_label, reading, expectedStatus, expectedTone) => {
      expect(present({ reading, isBusy: true })).toMatchObject({
        isUnavailable: true,
        statusText: expectedStatus,
        statusTone: expectedTone,
      });
    },
  );

  it('keeps the initial failure state while retrying without data', () => {
    expect(present({ reading: null, failure: { kind: 'network' }, isBusy: true })).toMatchObject({
      isUnavailable: true,
      isUnavailableState: true,
      statusText: 'Brak aktualnych danych',
      statusTone: 'error',
    });
  });

  it('mutes a fresh retained reading after a failed refresh', () => {
    expect(present({ failure: { kind: 'network' } })).toMatchObject({
      isUnavailable: false,
      statusText: null,
      statusTone: 'muted',
      failureMessage:
        'Nie udało się połączyć z Open-Meteo. Sprawdź połączenie z internetem i spróbuj ponownie.',
    });
  });

  it.each([
    [
      'partial',
      PARTIAL_READING,
      FIXED_NOW_MS,
      'partial',
      'Część odczytu jest niedostępna',
    ],
    [
      'stale',
      READING,
      OBSERVED_UNIX_SECONDS * 1000 + THIRTY_MINUTES_MS + 1,
      'stale',
      'Dane sprzed ponad 30 min',
    ],
    [
      'stale and partial',
      PARTIAL_READING,
      OBSERVED_UNIX_SECONDS * 1000 + THIRTY_MINUTES_MS + 1,
      'stale',
      'Dane sprzed ponad 30 min',
    ],
  ] as ReadonlyArray<[string, WeatherReading, number, string, string]>)(
    'keeps the %s status tone after a failed refresh',
    (_label, reading, now, expectedTone, expectedStatus) => {
      expect(present({ reading, failure: { kind: 'network' }, now })).toMatchObject({
        statusText: expectedStatus,
        statusTone: expectedTone,
      });
    },
  );

  it('shows a retry cooldown without a previous reading', () => {
    const failure: WeatherFailure = { kind: 'http', status: 429, retryAtMs: RETRY_AT };

    expect(present({ reading: null, failure })).toEqual({
      isUnavailable: true,
      isUnavailableState: true,
      retryNote: 'Możesz spróbować ponownie po godz. 12:36:00.',
      statusText: 'Brak aktualnych danych',
      statusTone: 'error',
      failureMessage: 'Open-Meteo ogranicza liczbę zapytań. Spróbuj ponownie później.',
    });
  });

  it('shows a retry cooldown with a retained reading', () => {
    const failure: WeatherFailure = { kind: 'http', status: 429, retryAtMs: RETRY_AT };

    expect(present({ failure })).toEqual({
      isUnavailable: true,
      isUnavailableState: false,
      retryNote: 'Możesz spróbować ponownie po godz. 12:36:00.',
      statusText: null,
      statusTone: 'muted',
      failureMessage: 'Open-Meteo ogranicza liczbę zapytań. Spróbuj ponownie później.',
    });
  });

  it('releases the cooldown at the exact Retry-After deadline', () => {
    const failure: WeatherFailure = { kind: 'http', status: 429, retryAtMs: RETRY_AT };

    expect(present({ failure, now: RETRY_AT - 1 })).toMatchObject({
      isUnavailable: true,
      retryNote: 'Możesz spróbować ponownie po godz. 12:36:00.',
    });
    expect(present({ failure, now: RETRY_AT })).toMatchObject({
      isUnavailable: false,
      retryNote: null,
    });
  });

  it.each([
    [
      'network',
      { kind: 'network' },
      'Nie udało się połączyć z Open-Meteo. Sprawdź połączenie z internetem i spróbuj ponownie.',
    ],
    [
      'timeout',
      { kind: 'timeout' },
      'Pobieranie danych trwało zbyt długo. Spróbuj ponownie.',
    ],
    [
      'invalid data',
      { kind: 'invalid-data' },
      'Nie udało się potwierdzić poprawności danych z Open-Meteo.',
    ],
    [
      'rate limit',
      { kind: 'http', status: 429, retryAtMs: null },
      'Open-Meteo ogranicza liczbę zapytań. Spróbuj ponownie później.',
    ],
    [
      'server error',
      { kind: 'http', status: 503, retryAtMs: null },
      'Serwer Open-Meteo zwrócił błąd HTTP 503. Spróbuj ponownie później.',
    ],
  ] as ReadonlyArray<[string, WeatherFailure, string]>)(
    'describes a %s failure',
    (_label, failure, expectedMessage) => {
      expect(describeWeatherFailure(failure)).toBe(expectedMessage);
    },
  );
});
