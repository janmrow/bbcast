import { FIXED_NOW_MS } from './weatherFixtures';

export interface WarningItemOverrides {
  [key: string]: unknown;
}

/**
 * Builds one IMGW warnings item with coherent defaults relevant to
 * Bielsko-Biała (TERYT 2461). Callers override fields to express unrelated
 * areas, future/expired windows, multiple warnings or malformed values.
 */
export function warningItem(
  overrides: WarningItemOverrides = {},
): Record<string, unknown> {
  return {
    id: 'Sk-default-2461',
    nazwa_zdarzenia: 'Silny wiatr',
    stopien: '2',
    prawdopodobienstwo: '80',
    obowiazuje_do: '2026-01-15 18:00:00',
    obowiazuje_od: '2026-01-15 10:00:00',
    opublikowano: '2026-01-15 08:00:00',
    tresc:
      'Prognozowany jest silny wiatr, miejscami w porywach do 80 km/h, na obszarach powyżej 700 m n.p.m.',
    komentarz: 'Brak.',
    biuro: 'Centralne Biuro Prognoz Meteorologicznych w Warszawie',
    teryt: ['2461'],
    ...overrides,
  };
}

export function warningsPayload(
  items: readonly unknown[] = [],
): unknown[] {
  return items.map((item) => ({ ...(item as object) }));
}

export { FIXED_NOW_MS };
