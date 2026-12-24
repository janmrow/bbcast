import type { SourceFailure } from './request';
import { formatWarsawTime } from '../weather/format';

export function getSourceRetryAtMs(failure: SourceFailure | null): number | null {
  return failure?.kind === 'http' ? failure.retryAtMs : null;
}

export function getSourceRetryNote(
  failure: SourceFailure | null,
  nowMs: number,
): string | null {
  const retryAtMs = getSourceRetryAtMs(failure);
  return retryAtMs !== null && nowMs < retryAtMs
    ? `Możesz spróbować ponownie po godz. ${formatWarsawTime(retryAtMs)}.`
    : null;
}
