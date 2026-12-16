import { WEATHER_REFERENCE_LOCATION } from './location';
import { MAX_DATE_MS, parseWeatherResponse } from './parse';
import type { WeatherFailure, WeatherSnapshot } from './types';

const WEATHER_REQUEST_PARAMS = new URLSearchParams({
  latitude: String(WEATHER_REFERENCE_LOCATION.latitude),
  longitude: String(WEATHER_REFERENCE_LOCATION.longitude),
  current: [
    'temperature_2m',
    'apparent_temperature',
    'weather_code',
    'precipitation',
    'wind_speed_10m',
    'is_day',
  ].join(','),
  hourly: [
    'temperature_2m',
    'apparent_temperature',
    'weather_code',
    'precipitation_probability',
    'precipitation',
    'wind_speed_10m',
    'wind_gusts_10m',
    'is_day',
  ].join(','),
  forecast_hours: '7',
  temperature_unit: 'celsius',
  wind_speed_unit: 'kmh',
  precipitation_unit: 'mm',
  timeformat: 'unixtime',
  timezone: 'Europe/Warsaw',
});

export const WEATHER_REQUEST_URL = `https://api.open-meteo.com/v1/forecast?${WEATHER_REQUEST_PARAMS.toString()}`;

export class WeatherRequestError extends Error {
  readonly failure: WeatherFailure;

  constructor(failure: WeatherFailure) {
    super(`Weather request failed: ${failure.kind}`);
    this.name = 'WeatherRequestError';
    this.failure = failure;
  }
}

/**
 * Parses Retry-After as either delta-seconds or an HTTP date.
 * Returns the absolute retry deadline in epoch milliseconds, or null when the
 * value is unusable or has already expired.
 */
export function parseRetryAfter(value: string | null, nowMs: number = Date.now()): number | null {
  if (value === null) {
    return null;
  }

  const trimmed = value.trim();
  let retryAtMs: number;

  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (!Number.isSafeInteger(seconds)) {
      return null;
    }
    retryAtMs = nowMs + seconds * 1000;
  } else {
    const httpDatePattern =
      /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/i;
    if (!httpDatePattern.test(trimmed)) {
      return null;
    }

    retryAtMs = Date.parse(trimmed);
    if (Number.isNaN(retryAtMs)) {
      return null;
    }
  }

  if (
    !Number.isSafeInteger(retryAtMs) ||
    Math.abs(retryAtMs) > MAX_DATE_MS ||
    retryAtMs <= nowMs
  ) {
    return null;
  }

  return retryAtMs;
}

export function getWeatherFailure(error: unknown): WeatherFailure {
  return error instanceof WeatherRequestError ? error.failure : { kind: 'invalid-data' };
}

export async function fetchWeather(
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<WeatherSnapshot> {
  let response: Response;

  try {
    response = await fetchImpl(WEATHER_REQUEST_URL, {
      signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'omit',
    });
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
    throw new WeatherRequestError({ kind: 'network' });
  }

  if (!response.ok) {
    throw new WeatherRequestError({
      kind: 'http',
      status: response.status,
      retryAtMs: parseRetryAfter(response.headers.get('Retry-After')),
    });
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
    throw new WeatherRequestError({ kind: 'invalid-data' });
  }

  try {
    return parseWeatherResponse(payload);
  } catch {
    throw new WeatherRequestError({ kind: 'invalid-data' });
  }
}
