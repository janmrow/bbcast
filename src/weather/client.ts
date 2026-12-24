import {
  DataRequestError,
  fetchDataJson,
  getSourceFailure,
  parseRetryAfter,
  type SourceFailure,
} from '../data/request';
import { WEATHER_REFERENCE_LOCATION } from './location';
import { parseWeatherResponse } from './parse';
import type { WeatherFailure, WeatherSnapshot } from './types';

export { parseRetryAfter };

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
  daily: ['temperature_2m_max', 'temperature_2m_min', 'weather_code'].join(','),
  forecast_hours: '7',
  forecast_days: '3',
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

export function getWeatherFailure(error: unknown): WeatherFailure {
  return error instanceof DataRequestError || error instanceof WeatherRequestError
    ? error.failure
    : getSourceFailure(error);
}

export async function fetchWeather(
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<WeatherSnapshot> {
  let payload: unknown;
  try {
    payload = await fetchDataJson(WEATHER_REQUEST_URL, signal, fetchImpl);
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
    if (error instanceof DataRequestError) {
      throw new WeatherRequestError(error.failure);
    }
    throw new WeatherRequestError({ kind: 'invalid-data' });
  }

  try {
    return parseWeatherResponse(payload);
  } catch {
    throw new WeatherRequestError({ kind: 'invalid-data' });
  }
}

export type { SourceFailure };
