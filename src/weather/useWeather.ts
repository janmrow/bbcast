import {
  useRemoteResource,
  type RemoteResource,
} from '../data/useRemoteResource';
import { fetchWeather, getWeatherFailure } from './client';
import type { WeatherSnapshot } from './types';

export const REQUEST_TIMEOUT_MS = 10_000;
export const REFRESH_FEEDBACK_DURATION_MS = 4_000;

const WEATHER_TIMEOUT_FAILURE = { kind: 'timeout' } as const;

export function useWeather(): RemoteResource<WeatherSnapshot> {
  return useRemoteResource(fetchWeather, getWeatherFailure, {
    timeoutMs: REQUEST_TIMEOUT_MS,
    timeoutFailure: WEATHER_TIMEOUT_FAILURE,
  });
}
