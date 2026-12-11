import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { STALE_AFTER_MS } from './weather/freshness';
import { REQUEST_TIMEOUT_MS } from './weather/useWeather';

const NOW_MS = Date.UTC(2026, 0, 15, 11, 35);
const OBSERVED_SECONDS = Math.floor(Date.UTC(2026, 0, 15, 11, 30) / 1000);
const OBSERVED_LABEL = '15 stycznia 2026, 12:30';

interface ResponseOptions {
  status?: number;
  headers?: Record<string, string>;
  invalidJson?: boolean;
}

function createResponse(body: unknown, options: ResponseOptions = {}): Response {
  const status = options.status ?? 200;
  const headers = options.headers ?? {};

  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => headers[name.toLowerCase()] ?? null,
    },
    json: async () => {
      if (options.invalidJson === true) {
        throw new SyntaxError('Unexpected token');
      }
      return body;
    },
  } as unknown as Response;
}

function weatherPayload(
  temperature: unknown = 2.4,
  observedAtSeconds: number = OBSERVED_SECONDS,
): unknown {
  return {
    current_units: { temperature_2m: '°C' },
    current: { temperature_2m: temperature, time: observedAtSeconds },
  };
}

function stubFetch(
  handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
): ReturnType<typeof vi.fn<typeof fetch>> {
  const fetchMock = vi.fn<typeof fetch>(handler);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function expectTemperature(value: string): void {
  expect(screen.getByText(value)).toBeInTheDocument();
  expect(screen.getByText('°C')).toBeInTheDocument();
}

async function flushMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW_MS);
});

describe('App', () => {
  it('shows loading and then a validated temperature, local timestamp and attribution', async () => {
    const fetchMock = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);

    expect(screen.getByRole('status')).toHaveTextContent('Pobieram aktualną temperaturę…');

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('°C')).toBeInTheDocument();
    expect(screen.getByText(OBSERVED_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne.');
    expect(screen.getByRole('heading', { level: 1, name: 'BBcast' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open-Meteo' })).toHaveAttribute(
      'href',
      'https://open-meteo.com/',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows an honest unavailable state for invalid data and recovers on retry', async () => {
    let requestCount = 0;
    const fetchMock = stubFetch(async () => {
      requestCount += 1;
      return requestCount === 1
        ? createResponse(weatherPayload(null))
        : createResponse(weatherPayload(2.4));
    });

    render(<App />);

    expect(await screen.findByText('Dane są chwilowo niedostępne')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('nie zawierała poprawnej temperatury');
    expect(screen.queryByText('°C')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Brak aktualnego odczytu.');

    await userEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne.');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('recovers from a server error on manual retry', async () => {
    let requestCount = 0;
    stubFetch(async () => {
      requestCount += 1;
      return requestCount === 1
        ? createResponse(null, { status: 503 })
        : createResponse(weatherPayload(-5.2));
    });

    render(<App />);

    expect(await screen.findByText('Dane są chwilowo niedostępne')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('HTTP 503');

    await userEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(await screen.findByText('-5,2')).toBeInTheDocument();
    expect(screen.getByText('°C')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne.');
  });

  it('keeps the last valid reading when a refresh fails', async () => {
    let requestCount = 0;
    stubFetch(async () => {
      requestCount += 1;
      if (requestCount === 1) {
        return createResponse(weatherPayload());
      }
      throw new TypeError('Failed to fetch');
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć danych.',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się połączyć z Open-Meteo.');
    expectTemperature('2,4');
    expect(screen.getByText(OBSERVED_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne.');
    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeEnabled();
  });

  it('marks data stale from its source timestamp as time passes, without another request', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    const fetchMock = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    await flushMicrotasks();

    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne.');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(STALE_AFTER_MS + 60_000);
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane nieaktualne — odczyt starszy niż 30 minut.',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('marks an already old source reading as stale on load', async () => {
    const staleSource = OBSERVED_SECONDS - Math.floor(STALE_AFTER_MS / 1000) - 60;
    stubFetch(async () => createResponse(weatherPayload(2.4, staleSource)));

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane nieaktualne — odczyt starszy niż 30 minut.',
    );
  });

  it('times out a request that does not complete within 10 seconds', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    stubFetch(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );

    render(<App />);
    expect(screen.getByRole('status')).toHaveTextContent('Pobieram aktualną temperaturę…');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    });

    expect(screen.getByRole('alert')).toHaveTextContent('nie odpowiedział w ciągu 10 sekund');
    expect(screen.queryByText('°C')).not.toBeInTheDocument();
  });

  it('respects Retry-After by disabling manual refresh during the cooldown', async () => {
    stubFetch(async () =>
      createResponse(null, { status: 429, headers: { 'retry-after': '60' } }),
    );

    render(<App />);

    expect(await screen.findByText('Dane są chwilowo niedostępne')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('ograniczył liczbę zapytań');
    expect(screen.getByText('Kolejna próba będzie możliwa po 12:36.')).toBeInTheDocument();

    const button = screen.getByRole('button', { name: 'Odczekaj…' });
    expect(button).toBeDisabled();
  });
});
