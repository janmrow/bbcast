// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getWarningLead } from './summary';

describe('getWarningLead', () => {
  it('puts the gust effect first even when the altitude phrase precedes it in the source', () => {
    const text =
      'Prognozowany silny wiatr powyżej 700 m n.p.m., w porywach do 80 km/h.';

    const lead = getWarningLead(text);

    expect(lead.kind).toBe('concise');
    expect(lead.text).toBe('W porywach do 80 km/h, powyżej 700 m n.p.m.');
    if (lead.kind === 'concise') {
      expect(lead.segments).toEqual([
        { text: 'W porywach do 80 km/h,', isRestriction: false },
        { text: 'powyżej 700 m n.p.m.', isRestriction: true },
      ]);
    }
  });

  it('keeps the audited snow-accumulation example concise with its altitude phrase', () => {
    const text =
      'Prognozowany przyrost pokrywy śnieżnej o 20 do 30 cm na obszarach położonych powyżej 700 m n.p.m.';

    const lead = getWarningLead(text);

    expect(lead.kind).toBe('concise');
    expect(lead.text).toBe(
      '20–30 cm śniegu, na obszarach położonych powyżej 700 m n.p.m.',
    );
    if (lead.kind === 'concise') {
      expect(lead.segments[0]).toEqual({ text: '20–30 cm śniegu,', isRestriction: false });
      expect(lead.segments[1]).toEqual({
        text: 'na obszarach położonych powyżej 700 m n.p.m.',
        isRestriction: true,
      });
    }
  });

  it('falls back verbatim when a second hazard would be lost by lifting one effect', () => {
    const snowAndWind =
      'Przyrost pokrywy śnieżnej o 10 cm i wiatr w porywach do 80 km/h.';
    const windAndRain =
      'Prognozowany silny wiatr w porywach do 80 km/h, deszcz.';
    const snowAndGust =
      'Prognozowany przyrost pokrywy śnieżnej o 10 cm, wiatr do 90 km/h.';

    expect(getWarningLead(snowAndWind)).toEqual({ kind: 'verbatim', text: snowAndWind });
    expect(getWarningLead(windAndRain)).toEqual({ kind: 'verbatim', text: windAndRain });
    expect(getWarningLead(snowAndGust)).toEqual({ kind: 'verbatim', text: snowAndGust });
  });

  it('falls back verbatim for broader lexical qualifiers outside the lifted substrings', () => {
    const withRisk =
      'Prognozowany silny wiatr w porywach do 80 km/h, ryzyko gołoledzi.';
    const withConjunction =
      'Prognozowany silny wiatr w porywach do 80 km/h i silne ochłodzenie.';

    expect(getWarningLead(withRisk)).toEqual({ kind: 'verbatim', text: withRisk });
    expect(getWarningLead(withConjunction)).toEqual({
      kind: 'verbatim',
      text: withConjunction,
    });
  });

  it('lifts an explicit snow accumulation range without inventing a place', () => {
    const lead = getWarningLead(
      'Prognozowany przyrost pokrywy śnieżnej od 5 do 10 cm.',
    );

    expect(lead.kind).toBe('concise');
    expect(lead.text).toContain('5–10 cm śniegu');
  });

  it('keeps the official wording verbatim when a qualifier cannot be preserved', () => {
    const text =
      'Prognozowany jest silny wiatr, miejscami w porywach do 80 km/h, na obszarach powyżej 700 m n.p.m.';

    // "miejscami" is a material qualification outside the lifted substrings,
    // so a short lead would silently drop it; the full text must lead instead.
    expect(getWarningLead(text)).toEqual({ kind: 'verbatim', text });
  });

  it('keeps multi-statement and long official texts verbatim', () => {
    const multiStatement =
      'W porywach do 80 km/h. Możliwe lokalne podtopienia na obszarach powyżej 700 m n.p.m.';
    const longText =
      'Prognozowany silny wiatr w porywach do 80 km/h. Dodatkowe opady śniegu mogą powodować utrudnienia w ruchu na drogach lokalnych oraz w rejonie podgórskim.';

    expect(getWarningLead(multiStatement)).toEqual({
      kind: 'verbatim',
      text: multiStatement,
    });
    expect(getWarningLead(longText)).toEqual({ kind: 'verbatim', text: longText });
  });

  it('falls back verbatim for effects outside the narrow supported set', () => {
    const frost = 'Prognozowany silny mróz, lokalnie do -18°C.';
    const frostWithAltitude =
      'Prognozowany silny mróz powyżej 700 m n.p.m., lokalnie do -18°C.';

    expect(getWarningLead(frost)).toEqual({ kind: 'verbatim', text: frost });
    // An elevation phrase alone never becomes the sole carrier of a warning
    // whose main hazard we do not lift.
    expect(getWarningLead(frostWithAltitude)).toEqual({
      kind: 'verbatim',
      text: frostWithAltitude,
    });
  });

  it('preserves the exact source text on the verbatim path', () => {
    const text = '  Prognozowane intensywne opady deszczu.  ';

    expect(getWarningLead(text)).toEqual({ kind: 'verbatim', text });
  });

  it('falls back verbatim for intermittent and temporal qualifiers outside the lifted effect', () => {
    const examples = [
      'Prognozowany silny wiatr, chwilami w porywach do 110 km/h.',
      'Prognozowany silny wiatr w porywach do 80 km/h nocą.',
      'Prognozowany silny wiatr w porywach do 80 km/h, głównie w górach.',
      'Prognozowany przyrost pokrywy śnieżnej o 10 cm, przeważnie powyżej 700 m n.p.m.',
      'Prognozowany przyrost pokrywy śnieżnej o 10 cm, częściowo powyżej 700 m n.p.m.',
      'Prognozowany silny wiatr w porywach do 80 km/h, przejściowo do 110 km/h.',
      'Prognozowany silny wiatr w porywach do 80 km/h od rana.',
      'Prognozowany przyrost pokrywy śnieżnej o 10 cm do rana.',
    ];

    for (const text of examples) {
      expect(getWarningLead(text)).toEqual({ kind: 'verbatim', text });
    }
  });

  it('falls back verbatim when icing is the surrounding hazard', () => {
    const text =
      'Prognozowane oblodzenie przy wietrze w porywach do 80 km/h.';

    expect(getWarningLead(text)).toEqual({ kind: 'verbatim', text });
  });

  it('falls back verbatim for morning and evening temporal qualifiers', () => {
    const morning =
      'Prognozowany silny wiatr w porywach do 80 km/h rano.';
    const evening =
      'Prognozowany silny wiatr w porywach do 80 km/h wieczorem.';

    expect(getWarningLead(morning)).toEqual({ kind: 'verbatim', text: morning });
    expect(getWarningLead(evening)).toEqual({ kind: 'verbatim', text: evening });
  });

  it('falls back verbatim when a second hazard is composed only of framing words', () => {
    const windWithSnow =
      'Prognozowany silny wiatr w porywach do 80 km/h, silne opady śniegu.';
    const snowWithWind =
      'Prognozowany przyrost pokrywy śnieżnej o 10 cm, silny wiatr.';

    expect(getWarningLead(windWithSnow)).toEqual({
      kind: 'verbatim',
      text: windWithSnow,
    });
    expect(getWarningLead(snowWithWind)).toEqual({
      kind: 'verbatim',
      text: snowWithWind,
    });
  });
});
