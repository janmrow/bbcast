import { useEffect, useState } from 'react';
import { getNextForecastChangeMs } from './forecast';
import { STALE_AFTER_MS } from './freshness';
import type { HourlyForecast, WeatherReading } from './types';

const CLOCK_TICK_MS = 30_000;
const MAX_BROWSER_TIMEOUT_MS = 2_147_483_647;

function scheduleAtDeadline(deadlineMs: number, onReached: () => void): () => void {
  let timeoutId: number | undefined;
  const schedule = () => {
    const remainingMs = deadlineMs - Date.now();
    if (remainingMs <= 0) {
      onReached();
      return;
    }

    timeoutId = window.setTimeout(
      () => {
        if (Date.now() < deadlineMs) {
          schedule();
          return;
        }
        onReached();
      },
      Math.min(remainingMs, MAX_BROWSER_TIMEOUT_MS),
    );
  };

  schedule();
  return () => {
    if (timeoutId !== undefined) {
      window.clearTimeout(timeoutId);
    }
  };
}

/**
 * Provides the current time for freshness, forecast expiry, uncovered forecast
 * starts and Retry-After decisions. A 30-second tick keeps age-based state
 * current without polling the API, dedicated timers fire at the exact
 * freshness, forecast-boundary and deadline instants, and visibility changes
 * reconcile the clock after backgrounding.
 */
export function useWeatherClock(
  reading: WeatherReading | null,
  retryAt: number | null,
  hourly: readonly HourlyForecast[] | null,
): number {
  const [now, setNow] = useState(() => Date.now());
  const nextForecastChangeMs = getNextForecastChangeMs(hourly, now);

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    const handleVisibilityChange = () => setNow(Date.now());
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (reading === null) {
      return;
    }

    setNow(Date.now());

    const staleAtMs = reading.observedAtUnixSeconds * 1000 + STALE_AFTER_MS + 1;
    const delayMs = staleAtMs - Date.now();
    if (delayMs <= 0) {
      return;
    }

    const timeoutId = window.setTimeout(() => setNow(Date.now()), delayMs);
    return () => window.clearTimeout(timeoutId);
  }, [reading]);

  useEffect(() => {
    if (nextForecastChangeMs === null) {
      return;
    }

    setNow(Date.now());
    return scheduleAtDeadline(nextForecastChangeMs, () => setNow(Date.now()));
  }, [nextForecastChangeMs]);

  useEffect(() => {
    if (retryAt === null) {
      return;
    }

    setNow(Date.now());
    return scheduleAtDeadline(retryAt, () => setNow(Date.now()));
  }, [retryAt]);

  return now;
}
