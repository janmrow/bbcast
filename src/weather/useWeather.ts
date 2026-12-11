import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchCurrentWeather, getWeatherFailure } from './client';
import type { WeatherFailure, WeatherReading } from './types';

export const REQUEST_TIMEOUT_MS = 10_000;

type WeatherPhase = 'loading' | 'ready' | 'refreshing' | 'error';

interface WeatherState {
  reading: WeatherReading | null;
  phase: WeatherPhase;
  failure: WeatherFailure | null;
  failureAt: number | null;
}

export interface WeatherStateView extends WeatherState {
  isBusy: boolean;
  refresh: () => void;
}

const initialState: WeatherState = {
  reading: null,
  phase: 'loading',
  failure: null,
  failureAt: null,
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
      phase: previous.reading === null ? 'loading' : 'refreshing',
      failure: null,
      failureAt: null,
    }));

    const timeoutId = window.setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    void (async () => {
      try {
        const reading = await fetchCurrentWeather(controller.signal);
        if (requestId !== requestSequence.current) {
          return;
        }

        if (controller.signal.aborted) {
          setState((previous) => ({
            reading: previous.reading,
            phase: 'error',
            failure: { kind: 'timeout' },
            failureAt: Date.now(),
          }));
          return;
        }

        setState({
          reading,
          phase: 'ready',
          failure: null,
          failureAt: null,
        });
      } catch (error) {
        if (requestId !== requestSequence.current) {
          return;
        }

        if (controller.signal.aborted && !didTimeout) {
          return;
        }

        setState((previous) => ({
          reading: previous.reading,
          phase: 'error',
          failure: didTimeout ? { kind: 'timeout' } : getWeatherFailure(error),
          failureAt: Date.now(),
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
