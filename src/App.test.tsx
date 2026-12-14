import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

const NOW_MS = Date.UTC(2026, 0, 15, 11, 35);
const OBSERVED_SECONDS = Math.floor(Date.UTC(2026, 0, 15, 11, 30) / 1000);
const OBSERVED_LABEL = '15 stycznia 2026, 12:30';
const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;
const NEARBY_GRID_POINT = { latitude: 49.81663, longitude: 19.039642 };
const WARSAW_LOCATION = { latitude: 52.2297, longitude: 21.0122 };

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
  location: { latitude: number; longitude: number } = NEARBY_GRID_POINT,
  currentOverrides: Record<string, unknown> = {},
  unitsOverrides: Record<string, unknown> = {},
): unknown {
  return {
    ...location,
    current_units: {
      temperature_2m: '°C',
      apparent_temperature: '°C',
      weather_code: 'wmo code',
      precipitation: 'mm',
      wind_speed_10m: 'km/h',
      interval: 'seconds',
      is_day: '',
      ...unitsOverrides,
    },
    current: {
      temperature_2m: temperature,
      apparent_temperature: -1.2,
      weather_code: 61,
      precipitation: 0.2,
      wind_speed_10m: 12.6,
      is_day: 1,
      time: observedAtSeconds,
      interval: 900,
      ...currentOverrides,
    },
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
  expect(screen.getAllByText('°C').length).toBeGreaterThanOrEqual(1);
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
  it('shows loading and then a validated current-weather overview with attribution', async () => {
    const fetchMock = stubFetch(async () => createResponse(weatherPayload()));

    const { container } = render(<App />);

    expect(screen.getByRole('status')).toHaveTextContent('Pobieranie danych…');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'loading');

    const placeholder = container.querySelector('.temperature-placeholder');
    expect(placeholder).not.toBeNull();
    expect(placeholder?.textContent).toBe('');
    expect(placeholder?.closest('[aria-hidden="true"]')).not.toBeNull();

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getAllByText('°C')).toHaveLength(2);
    expect(screen.getByText('Słaby deszcz')).toBeInTheDocument();
    expect(screen.getByText('Odczuwalna')).toBeInTheDocument();
    expect(screen.getByText('Opady')).toBeInTheDocument();
    expect(screen.getByText('Wiatr')).toBeInTheDocument();
    expect(screen.getByText('-1,2')).toBeInTheDocument();
    expect(screen.getByText('0,2')).toBeInTheDocument();
    expect(screen.getByText('12,6')).toBeInTheDocument();
    expect(screen.getByText('Suma z 15 min przed odczytem')).toBeInTheDocument();
    expect(screen.getByText(OBSERVED_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'fresh');
    expect(screen.getByRole('heading', { level: 1, name: 'BBcast' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open-Meteo' })).toHaveAttribute(
      'href',
      'https://open-meteo.com/',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('labels the current-weather region and its measurements for assistive technology', async () => {
    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();

    expect(screen.getByRole('region', { name: 'Aktualna pogoda' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Aktualna pogoda' }),
    ).toBeInTheDocument();

    const opady = screen.getByText('Opady');
    expect(opady.parentElement?.querySelector('dd')).toHaveTextContent(
      /0,2\s*mm\s*Suma z 15 min przed odczytem/,
    );
  });

  it('renders the weather icon as decoration and keeps the condition as text', async () => {
    stubFetch(async () => createResponse(weatherPayload()));

    const { container } = render(<App />);

    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();

    const icon = container.querySelector('svg.weather-icon');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveAttribute('focusable', 'false');
  });

  it('keeps a valid core visible when every supplementary value is unavailable', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload(
          2.4,
          OBSERVED_SECONDS,
          NEARBY_GRID_POINT,
          {
            apparent_temperature: null,
            precipitation: null,
            wind_speed_10m: -1,
            weather_code: 4,
            is_day: 3,
          },
          {
            apparent_temperature: '°F',
            precipitation: 'inch',
            wind_speed_10m: 'm/s',
            weather_code: '',
          },
        ),
      ),
    );

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('Brak opisu pogody')).toBeInTheDocument();
    expect(screen.getAllByText('Brak danych')).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('Część danych jest niedostępna');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'partial');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText(OBSERVED_LABEL)).toBeInTheDocument();
  });

  it('renders valid zero measurements and clear sky as values, not absence', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload(
          2.4,
          OBSERVED_SECONDS,
          NEARBY_GRID_POINT,
          {
            apparent_temperature: 0,
            precipitation: 0,
            wind_speed_10m: 0,
            weather_code: 0,
            is_day: 0,
          },
        ),
      ),
    );

    render(<App />);

    expect(await screen.findByText('Bezchmurnie')).toBeInTheDocument();
    expect(screen.getAllByText('0')).toHaveLength(3);
    expect(screen.getByText('Suma z 15 min przed odczytem')).toBeInTheDocument();
    expect(screen.queryByText('Brak danych')).not.toBeInTheDocument();
  });

  it.each([
    [1800, 'Suma z 30 min przed odczytem'],
    [3600, 'Suma z 1 godz. przed odczytem'],
  ])('uses the interval %s from the response in the precipitation note', async (interval, note) => {
    stubFetch(async () =>
      createResponse(
        weatherPayload(2.4, OBSERVED_SECONDS, NEARBY_GRID_POINT, { interval }),
      ),
    );

    render(<App />);

    expect(await screen.findByText(note)).toBeInTheDocument();
  });

  it.each([
    [0, '0'],
    [-5.25, '-5,25'],
    [12.345, '12,345'],
  ])('renders the source temperature %s exactly as %s', async (temperature, expected) => {
    stubFetch(async () => createResponse(weatherPayload(temperature)));

    render(<App />);

    expect(await screen.findByText(expected)).toBeInTheDocument();
    expect(screen.getAllByText('°C').length).toBeGreaterThanOrEqual(1);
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

    expect(await screen.findByText('Nie udało się pobrać danych')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się potwierdzić poprawności danych z Open-Meteo');
    expect(screen.queryByText('°C')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Brak aktualnych danych');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'error');

    await userEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('announces one status message next to the failure detail', async () => {
    stubFetch(async () => createResponse(null, { status: 503 }));

    render(<App />);

    expect(await screen.findByText('Nie udało się pobrać danych')).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent('HTTP 503');
    expect(screen.getByRole('status')).toHaveTextContent('Brak aktualnych danych');
    expect(screen.getByRole('status')).not.toHaveTextContent('Open-Meteo');
  });

  it('does not present a reading for a clearly different location', async () => {
    stubFetch(async () => createResponse(weatherPayload(9.9, OBSERVED_SECONDS, WARSAW_LOCATION)));

    render(<App />);

    expect(await screen.findByText('Nie udało się pobrać danych')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Nie udało się potwierdzić poprawności danych z Open-Meteo',
    );
    expect(screen.queryByText('9,9')).not.toBeInTheDocument();
    expect(screen.queryByText('°C')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Brak aktualnych danych');
  });

  it('keeps the last valid reading when a refresh returns a different location', async () => {
    let requestCount = 0;
    stubFetch(async () => {
      requestCount += 1;
      return requestCount === 1
        ? createResponse(weatherPayload())
        : createResponse(weatherPayload(9.9, OBSERVED_SECONDS, WARSAW_LOCATION));
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć danych.',
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Nie udało się potwierdzić poprawności danych z Open-Meteo',
    );
    expectTemperature('2,4');
    expect(screen.getByText(OBSERVED_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
    expect(screen.queryByText('9,9')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeEnabled();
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

    expect(await screen.findByText('Nie udało się pobrać danych')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('HTTP 503');

    await userEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(await screen.findByText('-5,2')).toBeInTheDocument();
    expect(screen.getAllByText('°C').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
  });

  it('keeps focus on the refresh control and ignores duplicate activation while busy', async () => {
    let resolveRefresh!: (response: Response) => void;
    let requestCount = 0;
    stubFetch(() => {
      requestCount += 1;
      if (requestCount === 1) {
        return Promise.resolve(createResponse(weatherPayload()));
      }
      return new Promise<Response>((resolve) => {
        resolveRefresh = resolve;
      });
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    const button = screen.getByRole('button', { name: 'Odśwież' });
    button.focus();
    fireEvent.click(button);

    const busyButton = screen.getByRole('button', { name: 'Odświeżanie…' });
    expect(busyButton).toBeEnabled();
    expect(busyButton).not.toHaveAttribute('disabled');
    expect(busyButton).toHaveAttribute('aria-disabled', 'true');
    expect(busyButton).toHaveFocus();

    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'loading');

    fireEvent.click(busyButton);
    fireEvent.click(busyButton);
    expect(requestCount).toBe(2);

    await act(async () => {
      resolveRefresh(createResponse(weatherPayload(3.1)));
    });

    expect(screen.getByText('3,1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Odśwież' })).toHaveFocus();
    expect(requestCount).toBe(2);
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

    await userEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć danych.',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się połączyć z Open-Meteo.');
    expectTemperature('2,4');
    expect(screen.getByText(OBSERVED_LABEL)).toBeInTheDocument();
    expect(screen.getByText('Słaby deszcz')).toBeInTheDocument();
    expect(screen.getByText('-1,2')).toBeInTheDocument();
    expect(screen.getByText('0,2')).toBeInTheDocument();
    expect(screen.getByText('12,6')).toBeInTheDocument();
    expect(screen.getByText('Suma z 15 min przed odczytem')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
    // A retained reading after a failed refresh must not read like a success.
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'muted');
    expect(screen.getByRole('status')).not.toHaveAttribute('data-tone', 'fresh');
    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeEnabled();
  });

  it('replaces the whole snapshot when a newer reading has unavailable supplementaries', async () => {
    let requestCount = 0;
    stubFetch(async () => {
      requestCount += 1;
      if (requestCount === 1) {
        return createResponse(
          weatherPayload(2.4, OBSERVED_SECONDS, NEARBY_GRID_POINT, {
            apparent_temperature: -4.5,
            weather_code: 95,
            precipitation: 2.7,
            wind_speed_10m: 17.3,
            is_day: 0,
          }),
        );
      }
      return createResponse(
        weatherPayload(3.1, OBSERVED_SECONDS + 900, NEARBY_GRID_POINT, {
          apparent_temperature: null,
          weather_code: null,
          precipitation: null,
          wind_speed_10m: null,
          is_day: null,
        }),
      );
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('Burza')).toBeInTheDocument();
    expect(screen.getByText('-4,5')).toBeInTheDocument();
    expect(screen.getByText('2,7')).toBeInTheDocument();
    expect(screen.getByText('17,3')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByText('3,1')).toBeInTheDocument();
    expect(screen.getByText('15 stycznia 2026, 12:45')).toBeInTheDocument();
    expect(screen.queryByText('Burza')).not.toBeInTheDocument();
    expect(screen.queryByText('-4,5')).not.toBeInTheDocument();
    expect(screen.queryByText('2,7')).not.toBeInTheDocument();
    expect(screen.queryByText('17,3')).not.toBeInTheDocument();
    expect(screen.getByText('Brak opisu pogody')).toBeInTheDocument();
    expect(screen.getAllByText('Brak danych')).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('Część danych jest niedostępna');
  });

  it('marks data stale from its source timestamp as time passes, without another request', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    const fetchMock = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    await flushMicrotasks();

    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(THIRTY_MINUTES_MS);
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut.',
    );
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps a reading fresh at exactly 30 minutes and marks it stale immediately afterwards', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    const exactlyThirtyMinutesOld = Math.floor((NOW_MS - THIRTY_MINUTES_MS) / 1000);
    const fetchMock = stubFetch(async () =>
      createResponse(weatherPayload(2.4, exactlyThirtyMinutesOld)),
    );

    render(<App />);
    await flushMicrotasks();

    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');

    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut.',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('evaluates freshness when a reading arrives rather than on the next clock tick', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    let resolveFetch!: (response: Response) => void;
    stubFetch(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    render(<App />);
    act(() => {
      vi.advanceTimersByTime(6_000);
    });

    const observedAtSeconds = Math.floor((NOW_MS - THIRTY_MINUTES_MS + 2_000) / 1000);

    await act(async () => {
      resolveFetch(createResponse(weatherPayload(2.4, observedAtSeconds)));
    });

    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut.',
    );
  });

  it('recomputes freshness when the page becomes visible again', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    const fetchMock = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    await flushMicrotasks();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');

    vi.setSystemTime(NOW_MS + THIRTY_MINUTES_MS + 60_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut.',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('marks an already old source reading as stale on load', async () => {
    const staleSource = OBSERVED_SECONDS - Math.floor(THIRTY_MINUTES_MS / 1000) - 60;
    stubFetch(async () => createResponse(weatherPayload(2.4, staleSource)));

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut.',
    );
  });

  it('keeps a stale reading clearly marked while a refresh is pending', async () => {
    const staleSource = OBSERVED_SECONDS - Math.floor(THIRTY_MINUTES_MS / 1000) - 60;
    let resolveRefresh!: (response: Response) => void;
    let requestCount = 0;
    stubFetch(() => {
      requestCount += 1;
      if (requestCount === 1) {
        return Promise.resolve(createResponse(weatherPayload(2.4, staleSource)));
      }
      return new Promise<Response>((resolve) => {
        resolveRefresh = resolve;
      });
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut. Odświeżanie danych…',
    );
    expect(screen.getByText('2,4')).toBeInTheDocument();
    // A stale reading keeps the reporting window of its own source reading.
    expect(screen.getByText('Suma z 15 min przed odczytem')).toBeInTheDocument();

    await act(async () => {
      resolveRefresh(createResponse(weatherPayload(3.2)));
    });

    expect(screen.getByText('3,2')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
  });

  it('reports the freshness of the reading a successful refresh actually received', async () => {
    const staleSource = OBSERVED_SECONDS - Math.floor(THIRTY_MINUTES_MS / 1000) - 60;
    let requestCount = 0;
    stubFetch(async () => {
      requestCount += 1;
      return createResponse(
        requestCount === 1 ? weatherPayload(2.4) : weatherPayload(3.2, staleSource),
      );
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByText('3,2')).toBeInTheDocument();
    expect(screen.getByText('15 stycznia 2026, 11:59')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut.',
    );
    expect(screen.getByRole('status')).not.toHaveTextContent('Odświeżanie');
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  it('marks the displayed reading stale if it ages during an active refresh', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    const nearlyStale = Math.floor((NOW_MS - THIRTY_MINUTES_MS + 2_000) / 1000);
    let resolveRefresh!: (response: Response) => void;
    let requestCount = 0;
    stubFetch(() => {
      requestCount += 1;
      if (requestCount === 1) {
        return Promise.resolve(createResponse(weatherPayload(2.4, nearlyStale)));
      }
      return new Promise<Response>((resolve) => {
        resolveRefresh = resolve;
      });
    });

    render(<App />);
    await flushMicrotasks();
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut. Odświeżanie danych…',
    );

    await act(async () => {
      resolveRefresh(createResponse(weatherPayload(2.8)));
    });

    expect(screen.getByText('2,8')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
  });

  it('preserves a stale reading and its original timestamp when a refresh fails', async () => {
    const staleSource = OBSERVED_SECONDS - Math.floor(THIRTY_MINUTES_MS / 1000) - 60;
    let requestCount = 0;
    stubFetch(async () => {
      requestCount += 1;
      if (requestCount === 1) {
        return createResponse(weatherPayload(2.4, staleSource));
      }
      throw new TypeError('Failed to fetch');
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć danych.',
    );
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('15 stycznia 2026, 11:59')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut.',
    );
    // The reporting window still describes the source reading, not the clock.
    expect(screen.getByText('Suma z 15 min przed odczytem')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeEnabled();
  });

  it('times out a request that does not complete within 10 seconds', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    let aborted = false;
    stubFetch(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            aborted = true;
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );

    render(<App />);
    expect(screen.getByRole('status')).toHaveTextContent('Pobieranie danych…');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1);
    });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(aborted).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Pobieranie danych trwało zbyt długo');
    expect(screen.queryByText('°C')).not.toBeInTheDocument();
    expect(aborted).toBe(true);
  });

  it('does not stay busy if a request resolves after its timeout abort', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    stubFetch(
      (_input, init) =>
        new Promise<Response>((resolve) => {
          init?.signal?.addEventListener('abort', () => {
            resolve(createResponse(weatherPayload()));
          });
        }),
    );

    render(<App />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Pobieranie danych trwało zbyt długo');
    expect(screen.queryByText('2,4')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeEnabled();
  });

  it('times out while a response body is still being processed', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    stubFetch((_input, init) =>
      Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: () =>
          new Promise<unknown>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          }),
      } as unknown as Response),
    );

    render(<App />);
    expect(screen.getByRole('status')).toHaveTextContent('Pobieranie danych…');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Pobieranie danych trwało zbyt długo');
    expect(screen.queryByText('°C')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Brak aktualnych danych');
  });

  it('keeps the last valid reading and the failure notice after a timed-out refresh', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    let requestCount = 0;
    stubFetch((_input, init) => {
      requestCount += 1;
      if (requestCount === 1) {
        return Promise.resolve(createResponse(weatherPayload()));
      }
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });

    render(<App />);
    await flushMicrotasks();
    expect(screen.getByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Pobieranie danych trwało zbyt długo');
    expectTemperature('2,4');
    expect(screen.getByText(OBSERVED_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
  });

  it('respects Retry-After by disabling manual refresh during the cooldown', async () => {
    stubFetch(async () =>
      createResponse(null, { status: 429, headers: { 'retry-after': '60' } }),
    );

    render(<App />);

    expect(await screen.findByText('Nie udało się pobrać danych')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('ogranicza liczbę zapytań');
    expect(screen.getByText('Możesz spróbować ponownie po godz. 12:36:00.')).toBeInTheDocument();

    const button = screen.getByRole('button', { name: 'Poczekaj chwilę…' });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute('aria-disabled', 'true');
  });

  it.each([
    ['delta-seconds', NOW_MS, '5', 5_000],
    ['HTTP-date', NOW_MS, new Date(NOW_MS + 5_000).toUTCString(), 5_000],
    [
      'HTTP-date received between whole seconds',
      NOW_MS + 900,
      new Date(NOW_MS + 5_000).toUTCString(),
      4_100,
    ],
  ])(
    'keeps retry unavailable until the %s deadline and releases it exactly',
    async (_label, nowMs, value, delayMs) => {
      vi.useFakeTimers();
      vi.setSystemTime(nowMs);
      let requestCount = 0;
      const fetchMock = stubFetch(async () => {
        requestCount += 1;
        if (requestCount === 1) {
          return createResponse(null, { status: 429, headers: { 'retry-after': value } });
        }
        return createResponse(weatherPayload(3.3));
      });

      render(<App />);
      await flushMicrotasks();

      expect(screen.getByText('Możesz spróbować ponownie po godz. 12:35:05.')).toBeInTheDocument();
      const coolingButton = screen.getByRole('button', { name: 'Poczekaj chwilę…' });
      expect(coolingButton).toHaveAttribute('aria-disabled', 'true');
      expect(coolingButton).toHaveAttribute('aria-describedby', 'retry-note');

      fireEvent.click(coolingButton);
      fireEvent.click(coolingButton);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(delayMs - 1);
      });

      expect(screen.getByRole('button', { name: 'Poczekaj chwilę…' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(screen.getByText('Możesz spróbować ponownie po godz. 12:35:05.')).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });

      const retryButton = screen.getByRole('button', { name: 'Spróbuj ponownie' });
      expect(retryButton).toBeEnabled();
      expect(screen.queryByText(/Możesz spróbować ponownie/)).not.toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      fireEvent.click(retryButton);
      await flushMicrotasks();

      expect(screen.getByText('3,3')).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    },
  );

  it('keeps a long Retry-After cooldown in force until its deadline', async () => {
    // Only Date and timeouts are faked: the 30-second freshness tick is not
    // under test here and would flood the fake clock with timer callbacks.
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW_MS);
    const thirtyDaysInSeconds = 2_592_000;
    const fetchMock = stubFetch(async () =>
      createResponse(null, {
        status: 429,
        headers: { 'retry-after': String(thirtyDaysInSeconds) },
      }),
    );

    render(<App />);
    await flushMicrotasks();

    expect(screen.getByRole('button', { name: 'Poczekaj chwilę…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(25 * 24 * 60 * 60 * 1000);
    });

    expect(screen.getByRole('button', { name: 'Poczekaj chwilę…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5 * 24 * 60 * 60 * 1000 + 1000);
    });

    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('clears its deadline timer when the view goes away', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW_MS);
    stubFetch(async () =>
      createResponse(null, { status: 429, headers: { 'retry-after': '600' } }),
    );

    const { unmount } = render(<App />);
    await flushMicrotasks();

    expect(vi.getTimerCount()).toBeGreaterThan(0);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });

  it('reconciles an expired retry deadline when the page becomes visible again', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    const fetchMock = stubFetch(async () =>
      createResponse(null, { status: 429, headers: { 'retry-after': '60' } }),
    );

    render(<App />);
    await flushMicrotasks();
    expect(screen.getByRole('button', { name: 'Poczekaj chwilę…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    vi.setSystemTime(NOW_MS + 61_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeEnabled();
    expect(screen.queryByText(/Możesz spróbować ponownie/)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['missing', null],
    ['zero', '0'],
    ['expired', new Date(NOW_MS - 60_000).toUTCString()],
    ['invalid', 'not-a-date'],
    ['unrepresentable', String(8_640_000_000_001)],
  ])('allows immediate retry for a %s Retry-After value', async (_label, value) => {
    stubFetch(async () =>
      createResponse(null, {
        status: 429,
        headers: value === null ? {} : { 'retry-after': value },
      }),
    );

    render(<App />);
    await flushMicrotasks();

    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeEnabled();
    expect(screen.queryByText(/Możesz spróbować ponownie/)).not.toBeInTheDocument();
  });
});
