export const MAX_DATE_MS = 8_640_000_000_000_000;

export type SourceFailure =
  | { kind: 'network' }
  | { kind: 'timeout' }
  | { kind: 'invalid-data' }
  | { kind: 'http'; status: number; retryAtMs: number | null };

export class DataRequestError extends Error {
  readonly failure: SourceFailure;

  constructor(failure: SourceFailure) {
    super(`Data request failed: ${failure.kind}`);
    this.name = 'DataRequestError';
    this.failure = failure;
  }
}

export function getSourceFailure(error: unknown): SourceFailure {
  return error instanceof DataRequestError
    ? error.failure
    : { kind: 'invalid-data' };
}

/**
 * Parses Retry-After as either delta-seconds or an HTTP date.
 * Returns the absolute retry deadline in epoch milliseconds, or null when the
 * value is unusable or has already expired.
 */
export function parseRetryAfter(
  value: string | null,
  nowMs: number = Date.now(),
): number | null {
  if (value === null) {
    return null;
  }

  const trimmed = value.trim();
  let retryAtMs: number;

  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (!Number.isSafeInteger(seconds)) {
      return null;
    }
    retryAtMs = nowMs + seconds * 1000;
  } else {
    const httpDatePattern =
      /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/i;
    if (!httpDatePattern.test(trimmed)) {
      return null;
    }

    retryAtMs = Date.parse(trimmed);
    if (Number.isNaN(retryAtMs)) {
      return null;
    }
  }

  if (
    !Number.isSafeInteger(retryAtMs) ||
    Math.abs(retryAtMs) > MAX_DATE_MS ||
    retryAtMs <= nowMs
  ) {
    return null;
  }

  return retryAtMs;
}

/**
 * Fetches and parses one untrusted JSON resource with bounded, credential-free
 * browser semantics and a typed failure contract.
 */
export async function fetchDataJson(
  url: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<unknown> {
  let response: Response;

  try {
    response = await fetchImpl(url, {
      signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'omit',
    });
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
    throw new DataRequestError({ kind: 'network' });
  }

  if (!response.ok) {
    throw new DataRequestError({
      kind: 'http',
      status: response.status,
      retryAtMs: parseRetryAfter(response.headers.get('Retry-After')),
    });
  }

  try {
    return await response.json();
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
    throw new DataRequestError({ kind: 'invalid-data' });
  }
}
