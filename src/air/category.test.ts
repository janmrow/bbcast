// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getEuropeanAqiCategory } from './category';

describe('European AQI categories', () => {
  it.each([
    [0, 'Dobra', 'good'],
    [20, 'Dobra', 'good'],
    [20.1, 'Zadowalająca', 'fair'],
    [40, 'Zadowalająca', 'fair'],
    [40.1, 'Umiarkowana', 'moderate'],
    [60, 'Umiarkowana', 'moderate'],
    [60.1, 'Zła', 'poor'],
    [80, 'Zła', 'poor'],
    [80.1, 'Bardzo zła', 'very-poor'],
    [100, 'Bardzo zła', 'very-poor'],
    [100.1, 'Skrajnie zła', 'extremely-poor'],
  ] as const)('maps EAQI %s to %s', (value, label, tone) => {
    expect(getEuropeanAqiCategory(value)).toEqual({ label, tone });
  });

  it('returns null for unavailable or invalid values', () => {
    expect(getEuropeanAqiCategory(null)).toBeNull();
    expect(getEuropeanAqiCategory(Number.NaN)).toBeNull();
    expect(getEuropeanAqiCategory(-1)).toBeNull();
  });
});
