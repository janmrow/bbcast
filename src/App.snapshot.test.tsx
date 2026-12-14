import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

/**
 * Independent verification of the snapshot behaviour of the current-weather
 * overview: a successful refresh replaces the whole displayed reading, a
 * failed refresh retains the previous one untouched, and an unavailable
 * supplementary value is never presented like a zero.
 */
const NOW_MS = Date.UTC(2026, 0, 15, 11, 35);
const OBSERVED_SECONDS = Math.floor(Date.UTC(2026, 0, 15, 11, 30) / 1000);
const LATER_SECONDS = OBSERVED_SECONDS + 900;
const FIRST_LABEL = '15 stycznia 2026, 12:30';
const SECOND_LABEL = '15 stycznia 2026, 12:45';
const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const GRID_POINT = { latitude: 49.81663, longitude: 19.039642 };

interface PayloadOptions {
  temperature?: unknown;
  observedAtSeconds?: number;
  current?: Record<string, unknown>;
  units?: Record<string, unknown>;
}

function weatherPayload({
  temperature = 2.4,
  observedAtSeconds = OBSERVED_SECONDS,
  current = {},
  units = {},
}: PayloadOptions = {}): unknown {
  return {
    ...GRID_POINT,
    current_units: {
      time: 'unixtime',
      interval: 'seconds',
      temperature_2m: '°C',
      apparent_temperature: '°C',
      weather_code: 'wmo code',
      precipitation: 'mm',
      wind_speed_10m: 'km/h',
      is_day: '',
      ...units,
    },
    current: {
      time: observedAtSeconds,
      interval: 900,
      temperature_2m: temperature,
      apparent_temperature: -1.2,
      weather_code: 61,
      precipitation: 0.2,
      wind_speed_10m: 12.6,
      is_day: 1,
      ...current,
    },
  };
}

function createResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => body,
  } as unknown as Response;
}

function stubFetch(
  handler: (requestCount: number) => Promise<Response>,
): ReturnType<typeof vi.fn<typeof fetch>> {
  let requestCount = 0;
  const fetchMock = vi.fn<typeof fetch>(async () => {
    requestCount += 1;
    return handler(requestCount);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW_MS);
});

describe('a successful refresh replaces the whole displayed snapshot', () => {
  it('shows the values of the newer reading when the previous supplementaries were unavailable', async () => {
    const fetchMock = stubFetch(async (requestCount) =>
      createResponse(
        requestCount === 1
          ? weatherPayload({
              current: {
                apparent_temperature: null,
                precipitation: null,
                wind_speed_10m: null,
                weather_code: 4,
                is_day: 3,
              },
              units: {
                apparent_temperature: '°F',
                precipitation: 'inch',
                wind_speed_10m: 'm/s',
                weather_code: '',
              },
            })
          : weatherPayload({
              temperature: 4.7,
              observedAtSeconds: LATER_SECONDS,
              current: {
                apparent_temperature: 1.2,
                precipitation: 0.4,
                wind_speed_10m: 8.8,
                weather_code: 3,
                is_day: 1,
                interval: 1800,
              },
            }),
      ),
    );

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getAllByText('Brak danych')).toHaveLength(3);
    expect(screen.getByText('Brak opisu pogody')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByText('4,7')).toBeInTheDocument();
    expect(screen.getByText('1,2')).toBeInTheDocument();
    expect(screen.getByText('0,4')).toBeInTheDocument();
    expect(screen.getByText('8,8')).toBeInTheDocument();
    expect(screen.getByText('Pochmurno')).toBeInTheDocument();
    expect(screen.getByText('Suma z 30 min przed odczytem')).toBeInTheDocument();
    expect(screen.queryByText('Suma z 15 min przed odczytem')).not.toBeInTheDocument();
    expect(screen.getByText(SECOND_LABEL)).toBeInTheDocument();
    expect(screen.queryByText('Brak danych')).not.toBeInTheDocument();
    expect(screen.queryByText('Brak opisu pogody')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reports a partially available reading while a refresh is pending', async () => {
    let releaseRefresh: (() => void) | undefined;
    let requestCount = 0;
    stubFetch(async () => {
      requestCount += 1;
      if (requestCount === 1) {
        return createResponse(
          weatherPayload({ current: { apparent_temperature: null } }),
        );
      }
      return new Promise<Response>((resolve) => {
        releaseRefresh = () =>
          resolve(
            createResponse(
              weatherPayload({
                temperature: 3.1,
                current: { apparent_temperature: 1.2 },
              }),
            ),
          );
      });
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Część danych jest niedostępna');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'partial');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(screen.getByRole('status')).toHaveTextContent(
      'Część danych jest niedostępna. Odświeżanie danych…',
    );
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'loading');

    await act(async () => {
      releaseRefresh?.();
    });

    expect(await screen.findByText('3,1')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'fresh');
  });

  it('never mixes values of two different source readings', async () => {
    stubFetch(async (requestCount) =>
      createResponse(
        requestCount === 1
          ? weatherPayload({
              current: {
                apparent_temperature: -4.5,
                precipitation: 2.7,
                wind_speed_10m: 17.3,
                weather_code: 95,
                is_day: 0,
              },
            })
          : weatherPayload({
              temperature: 4.7,
              observedAtSeconds: LATER_SECONDS,
              current: {
                apparent_temperature: null,
                precipitation: 3,
                wind_speed_10m: 5,
                weather_code: 3,
                is_day: 1,
                interval: 3600,
              },
            }),
      ),
    );

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('-4,5')).toBeInTheDocument();
    expect(screen.getByText('2,7')).toBeInTheDocument();
    expect(screen.getByText('17,3')).toBeInTheDocument();
    expect(screen.getByText('Burza')).toBeInTheDocument();
    expect(screen.getByText('Suma z 15 min przed odczytem')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByText('4,7')).toBeInTheDocument();
    expect(screen.getByText('Pochmurno')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('Suma z 1 godz. przed odczytem')).toBeInTheDocument();

    // Nothing of the previous reading may survive the refresh.
    expect(screen.queryByText('-4,5')).not.toBeInTheDocument();
    expect(screen.queryByText('2,7')).not.toBeInTheDocument();
    expect(screen.queryByText('17,3')).not.toBeInTheDocument();
    expect(screen.queryByText('Burza')).not.toBeInTheDocument();
    expect(screen.queryByText('Suma z 15 min przed odczytem')).not.toBeInTheDocument();
    expect(screen.queryByText(FIRST_LABEL)).not.toBeInTheDocument();
    expect(screen.getByText(SECOND_LABEL)).toBeInTheDocument();

    // The apparent temperature became unavailable instead of keeping the old value.
    expect(screen.getAllByText('Brak danych')).toHaveLength(1);
  });
});

