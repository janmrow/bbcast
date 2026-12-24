import { useRemoteResource, type RemoteResource } from '../data/useRemoteResource';
import { fetchWarnings, getWarningsFailure } from './client';
import type { WarningsSnapshot } from './types';

const WARNINGS_TIMEOUT_FAILURE = { kind: 'timeout' } as const;

export function useWarnings(): RemoteResource<WarningsSnapshot> {
  return useRemoteResource(fetchWarnings, getWarningsFailure, {
    timeoutFailure: WARNINGS_TIMEOUT_FAILURE,
  });
}
