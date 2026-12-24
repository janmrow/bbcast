import { useCallback, useEffect, useRef, useState } from 'react';
import { getSourceFailure, type SourceFailure } from './request';

export type RemotePhase = 'loading' | 'ready' | 'refreshing' | 'error';

export type RemoteRefreshResult<T> =
  | { status: 'success'; previous: T | null; snapshot: T }
  | { status: 'failure' }
  | { status: 'skipped' };

export interface RemoteResource<T> {
  snapshot: T | null;
  phase: RemotePhase;
  failure: SourceFailure | null;
  isBusy: boolean;
  refresh: () => Promise<RemoteRefreshResult<T>>;
}

interface RemoteState<T> {
  snapshot: T | null;
  phase: RemotePhase;
  failure: SourceFailure | null;
}

interface RemoteResourceOptions {
  timeoutMs?: number;
  timeoutFailure?: SourceFailure;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_TIMEOUT_FAILURE: SourceFailure = { kind: 'timeout' };

/**
 * Shared lifecycle for one independent external source: initial load, one
 * active request at a time, timeout/abort cleanup, Retry-After cooldown skip,
 * and retention of the last validated snapshot on a failed refresh.
 */
export function useRemoteResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  getFailure: (error: unknown) => SourceFailure = getSourceFailure,
  options: RemoteResourceOptions = {},
): RemoteResource<T> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeoutFailure = options.timeoutFailure ?? DEFAULT_TIMEOUT_FAILURE;
  const [state, setState] = useState<RemoteState<T>>({
    snapshot: null,
    phase: 'loading',
    failure: null,
  });

  const loadRef = useRef(load);
  loadRef.current = load;
  const getFailureRef = useRef(getFailure);
  getFailureRef.current = getFailure;
  const timeoutFailureRef = useRef(timeoutFailure);
  timeoutFailureRef.current = timeoutFailure;

  const sequenceRef = useRef(0);
  const activeControllerRef = useRef<AbortController | null>(null);
  const snapshotRef = useRef<T | null>(null);
  const failureRef = useRef<SourceFailure | null>(null);

  const refresh = useCallback((): Promise<RemoteRefreshResult<T>> => {
    if (activeControllerRef.current !== null) {
      return Promise.resolve({ status: 'skipped' });
    }

    const currentFailure = failureRef.current;
    if (
      currentFailure?.kind === 'http' &&
      currentFailure.retryAtMs !== null &&
      currentFailure.retryAtMs > Date.now()
    ) {
      return Promise.resolve({ status: 'skipped' });
    }

    const requestId = ++sequenceRef.current;
    const controller = new AbortController();
    activeControllerRef.current = controller;
    let didTimeout = false;

    setState((previous) => ({
      ...previous,
      phase: previous.snapshot === null ? 'loading' : 'refreshing',
    }));

    const timeoutId = window.setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, timeoutMs);

    return new Promise<RemoteRefreshResult<T>>((resolve) => {
      void (async () => {
        try {
          const snapshot = await loadRef.current(controller.signal);
          if (requestId !== sequenceRef.current) {
            resolve({ status: 'skipped' });
            return;
          }

          if (controller.signal.aborted) {
            if (didTimeout) {
              const failure = timeoutFailureRef.current;
              failureRef.current = failure;
              setState((previous) => ({
                ...previous,
                phase: 'error',
                failure,
              }));
              resolve({ status: 'failure' });
            } else {
              resolve({ status: 'skipped' });
            }
            return;
          }

          const previous = snapshotRef.current;
          snapshotRef.current = snapshot;
          failureRef.current = null;
          setState({
            snapshot,
            phase: 'ready',
            failure: null,
          });
          resolve({ status: 'success', previous, snapshot });
        } catch (error) {
          if (requestId !== sequenceRef.current) {
            resolve({ status: 'skipped' });
            return;
          }

          if (controller.signal.aborted && !didTimeout) {
            resolve({ status: 'skipped' });
            return;
          }

          const failure = didTimeout
            ? timeoutFailureRef.current
            : getFailureRef.current(error);
          failureRef.current = failure;
          setState((previous) => ({
            ...previous,
            phase: 'error',
            failure,
          }));
          resolve({ status: 'failure' });
        } finally {
          window.clearTimeout(timeoutId);
          if (activeControllerRef.current === controller) {
            activeControllerRef.current = null;
          }
        }
      })();
    });
  }, [timeoutMs]);

  useEffect(() => {
    void refresh();

    return () => {
      sequenceRef.current += 1;
      activeControllerRef.current?.abort();
      activeControllerRef.current = null;
    };
  }, [refresh]);

  return {
    snapshot: state.snapshot,
    phase: state.phase,
    failure: state.failure,
    isBusy: state.phase === 'loading' || state.phase === 'refreshing',
    refresh,
  };
}
