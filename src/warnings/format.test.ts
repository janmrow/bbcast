// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { splitWarningAltitudeRestrictions } from './format';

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
});
