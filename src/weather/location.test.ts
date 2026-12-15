// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { MAX_LOCATION_OFFSET_DEGREES, WEATHER_REFERENCE_LOCATION } from './location';

describe('WEATHER_REFERENCE_LOCATION', () => {
  it('pins the fixed reference point to central Bielsko-Biała', () => {
    expect(WEATHER_REFERENCE_LOCATION).toEqual({
      latitude: 49.82,
      longitude: 19.04,
    });
  });

  it('uses a 0.25 degree plausibility box for model-grid selection', () => {
    expect(MAX_LOCATION_OFFSET_DEGREES).toBe(0.25);
  });
});
