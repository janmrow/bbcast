import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { expectMeasurement, expectSharedCondition } from './test/dom';
import { createResponse, stubFetch } from './test/http';
import {
  FIXED_NOW_MS as NOW_MS,
  OBSERVED_UNIX_SECONDS as OBSERVED_SECONDS,
  weatherPayload,
} from './test/weatherFixtures';

const LATER_SECONDS = OBSERVED_SECONDS + 900;
const FIRST_LABEL = '12:30';
const SECOND_LABEL = '12:45';
const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;

async function flushFakeTimerWork(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW_MS);
});

describe('refresh lifecycle', () => {
  it('keeps focus on the refresh control and ignores duplicate activation while busy', async () => {
    let resolveRefresh!: (response: Response) => void;
    const { fetchMock } = stubFetch((_input, _init, callCount) => {
      if (callCount === 1) {
        return Promise.resolve(createResponse(weatherPayload()));
      }
      return new Promise<Response>((resolve) => {
        resolveRefresh = resolve;
      });
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    const button = screen.getByRole('button', { name: 'Odśwież dane' });
    button.focus();
    fireEvent.click(button);

    const busyButton = screen.getByRole('button', { name: 'Odśwież dane' });
    expect(busyButton).toBeEnabled();
    expect(busyButton).not.toHaveAttribute('disabled');
    expect(busyButton).toHaveAttribute('aria-disabled', 'true');
    expect(busyButton).toHaveAttribute('aria-busy', 'true');
    expect(busyButton).toHaveAttribute('data-busy', 'true');
    expect(busyButton).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'fresh');
    expect(screen.getByText('Odświeżanie danych…')).toHaveAttribute('aria-live', 'polite');

    fireEvent.click(busyButton);
    fireEvent.click(busyButton);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await act(async () => {
      resolveRefresh(
        createResponse(weatherPayload({ current: { temperature_2m: 3.1 } })),
      );
    });

    expect(await screen.findByText('3,1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveFocus();
    expect(screen.queryByText('Odświeżanie danych…')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retains the whole previous reading and shows a muted notice when a refresh fails', async () => {
    const { fetchMock } = stubFetch(async (_input, _init, callCount) => {
      if (callCount === 1) {
        return createResponse(weatherPayload());
      }
      throw new TypeError('Failed to fetch');
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Nie udało się odświeżyć.');
    expect(alert).toHaveTextContent('Nie udało się połączyć z Open-Meteo.');
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByText(FIRST_LABEL)).toBeInTheDocument();
    expect(screen.getByText('Słaby deszcz')).toBeInTheDocument();
    expectMeasurement('Odczuwalna', /^-1,2° Celsjusza$/);
    expectSharedCondition('12:15–12:30', 'Słaby deszcz', /0,2\s*mm/);
    expectMeasurement('Wiatr', /^12,6\s*km\/h$/);
    expect(screen.getByRole('status')).toHaveTextContent('');
    // A retained reading after a failed refresh must not read like a success.
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'muted');
    const refreshButton = screen.getByRole('button', { name: 'Odśwież dane' });
    expect(refreshButton).toHaveAttribute('aria-disabled', 'false');
    expect(refreshButton).toHaveAttribute('aria-busy', 'false');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps the failure notice and retained reading visible while retrying', async () => {
    let resolveRetry!: (response: Response) => void;
    const { fetchMock } = stubFetch((_input, _init, callCount) => {
      if (callCount === 1) {
        return Promise.resolve(createResponse(weatherPayload()));
      }
      if (callCount === 2) {
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      return new Promise<Response>((resolve) => {
        resolveRetry = resolve;
      });
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Nie udało się odświeżyć.');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(screen.getByRole('alert')).toBe(alert);
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'muted');
    expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    await act(async () => {
      resolveRetry(
        createResponse(weatherPayload({ current: { temperature_2m: 3.2 } })),
      );
    });

    expect(await screen.findByText('3,2')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'fresh');
    const refreshButton = screen.getByRole('button', { name: 'Odśwież dane' });
    expect(refreshButton).toHaveAttribute('aria-disabled', 'false');
    expect(refreshButton).toHaveAttribute('aria-busy', 'false');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('keeps unavailable supplementaries unavailable instead of inventing values after a failed refresh', async () => {
    stubFetch(async (_input, _init, callCount) => {
      if (callCount === 1) {
        return createResponse(
          weatherPayload({
            current: {
              apparent_temperature: null,
              precipitation: null,
              wind_speed_10m: null,
              weather_code: 4,
              is_day: 3,
            },
            currentUnits: {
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

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć.',
    );
    expect(screen.getAllByText('Brak danych')).toHaveLength(3);
    expect(screen.getByText('Brak opisu pogody')).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
    expect(screen.queryByText('mm')).not.toBeInTheDocument();
    expect(screen.queryByText('km/h')).not.toBeInTheDocument();
    expect(
      within(document.querySelector('.current-column') as HTMLElement).queryByText(
        /opis dotyczy/,
      ),
    ).not.toBeInTheDocument();
    expect(screen.getByText(FIRST_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Część odczytu jest niedostępna');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'partial');
  });

  it('retains a stale and partially unavailable snapshot with its original timestamp after a failed refresh', async () => {
    stubFetch(async (_input, _init, callCount) => {
      if (callCount === 1) {
        return createResponse(
          weatherPayload({
            current: {
              apparent_temperature: null,
              precipitation: null,
              wind_speed_10m: null,
              weather_code: 4,
              is_day: 3,
            },
            currentUnits: {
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
      'Dane sprzed ponad 30 min',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć.',
    );
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getAllByText('Brak danych')).toHaveLength(3);
    expect(screen.getByText('Brak opisu pogody')).toBeInTheDocument();
    expect(screen.getByText(FIRST_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );
  });

  it('does not apply any part of a rejected refresh response', async () => {
    stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
          ? weatherPayload()
          : weatherPayload({
              latitude: 52.2297,
              longitude: 21.0122,
              current: {
                time: LATER_SECONDS,
                temperature_2m: 9.9,
                apparent_temperature: 8.8,
                weather_code: 95,
                precipitation: 7.7,
                wind_speed_10m: 66.5,
              },
            }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć.',
    );
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.queryByText('9,9')).not.toBeInTheDocument();
    expect(screen.queryByText('8,8')).not.toBeInTheDocument();
    expect(screen.queryByText('7,7')).not.toBeInTheDocument();
    expect(screen.queryByText('66,5')).not.toBeInTheDocument();
    expect(screen.queryByText('Burza')).not.toBeInTheDocument();
    expect(screen.getByText(FIRST_LABEL)).toBeInTheDocument();
    expect(screen.queryByText(SECOND_LABEL)).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'muted');
  });
});

describe('snapshot replacement', () => {
  it('replaces the whole snapshot when a newer reading has unavailable supplementaries', async () => {
    stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
          ? weatherPayload({
              current: {
                apparent_temperature: -4.5,
                weather_code: 95,
                precipitation: 2.7,
                wind_speed_10m: 17.3,
                is_day: 0,
              },
            })
          : weatherPayload({
              current: {
                temperature_2m: 3.1,
                time: LATER_SECONDS,
                apparent_temperature: null,
                weather_code: null,
                precipitation: null,
                wind_speed_10m: null,
                is_day: null,
              },
            }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('Burza')).toBeInTheDocument();
    expectMeasurement('Odczuwalna', /^-4,5° Celsjusza$/);
    expectSharedCondition('12:15–12:30', 'Burza', /2,7\s*mm/);
    expectMeasurement('Wiatr', /^17,3\s*km\/h$/);

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(await screen.findByText('3,1')).toBeInTheDocument();
    expect(screen.getByText(SECOND_LABEL)).toBeInTheDocument();
    expect(screen.queryByText('Burza')).not.toBeInTheDocument();
    expect(screen.queryByText('-4,5°')).not.toBeInTheDocument();
    expect(screen.queryByText('2,7')).not.toBeInTheDocument();
    expect(screen.queryByText('17,3')).not.toBeInTheDocument();
    expect(screen.getByText('Brak opisu pogody')).toBeInTheDocument();
    expect(screen.getAllByText('Brak danych')).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('Część odczytu jest niedostępna');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'partial');
  });

  it('shows complete values when a newer reading replaces an unavailable previous snapshot', async () => {
    const { fetchMock } = stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
          ? weatherPayload({
              current: {
                apparent_temperature: null,
                precipitation: null,
                wind_speed_10m: null,
                weather_code: 4,
                is_day: 3,
              },
              currentUnits: {
                apparent_temperature: '°F',
                precipitation: 'inch',
                wind_speed_10m: 'm/s',
                weather_code: '',
              },
            })
          : weatherPayload({
              current: {
                temperature_2m: 4.7,
                time: LATER_SECONDS,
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

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(await screen.findByText('4,7')).toBeInTheDocument();
    expectMeasurement('Odczuwalna', /^1,2° Celsjusza$/);
    expectMeasurement('Opady', /^0,4\s*mm, okres 12:15–12:45$/);
    expectMeasurement('Wiatr', /^8,8\s*km\/h$/);
    expect(screen.getByText('Pochmurno')).toBeInTheDocument();
    expect(screen.queryByText(/12:15–12:30/)).not.toBeInTheDocument();
    expect(screen.getByText(SECOND_LABEL)).toBeInTheDocument();
    expect(screen.queryByText(FIRST_LABEL)).not.toBeInTheDocument();
    expect(screen.queryByText('Brak danych')).not.toBeInTheDocument();
    expect(screen.queryByText('Brak opisu pogody')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'fresh');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('never mixes values from two different source readings', async () => {
    stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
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
              current: {
                temperature_2m: 4.7,
                time: LATER_SECONDS,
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
    expect(screen.getByText('-4,5°')).toBeInTheDocument();
    expect(screen.getByText('2,7')).toBeInTheDocument();
    expect(screen.getByText('17,3')).toBeInTheDocument();
    expect(screen.getByText('Burza')).toBeInTheDocument();
    expectSharedCondition('12:15–12:30', 'Burza', /2,7\s*mm/);

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(await screen.findByText('4,7')).toBeInTheDocument();
    expect(screen.getByText('Pochmurno')).toBeInTheDocument();
    expectMeasurement('Odczuwalna', /^Brak danych$/);
    expectMeasurement('Opady', /^3\s*mm, okres 11:45–12:45$/);
    expectMeasurement('Wiatr', /^5\s*km\/h$/);

    // Nothing of the previous reading may survive the refresh.
    expect(screen.queryByText('-4,5°')).not.toBeInTheDocument();
    expect(screen.queryByText('2,7')).not.toBeInTheDocument();
    expect(screen.queryByText('17,3')).not.toBeInTheDocument();
    expect(screen.queryByText('Burza')).not.toBeInTheDocument();
    expect(screen.queryByText(/12:15–12:30/)).not.toBeInTheDocument();
    expect(screen.queryByText(FIRST_LABEL)).not.toBeInTheDocument();
    expect(screen.getByText(SECOND_LABEL)).toBeInTheDocument();
    expect(screen.getAllByText('Brak danych')).toHaveLength(1);
  });
});

describe('request timeouts', () => {
  it('times out a request that does not complete within 10 seconds', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW_MS);
    let aborted = false;
    stubFetch((_input, init) =>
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

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Pobieranie danych trwało zbyt długo',
    );
    expect(screen.queryByText('°C')).not.toBeInTheDocument();
    expect(aborted).toBe(true);
    const refreshButton = screen.getByRole('button', { name: 'Odśwież dane' });
    expect(refreshButton).toHaveAttribute('aria-disabled', 'false');
    expect(refreshButton).toHaveAttribute('aria-busy', 'false');
  });

  it('does not stay busy if a request resolves after its timeout abort', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW_MS);
    const { fetchMock } = stubFetch((_input, init, callCount) =>
      callCount === 1
        ? new Promise<Response>((resolve) => {
            init?.signal?.addEventListener('abort', () => {
              resolve(createResponse(weatherPayload()));
            });
          })
        : Promise.resolve(
            createResponse(weatherPayload({ current: { temperature_2m: 3.1 } })),
          ),
    );

    render(<App />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Pobieranie danych trwało zbyt długo',
    );
    expect(screen.queryByText('2,4')).not.toBeInTheDocument();
    const refreshButton = screen.getByRole('button', { name: 'Odśwież dane' });
    expect(refreshButton).toHaveAttribute('aria-disabled', 'false');
    expect(refreshButton).toHaveAttribute('aria-busy', 'false');

    fireEvent.click(refreshButton);
    await flushFakeTimerWork();

    expect(screen.getByText('3,1')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('times out while a response body is still being processed', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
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

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Pobieranie danych trwało zbyt długo',
    );
    expect(screen.queryByText('°C')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Brak aktualnych danych');
  });

  it('keeps the last valid reading and a muted failure notice after a timed-out refresh', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW_MS);
    const { fetchMock } = stubFetch((_input, init, callCount) => {
      if (callCount === 1) {
        return Promise.resolve(createResponse(weatherPayload()));
      }
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });

    render(<App />);
    await flushFakeTimerWork();
    expect(screen.getByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Pobieranie danych trwało zbyt długo',
    );
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByText(FIRST_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'muted');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
