import { vi } from 'vitest';
import { airQualityPayload } from './airQualityFixtures';

export interface ResponseOptions {
  status?: number;
  headers?: Record<string, string>;
  invalidJson?: boolean;
}

export function createResponse(body: unknown, options: ResponseOptions = {}): Response {
  const status = options.status ?? 200;
  const headers = new Map(
    Object.entries(options.headers ?? {}).map(([name, value]) => [name.toLowerCase(), value]),
  );

  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => headers.get(name.toLowerCase()) ?? null,
    },
    json: async () => {
      if (options.invalidJson === true) {
        throw new SyntaxError('Unexpected token');
      }
      return body;
    },
  } as unknown as Response;
}

export interface FetchCall {
  init: RequestInit | undefined;
  signal: AbortSignal | undefined;
}

export type FetchHandler = (
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  callCount: number,
) => Response | Promise<Response>;

export interface StubFetchOptions {
  airQuality?: FetchHandler;
  warnings?: FetchHandler;
}

export interface FetchStub {
  /** Weather-route mock retained for existing weather-focused tests. */
  fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;
  airQualityFetchMock: ReturnType<typeof vi.fn<typeof fetch>>;
  warningsFetchMock: ReturnType<typeof vi.fn<typeof fetch>>;
  /** Weather-route calls, matching `fetchMock`. */
  calls: FetchCall[];
  /** All intercepted calls across all three source routes. */
  allCalls: FetchCall[];
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') {
    return input;
  }
  if (input instanceof URL) {
    return input.href;
  }
  return input.url;
}

function recordCall(init: RequestInit | undefined): FetchCall {
  return { init, signal: init?.signal ?? undefined };
}

/**
 * Routes each external source to its own deterministic mock. Existing
 * weather-focused tests keep passing their weather handler directly; absent
 * air-quality or warnings handlers receive valid minimal fixtures so no test
 * can accidentally reach a live provider.
 */
export function stubFetch(
  weatherHandler: FetchHandler,
  options: StubFetchOptions = {},
): FetchStub {
  const calls: FetchCall[] = [];
  const allCalls: FetchCall[] = [];
  let weatherCount = 0;
  let airQualityCount = 0;
  let warningsCount = 0;

  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    weatherCount += 1;
    const call = recordCall(init);
    calls.push(call);
    allCalls.push(call);
    return weatherHandler(input, init, weatherCount);
  });

  const airQualityFetchMock = vi.fn<typeof fetch>(async (input, init) => {
    airQualityCount += 1;
    allCalls.push(recordCall(init));
    if (options.airQuality !== undefined) {
      return options.airQuality(input, init, airQualityCount);
    }
    return createResponse(airQualityPayload());
  });

  const warningsFetchMock = vi.fn<typeof fetch>(async (input, init) => {
    warningsCount += 1;
    allCalls.push(recordCall(init));
    if (options.warnings !== undefined) {
      return options.warnings(input, init, warningsCount);
    }
    return createResponse([]);
  });

  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input);
    if (url.startsWith('https://api.open-meteo.com/v1/forecast')) {
      return fetchMock(input, init);
    }
    if (url.startsWith('https://air-quality-api.open-meteo.com/v1/air-quality')) {
      return airQualityFetchMock(input, init);
    }
    if (url.startsWith('https://danepubliczne.imgw.pl/api/data/warningsmeteo')) {
      return warningsFetchMock(input, init);
    }
    throw new TypeError(`Unexpected fetch URL: ${url}`);
  };

  vi.stubGlobal('fetch', fetchImpl);
  return { fetchMock, airQualityFetchMock, warningsFetchMock, calls, allCalls };
}
