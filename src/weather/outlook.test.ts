// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getOutlookSummary } from './outlook';
import type { HourlyForecast } from './types';

const NOW_MS = Date.UTC(2026, 0, 15, 11, 35); // 12:35 Warsaw

function warsawUnix(hour: number, day = 15): number {
  return Math.floor(Date.UTC(2026, 0, day, hour - 1, 0) / 1000);
}

function point(
  hour: number,
  overrides: Partial<HourlyForecast> = {},
  day = 15,
): HourlyForecast {
  return pointAt(warsawUnix(hour, day), overrides);
}

function pointAt(
  atUnixSeconds: number,
  overrides: Partial<HourlyForecast> = {},
): HourlyForecast {
  return {
    atUnixSeconds,
    temperatureCelsius: 5,
    apparentTemperatureCelsius: 2,
    windSpeedKmh: 8,
    precipitationProbabilityPercent: 0,
    precipitationMillimetres: 0,
    windGustsKmh: 14,
    weatherCode: 2,
    isDay: true,
    ...overrides,
  };
}

describe('getOutlookSummary', () => {
  it('returns null when there is no upcoming forecast evidence', () => {
    expect(getOutlookSummary(null, NOW_MS)).toBeNull();
    expect(getOutlookSummary([], NOW_MS)).toBeNull();
    expect(getOutlookSummary([point(12)], NOW_MS)).toBeNull();
  });

  it('summarizes genuinely stable, dry conditions with complete data', () => {
    const summary = getOutlookSummary(
      [
        point(13, { temperatureCelsius: 5 }),
        point(14, {
          temperatureCelsius: 5.5,
          windSpeedKmh: 9,
          windGustsKmh: 16,
        }),
        point(15, {
          temperatureCelsius: 5,
          windSpeedKmh: 7,
          windGustsKmh: 12,
          precipitationProbabilityPercent: 5,
        }),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'Do 15:00 bez większych zmian pogody i bez opadów.',
    );
    expect(summary?.match(/[.!?](?:\s|$)/g)).toHaveLength(1);
  });

  it('omits dry and stable claims when precipitation data are unavailable', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: null,
        }),
        point(14, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: null,
        }),
      ],
      NOW_MS,
    );

    expect(summary).not.toBeNull();
    expect(summary).toContain('Do 14:00');
    expect(summary).not.toMatch(/opad/);
  });

  it('does not infer stability or dryness across a missing hour', () => {
    const summary = getOutlookSummary(
      [
        point(13, { temperatureCelsius: 10 }),
        point(14, { temperatureCelsius: 10 }),
        point(16, { temperatureCelsius: 2 }),
        point(17, { temperatureCelsius: 2 }),
      ],
      NOW_MS,
    );

    expect(summary).toBeNull();
  });

  it('recognizes a meaningful precipitation increase over a contiguous hour and uses the preceding interval', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 30,
          precipitationMillimetres: 0.2,
        }),
        point(14, {
          precipitationProbabilityPercent: 30,
          precipitationMillimetres: 0.2,
        }),
        point(15, {
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 1.2,
        }),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'Między 14:00 a 15:00 szansa opadów wzrasta do 70%.',
    );
  });

  it('references only the end of a partially elapsed first interval', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 0.1,
        }),
      ],
      NOW_MS,
    );

    expect(summary).toBe('Do 13:00 szansa opadów wynosi 70%.');
    expect(summary).not.toContain('12:00');
  });

  it('mentions a decreasing chance without claiming an exact cesser time', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 80,
          precipitationMillimetres: 1,
        }),
        point(14, {
          precipitationProbabilityPercent: 20,
          precipitationMillimetres: 0,
        }),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'Do 13:00 szansa opadów wynosi 80%, potem spada do 20%.',
    );
    expect(summary).not.toMatch(/usta|kończ|o 14:00/);
  });

  it('keeps a high probability with a low amount free of intensity claims', () => {
    const summary = getOutlookSummary(
      [
        point(14, {
          precipitationProbabilityPercent: 85,
          precipitationMillimetres: 0.05,
        }),
      ],
      NOW_MS,
    );

    expect(summary).toContain('szansa opadów wynosi 85%');
    expect(summary).not.toContain('suma');
    expect(summary).not.toContain('mm');
    expect(summary).not.toMatch(/siln|intensywn|dużo/i);
  });

  it('uses a substantial amount when probability is unavailable without inventing a percentage', () => {
    const summary = getOutlookSummary(
      [
        point(14, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: 2,
        }),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'Między 13:00 a 14:00 prognozowana suma opadów 2 mm.',
    );
    expect(summary).not.toContain('%');
  });

  it('does not describe contradictory precipitation data as dry or certain', () => {
    const summary = getOutlookSummary(
      [
        point(14, {
          precipitationProbabilityPercent: 0,
          precipitationMillimetres: 5,
        }),
      ],
      NOW_MS,
    );

    expect(summary).toBeNull();
  });

  it('does not describe dry conditions when a precipitation weather code contradicts zero amounts', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 0,
          precipitationMillimetres: 0,
          weatherCode: 61,
        }),
        point(14, {
          precipitationProbabilityPercent: 0,
          precipitationMillimetres: 0,
          weatherCode: 61,
        }),
      ],
      NOW_MS,
    );

    expect(summary).not.toBeNull();
    expect(summary).not.toMatch(/opad|such/);
    expect(summary).toContain('temperatura i wiatr bez większych zmian');
  });

  it('does not use the previous available row as the start of an interval across a gap', () => {
    const summary = getOutlookSummary(
      [
        point(14, {
          precipitationProbabilityPercent: 20,
          precipitationMillimetres: 0,
        }),
        point(16, {
          precipitationProbabilityPercent: 80,
          precipitationMillimetres: 1,
        }),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'Między 15:00 a 16:00 szansa opadów wynosi 80%.',
    );
    expect(summary).not.toContain('14:00');
    expect(summary).not.toContain('wzrasta');
  });

  it('changes the outlook when the referenced forecast point expires', () => {
    const hourly = [
      point(13, {
        precipitationProbabilityPercent: 80,
        precipitationMillimetres: 1,
      }),
      point(14, { precipitationProbabilityPercent: 20 }),
    ];

    expect(getOutlookSummary(hourly, NOW_MS)).toBe(
      'Do 13:00 szansa opadów wynosi 80%, potem spada do 20%.',
    );
    expect(getOutlookSummary(hourly, warsawUnix(13) * 1000)).toBeNull();
  });

  it('summarizes meaningful temperature cooling and warming with the instant time range', () => {
    const cooling = getOutlookSummary(
      [
        point(13, { temperatureCelsius: 9 }),
        point(14, { temperatureCelsius: 8 }),
        point(15, { temperatureCelsius: 5 }),
        point(16, { temperatureCelsius: 4 }),
      ],
      NOW_MS,
    );
    const warming = getOutlookSummary(
      [
        point(13, { temperatureCelsius: 4 }),
        point(14, { temperatureCelsius: 5 }),
        point(15, { temperatureCelsius: 8 }),
        point(16, { temperatureCelsius: 9 }),
      ],
      NOW_MS,
    );

    expect(cooling).toBe(
      'Między 13:00 a 16:00 temperatura spadnie z 9 do 4°C.',
    );
    expect(warming).toBe(
      'Między 13:00 a 16:00 temperatura wzrośnie z 4 do 9°C.',
    );
  });

  it('uses a conservative temperature-change threshold', () => {
    const below = getOutlookSummary(
      [
        point(13, { temperatureCelsius: 9 }),
        point(14, { temperatureCelsius: 5.5 }),
      ],
      NOW_MS,
    );
    const atBoundary = getOutlookSummary(
      [
        point(13, { temperatureCelsius: 9 }),
        point(14, { temperatureCelsius: 5 }),
      ],
      NOW_MS,
    );

    expect(below).not.toMatch(/temperatura (spadnie|wzrośnie)/);
    expect(atBoundary).toContain('temperatura spadnie z 9 do 5°C');
  });

  it('highlights meaningful gusts over moderate wind and uses the preceding interval', () => {
    const summary = getOutlookSummary(
      [
        point(13, { windSpeedKmh: 20, windGustsKmh: 38 }),
        point(14, { windSpeedKmh: 18, windGustsKmh: 35 }),
        point(16, { windSpeedKmh: 22, windGustsKmh: 45 }),
      ],
      NOW_MS,
    );

    expect(summary).toBe('Między 15:00 a 16:00 porywy do 45 km/h.');
    expect(summary).not.toContain('20 km/h');
  });

  it('references only the end when meaningful gusts fall in a partially elapsed first interval', () => {
    const summary = getOutlookSummary(
      [point(13, { windSpeedKmh: 20, windGustsKmh: 45 })],
      NOW_MS,
    );

    expect(summary).toBe('Do 13:00 porywy do 45 km/h.');
    expect(summary).not.toContain('12:00');
  });

  it('highlights meaningful wind speed at its instant when gusts do not meet the gust threshold', () => {
    const summary = getOutlookSummary(
      [point(14, { windSpeedKmh: 35, windGustsKmh: 35 })],
      NOW_MS,
    );

    expect(summary).toBe('Około 14:00 wiatr osiągnie 35 km/h.');
  });

  it('does not report contradictory gusts below the wind speed as a gust warning', () => {
    const summary = getOutlookSummary(
      [point(14, { windSpeedKmh: 50, windGustsKmh: 10 })],
      NOW_MS,
    );

    expect(summary).toBe('Około 14:00 wiatr osiągnie 50 km/h.');
    expect(summary).not.toContain('porywy');
  });

  it('handles non-hour-aligned current time with the upcoming intervals', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 0.5,
        }),
      ],
      Math.floor(Date.UTC(2026, 0, 15, 11, 47, 30)),
    );

    expect(summary).toBe('Do 13:00 szansa opadów wynosi 70%.');
  });

  it('references only the future end of a partially elapsed first interval across midnight', () => {
    const lateNow = Math.floor(Date.UTC(2026, 0, 15, 22, 35) / 1000) * 1000;
    const summary = getOutlookSummary(
      [
        point(0, {
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 0.5,
        }, 16),
      ],
      lateNow,
    );

    expect(summary).toContain('Do 00:00');
    expect(summary).toContain('szansa opadów wynosi 70%');
    // The 23:00–00:00 window has already begun at 23:35: the summary must
    // neither cite its elapsed start nor present the window as fully ahead.
    expect(summary).not.toContain('23:00');
    expect(summary).not.toContain('Między');
  });

  it('prefixes tomorrow for an interval wholly on the next Warsaw day', () => {
    const lateNow = Math.floor(Date.UTC(2026, 0, 15, 21, 35) / 1000) * 1000;
    const summary = getOutlookSummary(
      [
        point(2, {
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 0.5,
        }, 16),
      ],
      lateNow,
    );

    expect(summary).toBe(
      'Jutro między 01:00 a 02:00 szansa opadów wynosi 70%.',
    );
  });

  it('keeps an interval crossing midnight unambiguous', () => {
    const lateNow = Math.floor(Date.UTC(2026, 0, 15, 21, 35) / 1000) * 1000;
    const summary = getOutlookSummary(
      [
        point(0, {
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 0.5,
        }, 16),
      ],
      lateNow,
    );

    expect(summary).toBe(
      'Między 23:00 a 00:00 szansa opadów wynosi 70%.',
    );
  });

  it('keeps the repeated autumn hour interval distinguishable with zone names', () => {
    const secondRepeatedHour = Math.floor(Date.UTC(2026, 9, 25, 1, 0) / 1000);
    const nowMs = Date.UTC(2026, 9, 24, 23, 15);
    const summary = getOutlookSummary(
      [
        {
          atUnixSeconds: secondRepeatedHour,
          temperatureCelsius: 8,
          apparentTemperatureCelsius: 6,
          windSpeedKmh: 10,
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 0.4,
          windGustsKmh: 20,
          weatherCode: 61,
          isDay: true,
        },
      ],
      nowMs,
    );

    expect(summary).toBe(
      'Między 02:00 (czas letni) a 02:00 (czas zimowy) szansa opadów wynosi 70%.',
    );
  });

  it('keeps the spring daylight-saving interval explicit', () => {
    const springHour = Math.floor(Date.UTC(2026, 2, 29, 1, 0) / 1000);
    const summary = getOutlookSummary(
      [
        {
          atUnixSeconds: springHour,
          temperatureCelsius: 8,
          apparentTemperatureCelsius: 6,
          windSpeedKmh: 10,
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 0.4,
          windGustsKmh: 20,
          weatherCode: 61,
          isDay: true,
        },
      ],
      Date.UTC(2026, 2, 28, 23, 0),
    );

    expect(summary).toBe(
      'Między 01:00 (czas zimowy) a 03:00 (czas letni) szansa opadów wynosi 70%.',
    );
  });

  it('qualifies a partially elapsed interval ending on a repeated autumn hour', () => {
    const secondRepeatedHour = Math.floor(Date.UTC(2026, 9, 25, 1, 0) / 1000);
    const nowInsideFirstRepeat = Date.UTC(2026, 9, 25, 0, 30);

    const precipitation = getOutlookSummary(
      [
        pointAt(secondRepeatedHour, {
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 0.4,
        }),
      ],
      nowInsideFirstRepeat,
    );
    const gusts = getOutlookSummary(
      [
        pointAt(secondRepeatedHour, {
          windSpeedKmh: 20,
          windGustsKmh: 45,
        }),
      ],
      nowInsideFirstRepeat,
    );

    expect(precipitation).toBe(
      'Do 02:00 (czas zimowy) szansa opadów wynosi 70%.',
    );
    expect(gusts).toBe('Do 02:00 (czas zimowy) porywy do 45 km/h.');
  });

  it('qualifies an instant wind time in a repeated autumn hour', () => {
    const secondRepeatedHour = Math.floor(Date.UTC(2026, 9, 25, 1, 0) / 1000);
    const nowBeforeRepeatedWindow = Date.UTC(2026, 9, 24, 23, 15);

    const summary = getOutlookSummary(
      [pointAt(secondRepeatedHour, { windSpeedKmh: 35, windGustsKmh: 35 })],
      nowBeforeRepeatedWindow,
    );

    expect(summary).toBe(
      'Około 02:00 (czas zimowy) wiatr osiągnie 35 km/h.',
    );
  });

  it('qualifies a stable summary ending on a repeated autumn hour', () => {
    const firstRepeatedHour = Math.floor(Date.UTC(2026, 9, 25, 0, 0) / 1000);
    const secondRepeatedHour = Math.floor(Date.UTC(2026, 9, 25, 1, 0) / 1000);
    const nowBeforeRepeatedWindow = Date.UTC(2026, 9, 24, 23, 15);

    const summary = getOutlookSummary(
      [pointAt(firstRepeatedHour), pointAt(secondRepeatedHour)],
      nowBeforeRepeatedWindow,
    );

    expect(summary).toBe(
      'Do 02:00 (czas zimowy) bez większych zmian pogody i bez opadów.',
    );
  });
});
