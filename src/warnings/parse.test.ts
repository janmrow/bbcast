// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { warningItem, warningsPayload } from '../test/warningsFixtures';
import {
  InvalidWarningsDataError,
  filterRelevantWarnings,
  parseWarningsResponse,
} from './parse';

describe('parseWarningsResponse', () => {
  it('parses valid IMGW items and converts Poland-local timestamps to instants', () => {
    const [winter] = parseWarningsResponse(warningsPayload([warningItem()]));
    expect(winter).toMatchObject({
      id: 'Sk-default-2461',
      event: 'Silny wiatr',
      severity: 2,
      probabilityPercent: 80,
      text: 'Prognozowany jest silny wiatr, miejscami w porywach do 80 km/h, na obszarach powyżej 700 m n.p.m.',
      comment: 'Brak.',
      office: 'Centralne Biuro Prognoz Meteorologicznych w Warszawie',
      teryt: ['2461'],
      startsAtMs: Date.UTC(2026, 0, 15, 9, 0),
      endsAtMs: Date.UTC(2026, 0, 15, 17, 0),
      publishedAtMs: Date.UTC(2026, 0, 15, 7, 0),
    });

    const [summer] = parseWarningsResponse(
      warningsPayload([
        warningItem({
          obowiazuje_od: '2026-07-15 10:00:00',
          obowiazuje_do: '2026-07-15 18:00:00',
        }),
      ]),
    );
    expect(summer.startsAtMs).toBe(Date.UTC(2026, 6, 15, 8, 0));
    expect(summer.endsAtMs).toBe(Date.UTC(2026, 6, 15, 16, 0));
  });

  it('keeps both autumn-fold occurrences distinct for warning boundaries', () => {
    const [fold] = parseWarningsResponse(
      warningsPayload([
        warningItem({
          obowiazuje_od: '2026-10-25 02:30:00',
          obowiazuje_do: '2026-10-25 03:00:00',
        }),
      ]),
    );
    expect(fold.startsAtMs).toBe(Date.UTC(2026, 9, 25, 0, 30));
  });

  it('filters relevant warnings by exact Bielsko-Biała city TERYT 2461, distinct from 2402', () => {
    const parsed = parseWarningsResponse(
      warningsPayload([
        warningItem({ id: 'city', teryt: ['2402', '2461'] }),
        warningItem({ id: 'county', teryt: ['2402'] }),
        warningItem({ id: 'other', teryt: ['2403', '2417'] }),
      ]),
    );
    const relevant = filterRelevantWarnings(parsed);
    expect(relevant.map((warning) => warning.id)).toEqual(['city']);
  });

  it('degrades optional fields but rejects malformed warnings and malformed unrelated items', () => {
    const [partial] = parseWarningsResponse(
      warningsPayload([
        warningItem({
          prawdopodobienstwo: 'not-a-number',
          komentarz: 42,
          biuro: null,
          opublikowano: 'bad-date',
        }),
      ]),
    );
    expect(partial.probabilityPercent).toBeNull();
    expect(partial.comment).toBeNull();
    expect(partial.office).toBeNull();
    expect(partial.publishedAtMs).toBeNull();

    const invalidItems = [
      warningItem({ id: '' }),
      warningItem({ nazwa_zdarzenia: ' ' }),
      warningItem({ stopien: '4' }),
      warningItem({ stopien: 2 }),
      warningItem({ tresc: '' }),
      warningItem({ teryt: [] }),
      warningItem({ teryt: ['2461', 2402] }),
      warningItem({ teryt: ['246'] }),
      warningItem({ obowiazuje_od: '2026-02-30 10:00:00' }),
      warningItem({
        obowiazuje_od: '2026-01-15 18:00:00',
        obowiazuje_do: '2026-01-15 10:00:00',
      }),
      warningItem({ obowiazuje_do: '2026-03-29 02:30:00' }),
    ];
    for (const item of invalidItems) {
      expect(() => parseWarningsResponse(warningsPayload([item]))).toThrow(
        InvalidWarningsDataError,
      );
    }

    expect(() =>
      parseWarningsResponse(
        warningsPayload([
          warningItem({ teryt: ['2402'], stopien: 'bad' }),
        ]),
      ),
    ).toThrow(InvalidWarningsDataError);
    expect(() =>
      parseWarningsResponse(
        warningsPayload([
          warningItem({ id: 'duplicate' }),
          warningItem({ id: 'duplicate' }),
        ]),
      ),
    ).toThrow(InvalidWarningsDataError);
    expect(() => parseWarningsResponse({})).toThrow(InvalidWarningsDataError);
    expect(() => parseWarningsResponse(null)).toThrow(InvalidWarningsDataError);
    expect(() => parseWarningsResponse([null])).toThrow(InvalidWarningsDataError);
  });

  it('accepts an empty array as a valid no-warning response', () => {
    expect(parseWarningsResponse([])).toEqual([]);
  });
});
