// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getOutlookSummary } from './outlook';
import type { HourlyForecast } from './types';

const NOW_MS = Date.UTC(2026, 0, 15, 11, 35); // 12:35 Warsaw
const NOW_1245_MS = Date.UTC(2026, 0, 15, 11, 45); // 12:45 Warsaw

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
      'Między 13:00 a 15:00 opady są mało prawdopodobne, a temperatura i wiatr bez większych zmian.',
    );
    // One natural sentence joins the precipitation and stability clauses.
    expect(summary?.match(/[.!?](?:\s|$)/g)).toHaveLength(1);
    expect(summary).not.toContain('·');
    expect(summary).not.toContain('Prognoza:');
  });

  it('states dry certainty only when every covered interval has zero probability', () => {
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
          precipitationProbabilityPercent: 0,
        }),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'Między 13:00 a 15:00 prognoza nie przewiduje opadów, a temperatura i wiatr bez większych zmian.',
    );
  });

  it('omits dry claims while keeping supported temperature and wind stability when precipitation data are unavailable', () => {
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

    expect(summary).toBe(
      'Między 13:00 a 14:00 temperatura i wiatr bez większych zmian.',
    );
    expect(summary).not.toContain('opad');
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
      'Szansa opadów wzrasta z 30% (13–14) do 70% (14–15).',
    );
  });

  it('names the complete ongoing interval for a partially elapsed first hour', () => {
    const probability = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 0.1,
        }),
      ],
      NOW_MS,
    );
    const amount = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: 3,
        }),
      ],
      NOW_MS,
    );

    expect(probability).toBe(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 70%.',
    );
    expect(amount).toBe(
      'W trwającej godzinie 12:00–13:00 prognozowana suma opadów wynosi 3 mm.',
    );
    expect(probability).not.toContain('Do 13:00');
    expect(amount).not.toContain('Do 13:00');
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
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 80%, a w godzinie 13–14 spada do 20%.',
    );
    expect(summary).not.toMatch(/usta|kończ|o 14:00/);
  });

  it('leads with the nearest ongoing precipitation interval and keeps later peaks secondary', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 90,
          precipitationMillimetres: 3,
        }),
        point(14, {
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 1,
        }),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 90%.',
    );
    expect(summary).not.toContain('Później');
  });

  it('keeps the nearest ongoing hour highlighted until it expires and mentions a later peak when useful', () => {
    const hourly = [
      point(13, { precipitationProbabilityPercent: 90 }),
      point(14, { precipitationProbabilityPercent: 70 }),
    ];
    const earlyNow = Date.UTC(2026, 0, 15, 11, 5);
    const halfElapsedNow = Date.UTC(2026, 0, 15, 11, 30);

    expect(getOutlookSummary(hourly, earlyNow)).toBe(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 90%.',
    );
    expect(getOutlookSummary(hourly, halfElapsedNow)).toBe(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 90%.',
    );

    const distantPeak = getOutlookSummary(
      [
        point(13, { precipitationProbabilityPercent: 61 }),
        point(14, { precipitationProbabilityPercent: 20 }),
        point(18, { precipitationProbabilityPercent: 100 }),
      ],
      Date.UTC(2026, 0, 15, 11, 35),
    );
    expect(distantPeak).toBe(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 61%, a później wzrasta do 100% (17–18).',
    );
  });

  it('leads with the ongoing 61% interval over a distant 100% peak (audit scenario)', () => {
    const nowMs = Date.UTC(2026, 0, 15, 16, 35); // 17:35 Warsaw
    const distantPeak = getOutlookSummary(
      [
        point(18, { precipitationProbabilityPercent: 61 }),
        point(23, { precipitationProbabilityPercent: 100 }),
      ],
      nowMs,
    );
    const belowLaterThreshold = getOutlookSummary(
      [
        point(18, { precipitationProbabilityPercent: 61 }),
        point(23, { precipitationProbabilityPercent: 80 }),
      ],
      nowMs,
    );

    expect(distantPeak).toBe(
      'W trwającej godzinie 17:00–18:00 szansa opadów wynosi 61%, a później wzrasta do 100% (22–23).',
    );
    expect(belowLaterThreshold).toBe(
      'W trwającej godzinie 17:00–18:00 szansa opadów wynosi 61%.',
    );
    expect(belowLaterThreshold).not.toContain('22:00');
  });

  it('keeps a nearer meaningful precipitation amount ahead of a later qualifying probability', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: 4,
        }),
        point(14, {
          precipitationProbabilityPercent: 80,
          precipitationMillimetres: 1.2,
        }),
      ],
      NOW_MS,
    );
    const subThresholdAmount = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: 0.9,
        }),
        point(14, {
          precipitationProbabilityPercent: 80,
          precipitationMillimetres: 1.2,
        }),
      ],
      NOW_MS,
    );
    const belowProbabilityThreshold = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: 4,
        }),
        point(14, {
          precipitationProbabilityPercent: 49,
          precipitationMillimetres: 0,
        }),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'W trwającej godzinie 12:00–13:00 prognozowana suma opadów wynosi 4 mm. Później, w godzinie 13–14, szansa opadów wynosi 80%.',
    );
    expect(subThresholdAmount).toBe(
      'W godzinie 13–14 szansa opadów wynosi 80%.',
    );
    expect(belowProbabilityThreshold).toBe(
      'W trwającej godzinie 12:00–13:00 prognozowana suma opadów wynosi 4 mm.',
    );
  });

  it('keeps significant gusts in the same immediate interval as precipitation', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 61,
          precipitationMillimetres: 1.2,
          windGustsKmh: 85,
        }),
        point(14, {
          precipitationProbabilityPercent: 100,
          precipitationMillimetres: 1.5,
          windGustsKmh: 25,
        }),
      ],
      NOW_MS,
    );
    const amountWithGust = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: 4,
          windGustsKmh: 68,
        }),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'W trwającej godzinie 12:00–13:00 porywy do 85 km/h i szansa opadów wynosi 61%. Później szansa opadów wzrasta do 100% (13–14).',
    );
    expect(amountWithGust).toBe(
      'W trwającej godzinie 12:00–13:00 porywy do 68 km/h i prognozowana suma opadów wynosi 4 mm.',
    );
  });

  it('keeps significant gusts in the same following-hour interval as precipitation', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 10,
          precipitationMillimetres: 0,
          windGustsKmh: 12,
        }),
        point(14, {
          precipitationProbabilityPercent: 61,
          precipitationMillimetres: 1.2,
          windGustsKmh: 85,
        }),
        point(15, {
          precipitationProbabilityPercent: 100,
          precipitationMillimetres: 1.5,
          windGustsKmh: 20,
        }),
      ],
      NOW_MS,
    );
    const amountGustAndLaterPeak = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: 4,
          windGustsKmh: 68,
        }),
        point(14, {
          precipitationProbabilityPercent: 80,
          precipitationMillimetres: 1.2,
          windGustsKmh: 20,
        }),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'W godzinie 13–14 porywy do 85 km/h i szansa opadów wynosi 61%. Później szansa opadów wzrasta do 100% (14–15).',
    );
    expect(amountGustAndLaterPeak).toBe(
      'W trwającej godzinie 12:00–13:00 porywy do 68 km/h i prognozowana suma opadów wynosi 4 mm. Później, w godzinie 13–14, szansa opadów wynosi 80%.',
    );
  });

  it('leads with the nearest significant gust interval without inventing a later peak', () => {
    const summary = getOutlookSummary(
      [
        point(13, { windSpeedKmh: 20, windGustsKmh: 57 }),
        point(14, { windSpeedKmh: 18, windGustsKmh: 45 }),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'W trwającej godzinie 12:00–13:00 porywy do 57 km/h.',
    );
  });

  it('surfaces the nearest precipitation and an approaching gust hazard (fixture A)', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 80,
          precipitationMillimetres: 1.2,
          windGustsKmh: 22,
        }),
        point(14, {
          precipitationProbabilityPercent: 30,
          precipitationMillimetres: 0.2,
          windGustsKmh: 55,
        }),
        point(15, {
          precipitationProbabilityPercent: 10,
          precipitationMillimetres: 0,
          windGustsKmh: 18,
        }),
        point(16, {
          precipitationProbabilityPercent: 20,
          precipitationMillimetres: 0,
          windGustsKmh: 15,
        }),
        point(17, {
          precipitationProbabilityPercent: 60,
          precipitationMillimetres: 0.8,
          windGustsKmh: 25,
        }),
        point(18, {
          precipitationProbabilityPercent: 5,
          precipitationMillimetres: 0,
          windGustsKmh: 10,
        }),
      ],
      NOW_1245_MS,
    );

    expect(summary).toBe(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 80%. Później, w godzinie 13–14, porywy do 55 km/h.',
    );
    expect(summary).not.toContain('spada');
  });

  it('surfaces an immediately following near gust before the next-hour precipitation highlight (fixture B)', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 10,
          precipitationMillimetres: 0.1,
          windGustsKmh: 20,
        }),
        point(14, {
          precipitationProbabilityPercent: 10,
          precipitationMillimetres: 0,
          windGustsKmh: 55,
        }),
        point(15, {
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 0.9,
          windGustsKmh: 25,
        }),
        point(16, {
          precipitationProbabilityPercent: 20,
          precipitationMillimetres: 0.2,
          windGustsKmh: 15,
        }),
        point(17, {
          precipitationProbabilityPercent: 60,
          precipitationMillimetres: 0.8,
          windGustsKmh: 25,
        }),
        point(18, {
          precipitationProbabilityPercent: 5,
          precipitationMillimetres: 0,
          windGustsKmh: 10,
        }),
      ],
      NOW_1245_MS,
    );

    expect(summary).toBe(
      'W godzinie 13–14 porywy do 55 km/h, a w godzinie 14–15 szansa opadów wynosi 70%.',
    );
    expect(summary).not.toContain('spada');
  });

  it('resolves multiple eligible near gusts deterministically with the existing selection rule', () => {
    const hourly = [
      point(13, { precipitationProbabilityPercent: 0, windGustsKmh: 60 }),
      point(14, { precipitationProbabilityPercent: 0, windGustsKmh: 45 }),
      point(15, { precipitationProbabilityPercent: 0, windGustsKmh: 20 }),
      point(16, {
        precipitationProbabilityPercent: 20,
        precipitationMillimetres: 0,
        windGustsKmh: 15,
      }),
      point(17, {
        precipitationProbabilityPercent: 60,
        precipitationMillimetres: 0.8,
        windGustsKmh: 25,
      }),
    ];

    expect(getOutlookSummary(hourly, Date.UTC(2026, 0, 15, 11, 15))).toBe(
      'W trwającej godzinie 12:00–13:00 porywy do 60 km/h, a w godzinie 16–17 szansa opadów wynosi 60%.',
    );
    expect(getOutlookSummary(hourly, NOW_1245_MS)).toBe(
      'W trwającej godzinie 12:00–13:00 porywy do 60 km/h, a w godzinie 16–17 szansa opadów wynosi 60%.',
    );
  });

  it('keeps the complete ongoing-hour qualifier when the only eligible near gust is ongoing', () => {
    const summary = getOutlookSummary(
      [
        point(13, { precipitationProbabilityPercent: 0, windGustsKmh: 55 }),
        point(14, { precipitationProbabilityPercent: 0, windGustsKmh: 20 }),
        point(15, { precipitationProbabilityPercent: 0, windGustsKmh: 20 }),
        point(16, {
          precipitationProbabilityPercent: 20,
          precipitationMillimetres: 0,
          windGustsKmh: 15,
        }),
        point(17, {
          precipitationProbabilityPercent: 60,
          precipitationMillimetres: 0.8,
          windGustsKmh: 25,
        }),
      ],
      NOW_1245_MS,
    );

    expect(summary).toBe(
      'W trwającej godzinie 12:00–13:00 porywy do 55 km/h, a w godzinie 16–17 szansa opadów wynosi 60%.',
    );
  });

  it('applies the near-gust threshold and ignores missing or out-of-window gusts', () => {
    const atThreshold = getOutlookSummary(
      [
        point(13, { precipitationProbabilityPercent: 0, windGustsKmh: 20 }),
        point(14, { precipitationProbabilityPercent: 0, windGustsKmh: 40 }),
        point(16, {
          precipitationProbabilityPercent: 20,
          precipitationMillimetres: 0,
          windGustsKmh: 15,
        }),
        point(17, {
          precipitationProbabilityPercent: 60,
          precipitationMillimetres: 0.8,
          windGustsKmh: 25,
        }),
      ],
      NOW_1245_MS,
    );
    const belowThreshold = getOutlookSummary(
      [
        point(13, { precipitationProbabilityPercent: 0, windGustsKmh: 14 }),
        point(14, {
          precipitationProbabilityPercent: 0,
          windGustsKmh: 39.9,
          windSpeedKmh: 50,
        }),
        point(16, {
          precipitationProbabilityPercent: 20,
          precipitationMillimetres: 0,
          windGustsKmh: 15,
        }),
        point(17, {
          precipitationProbabilityPercent: 60,
          precipitationMillimetres: 0.8,
          windGustsKmh: 25,
        }),
      ],
      NOW_1245_MS,
    );
    const missingGust = getOutlookSummary(
      [
        point(13, { precipitationProbabilityPercent: 0, windGustsKmh: 14 }),
        point(14, {
          precipitationProbabilityPercent: 0,
          windGustsKmh: null,
          windSpeedKmh: 50,
        }),
        point(16, {
          precipitationProbabilityPercent: 20,
          precipitationMillimetres: 0,
          windGustsKmh: 15,
        }),
        point(17, {
          precipitationProbabilityPercent: 60,
          precipitationMillimetres: 0.8,
          windGustsKmh: 25,
        }),
      ],
      NOW_1245_MS,
    );
    const outOfWindow = getOutlookSummary(
      [
        point(13, { precipitationProbabilityPercent: 0, windGustsKmh: 14 }),
        point(14, { precipitationProbabilityPercent: 0, windGustsKmh: 20 }),
        point(15, { precipitationProbabilityPercent: 10, windGustsKmh: 55 }),
        point(16, {
          precipitationProbabilityPercent: 20,
          precipitationMillimetres: 0,
          windGustsKmh: 15,
        }),
        point(17, {
          precipitationProbabilityPercent: 60,
          precipitationMillimetres: 0.8,
          windGustsKmh: 25,
        }),
      ],
      NOW_1245_MS,
    );
    const laterThanPrecipitation = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 60,
          precipitationMillimetres: 0.5,
          windGustsKmh: 14,
        }),
        point(14, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: null,
          windGustsKmh: 55,
        }),
      ],
      Date.UTC(2026, 0, 15, 11, 15),
    );

    expect(atThreshold).toContain('W godzinie 13–14 porywy do 40 km/h');
    expect(belowThreshold).not.toContain('porywy');
    expect(missingGust).not.toContain('porywy');
    expect(outOfWindow).not.toContain('porywy');
    expect(laterThanPrecipitation).toBe(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 60%. Później, w godzinie 13–14, porywy do 55 km/h.',
    );
  });

  it('uses absolute interval times rather than available-row positions and does not bridge missing coverage', () => {
    const shifted = getOutlookSummary(
      [
        point(15, {
          precipitationProbabilityPercent: 0,
          windGustsKmh: 55,
        }),
        point(16, {
          precipitationProbabilityPercent: 20,
          precipitationMillimetres: 0,
          windGustsKmh: 15,
        }),
        point(17, {
          precipitationProbabilityPercent: 60,
          precipitationMillimetres: 0.8,
          windGustsKmh: 25,
        }),
        point(18, {
          precipitationProbabilityPercent: 5,
          precipitationMillimetres: 0,
          windGustsKmh: 10,
        }),
      ],
      NOW_1245_MS,
    );
    const followed = getOutlookSummary(
      [
        point(14, {
          precipitationProbabilityPercent: 10,
          windGustsKmh: 55,
        }),
        point(16, {
          precipitationProbabilityPercent: 20,
          precipitationMillimetres: 0,
          windGustsKmh: 15,
        }),
        point(17, {
          precipitationProbabilityPercent: 60,
          precipitationMillimetres: 0.8,
          windGustsKmh: 25,
        }),
        point(18, {
          precipitationProbabilityPercent: 5,
          precipitationMillimetres: 0,
          windGustsKmh: 10,
        }),
      ],
      NOW_1245_MS,
    );

    expect(shifted).toBe(
      'Szansa opadów wzrasta z 20% (15–16) do 60% (16–17), a w godzinie 17–18 spada do 5%.',
    );
    expect(shifted).not.toContain('porywy');
    expect(followed).toBe(
      'W godzinie 13–14 porywy do 55 km/h, a w godzinie 16–17 szansa opadów wynosi 60%.',
    );
  });

  it('keeps the later precipitation fact when its highlight is an amount fallback', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 10,
          precipitationMillimetres: 0,
          windGustsKmh: 20,
        }),
        point(14, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: 0,
          windGustsKmh: 55,
        }),
        point(15, {
          precipitationProbabilityPercent: 10,
          precipitationMillimetres: 0,
          windGustsKmh: 18,
        }),
        point(16, {
          precipitationProbabilityPercent: 10,
          precipitationMillimetres: 0,
          windGustsKmh: 15,
        }),
        point(17, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: 2,
          windGustsKmh: 25,
        }),
      ],
      NOW_1245_MS,
    );

    expect(summary).toBe(
      'W godzinie 13–14 porywy do 55 km/h, a w godzinie 16–17 prognozowana suma opadów wynosi 2 mm.',
    );
  });

  it('keeps daylight-saving qualifiers and midnight markers explicit in the near-event summary', () => {
    const springHour = Math.floor(Date.UTC(2026, 2, 29, 1, 0) / 1000);
    const springSummary = getOutlookSummary(
      [
        pointAt(springHour, {
          precipitationProbabilityPercent: 10,
          precipitationMillimetres: 0,
          windGustsKmh: 55,
        }),
        pointAt(springHour + 7200, {
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 1,
          windGustsKmh: 20,
        }),
      ],
      Date.UTC(2026, 2, 29, 0, 45),
    );
    const lateEveningNow = Date.UTC(2026, 0, 15, 22, 15);
    const midnightSummary = getOutlookSummary(
      [
        point(0, {
          precipitationProbabilityPercent: 0,
          windGustsKmh: 55,
        }, 16),
        point(2, {
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 1,
          windGustsKmh: 20,
        }, 16),
      ],
      lateEveningNow,
    );

    expect(springSummary).toBe(
      'W trwającej godzinie 01:00 (czas zimowy)–03:00 (czas letni) porywy do 55 km/h, a w godzinie 04–05 szansa opadów wynosi 70%.',
    );
    expect(midnightSummary).toBe(
      'W trwającej godzinie 23:00–00:00 porywy do 55 km/h, a jutro w godzinie 01–02 szansa opadów wynosi 70%.',
    );
  });

  it('keeps a calm quiet forecast quiet without inventing a near-event claim', () => {
    const summary = getOutlookSummary(
      [
        point(13, { precipitationProbabilityPercent: 5, windGustsKmh: 22 }),
        point(14, { precipitationProbabilityPercent: 5, windGustsKmh: 26 }),
        point(15, { precipitationProbabilityPercent: 5, windGustsKmh: 18 }),
      ],
      NOW_1245_MS,
    );

    expect(summary).toBe(
      'Między 13:00 a 15:00 opady są mało prawdopodobne, a temperatura i wiatr bez większych zmian.',
    );
    expect(summary).not.toContain('porywy');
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
      'W godzinie 13–14 prognozowana suma opadów wynosi 2 mm.',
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
    expect(summary).not.toMatch(/opad|such/i);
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
      'W godzinie 15–16 szansa opadów wynosi 80%.',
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
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 80%, a w godzinie 13–14 spada do 20%.',
    );
    expect(getOutlookSummary(hourly, warsawUnix(13) * 1000)).toBeNull();
  });

  it('summarizes meaningful temperature cooling and warming using the intermediate envelope', () => {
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
    // First and last values differ by only 1°C; the meaningful change is
    // between the first point and an intermediate excursion.
    const nonMonotonicWarming = getOutlookSummary(
      [
        point(13, { temperatureCelsius: 5 }),
        point(14, { temperatureCelsius: 10 }),
        point(15, { temperatureCelsius: 6 }),
      ],
      NOW_MS,
    );
    const nonMonotonicCooling = getOutlookSummary(
      [
        point(13, { temperatureCelsius: 10 }),
        point(14, { temperatureCelsius: 5 }),
        point(15, { temperatureCelsius: 9 }),
      ],
      NOW_MS,
    );

    expect(cooling).toBe(
      'Temperatura spadnie z 9°C (13:00) do 4°C (16:00).',
    );
    expect(warming).toBe(
      'Temperatura wzrośnie z 4°C (13:00) do 9°C (16:00).',
    );
    expect(nonMonotonicWarming).toBe(
      'Temperatura wzrośnie z 5°C (13:00) do 10°C (14:00).',
    );
    expect(nonMonotonicCooling).toBe(
      'Temperatura spadnie z 10°C (13:00) do 5°C (14:00).',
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

    expect(below).not.toMatch(/temperatura (spadnie|wzrośnie)/i);
    expect(atBoundary).toContain('Temperatura spadnie z 9°C (13:00) do 5°C (14:00)');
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

    expect(summary).toBe('W godzinie 15–16 porywy do 45 km/h.');
    expect(summary).not.toContain('20 km/h');
  });

  it('names the complete ongoing hour when meaningful gusts fall in a partially elapsed first interval', () => {
    const summary = getOutlookSummary(
      [point(13, { windSpeedKmh: 20, windGustsKmh: 45 })],
      NOW_MS,
    );

    expect(summary).toBe(
      'W trwającej godzinie 12:00–13:00 porywy do 45 km/h.',
    );
    expect(summary).not.toContain('Do 13:00');
  });

  it('highlights meaningful wind speed at its instant when gusts do not meet the gust threshold', () => {
    const summary = getOutlookSummary(
      [point(14, { windSpeedKmh: 35, windGustsKmh: 35 })],
      NOW_MS,
    );

    expect(summary).toBe('Około 14:00 wiatr osiągnie 35 km/h.');
  });

  it('reports meaningful gust information independently of instantaneous wind speed', () => {
    const summary = getOutlookSummary(
      [point(14, { windSpeedKmh: 50, windGustsKmh: 45 })],
      NOW_MS,
    );

    expect(summary).toBe('W godzinie 13–14 porywy do 45 km/h.');
    expect(summary).not.toContain('Około 14:00');
  });

  it('does not report a below-threshold gust but still reports meaningful instant wind', () => {
    const summary = getOutlookSummary(
      [point(14, { windSpeedKmh: 50, windGustsKmh: 10 })],
      NOW_MS,
    );

    expect(summary).toBe('Około 14:00 wiatr osiągnie 50 km/h.');
    expect(summary).not.toContain('porywy');
  });

  it('keeps stable wind claims when preceding-hour gusts are lower than instant wind speed', () => {
    const summary = getOutlookSummary(
      [
        point(13, { windSpeedKmh: 12, windGustsKmh: 10 }),
        point(14, { windSpeedKmh: 15, windGustsKmh: 12 }),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'Między 13:00 a 14:00 prognoza nie przewiduje opadów, a temperatura i wiatr bez większych zmian.',
    );
  });

  it('applies gust and wind significance thresholds at exact boundaries', () => {
    const gustAt = getOutlookSummary(
      [point(14, { windSpeedKmh: 20, windGustsKmh: 40 })],
      NOW_MS,
    );
    const gustBelow = getOutlookSummary(
      [point(14, { windSpeedKmh: 20, windGustsKmh: 39.9 })],
      NOW_MS,
    );
    const windAt = getOutlookSummary(
      [point(14, { windSpeedKmh: 30, windGustsKmh: 20 })],
      NOW_MS,
    );
    const windBelow = getOutlookSummary(
      [point(14, { windSpeedKmh: 29.9, windGustsKmh: 20 })],
      NOW_MS,
    );

    expect(gustAt).toBe('W godzinie 13–14 porywy do 40 km/h.');
    expect(gustBelow).toBeNull();
    expect(windAt).toBe('Około 14:00 wiatr osiągnie 30 km/h.');
    expect(windBelow).toBeNull();
  });

  it('handles missing wind measurements without suppressing gust or wind facts', () => {
    const gustWithoutWind = getOutlookSummary(
      [point(14, { windSpeedKmh: null, windGustsKmh: 45 })],
      NOW_MS,
    );
    const windWithoutGusts = getOutlookSummary(
      [point(14, { windSpeedKmh: 50, windGustsKmh: null })],
      NOW_MS,
    );
    const stableWithoutGusts = getOutlookSummary(
      [
        point(13, { windSpeedKmh: 12, windGustsKmh: null }),
        point(14, { windSpeedKmh: 15, windGustsKmh: null }),
      ],
      NOW_MS,
    );

    expect(gustWithoutWind).toBe('W godzinie 13–14 porywy do 45 km/h.');
    expect(windWithoutGusts).toBe('Około 14:00 wiatr osiągnie 50 km/h.');
    expect(stableWithoutGusts).toBe(
      'Między 13:00 a 14:00 prognoza nie przewiduje opadów, a temperatura bez większych zmian.',
    );
    expect(stableWithoutGusts).not.toContain('Wiatr bez większych zmian');
  });

  it('renders negative zero in a temperature statement as plain zero', () => {
    const summary = getOutlookSummary(
      [
        point(13, { temperatureCelsius: -0 }),
        point(14, { temperatureCelsius: 4.2 }),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'Temperatura wzrośnie z 0°C (13:00) do 4,2°C (14:00).',
    );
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

    expect(summary).toBe(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 70%.',
    );
  });

  it('names the complete partially elapsed interval across midnight', () => {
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

    expect(summary).toBe(
      'W trwającej godzinie 23:00–00:00 szansa opadów wynosi 70%.',
    );
    expect(summary).not.toContain('Do 00:00');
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
      'Jutro w godzinie 01–02 szansa opadów wynosi 70%.',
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
      'W godzinie 23:00–00:00 szansa opadów wynosi 70%.',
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
      'W godzinie 02:00 (czas letni)–02:00 (czas zimowy) szansa opadów wynosi 70%.',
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
      'W godzinie 01:00 (czas zimowy)–03:00 (czas letni) szansa opadów wynosi 70%.',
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
      'W trwającej godzinie 02:00 (czas letni)–02:00 (czas zimowy) szansa opadów wynosi 70%.',
    );
    expect(gusts).toBe(
      'W trwającej godzinie 02:00 (czas letni)–02:00 (czas zimowy) porywy do 45 km/h.',
    );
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
      'Między 02:00 (czas letni) a 02:00 (czas zimowy) prognoza nie przewiduje opadów, a temperatura i wiatr bez większych zmian.',
    );
  });

  it('anchors stable claims to the first and last point when the leading hour is missing', () => {
    const lateNow = Math.floor(Date.UTC(2026, 0, 15, 16, 55) / 1000) * 1000;
    const summary = getOutlookSummary(
      [point(19), point(20)],
      lateNow,
    );

    expect(summary).toBe(
      'Między 19:00 a 20:00 prognoza nie przewiduje opadów, a temperatura i wiatr bez większych zmian.',
    );
    expect(summary).not.toContain('Do 20:00');
    expect(summary).not.toContain('17:00');
    expect(summary).not.toContain('18:00');
  });

  it.each([
    [
      'sub-threshold ongoing probability, amount and precipitation code',
      {
        precipitationProbabilityPercent: 40,
        precipitationMillimetres: 0.4,
        weatherCode: 61,
      },
    ],
    [
      'low ongoing probability with substantial amount',
      {
        precipitationProbabilityPercent: 5,
        precipitationMillimetres: 5,
        weatherCode: 2,
      },
    ],
    [
      'nearly notable ongoing probability with small amount',
      {
        precipitationProbabilityPercent: 49,
        precipitationMillimetres: 0.8,
        weatherCode: 2,
      },
    ],
    [
      'precipitation code with otherwise dry ongoing values',
      {
        precipitationProbabilityPercent: 0,
        precipitationMillimetres: 0,
        weatherCode: 61,
      },
    ],
    [
      'missing ongoing precipitation evidence',
      {
        precipitationProbabilityPercent: null,
        precipitationMillimetres: null,
        weatherCode: 2,
      },
    ],
  ] as ReadonlyArray<[string, Partial<HourlyForecast>]>)(
    'omits a reassuring dry clause when the ongoing interval has %s',
    (_label, ongoingOverrides) => {
      const summary = getOutlookSummary(
        [
          point(13, ongoingOverrides),
          point(14),
          point(15),
        ],
        NOW_MS,
      );

      expect(summary).toBe(
        'Między 13:00 a 15:00 temperatura i wiatr bez większych zmian.',
      );
      expect(summary).not.toMatch(/opad|such/i);
    },
  );

  it('keeps the dry clause when the ongoing interval meets the same dry standard', () => {
    const atLowChanceBoundary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 10,
          precipitationMillimetres: 0,
          weatherCode: 2,
        }),
        point(14),
        point(15),
      ],
      NOW_MS,
    );
    const aboveLowChanceBoundary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 11,
          precipitationMillimetres: 0,
          weatherCode: 2,
        }),
        point(14),
        point(15),
      ],
      NOW_MS,
    );

    expect(atLowChanceBoundary).toBe(
      'Między 13:00 a 15:00 prognoza nie przewiduje opadów, a temperatura i wiatr bez większych zmian.',
    );
    expect(aboveLowChanceBoundary).toBe(
      'Między 13:00 a 15:00 temperatura i wiatr bez większych zmian.',
    );
  });

  it('applies the dry-evidence gate to an entirely future first interval', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 40,
          precipitationMillimetres: 0.4,
          weatherCode: 61,
        }),
        point(14),
        point(15),
      ],
      warsawUnix(12) * 1000,
    );

    expect(summary).toBe(
      'Między 13:00 a 15:00 temperatura i wiatr bez większych zmian.',
    );
    expect(summary).not.toMatch(/opad|such/i);
  });

  it('applies the dry-evidence gate consistently around the first interval start boundary', () => {
    const hourly = [
      point(13, {
        precipitationProbabilityPercent: 40,
        precipitationMillimetres: 0.4,
        weatherCode: 61,
      }),
      point(14),
      point(15),
    ];
    const intervalStartMs = warsawUnix(12) * 1000;
    const expected =
      'Między 13:00 a 15:00 temperatura i wiatr bez większych zmian.';

    // Before, exactly at, and immediately after the start of the first
    // available interval, its precipitation evidence remains contextual
    // evidence and suppresses the reassuring clause.
    expect(getOutlookSummary(hourly, intervalStartMs - 1)).toBe(expected);
    expect(getOutlookSummary(hourly, intervalStartMs)).toBe(expected);
    expect(getOutlookSummary(hourly, intervalStartMs + 1)).toBe(expected);
    expect(getOutlookSummary(hourly, intervalStartMs)).not.toMatch(/opad|such/i);
    expect(getOutlookSummary(hourly, intervalStartMs + 1)).not.toMatch(/opad|such/i);
  });

  it('suppresses dry reassurance when the nearest available interval is wet after missing leading coverage', () => {
    const summary = getOutlookSummary(
      [
        point(14, {
          precipitationProbabilityPercent: 40,
          precipitationMillimetres: 0.4,
          weatherCode: 61,
        }),
        point(15),
        point(16),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'Między 14:00 a 16:00 temperatura i wiatr bez większych zmian.',
    );
    expect(summary).not.toMatch(/opad|such/i);
  });

  it('restores the dry clause once the signalled ongoing interval expires', () => {
    const hourly = [
      point(13, {
        precipitationProbabilityPercent: 40,
        precipitationMillimetres: 0.4,
        weatherCode: 61,
      }),
      point(14),
      point(15),
    ];

    expect(getOutlookSummary(hourly, NOW_MS)).toBe(
      'Między 13:00 a 15:00 temperatura i wiatr bez większych zmian.',
    );
    // Immediately before the expiry boundary the conflicting interval is
    // still the nearest available evidence; exactly at expiry it no longer is.
    expect(getOutlookSummary(hourly, warsawUnix(13) * 1000 - 1)).toBe(
      'Między 13:00 a 15:00 temperatura i wiatr bez większych zmian.',
    );
    expect(getOutlookSummary(hourly, warsawUnix(13) * 1000)).toBe(
      'Między 14:00 a 15:00 prognoza nie przewiduje opadów, a temperatura i wiatr bez większych zmian.',
    );
    expect(getOutlookSummary(hourly, warsawUnix(13) * 1000 + 1)).toBe(
      'Między 14:00 a 15:00 prognoza nie przewiduje opadów, a temperatura i wiatr bez większych zmian.',
    );
  });

  it('keeps an explicit precipitation warning when the nearest interval is wet and later hours are dry', () => {
    const summary = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 1.5,
          weatherCode: 61,
        }),
        point(14),
        point(15),
      ],
      NOW_MS,
    );

    expect(summary).toBe(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 70%, a w godzinie 13–14 spada do 0%.',
    );
    expect(summary).not.toMatch(/bez opadów/i);
  });

  it('does not treat missing evidence on the first available interval as dry even when later covered intervals are dry', () => {
    const lateNow = Math.floor(Date.UTC(2026, 0, 15, 16, 55) / 1000) * 1000;
    const summary = getOutlookSummary(
      [
        point(19, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: null,
        }),
        point(20),
      ],
      lateNow,
    );

    expect(summary).toBe(
      'Między 19:00 a 20:00 temperatura i wiatr bez większych zmian.',
    );
    expect(summary).not.toMatch(/opad|such/i);
  });

  it('does not treat a missing precipitation amount or probability as zero', () => {
    const lateNow = Math.floor(Date.UTC(2026, 0, 15, 16, 55) / 1000) * 1000;
    const expected = 'Między 19:00 a 20:00 temperatura i wiatr bez większych zmian.';

    // A low probability without an amount, or a zero amount without a
    // probability, is insufficient evidence for a reassuring clause even on
    // the contextual first interval alone.
    const missingFirstAmount = getOutlookSummary(
      [
        point(19, {
          precipitationProbabilityPercent: 5,
          precipitationMillimetres: null,
        }),
        point(20),
      ],
      lateNow,
    );
    const missingFirstProbability = getOutlookSummary(
      [
        point(19, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: 0,
        }),
        point(20),
      ],
      lateNow,
    );
    // The same standard applies to intervals actually covered by the span.
    const missingCoveredAmount = getOutlookSummary(
      [
        point(19),
        point(20, {
          precipitationProbabilityPercent: 5,
          precipitationMillimetres: null,
        }),
      ],
      lateNow,
    );
    const missingCoveredProbability = getOutlookSummary(
      [
        point(19),
        point(20, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: 0,
        }),
      ],
      lateNow,
    );

    expect(missingFirstAmount).toBe(expected);
    expect(missingFirstProbability).toBe(expected);
    expect(missingCoveredAmount).toBe(expected);
    expect(missingCoveredProbability).toBe(expected);
  });

  it('keeps a dry claim when only the contextual first interval has a supported low nonzero probability', () => {
    const lateNow = Math.floor(Date.UTC(2026, 0, 15, 16, 55) / 1000) * 1000;
    const summary = getOutlookSummary(
      [
        point(19, {
          precipitationProbabilityPercent: 5,
          precipitationMillimetres: 0,
        }),
        point(20),
      ],
      lateNow,
    );

    expect(summary).toBe(
      'Między 19:00 a 20:00 prognoza nie przewiduje opadów, a temperatura i wiatr bez większych zmian.',
    );
  });

  it('does not claim broad weather stability when conditions change from clear to fog', () => {
    const afternoonNow = Math.floor(Date.UTC(2026, 0, 15, 16, 35) / 1000) * 1000;
    const summary = getOutlookSummary(
      [
        point(18, { weatherCode: 0 }),
        point(19, { weatherCode: 45 }),
      ],
      afternoonNow,
    );

    expect(summary).toBe(
      'Między 18:00 a 19:00 prognoza nie przewiduje opadów, a temperatura i wiatr bez większych zmian.',
    );
    expect(summary).not.toContain('pogody');
  });

  it('does not block narrow facts when a weather code is unavailable', () => {
    const afternoonNow = Math.floor(Date.UTC(2026, 0, 15, 16, 35) / 1000) * 1000;
    const summary = getOutlookSummary(
      [
        point(18, { weatherCode: null }),
        point(19, { weatherCode: null, precipitationProbabilityPercent: 5 }),
      ],
      afternoonNow,
    );

    expect(summary).toBe(
      'Między 18:00 a 19:00 opady są mało prawdopodobne, a temperatura i wiatr bez większych zmian.',
    );
    expect(summary).not.toContain('pogody');
  });

  it('applies the temperature threshold consistently to decimal boundaries', () => {
    const cooling = getOutlookSummary(
      [
        point(13, { temperatureCelsius: 8.2 }),
        point(14, { temperatureCelsius: 4.2 }),
      ],
      NOW_MS,
    );
    const warming = getOutlookSummary(
      [
        point(13, { temperatureCelsius: 4.2 }),
        point(14, { temperatureCelsius: 8.2 }),
      ],
      NOW_MS,
    );
    const below = getOutlookSummary(
      [
        point(13, { temperatureCelsius: 8.2 }),
        point(14, { temperatureCelsius: 4.21 }),
      ],
      NOW_MS,
    );
    const above = getOutlookSummary(
      [
        point(13, { temperatureCelsius: 4.2 }),
        point(14, { temperatureCelsius: 8.3 }),
      ],
      NOW_MS,
    );

    expect(cooling).toContain('Temperatura spadnie z 8,2°C (13:00) do 4,2°C (14:00)');
    expect(warming).toContain('Temperatura wzrośnie z 4,2°C (13:00) do 8,2°C (14:00)');
    expect(below).not.toMatch(/temperatura (spadnie|wzrośnie)/i);
    expect(below).toContain('temperatura i wiatr bez większych zmian');
    expect(above).toContain('Temperatura wzrośnie z 4,2°C (13:00) do 8,3°C (14:00)');
  });

  it('applies stable wind range limits consistently at decimal boundaries', () => {
    const atLimit = getOutlookSummary(
      [
        point(13, { windSpeedKmh: 22.4, windGustsKmh: 30 }),
        point(14, { windSpeedKmh: 12.4, windGustsKmh: 20 }),
      ],
      NOW_MS,
    );
    const windRangeExceeded = getOutlookSummary(
      [
        point(13, { windSpeedKmh: 22.5, windGustsKmh: 30 }),
        point(14, { windSpeedKmh: 12.4, windGustsKmh: 20 }),
      ],
      NOW_MS,
    );
    const gustRangeExceeded = getOutlookSummary(
      [
        point(13, { windSpeedKmh: 8, windGustsKmh: 16.2 }),
        point(14, { windSpeedKmh: 8, windGustsKmh: 1.1 }),
      ],
      NOW_MS,
    );

    expect(atLimit).toBe(
      'Między 13:00 a 14:00 prognoza nie przewiduje opadów, a temperatura i wiatr bez większych zmian.',
    );
    expect(windRangeExceeded).toBe(
      'Między 13:00 a 14:00 prognoza nie przewiduje opadów, a temperatura bez większych zmian.',
    );
    expect(gustRangeExceeded).toBe(
      'Między 13:00 a 14:00 prognoza nie przewiduje opadów, a temperatura bez większych zmian.',
    );
  });

  it('keeps a stable span crossing midnight explicit', () => {
    const lateNow = Math.floor(Date.UTC(2026, 0, 15, 21, 35) / 1000) * 1000;
    const summary = getOutlookSummary(
      [point(23), point(0, {}, 16), point(1, {}, 16)],
      lateNow,
    );

    expect(summary).toBe(
      'Między 23:00 a jutro 01:00 prognoza nie przewiduje opadów, a temperatura i wiatr bez większych zmian.',
    );
  });

  it('treats the exact hour boundary as a fully future interval and marks only later instants as ongoing', () => {
    const hourly = [
      point(13, {
        precipitationProbabilityPercent: 70,
        precipitationMillimetres: 0.5,
      }),
    ];
    const intervalStartMs = warsawUnix(12) * 1000;

    expect(getOutlookSummary(hourly, intervalStartMs)).toBe(
      'W godzinie 12–13 szansa opadów wynosi 70%.',
    );
    expect(getOutlookSummary(hourly, intervalStartMs + 1000)).toBe(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 70%.',
    );
  });

  it('applies the 20-point probability change boundaries exactly', () => {
    const riseExactly = getOutlookSummary(
      [
        point(13, { precipitationProbabilityPercent: 30 }),
        point(14, { precipitationProbabilityPercent: 50 }),
      ],
      NOW_MS,
    );
    const riseBelow = getOutlookSummary(
      [
        point(13, { precipitationProbabilityPercent: 31 }),
        point(14, { precipitationProbabilityPercent: 50 }),
      ],
      NOW_MS,
    );
    const fallExactly = getOutlookSummary(
      [
        point(14, { precipitationProbabilityPercent: 69 }),
        point(15, { precipitationProbabilityPercent: 49 }),
      ],
      NOW_MS,
    );
    const fallToNotable = getOutlookSummary(
      [
        point(14, { precipitationProbabilityPercent: 70 }),
        point(15, { precipitationProbabilityPercent: 50 }),
      ],
      NOW_MS,
    );

    expect(riseExactly).toBe(
      'Szansa opadów wzrasta z 30% (12–13) do 50% (13–14).',
    );
    expect(riseBelow).toBe('W godzinie 13–14 szansa opadów wynosi 50%.');
    expect(fallExactly).toBe(
      'W godzinie 13–14 szansa opadów wynosi 69%, a w godzinie 14–15 spada do 49%.',
    );
    expect(fallToNotable).toBe('W godzinie 13–14 szansa opadów wynosi 70%.');
  });

  it('keeps exact decimal wind and gust ranges stable despite representation noise but rejects exceeded ranges', () => {
    // 16.1 - 6.1 and 16.1 - 1.1 land a few ulps above the exact decimal 10
    // and 15 limits in binary floating point; the decimal intent is exactly at
    // the inclusive limit and must stay classified as stable.
    const windRange = getOutlookSummary(
      [
        point(13, { windSpeedKmh: 6.1, windGustsKmh: 6.1 }),
        point(14, { windSpeedKmh: 16.1, windGustsKmh: 16.1 }),
      ],
      NOW_MS,
    );
    const gustRange = getOutlookSummary(
      [
        point(13, { windSpeedKmh: 1.1, windGustsKmh: 1.1 }),
        point(14, { windSpeedKmh: 1.1, windGustsKmh: 16.1 }),
      ],
      NOW_MS,
    );
    const windRangeExceeded = getOutlookSummary(
      [
        point(13, { windSpeedKmh: 6.1, windGustsKmh: 1.1 }),
        point(14, { windSpeedKmh: 16.2, windGustsKmh: 1.1 }),
      ],
      NOW_MS,
    );
    const gustRangeExceeded = getOutlookSummary(
      [
        point(13, { windSpeedKmh: 1.1, windGustsKmh: 1.1 }),
        point(14, { windSpeedKmh: 1.1, windGustsKmh: 16.2 }),
      ],
      NOW_MS,
    );

    expect(windRange).toBe(
      'Między 13:00 a 14:00 prognoza nie przewiduje opadów, a temperatura i wiatr bez większych zmian.',
    );
    expect(gustRange).toBe(
      'Między 13:00 a 14:00 prognoza nie przewiduje opadów, a temperatura i wiatr bez większych zmian.',
    );
    expect(windRangeExceeded).toBe(
      'Między 13:00 a 14:00 prognoza nie przewiduje opadów, a temperatura bez większych zmian.',
    );
    expect(gustRangeExceeded).toBe(
      'Między 13:00 a 14:00 prognoza nie przewiduje opadów, a temperatura bez większych zmian.',
    );
  });

  it('reads exactly ten percent as a low chance and more as no precipitation claim', () => {
    const lowChance = getOutlookSummary(
      [point(13), point(14, { precipitationProbabilityPercent: 10 })],
      NOW_MS,
    );
    const aboveLowChance = getOutlookSummary(
      [point(13), point(14, { precipitationProbabilityPercent: 11 })],
      NOW_MS,
    );

    expect(lowChance).toBe(
      'Między 13:00 a 14:00 opady są mało prawdopodobne, a temperatura i wiatr bez większych zmian.',
    );
    expect(aboveLowChance).toBe(
      'Między 13:00 a 14:00 temperatura i wiatr bez większych zmian.',
    );
  });

  it('uses the one-millimetre sum boundary without rounding smaller sums up', () => {
    const atBoundary = getOutlookSummary(
      [
        point(13),
        point(14, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: 1,
        }),
      ],
      NOW_MS,
    );
    const belowBoundary = getOutlookSummary(
      [
        point(13),
        point(14, {
          precipitationProbabilityPercent: null,
          precipitationMillimetres: 0.9,
        }),
      ],
      NOW_MS,
    );

    expect(atBoundary).toBe(
      'W godzinie 13–14 prognozowana suma opadów wynosi 1 mm.',
    );
    expect(belowBoundary).toBe(
      'Między 13:00 a 14:00 temperatura i wiatr bez większych zmian.',
    );
    expect(belowBoundary).not.toMatch(/mm|suma/);
  });

  it('uses natural joined sentences without the old mechanical report separators', () => {
    const stable = getOutlookSummary([point(13), point(14)], NOW_MS);
    const rising = getOutlookSummary(
      [
        point(13, { precipitationProbabilityPercent: 30 }),
        point(14, { precipitationProbabilityPercent: 60 }),
      ],
      NOW_MS,
    );
    const ongoing = getOutlookSummary(
      [
        point(13, {
          precipitationProbabilityPercent: 70,
          precipitationMillimetres: 0,
        }),
        point(14, { precipitationProbabilityPercent: 40 }),
        point(18, { precipitationProbabilityPercent: 95 }),
      ],
      NOW_MS,
    );

    for (const summary of [stable, rising, ongoing]) {
      expect(summary).not.toBeNull();
      // No "lead · fact." report fragments and no "Później:" list marker.
      expect(summary).not.toContain('·');
      expect(summary).not.toContain('Później:');
      expect(summary).not.toContain('Prognoza:');
      expect(summary).not.toMatch(/wynosi \d+%\. [A-ZĄĆĘŁŃÓŚŹŻ]/);
    }
    expect(stable).toContain('Między 13:00 a 14:00');
    expect(rising).toContain('wzrasta z 30% (12–13) do 60% (13–14)');
    expect(ongoing).toContain('a później wzrasta do 95% (17–18)');
  });
});
