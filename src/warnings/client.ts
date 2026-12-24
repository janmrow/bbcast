import {
  DataRequestError,
  fetchDataJson,
  getSourceFailure,
  type SourceFailure,
} from '../data/request';
import {
  filterRelevantWarnings,
  parseWarningsResponse,
} from './parse';
import type { WarningsSnapshot } from './types';

export const WARNINGS_REQUEST_URL =
  'https://danepubliczne.imgw.pl/api/data/warningsmeteo';

export class WarningsRequestError extends Error {
  readonly failure: SourceFailure;

  constructor(failure: SourceFailure) {
    super(`Warnings request failed: ${failure.kind}`);
    this.name = 'WarningsRequestError';
    this.failure = failure;
  }
}

export function getWarningsFailure(error: unknown): SourceFailure {
  return error instanceof DataRequestError || error instanceof WarningsRequestError
    ? error.failure
    : getSourceFailure(error);
}

export async function fetchWarnings(
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<WarningsSnapshot> {
  let payload: unknown;
  try {
    payload = await fetchDataJson(WARNINGS_REQUEST_URL, signal, fetchImpl);
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
    if (error instanceof DataRequestError) {
      throw new WarningsRequestError(error.failure);
    }
    throw new WarningsRequestError({ kind: 'invalid-data' });
  }

  try {
    return {
      warnings: filterRelevantWarnings(parseWarningsResponse(payload)),
      checkedAtMs: Date.now(),
    };
  } catch {
    throw new WarningsRequestError({ kind: 'invalid-data' });
  }
}
