import type { OfficialWarning, WarningsSnapshot } from './types';

export type WarningValidity = 'active' | 'upcoming' | 'expired';

/**
 * IMGW warnings cover a half-open local validity window. A warning is active
 * from its start instant until (not including) its end instant.
 */
export function getWarningValidity(
  warning: OfficialWarning,
  nowMs: number,
): WarningValidity {
  if (nowMs < warning.startsAtMs) {
    return 'upcoming';
  }
  if (nowMs >= warning.endsAtMs) {
    return 'expired';
  }
  return 'active';
}

function compareSeverityThenStart(
  a: OfficialWarning,
  b: OfficialWarning,
): number {
  if (a.severity !== b.severity) {
    return b.severity - a.severity;
  }
  if (a.startsAtMs !== b.startsAtMs) {
    return a.startsAtMs - b.startsAtMs;
  }
  return a.id.localeCompare(b.id);
}

export interface WarningPartitions {
  active: OfficialWarning[];
  upcoming: OfficialWarning[];
}

export function partitionWarnings(
  warnings: readonly OfficialWarning[],
  nowMs: number,
): WarningPartitions {
  const active: OfficialWarning[] = [];
  const upcoming: OfficialWarning[] = [];

  for (const warning of warnings) {
    const validity = getWarningValidity(warning, nowMs);
    if (validity === 'active') {
      active.push(warning);
    } else if (validity === 'upcoming') {
      upcoming.push(warning);
    }
  }

  active.sort(compareSeverityThenStart);
  upcoming.sort((a, b) => {
    if (a.startsAtMs !== b.startsAtMs) {
      return a.startsAtMs - b.startsAtMs;
    }
    return compareSeverityThenStart(a, b);
  });

  return { active, upcoming };
}

export function getNextWarningBoundaryMs(
  warnings: readonly OfficialWarning[],
  nowMs: number,
): number | null {
  let next: number | null = null;
  for (const warning of warnings) {
    for (const boundary of [warning.startsAtMs, warning.endsAtMs]) {
      if (boundary > nowMs && (next === null || boundary < next)) {
        next = boundary;
      }
    }
  }
  return next;
}

export const WARNINGS_STALE_AFTER_MS = 2 * 60 * 60 * 1000;

export function isWarningsSnapshotStale(
  snapshot: WarningsSnapshot,
  nowMs: number,
): boolean {
  return nowMs - snapshot.checkedAtMs > WARNINGS_STALE_AFTER_MS;
}

export function getWarningsStaleAtMs(snapshot: WarningsSnapshot): number {
  return snapshot.checkedAtMs + WARNINGS_STALE_AFTER_MS + 1;
}
