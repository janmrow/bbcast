// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createResponse } from '../test/http';
import { FIXED_NOW_MS } from '../test/weatherFixtures';
import { warningItem, warningsPayload } from '../test/warningsFixtures';
import {
  WARNINGS_REQUEST_URL,
  fetchWarnings,
  getWarningsFailure,
} from './client';
import { describeWarningsFailure } from './presentation';

describe('IMGW warnings request contract', () => {
  it('uses the documented public warnings endpoint with no credentials', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOW_MS);
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createResponse(warningsPayload([warningItem()])),
    );
    const controller = new AbortController();
    try {
      const result = await fetchWarnings(controller.signal, fetchMock);
      expect(WARNINGS_REQUEST_URL).toBe(
        'https://danepubliczne.imgw.pl/api/data/warningsmeteo',
      );
      expect(fetchMock).toHaveBeenCalledWith(WARNINGS_REQUEST_URL, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'omit',
      });
      expect(result.checkedAtMs).toBe(FIXED_NOW_MS);
      expect(result.warnings.map((warning) => warning.id)).toEqual([
        'Sk-default-2461',
      ]);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('filters unrelated areas out and accepts a valid empty array', async () => {
    const unrelated = await fetchWarnings(
      new AbortController().signal,
      async () =>
        createResponse(warningsPayload([warningItem({ teryt: ['2402'] })])),
    );
    expect(unrelated.warnings).toEqual([]);

    const empty = await fetchWarnings(
      new AbortController().signal,
      async () => createResponse([]),
    );
    expect(empty.warnings).toEqual([]);
  });

  it('classifies failures without treating malformed data as no warnings', async () => {
    await expect(
      fetchWarnings(new AbortController().signal, async () => {
        throw new TypeError('Failed to fetch');
      }),
    ).rejects.toMatchObject({ failure: { kind: 'network' } });

    await expect(
      fetchWarnings(new AbortController().signal, async () =>
        createResponse({ warnings: [] }),
      ),
    ).rejects.toMatchObject({ failure: { kind: 'invalid-data' } });

    await expect(
      fetchWarnings(new AbortController().signal, async () =>
        createResponse(warningsPayload([warningItem({ stopien: 'bad' })])),
      ),
    ).rejects.toMatchObject({ failure: { kind: 'invalid-data' } });

    const httpError = await fetchWarnings(
      new AbortController().signal,
      async () => createResponse(null, { status: 503 }),
    ).catch((caught: unknown) => caught);
    expect(getWarningsFailure(httpError)).toEqual({
      kind: 'http',
      status: 503,
      retryAtMs: null,
    });
  });

  it('passes abort through unchanged', async () => {
    const controller = new AbortController();
    controller.abort();
    const abortError = new DOMException('Aborted', 'AbortError');
    await expect(
      fetchWarnings(controller.signal, async () => {
        throw abortError;
      }),
    ).rejects.toBe(abortError);
  });

  it('describes failures with IMGW-specific copy', () => {
    expect(describeWarningsFailure({ kind: 'network' })).toContain('IMGW');
    expect(describeWarningsFailure({ kind: 'timeout' })).toContain('ostrzeżeń');
    expect(describeWarningsFailure({ kind: 'invalid-data' })).toContain(
      'ostrzeżeń IMGW',
    );
    expect(
      describeWarningsFailure({ kind: 'http', status: 429, retryAtMs: null }),
    ).toContain('ogranicza liczbę zapytań');
    expect(
      describeWarningsFailure({ kind: 'http', status: 500, retryAtMs: null }),
    ).toContain('HTTP 500');
  });
});
