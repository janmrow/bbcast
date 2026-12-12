import { WEATHER_REFERENCE_LOCATION } from './location';
import { MAX_DATE_MS, parseWeatherResponse } from './parse';
import type { WeatherFailure, WeatherReading } from './types';

const WEATHER_REQUEST_PARAMS = new URLSearchParams({
  latitude: String(WEATHER_REFERENCE_LOCATION.latitude),
  longitude: String(WEATHER_REFERENCE_LOCATION.longitude),
  current: 'temperature_2m',
  temperature_unit: 'celsius',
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
 * Returns whole seconds to wait, or null when the value is unusable.
 */
export function parseRetryAfter(value: string | null, nowMs: number = Date.now()): number | null {
  if (value === null) {
    return null;
  }

  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    const milliseconds = seconds * 1000;
    if (
      !Number.isSafeInteger(seconds) ||
      !Number.isSafeInteger(milliseconds) ||
      Math.abs(nowMs + milliseconds) > MAX_DATE_MS
    ) {
      return null;
    }
    return seconds;
  }

  const httpDatePattern =
    /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/i;
  if (!httpDatePattern.test(trimmed)) {
    return null;
  }

  const retryAtMs = Date.parse(trimmed);
  if (Number.isNaN(retryAtMs)) {
    return null;
  }

  return Math.max(0, Math.ceil((retryAtMs - nowMs) / 1000));
}

export function getWeatherFailure(error: unknown): WeatherFailure {
  return error instanceof WeatherRequestError ? error.failure : { kind: 'invalid-data' };
}

export async function fetchCurrentWeather(
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<WeatherReading> {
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
      retryAfterSeconds: parseRetryAfter(response.headers.get('Retry-After')),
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
