import { getWarsawDayNumber } from '../data/warsawTime';
import type { DailyForecast } from './types';

/**
 * Selects the daily forecast whose Europe/Warsaw calendar day is tomorrow
 * relative to `nowMs`, independent of the browser or device timezone.
 */
export function selectTomorrowForecast(
  daily: readonly DailyForecast[] | null,
  nowMs: number,
): DailyForecast | null {
  if (daily === null) {
    return null;
  }

  const tomorrowDayNumber = getWarsawDayNumber(nowMs) + 1;
  return (
    daily.find(
      (day) => getWarsawDayNumber(day.dateUnixSeconds * 1000) === tomorrowDayNumber,
    ) ?? null
  );
}
