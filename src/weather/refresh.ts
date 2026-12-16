import type { WeatherSnapshot } from './types';

export type RefreshOutcome = 'newer-reading' | 'checked';

/**
 * A successful manual refresh only needs one cheap, verifiable distinction:
 * whether the validated current source timestamp advanced. Forecast-only
 * changes, availability changes and changes to expired or hidden points are
 * not reliable visible-update signals without clock-dependent snapshot
 * comparison, so they keep the neutral completed-check confirmation.
 */
export function getRefreshOutcome(
  previous: WeatherSnapshot,
  next: WeatherSnapshot,
): RefreshOutcome {
  return next.current.observedAtUnixSeconds > previous.current.observedAtUnixSeconds
    ? 'newer-reading'
    : 'checked';
}

export function describeRefreshOutcome(outcome: RefreshOutcome): string {
  switch (outcome) {
    case 'newer-reading':
      return 'Pobrano nowszy odczyt.';
    case 'checked':
      return 'Sprawdzono dane.';
  }
}
