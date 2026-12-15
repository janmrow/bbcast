import { useEffect, useState } from 'react';
import { STALE_AFTER_MS } from './freshness';
import type { WeatherReading } from './types';

const CLOCK_TICK_MS = 30_000;
const MAX_BROWSER_TIMEOUT_MS = 2_147_483_647;

/**
 * Provides the current time for freshness and Retry-After decisions.
 * A 30-second tick keeps age-based state current without polling the API,
 * dedicated timers fire at the exact freshness and deadline boundaries, and
 * visibility changes reconcile the clock after backgrounding.
 */
export function useWeatherClock(
  reading: WeatherReading | null,
  retryAt: number | null,
): number {
  const [now, setNow] = useState(() => Date.now());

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
    if (retryAt === null) {
      return;
    }

    setNow(Date.now());

    let timeoutId: number | undefined;
    const scheduleDeadlineUpdate = () => {
      const remainingMs = retryAt - Date.now();
      if (remainingMs <= 0) {
        setNow(Date.now());
        return;
      }

      timeoutId = window.setTimeout(
        () => {
          if (Date.now() < retryAt) {
            scheduleDeadlineUpdate();
            return;
          }
          setNow(Date.now());
        },
        Math.min(remainingMs, MAX_BROWSER_TIMEOUT_MS),
      );
    };

    scheduleDeadlineUpdate();
    return () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [retryAt]);

  return now;
}
