// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  findWarningAltitudeRestrictions,
  formatWarningEndCompact,
  formatWarningRangeCompact,
  splitWarningAltitudeRestrictions,
} from './format';

describe('splitWarningAltitudeRestrictions', () => {
  it('marks only explicit altitude phrases while preserving the complete source text', () => {
    const text =
      'Prognozowany jest silny wiatr, miejscami w porywach do 80 km/h, na obszarach położonych powyżej 700 m n.p.m.';

    const segments = splitWarningAltitudeRestrictions(text);

    expect(segments.map((segment) => segment.text).join('')).toBe(text);
    expect(
      segments.filter((segment) => segment.isRestriction).map((segment) => segment.text),
    ).toEqual(['na obszarach położonych powyżej 700 m n.p.m.']);
  });

  it('supports lower-bound and height phrases without inferring restrictions from other text', () => {
    const multiple =
      'Silny wiatr powyżej 700 m n.p.m., a śnieg poniżej 500 m n.p.m. oraz mgła na wysokości 650 m n.p.m.';
    const plain = 'Prognozowany silny mróz, lokalnie do -18°C.';
    const incomplete = 'Porywy powyżej 700 m, ale bez progu n.p.m.';

    expect(
      splitWarningAltitudeRestrictions(multiple)
        .filter((segment) => segment.isRestriction)
        .map((segment) => segment.text),
    ).toEqual([
      'powyżej 700 m n.p.m.',
      'poniżej 500 m n.p.m.',
      'na wysokości 650 m n.p.m.',
    ]);
    expect(splitWarningAltitudeRestrictions(plain)).toEqual([
      { text: plain, isRestriction: false },
    ]);
    expect(splitWarningAltitudeRestrictions(incomplete)).toEqual([
      { text: incomplete, isRestriction: false },
    ]);
  });

  it('returns exact source offsets for every explicit altitude phrase', () => {
    const text =
      'Wiatr powyżej 700 m n.p.m., śnieg poniżej 500 m n.p.m.';

    const matches = findWarningAltitudeRestrictions(text);

    expect(matches.map((match) => match.text)).toEqual([
      'powyżej 700 m n.p.m.',
      'poniżej 500 m n.p.m.',
    ]);
    for (const match of matches) {
      expect(text.slice(match.start, match.end)).toBe(match.text);
    }
    expect(findWarningAltitudeRestrictions('Prognozowany silny mróz.')).toEqual([]);
  });
});

describe('compact warning validity formatting', () => {
  const NOW_MS = Date.UTC(2026, 0, 15, 11, 35); // 12:35 Warsaw

  it('shows a same-day end as a plain clock time and a range in words', () => {
    const endToday = Date.UTC(2026, 0, 15, 17, 0); // 18:00 Warsaw
    const startToday = Date.UTC(2026, 0, 15, 15, 0); // 16:00 Warsaw

    expect(formatWarningEndCompact(endToday, NOW_MS)).toBe('18:00');
    expect(formatWarningRangeCompact(startToday, endToday, NOW_MS)).toBe(
      'od 16:00 do 18:00',
    );
  });

  it('names tomorrow and explicit later dates without dropping the day', () => {
    const endTomorrow = Date.UTC(2026, 0, 16, 0, 0); // 01:00 Warsaw next day
    const endLater = Date.UTC(2026, 0, 20, 0, 0); // 01:00 Warsaw, Jan 20

    expect(formatWarningEndCompact(endTomorrow, NOW_MS)).toBe('jutro, 01:00');
    expect(formatWarningEndCompact(endLater, NOW_MS)).toBe('20.01.2026, 01:00');
  });

  it('keeps a tomorrow window compact and a midnight-crossing window explicit', () => {
    const tomorrowStart = Date.UTC(2026, 0, 16, 0, 0); // 01:00 Warsaw
    const tomorrowEnd = Date.UTC(2026, 0, 16, 1, 0); // 02:00 Warsaw
    const todayLateStart = Date.UTC(2026, 0, 15, 22, 0); // 23:00 Warsaw

    expect(formatWarningRangeCompact(tomorrowStart, tomorrowEnd, NOW_MS)).toBe(
      'jutro, 01:00–02:00',
    );
    expect(formatWarningRangeCompact(todayLateStart, tomorrowStart, NOW_MS)).toBe(
      'od 23:00 do jutro, 01:00',
    );
  });
});