describe('a failed refresh retains the previous snapshot', () => {
  it('keeps the whole reading, its timestamp and its freshness', async () => {
    const fetchMock = stubFetch(async (requestCount) => {
      if (requestCount === 1) {
        return createResponse(weatherPayload());
      }
      throw new TypeError('Failed to fetch');
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć danych.',
    );
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('Słaby deszcz')).toBeInTheDocument();
    expect(screen.getByText('-1,2')).toBeInTheDocument();
    expect(screen.getByText('0,2')).toBeInTheDocument();
    expect(screen.getByText('12,6')).toBeInTheDocument();
    expect(screen.getByText('Suma z 15 min przed odczytem')).toBeInTheDocument();
    expect(screen.getByText(FIRST_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps unavailable supplementaries unavailable instead of inventing values', async () => {
    stubFetch(async (requestCount) => {
      if (requestCount === 1) {
        return createResponse(
          weatherPayload({
            current: {
              apparent_temperature: null,
              precipitation: null,
              wind_speed_10m: null,
              weather_code: 4,
              is_day: 3,
            },
            units: {
              apparent_temperature: '°F',
              precipitation: 'inch',
              wind_speed_10m: 'm/s',
              weather_code: '',
            },
          }),
        );
      }
      throw new TypeError('Failed to fetch');
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć danych.',
    );
    expect(screen.getAllByText('Brak danych')).toHaveLength(3);
    expect(screen.getByText('Brak opisu pogody')).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
    expect(screen.queryByText('mm')).not.toBeInTheDocument();
    expect(screen.queryByText('km/h')).not.toBeInTheDocument();
    expect(screen.queryByText(/Suma z/)).not.toBeInTheDocument();
    expect(screen.getByText(FIRST_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Część danych jest niedostępna');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'partial');
  });

  it('retains a stale and partially unavailable snapshot with its original timestamp', async () => {
    stubFetch(async (requestCount) => {
      if (requestCount === 1) {
        return createResponse(
          weatherPayload({
            current: {
              apparent_temperature: null,
              precipitation: null,
              wind_speed_10m: null,
              weather_code: 4,
              is_day: 3,
            },
            units: {
              apparent_temperature: '°F',
              precipitation: 'inch',
              wind_speed_10m: 'm/s',
              weather_code: '',
            },
          }),
        );
      }
      throw new TypeError('Failed to fetch');
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    vi.setSystemTime(NOW_MS + THIRTY_MINUTES_MS + 60_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć danych.',
    );
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getAllByText('Brak danych')).toHaveLength(3);
    expect(screen.getByText('Brak opisu pogody')).toBeInTheDocument();
    expect(screen.getByText(FIRST_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut.',
    );
  });

  it('does not apply any part of a rejected response', async () => {
    stubFetch(async (requestCount) =>
      createResponse(
        requestCount === 1
          ? weatherPayload()
          : {
              ...GRID_POINT,
              latitude: 52.2297,
              longitude: 21.0122,
              current_units: {
                time: 'unixtime',
                interval: 'seconds',
                temperature_2m: '°C',
                apparent_temperature: '°C',
                weather_code: 'wmo code',
                precipitation: 'mm',
                wind_speed_10m: 'km/h',
                is_day: '',
              },
              current: {
                time: LATER_SECONDS,
                interval: 900,
                temperature_2m: 9.9,
                apparent_temperature: 8.8,
                weather_code: 95,
                precipitation: 7.7,
                wind_speed_10m: 66.5,
                is_day: 1,
              },
            },
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć danych.',
    );
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.queryByText('9,9')).not.toBeInTheDocument();
    expect(screen.queryByText('8,8')).not.toBeInTheDocument();
    expect(screen.queryByText('7,7')).not.toBeInTheDocument();
    expect(screen.queryByText('66,5')).not.toBeInTheDocument();
    expect(screen.queryByText('Burza')).not.toBeInTheDocument();
    expect(screen.getByText(FIRST_LABEL)).toBeInTheDocument();
    expect(screen.queryByText(SECOND_LABEL)).not.toBeInTheDocument();
  });
});

describe('presentation of unavailable and zero values', () => {
  it('presents a zero measurement with its unit and without an absence marker', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          current: {
            apparent_temperature: 0,
            precipitation: 0,
            wind_speed_10m: 0,
            weather_code: 0,
            is_day: 0,
          },
        }),
      ),
    );

    render(<App />);

    expect(await screen.findByText('Bezchmurnie')).toBeInTheDocument();
    expect(screen.getAllByText('0')).toHaveLength(3);
    expect(screen.getAllByText('°C')).toHaveLength(2);
    expect(screen.getAllByText('mm')).toHaveLength(1);
    expect(screen.getAllByText('km/h')).toHaveLength(1);
    expect(screen.getByText('Suma z 15 min przed odczytem')).toBeInTheDocument();
    expect(screen.queryByText('Brak danych')).not.toBeInTheDocument();
    expect(screen.queryByText('Brak opisu pogody')).not.toBeInTheDocument();
  });

  it('presents an unavailable measurement as an explicit absence without a unit', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          current: {
            apparent_temperature: null,
            precipitation: null,
            wind_speed_10m: null,
            weather_code: 4,
            is_day: 3,
          },
          units: {
            apparent_temperature: '°F',
            precipitation: 'inch',
            wind_speed_10m: 'm/s',
            weather_code: '',
          },
        }),
      ),
    );

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getAllByText('Brak danych')).toHaveLength(3);
    expect(screen.getAllByText('°C')).toHaveLength(1);
    expect(screen.queryByText('mm')).not.toBeInTheDocument();
    expect(screen.queryByText('km/h')).not.toBeInTheDocument();
    expect(screen.queryByText(/Suma z/)).not.toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('takes the precipitation reporting interval from the response', async () => {
    stubFetch(async () =>
      createResponse(weatherPayload({ current: { interval: 3600 } })),
    );

    render(<App />);

    expect(await screen.findByText('Suma z 1 godz. przed odczytem')).toBeInTheDocument();
    expect(screen.queryByText('Suma z 15 min przed odczytem')).not.toBeInTheDocument();
  });

  it('omits the reporting interval when the precipitation amount is unavailable', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          current: { precipitation: null, interval: 900 },
          units: { precipitation: 'inch' },
        }),
      ),
    );

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.queryByText(/Suma z/)).not.toBeInTheDocument();
    expect(screen.getAllByText('Brak danych')).toHaveLength(1);
  });
});

describe('the condition is readable text next to a decorative icon', () => {
  it('exposes the Polish description as text and hides the icon from assistive technology', async () => {
    stubFetch(async () => createResponse(weatherPayload()));

    const { container } = render(<App />);

    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();

    const description = screen.getByText('Słaby deszcz');
    expect(description.textContent).toBe('Słaby deszcz');
    expect(description).not.toHaveAttribute('aria-hidden');
    expect(description.closest('p')).not.toHaveAttribute('aria-hidden');

    const icon = container.querySelector('svg.weather-icon');
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveAttribute('focusable', 'false');
    expect(icon?.textContent).toBe('');
    expect(icon?.querySelector('title')).toBeNull();
  });

  it('shows no icon and no clear-sky wording when the weather code is unavailable', async () => {
    stubFetch(async () =>
      createResponse(weatherPayload({ current: { weather_code: 4 }, units: { weather_code: '' } })),
    );

    const { container } = render(<App />);

    expect(await screen.findByText('Brak opisu pogody')).toBeInTheDocument();
    expect(container.querySelector('svg.weather-icon')).toBeNull();
    expect(screen.queryByText('Bezchmurnie')).not.toBeInTheDocument();
  });
});
