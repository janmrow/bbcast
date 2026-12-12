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
    current_units: { temperature_2m: '°C' },
    current: { temperature_2m: 2.4, time: OBSERVED_SECONDS },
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
  it('requests only the documented current-temperature parameters', () => {
    const url = new URL(WEATHER_REQUEST_URL);

    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe('api.open-meteo.com');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      latitude: String(WEATHER_REFERENCE_LOCATION.latitude),
      longitude: String(WEATHER_REFERENCE_LOCATION.longitude),
      current: 'temperature_2m',
      temperature_unit: 'celsius',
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
      failure: { kind: 'http', status: 503, retryAfterSeconds: null },
    });
  });

  it('preserves Retry-After seconds on HTTP 429', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createResponse(null, { status: 429, headers: { 'retry-after': '120' } }),
    );

    await expect(
      fetchCurrentWeather(new AbortController().signal, fetchMock),
    ).rejects.toMatchObject({
      failure: { kind: 'http', status: 429, retryAfterSeconds: 120 },
    });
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

  it('rejects a valid-looking response for a clearly different location', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        ...validPayload(),
        latitude: 52.2297,
        longitude: 21.0122,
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
  it('parses delta-seconds, including surrounding whitespace', () => {
    expect(parseRetryAfter('120', NOW_MS)).toBe(120);
    expect(parseRetryAfter('  30  ', NOW_MS)).toBe(30);
    expect(parseRetryAfter('0', NOW_MS)).toBe(0);
  });

  it('parses an HTTP date into seconds from now', () => {
    const retryAt = new Date(NOW_MS + 90_000).toUTCString();

    expect(parseRetryAfter(retryAt, NOW_MS)).toBe(90);
  });

  it('treats a past HTTP date as immediately retryable', () => {
    const retryAt = new Date(NOW_MS - 60_000).toUTCString();

    expect(parseRetryAfter(retryAt, NOW_MS)).toBe(0);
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
