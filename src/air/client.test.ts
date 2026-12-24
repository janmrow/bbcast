// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createResponse } from '../test/http';
import { airQualityPayload, FIXED_NOW_MS } from '../test/airQualityFixtures';
import {
  AIR_QUALITY_REQUEST_URL,
  fetchAirQuality,
  getAirQualityFailure,
} from './client';

describe('air-quality request contract', () => {
  it('requests the fixed Bielsko-Biała point and hourly EAQI/PM values', () => {
    const url = new URL(AIR_QUALITY_REQUEST_URL);
    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe('air-quality-api.open-meteo.com');
    expect(url.pathname).toBe('/v1/air-quality');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      latitude: '49.82',
      longitude: '19.04',
      current: 'pm10,pm2_5,european_aqi',
      timezone: 'Europe/Warsaw',
      timeformat: 'unixtime',
    });
  });

  it('fetches without credentials and parses the validated snapshot', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOW_MS);
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createResponse(airQualityPayload()),
    );
    const controller = new AbortController();
    try {
      const result = await fetchAirQuality(controller.signal, fetchMock);
      expect(fetchMock).toHaveBeenCalledWith(AIR_QUALITY_REQUEST_URL, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'omit',
      });
      expect(result.europeanAqi).toBe(34);
      expect(result.pm10MicrogramsPerCubicMetre).toBe(13.7);
      expect(result.pm25MicrogramsPerCubicMetre).toBe(6.4);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('classifies network, HTTP and malformed-data failures', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOW_MS);
    try {
      await expect(
        fetchAirQuality(new AbortController().signal, async () => {
          throw new TypeError('Failed to fetch');
        }),
      ).rejects.toMatchObject({ failure: { kind: 'network' } });

      await expect(
        fetchAirQuality(new AbortController().signal, async () =>
          createResponse(null, {
            status: 429,
            headers: { 'retry-after': '90' },
          }),
        ),
      ).rejects.toMatchObject({
        failure: {
          kind: 'http',
          status: 429,
          retryAtMs: FIXED_NOW_MS + 90_000,
        },
      });
    } finally {
      nowSpy.mockRestore();
    }

    await expect(
      fetchAirQuality(new AbortController().signal, async () =>
        createResponse(airQualityPayload({ current: { time: 'bad' } })),
      ),
    ).rejects.toMatchObject({ failure: { kind: 'invalid-data' } });

    const error = await fetchAirQuality(
      new AbortController().signal,
      async () => createResponse(undefined, { invalidJson: true }),
    ).catch((caught: unknown) => caught);
    expect(getAirQualityFailure(error)).toEqual({ kind: 'invalid-data' });
  });

  it('passes an abort through unchanged', async () => {
    const controller = new AbortController();
    controller.abort();
    const abortError = new DOMException('Aborted', 'AbortError');
    await expect(
      fetchAirQuality(controller.signal, async () => {
        throw abortError;
      }),
    ).rejects.toBe(abortError);
  });
});
