import { useRemoteResource, type RemoteResource } from '../data/useRemoteResource';
import { fetchAirQuality, getAirQualityFailure } from './client';
import type { AirQualitySnapshot } from './types';

const AIR_QUALITY_TIMEOUT_FAILURE = { kind: 'timeout' } as const;

export function useAirQuality(): RemoteResource<AirQualitySnapshot> {
  return useRemoteResource(fetchAirQuality, getAirQualityFailure, {
    timeoutFailure: AIR_QUALITY_TIMEOUT_FAILURE,
  });
}
