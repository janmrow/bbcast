import { describe, expect, it, vi } from 'vitest';
import {
  fetchCurrentWeather,
  parseRetryAfter,
  WEATHER_REQUEST_URL,
  WeatherRequestError,
} from './client';
import { WEATHER_REFERENCE_LOCATION } from './location';

const NOW_MS = Date.UTC(2026, 0, 15, 11, 35);
const OBSERVED_SECONDS = Math.floor(Date.UTC(2026, 0, 15, 11, 30) / 1000);

function validPayload() {
  return {
    latitude: 49.81663,
    longitude: 19.039642,
    current_units: {
      temperature_2m: '°C',
      apparent_temperature: '°C',
      weather_code: 'wmo code',
      precipitation: 'mm',
      wind_speed_10m: 'km/h',
      interval: 'seconds',
      is_day: '',
    },
    current: {
      temperature_2m: 2.4,
      apparent_temperature: -1.2,
      weather_code: 61,
      precipitation: 0.2,
      wind_speed_10m: 12.6,
      is_day: 1,
      time: OBSERVED_SECONDS,
      interval: 900,
    },
  };
}

interface ResponseOptions {
  status?: number;
  headers?: Record<string, string>;
  invalidJson?: boolean;
}

function createResponse(body: unknown, options: ResponseOptions = {}): Response {
  const status = options.status ?? 200;
  const headers = options.headers ?? {};

  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => headers[name.toLowerCase()] ?? null,
    },
    json: async () => {
      if (options.invalidJson === true) {
        throw new SyntaxError('Unexpected token');
      }
      return body;
    },
  } as unknown as Response;
}

function jsonResponse(body: unknown, options: ResponseOptions = {}): Response {
  return createResponse(body, options);
}

describe('WEATHER_REQUEST_URL', () => {
  it('requests only the documented current-weather parameters', () => {
    const url = new URL(WEATHER_REQUEST_URL);

    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe('api.open-meteo.com');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      latitude: String(WEATHER_REFERENCE_LOCATION.latitude),
      longitude: String(WEATHER_REFERENCE_LOCATION.longitude),
      current:
        'temperature_2m,apparent_temperature,weather_code,precipitation,wind_speed_10m,is_day',
      temperature_unit: 'celsius',
      wind_speed_unit: 'kmh',
      precipitation_unit: 'mm',
      timeformat: 'unixtime',
      timezone: 'Europe/Warsaw',
    });
  });
});

describe('fetchCurrentWeather', () => {
  it('fetches with a bounded, credential-free request and validates the response', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse(validPayload()));
    const controller = new AbortController();

    const result = await fetchCurrentWeather(controller.signal, fetchMock);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(WEATHER_REQUEST_URL, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'omit',
    });
    expect(result).toEqual({
      temperatureCelsius: 2.4,
      observedAtUnixSeconds: OBSERVED_SECONDS,
      apparentTemperatureCelsius: -1.2,
      precipitation: { millimetres: 0.2, intervalSeconds: 900 },
      windSpeedKmh: 12.6,
      weatherCode: 61,
      isDay: true,
    });
  });

  it('classifies a network failure', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      throw new TypeError('Failed to fetch');
    });

    await expect(
      fetchCurrentWeather(new AbortController().signal, fetchMock),
    ).rejects.toMatchObject({
      name: 'WeatherRequestError',
      failure: { kind: 'network' },
    });
  });

  it('classifies a server error', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => createResponse(null, { status: 503 }));

    await expect(
      fetchCurrentWeather(new AbortController().signal, fetchMock),
    ).rejects.toMatchObject({
      failure: { kind: 'http', status: 503, retryAtMs: null },
    });
  });

  it('preserves the Retry-After deadline on HTTP 429', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(NOW_MS);
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createResponse(null, { status: 429, headers: { 'retry-after': '120' } }),
    );

    try {
      await expect(
        fetchCurrentWeather(new AbortController().signal, fetchMock),
      ).rejects.toMatchObject({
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
      fetchCurrentWeather(new AbortController().signal, fetchMock),
    ).rejects.toMatchObject({ failure: { kind: 'invalid-data' } });
  });

  it('rejects valid JSON that does not satisfy the weather contract', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        latitude: 49.81663,
        longitude: 19.039642,
        current_units: { temperature_2m: '°C' },
        current: { temperature_2m: null, time: OBSERVED_SECONDS },
      }),
    );

    await expect(
      fetchCurrentWeather(new AbortController().signal, fetchMock),
    ).rejects.toMatchObject({ failure: { kind: 'invalid-data' } });
  });

  it('passes an abort through instead of reporting it as a network failure', async () => {
    const controller = new AbortController();
    controller.abort();
    const abortError = new DOMException('Aborted', 'AbortError');
    const fetchMock = vi.fn<typeof fetch>(async () => {
      throw abortError;
    });

    await expect(fetchCurrentWeather(controller.signal, fetchMock)).rejects.toBe(abortError);
  });
});

describe('WeatherRequestError', () => {
  it('exposes the typed failure', () => {
    const error = new WeatherRequestError({ kind: 'timeout' });

    expect(error.failure).toEqual({ kind: 'timeout' });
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
    '999999999999999999999',
    String(8_640_000_000_001),
  ])('returns null for an invalid value: %s', (value) => {
    expect(parseRetryAfter(value, NOW_MS)).toBeNull();
  });
});
