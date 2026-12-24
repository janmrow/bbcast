// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import {
  fetchWeather,
  getWeatherFailure,
  parseRetryAfter,
  WEATHER_REQUEST_URL,
  WeatherRequestError,
} from './client';
import { createResponse } from '../test/http';
import { FIXED_NOW_MS, OBSERVED_UNIX_SECONDS, weatherPayload } from '../test/weatherFixtures';

const NOW_MS = FIXED_NOW_MS;
const OBSERVED_SECONDS = OBSERVED_UNIX_SECONDS;

describe('WEATHER_REQUEST_URL', () => {
  it('requests the documented current and bounded hourly-forecast parameters', () => {
    const url = new URL(WEATHER_REQUEST_URL);

    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe('api.open-meteo.com');
    expect(url.pathname).toBe('/v1/forecast');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      latitude: '49.82',
      longitude: '19.04',
      current:
        'temperature_2m,apparent_temperature,weather_code,precipitation,wind_speed_10m,is_day',
      hourly:
        'temperature_2m,apparent_temperature,weather_code,precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m,is_day',
      daily: 'temperature_2m_max,temperature_2m_min,weather_code',
      forecast_hours: '7',
      forecast_days: '3',
      temperature_unit: 'celsius',
      wind_speed_unit: 'kmh',
      precipitation_unit: 'mm',
      timeformat: 'unixtime',
      timezone: 'Europe/Warsaw',
    });
  });
});

describe('fetchWeather', () => {
  it('fetches with a bounded, credential-free request and validates the response', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(NOW_MS);
    const fetchMock = vi.fn<typeof fetch>(async () => createResponse(weatherPayload()));
    const controller = new AbortController();

    try {
      const result = await fetchWeather(controller.signal, fetchMock);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith(WEATHER_REQUEST_URL, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'omit',
      });
      expect(result).toEqual({
        current: {
          temperatureCelsius: 2.4,
          observedAtUnixSeconds: OBSERVED_SECONDS,
          apparentTemperatureCelsius: -1.2,
          precipitationMillimetres: 0.2,
          reportingIntervalSeconds: 900,
          windSpeedKmh: 12.6,
          weatherCode: 61,
          isDay: true,
        },
        hourly: null,
        daily: null,
      });
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('classifies a network failure', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      throw new TypeError('Failed to fetch');
    });

    await expect(fetchWeather(new AbortController().signal, fetchMock)).rejects.toMatchObject({
      name: 'WeatherRequestError',
      failure: { kind: 'network' },
    });
  });

  it('classifies a server error', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => createResponse(null, { status: 503 }));

    await expect(fetchWeather(new AbortController().signal, fetchMock)).rejects.toMatchObject({
      failure: { kind: 'http', status: 503, retryAtMs: null },
    });
  });

  it('preserves the Retry-After deadline on HTTP 429', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(NOW_MS);
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createResponse(null, { status: 429, headers: { 'retry-after': '120' } }),
    );

    try {
      await expect(fetchWeather(new AbortController().signal, fetchMock)).rejects.toMatchObject({
        failure: { kind: 'http', status: 429, retryAtMs: NOW_MS + 120_000 },
      });
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('rejects a response with invalid JSON', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createResponse(undefined, { invalidJson: true }),
    );

    await expect(
      fetchWeather(new AbortController().signal, fetchMock),
    ).rejects.toMatchObject({ failure: { kind: 'invalid-data' } });
  });

  it('rejects valid JSON that does not satisfy the weather contract', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createResponse({
        latitude: 49.81663,
        longitude: 19.039642,
        current_units: { temperature_2m: '°C' },
        current: { temperature_2m: null, time: OBSERVED_SECONDS },
      }),
    );

    await expect(
      fetchWeather(new AbortController().signal, fetchMock),
    ).rejects.toMatchObject({ failure: { kind: 'invalid-data' } });
  });

  it('passes an abort through instead of reporting it as a network failure', async () => {
    const controller = new AbortController();
    controller.abort();
    const abortError = new DOMException('Aborted', 'AbortError');
    const fetchMock = vi.fn<typeof fetch>(async () => {
      throw abortError;
    });

    await expect(fetchWeather(controller.signal, fetchMock)).rejects.toBe(abortError);
  });

  it('passes an abort through when it happens while reading the response body', async () => {
    const controller = new AbortController();
    controller.abort();
    const abortError = new DOMException('Aborted', 'AbortError');
    const fetchMock = vi.fn<typeof fetch>(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => {
        throw abortError;
      },
    }) as unknown as Response);

    await expect(fetchWeather(controller.signal, fetchMock)).rejects.toBe(abortError);
  });
});

describe('WeatherRequestError', () => {
  it('exposes the typed failure', () => {
    const error = new WeatherRequestError({ kind: 'timeout' });

    expect(error.failure).toEqual({ kind: 'timeout' });
  });
});

describe('getWeatherFailure', () => {
  it('preserves the typed failure of a weather request error', () => {
    const failure = { kind: 'http' as const, status: 429, retryAtMs: NOW_MS + 60_000 };

    expect(getWeatherFailure(new WeatherRequestError(failure))).toEqual(failure);
  });

  it('classifies an unexpected error as invalid data', () => {
    expect(getWeatherFailure(new TypeError('Unexpected failure'))).toEqual({
      kind: 'invalid-data',
    });
    expect(getWeatherFailure('not an error')).toEqual({ kind: 'invalid-data' });
  });
});

describe('parseRetryAfter', () => {
  it('parses delta-seconds into an absolute deadline', () => {
    expect(parseRetryAfter('120', NOW_MS)).toBe(NOW_MS + 120_000);
    expect(parseRetryAfter('  30  ', NOW_MS)).toBe(NOW_MS + 30_000);
  });

  it('preserves an HTTP-date deadline received between whole seconds', () => {
    const receivedAtMs = NOW_MS + 900;
    const retryAtMs = NOW_MS + 90_000;

    expect(parseRetryAfter(new Date(retryAtMs).toUTCString(), receivedAtMs)).toBe(retryAtMs);
  });

  it.each([
    ['zero delta-seconds', '0'],
    ['a past HTTP date', new Date(NOW_MS - 60_000).toUTCString()],
  ])('treats %s as immediately retryable', (_label, value) => {
    expect(parseRetryAfter(value, NOW_MS)).toBeNull();
  });

  it.each([
    null,
    '',
    '   ',
    'soon',
    '-5',
    '1.5',
    new Date(NOW_MS + 60_000).toISOString(),
    '999999999999999999999',
    String(8_640_000_000_001),
  ])('returns null for an invalid value: %s', (value) => {
    expect(parseRetryAfter(value, NOW_MS)).toBeNull();
  });
});
