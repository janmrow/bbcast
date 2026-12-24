// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  filterRelevantWarnings,
  parseWarningsResponse,
} from './parse';
import {
  WARNINGS_STALE_AFTER_MS,
  getNextWarningBoundaryMs,
  getWarningValidity,
  getWarningsStaleAtMs,
  isWarningsSnapshotStale,
  partitionWarnings,
} from './select';
import type { OfficialWarning, WarningsSnapshot } from './types';

const NOW_MS = Date.UTC(2026, 0, 15, 11, 35);
const HOUR_MS = 60 * 60 * 1000;

function warning(overrides: Partial<OfficialWarning>): OfficialWarning {
  return {
    id: 'w',
    event: 'Zdarzenie',
    severity: 1,
    probabilityPercent: null,
    text: 'Treść',
    comment: null,
    office: null,
    teryt: ['2461'],
    startsAtMs: NOW_MS - HOUR_MS,
    endsAtMs: NOW_MS + HOUR_MS,
    publishedAtMs: null,
    ...overrides,
  };
}

describe('warning validity and partitioning', () => {
  it('uses half-open validity boundaries', () => {
    const item = warning({
      startsAtMs: NOW_MS,
      endsAtMs: NOW_MS + 2 * HOUR_MS,
    });
    expect(getWarningValidity(item, NOW_MS - 1)).toBe('upcoming');
    expect(getWarningValidity(item, NOW_MS)).toBe('active');
    expect(getWarningValidity(item, NOW_MS + 2 * HOUR_MS - 1)).toBe('active');
    expect(getWarningValidity(item, NOW_MS + 2 * HOUR_MS)).toBe('expired');
  });

  it('separates active and upcoming warnings, drops expired ones and sorts deterministically', () => {
    const low = warning({ id: 'low', severity: 1, startsAtMs: NOW_MS - HOUR_MS });
    const highLate = warning({
      id: 'high-late',
      severity: 3,
      startsAtMs: NOW_MS - 30 * 60 * 1000,
    });
    const highEarly = warning({
      id: 'high-early',
      severity: 3,
      startsAtMs: NOW_MS - 2 * HOUR_MS,
    });
    const upcomingLate = warning({
      id: 'upcoming-late',
      severity: 2,
      startsAtMs: NOW_MS + 3 * HOUR_MS,
      endsAtMs: NOW_MS + 5 * HOUR_MS,
    });
    const upcomingSoon = warning({
      id: 'upcoming-soon',
      severity: 1,
      startsAtMs: NOW_MS + HOUR_MS,
      endsAtMs: NOW_MS + 4 * HOUR_MS,
    });
    const expired = warning({
      id: 'expired',
      startsAtMs: NOW_MS - 4 * HOUR_MS,
      endsAtMs: NOW_MS,
    });

    const partitions = partitionWarnings(
      [low, highLate, highEarly, upcomingLate, upcomingSoon, expired],
      NOW_MS,
    );
    expect(partitions.active.map((item) => item.id)).toEqual([
      'high-early',
      'high-late',
      'low',
    ]);
    expect(partitions.upcoming.map((item) => item.id)).toEqual([
      'upcoming-soon',
      'upcoming-late',
    ]);
  });

  it('finds the nearest future validity boundary and ignores expired warnings', () => {
    const activeEndingSoon = warning({
      id: 'ending',
      startsAtMs: NOW_MS - HOUR_MS,
      endsAtMs: NOW_MS + 20 * 60 * 1000,
    });
    const upcoming = warning({
      id: 'upcoming',
      startsAtMs: NOW_MS + 2 * HOUR_MS,
      endsAtMs: NOW_MS + 4 * HOUR_MS,
    });
    const expired = warning({
      id: 'expired',
      startsAtMs: NOW_MS - 4 * HOUR_MS,
      endsAtMs: NOW_MS - HOUR_MS,
    });
    expect(
      getNextWarningBoundaryMs([expired, upcoming, activeEndingSoon], NOW_MS),
    ).toBe(NOW_MS + 20 * 60 * 1000);
    expect(getNextWarningBoundaryMs([expired], NOW_MS)).toBeNull();
    expect(getNextWarningBoundaryMs([], NOW_MS)).toBeNull();
  });

  it('marks a snapshot stale only after two hours from its check time', () => {
    const snapshot: WarningsSnapshot = {
      warnings: [],
      checkedAtMs: NOW_MS,
    };
    expect(isWarningsSnapshotStale(snapshot, NOW_MS + WARNINGS_STALE_AFTER_MS)).toBe(
      false,
    );
    expect(
      isWarningsSnapshotStale(snapshot, NOW_MS + WARNINGS_STALE_AFTER_MS + 1),
    ).toBe(true);
    expect(getWarningsStaleAtMs(snapshot)).toBe(
      NOW_MS + WARNINGS_STALE_AFTER_MS + 1,
    );
  });

  it('keeps the relevant warning list separate from raw parsed entries', () => {
    const parsed = parseWarningsResponse([
      {
        id: 'city',
        nazwa_zdarzenia: 'Silny wiatr',
        stopien: '2',
        prawdopodobienstwo: '80',
        obowiazuje_do: '2026-01-15 18:00:00',
        obowiazuje_od: '2026-01-15 10:00:00',
        opublikowano: '2026-01-15 08:00:00',
        tresc: 'Treść ostrzeżenia',
        komentarz: 'Brak.',
        biuro: 'Biuro',
        teryt: ['2402'],
      },
    ]);
    expect(parsed).toHaveLength(1);
    expect(filterRelevantWarnings(parsed)).toEqual([]);
  });
});
