// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  getNextWarsawMidnightMs,
  getWarsawDayNumber,
  parseWarsawLocalDateTime,
} from './warsawTime';

describe('Warsaw time conversion', () => {
  it('resolves winter CET and summer CEST local timestamps', () => {
    expect(parseWarsawLocalDateTime('2026-01-15 12:00:00')).toBe(
      Date.UTC(2026, 0, 15, 11, 0, 0),
    );
    expect(parseWarsawLocalDateTime('2026-07-15 12:00:00')).toBe(
      Date.UTC(2026, 6, 15, 10, 0, 0),
    );
  });

  it('rejects invalid dates and the spring-forward gap', () => {
    expect(parseWarsawLocalDateTime('2026-02-30 12:00:00')).toBeNull();
    expect(parseWarsawLocalDateTime('2026-03-29 02:30:00')).toBeNull();
    expect(parseWarsawLocalDateTime('not-a-date')).toBeNull();
    expect(parseWarsawLocalDateTime(null)).toBeNull();
    expect(parseWarsawLocalDateTime('2026-01-15 24:00:00')).toBeNull();
  });

  it('resolves both autumn-fold occurrences explicitly', () => {
    expect(parseWarsawLocalDateTime('2026-10-25 02:30:00', 'earlier')).toBe(
      Date.UTC(2026, 9, 25, 0, 30, 0),
    );
    expect(parseWarsawLocalDateTime('2026-10-25 02:30:00', 'later')).toBe(
      Date.UTC(2026, 9, 25, 1, 30, 0),
    );
  });

  it('derives Warsaw civil day numbers and next midnight across UTC days', () => {
    expect(getWarsawDayNumber(Date.UTC(2026, 0, 15, 23, 30))).toBe(
      Date.UTC(2026, 0, 16) / 86_400_000,
    );
    expect(getNextWarsawMidnightMs(Date.UTC(2026, 0, 15, 22, 30))).toBe(
      Date.UTC(2026, 0, 15, 23, 0),
    );
    // Spring day is 23 hours long: 00:00 CET to the next 00:00 CEST.
    expect(getNextWarsawMidnightMs(Date.UTC(2026, 2, 28, 22, 30))).toBe(
      Date.UTC(2026, 2, 28, 23, 0),
    );
    expect(getNextWarsawMidnightMs(Date.UTC(2026, 2, 28, 23, 30))).toBe(
      Date.UTC(2026, 2, 29, 22, 0),
    );
    expect(getNextWarsawMidnightMs(Date.UTC(2026, 2, 29, 1, 0))).toBe(
      Date.UTC(2026, 2, 29, 22, 0),
    );
  });
});
