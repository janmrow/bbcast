import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchWeather, getWeatherFailure } from './client';
import type { WeatherFailure, WeatherSnapshot } from './types';

export const REQUEST_TIMEOUT_MS = 10_000;

type WeatherPhase = 'loading' | 'ready' | 'refreshing' | 'error';

interface WeatherState {
  snapshot: WeatherSnapshot | null;
  phase: WeatherPhase;
  failure: WeatherFailure | null;
}

export interface WeatherStateView extends WeatherState {
  isBusy: boolean;
  refresh: () => void;
}

const initialState: WeatherState = {
  snapshot: null,
  phase: 'loading',
  failure: null,
};

export function useWeather(): WeatherStateView {
  const [state, setState] = useState<WeatherState>(initialState);
  const requestSequence = useRef(0);
  const activeController = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    if (activeController.current !== null) {
      return;
    }

    const requestId = ++requestSequence.current;
    const controller = new AbortController();
    activeController.current = controller;
    let didTimeout = false;

    setState((previous) => ({
      ...previous,
      phase: previous.snapshot === null ? 'loading' : 'refreshing',
      failure: null,
    }));

    const timeoutId = window.setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    void (async () => {
      try {
        const snapshot = await fetchWeather(controller.signal);
        if (requestId !== requestSequence.current) {
          return;
        }

        if (controller.signal.aborted) {
          setState((previous) => ({
            snapshot: previous.snapshot,
            phase: 'error',
            failure: { kind: 'timeout' },
          }));
          return;
        }

        setState({
          snapshot,
          phase: 'ready',
          failure: null,
        });
      } catch (error) {
        if (requestId !== requestSequence.current) {
          return;
        }

        if (controller.signal.aborted && !didTimeout) {
          return;
        }

        setState((previous) => ({
          snapshot: previous.snapshot,
          phase: 'error',
          failure: didTimeout ? { kind: 'timeout' } : getWeatherFailure(error),
        }));
      } finally {
        window.clearTimeout(timeoutId);
        if (activeController.current === controller) {
          activeController.current = null;
        }
      }
    })();
  }, []);

  useEffect(() => {
    refresh();

    return () => {
      requestSequence.current += 1;
      activeController.current?.abort();
      activeController.current = null;
    };
  }, [refresh]);

  return {
    ...state,
    isBusy: state.phase === 'loading' || state.phase === 'refreshing',
    refresh,
  };
}
