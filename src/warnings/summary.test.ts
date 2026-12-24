// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getWarningLead } from './summary';

function expectVerbatimOrPreservingQualifiers(
  text: string,
  preserved: readonly string[],
): void {
  const lead = getWarningLead(text);
  if (lead.kind === 'verbatim') {
    expect(lead.text).toBe(text);
    return;
  }
  const lowered = lead.text.toLocaleLowerCase('pl-PL');
  for (const fragment of preserved) {
    expect(lowered).toContain(fragment.toLocaleLowerCase('pl-PL'));
  }
}

function expectConciseSnowLead(
  text: string,
  altitudePhrase: string,
  low = '20',
  high = '30',
): void {
  const lead = getWarningLead(text);
  expect(lead.kind).toBe('concise');
  expect(lead.text).toContain(low);
  expect(lead.text).toContain(high);
  expect(lead.text).toContain('cm');
  expect(lead.text.toLocaleLowerCase('pl-PL')).toContain(
    'przyrost pokrywy śnieżnej',
  );
  if (lead.kind === 'concise') {
    expect(
      lead.segments.some(
        (segment) =>
          segment.isRestriction && segment.text.includes(altitudePhrase),
      ),
    ).toBe(true);
    const effectText = lead.segments
      .filter((segment) => !segment.isRestriction)
      .map((segment) => segment.text)
      .join(' ')
      .toLocaleLowerCase('pl-PL');
    expect(effectText).toContain('przyrost pokrywy śnieżnej');
  }
}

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

    expectConciseSnowLead(
      text,
      'na obszarach położonych powyżej 700 m n.p.m.',
    );

    const lead = getWarningLead(text);
    if (lead.kind === 'concise') {
      // The accumulation effect leads; the altitude restriction follows as
      // its own restriction segment rather than being folded into the effect.
      expect(lead.segments[0]?.isRestriction).toBe(false);
      expect(lead.segments[lead.segments.length - 1]?.isRestriction).toBe(
        true,
      );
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
    expect(lead.text.toLocaleLowerCase('pl-PL')).toContain(
      'przyrost pokrywy śnieżnej',
    );
    expect(lead.text).toContain('5');
    expect(lead.text).toContain('10');
    expect(lead.text).toContain('cm');
    if (lead.kind === 'concise') {
      expect(lead.segments.every((segment) => !segment.isRestriction)).toBe(
        true,
      );
    }
    expect(lead.text).not.toContain('powyżej');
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

  it('does not silently drop a numeric time qualifier from a wind warning', () => {
    for (const example of [
      {
        text: 'Prognozowany silny wiatr w porywach do 80 km/h (12:00–18:00).',
        preserved: ['12:00–18:00'],
      },
      {
        text: 'Prognozowany silny wiatr w porywach do 80 km/h 12:00–18:00.',
        preserved: ['12:00–18:00'],
      },
      {
        text: 'Prognozowany silny wiatr w porywach do 80 km/h, 110 km/h.',
        preserved: ['110'],
      },
    ]) {
      expectVerbatimOrPreservingQualifiers(example.text, example.preserved);
    }
  });

  it('falls back verbatim for a modal snow warning instead of dropping its uncertainty', () => {
    const text =
      'Prognozowane są opady śniegu, mogące powodować przyrost pokrywy śnieżnej około 10–20 cm.';

    expect(getWarningLead(text)).toEqual({ kind: 'verbatim', text });
  });

  it('keeps an approximation qualifier on a supported snow-accumulation lead', () => {
    const lead = getWarningLead(
      'Prognozowany przyrost pokrywy śnieżnej około 10–20 cm.',
    );

    expect(lead.kind).toBe('concise');
    expect(lead.text).toContain('około');
    expect(lead.text).toContain('10');
    expect(lead.text).toContain('20');
    expect(lead.text).toContain('cm');
  });

  it('keeps other approximation and uncertainty qualifiers instead of dropping them', () => {
    for (const example of [
      {
        text: 'Prognozowany silny wiatr w porywach do około 80 km/h.',
        preserved: ['około', '80'],
      },
      {
        text: 'Prognozowany przyrost pokrywy śnieżnej około 10 cm.',
        preserved: ['około', '10', 'cm'],
      },
      {
        text: 'Prognozowany silny wiatr w porywach do 80 km/h, prawdopodobnie jeszcze silniejszy.',
        preserved: ['prawdopodobnie'],
      },
      {
        text: 'Prognozowany przyrost pokrywy śnieżnej o ~10 cm.',
        preserved: ['~10'],
      },
    ]) {
      expectVerbatimOrPreservingQualifiers(example.text, example.preserved);
    }
  });

  it('summarizes the real-world snow warning with the altitude restriction on the accumulation', () => {
    expectConciseSnowLead(
      'Prognozowane są opady śniegu, okresami o natężeniu umiarkowanym, powodujące na obszarach położonych powyżej 700 m n.p.m. przyrost pokrywy śnieżnej o 20 cm do 30 cm.',
      'na obszarach położonych powyżej 700 m n.p.m.',
    );
  });

  it('keeps the altitude restriction with snow accumulation whether it precedes or follows the effect', () => {
    expectConciseSnowLead(
      'Prognozowane są opady śniegu, powodujące przyrost pokrywy śnieżnej o 20 cm do 30 cm na obszarach położonych powyżej 700 m n.p.m.',
      'na obszarach położonych powyżej 700 m n.p.m.',
    );
    expectConciseSnowLead(
      'Prognozowane są opady śniegu, powodujące na obszarach położonych powyżej 700 m n.p.m. przyrost pokrywy śnieżnej o 20 cm do 30 cm.',
      'na obszarach położonych powyżej 700 m n.p.m.',
    );
    expectConciseSnowLead(
      'Prognozowane są opady śniegu powyżej 700 m n.p.m., powodujące przyrost pokrywy śnieżnej o 20 cm do 30 cm.',
      'powyżej 700 m n.p.m.',
    );
  });

  it('keeps snow-accumulation wording distinct from generic snowfall', () => {
    const lead = getWarningLead(
      'Prognozowany przyrost pokrywy śnieżnej o 20 do 30 cm.',
    );

    expect(lead.kind).toBe('concise');
    expect(lead.text.toLocaleLowerCase('pl-PL')).toContain(
      'przyrost pokrywy śnieżnej',
    );
    expect(lead.text).toContain('20');
    expect(lead.text).toContain('30');
    expect(lead.text).toContain('cm');
  });

  it('keeps wind altitude restrictions before and after the gust effect', () => {
    for (const text of [
      'Prognozowany silny wiatr powyżej 700 m n.p.m., w porywach do 80 km/h.',
      'Prognozowany silny wiatr w porywach do 80 km/h na obszarach położonych powyżej 700 m n.p.m.',
    ]) {
      const lead = getWarningLead(text);
      expect(lead.kind).toBe('concise');
      expect(lead.text).toContain('80 km/h');
      if (lead.kind === 'concise') {
        expect(
          lead.segments.some(
            (segment) =>
              segment.isRestriction &&
              segment.text.includes('700 m n.p.m.'),
          ),
        ).toBe(true);
      }
    }
  });

  it('falls back verbatim for multiple hazards and ambiguous altitude scope', () => {
    const examples = [
      'Prognozowane są opady śniegu, powodujące na obszarach położonych powyżej 700 m n.p.m. przyrost pokrywy śnieżnej o 20 cm do 30 cm oraz silny wiatr w porywach do 80 km/h.',
      'Prognozowany silny wiatr w porywach do 80 km/h, powodujący przyrost pokrywy śnieżnej o 20 cm do 30 cm.',
      'Prognozowane są opady śniegu o natężeniu umiarkowanym powyżej 700 m n.p.m.',
      'Prognozowane są opady śniegu, powodujące przyrost pokrywy śnieżnej o 20 cm do 30 cm, miejscami powyżej 700 m n.p.m.',
    ];

    for (const text of examples) {
      expect(getWarningLead(text)).toEqual({ kind: 'verbatim', text });
    }
  });

  it('still falls back verbatim for genuine multi-sentence warnings after an altitude phrase', () => {
    const examples = [
      'Prognozowany przyrost pokrywy śnieżnej o 20 do 30 cm na obszarach położonych powyżej 700 m n.p.m. Możliwe oblodzenie dróg.',
      'Prognozowane są opady śniegu, okresami o natężeniu umiarkowanym, powodujące na obszarach położonych powyżej 700 m n.p.m. przyrost pokrywy śnieżnej o 20 cm do 30 cm. Możliwe utrudnienia w ruchu.',
      'Prognozowane są opady śniegu, powodujące przyrost pokrywy śnieżnej o 20 cm do 30 cm; możliwe oblodzenie dróg.',
    ];

    for (const text of examples) {
      expect(getWarningLead(text)).toEqual({ kind: 'verbatim', text });
    }
  });

  it('falls back verbatim when no quantified supported effect can carry the warning', () => {
    const examples = [
      'Prognozowany przyrost pokrywy śnieżnej powyżej 700 m n.p.m.',
      'Prognozowane są opady śniegu o 20 cm powyżej 700 m n.p.m.',
      'Prognozowany silny wiatr w porywach do 80 km/h w górach.',
    ];

    for (const text of examples) {
      expect(getWarningLead(text)).toEqual({ kind: 'verbatim', text });
    }
  });

  it('falls back verbatim for multiple recognised altitude restrictions', () => {
    const examples = [
      'Prognozowane są opady śniegu powyżej 700 m n.p.m., powodujące przyrost pokrywy śnieżnej o 20 cm poniżej 700 m n.p.m.',
      'Prognozowany przyrost pokrywy śnieżnej o 20 cm powyżej 700 m n.p.m. i o 10 cm poniżej 700 m n.p.m.',
      'Prognozowany przyrost pokrywy śnieżnej o 20 cm powyżej 700 m n.p.m. powyżej 700 m n.p.m.',
      'Prognozowany silny wiatr powyżej 700 m n.p.m., w porywach do 80 km/h, poniżej 900 m n.p.m.',
    ];

    for (const text of examples) {
      expect(getWarningLead(text)).toEqual({ kind: 'verbatim', text });
    }
  });

  it('falls back verbatim for percent qualifiers attached to an effect', () => {
    const examples = [
      'Prognozowany silny wiatr w porywach do 80 km/h (70%).',
      'Prognozowany silny wiatr w porywach do 80 km/h z prawdopodobieństwem 70%.',
      'Prognozowany przyrost pokrywy śnieżnej o 20 cm (80%).',
    ];

    for (const text of examples) {
      expect(getWarningLead(text)).toEqual({ kind: 'verbatim', text });
    }
  });
});
