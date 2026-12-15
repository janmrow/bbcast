import { vi } from 'vitest';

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

export interface FetchStub {
  fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;
  calls: FetchCall[];
}

export function stubFetch(
  handler: (
    input: RequestInfo | URL,
    init: RequestInit | undefined,
    callCount: number,
  ) => Response | Promise<Response>,
): FetchStub {
  const calls: FetchCall[] = [];
  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    calls.push({ init, signal: init?.signal ?? undefined });
    return handler(input, init, calls.length);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, calls };
}
