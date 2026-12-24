import {
  DataRequestError,
  fetchDataJson,
  getSourceFailure,
  type SourceFailure,
} from '../data/request';
import { WEATHER_REFERENCE_LOCATION } from '../weather/location';
import { parseAirQualityResponse } from './parse';
import type { AirQualitySnapshot } from './types';

const AIR_QUALITY_REQUEST_PARAMS = new URLSearchParams({
  latitude: String(WEATHER_REFERENCE_LOCATION.latitude),
  longitude: String(WEATHER_REFERENCE_LOCATION.longitude),
  current: ['pm10', 'pm2_5', 'european_aqi'].join(','),
  timezone: 'Europe/Warsaw',
  timeformat: 'unixtime',
});

export const AIR_QUALITY_REQUEST_URL = `https://air-quality-api.open-meteo.com/v1/air-quality?${AIR_QUALITY_REQUEST_PARAMS.toString()}`;

export class AirQualityRequestError extends Error {
  readonly failure: SourceFailure;

  constructor(failure: SourceFailure) {
    super(`Air-quality request failed: ${failure.kind}`);
    this.name = 'AirQualityRequestError';
    this.failure = failure;
  }
}

export function getAirQualityFailure(error: unknown): SourceFailure {
  return error instanceof DataRequestError || error instanceof AirQualityRequestError
    ? error.failure
    : getSourceFailure(error);
}

export async function fetchAirQuality(
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<AirQualitySnapshot> {
  let payload: unknown;
  try {
    payload = await fetchDataJson(AIR_QUALITY_REQUEST_URL, signal, fetchImpl);
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
    if (error instanceof DataRequestError) {
      throw new AirQualityRequestError(error.failure);
    }
    throw new AirQualityRequestError({ kind: 'invalid-data' });
  }

  try {
    return parseAirQualityResponse(payload);
  } catch {
    throw new AirQualityRequestError({ kind: 'invalid-data' });
  }
}
