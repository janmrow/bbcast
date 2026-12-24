import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { createResponse, stubFetch } from './test/http';
import {
  FIXED_NOW_MS as NOW_MS,
  OBSERVED_UNIX_SECONDS,
  weatherPayload,
} from './test/weatherFixtures';

// Independent product contract: temporary confirmation feedback clears after
// about four seconds.
const FEEDBACK_LIFETIME_MS = 4_000;

const HOUR_12_WARSAW = Math.floor(Date.UTC(2026, 0, 15, 11, 0) / 1000);
const HOUR_13_WARSAW = HOUR_12_WARSAW + 3600;
const HOUR_14_WARSAW = HOUR_13_WARSAW + 3600;

interface SeriesPoint {
  at: number;
  probability: number;
  temperature: number;
}

function hourlySeries(points: readonly SeriesPoint[]) {
  return {
    time: points.map((point) => point.at),
    temperature_2m: points.map((point) => point.temperature),
    apparent_temperature: points.map(() => 0),
    weather_code: points.map(() => 3),
    precipitation_probability: points.map((point) => point.probability),
    precipitation: points.map(() => 0),
    wind_speed_10m: points.map(() => 10),
    wind_gusts_10m: points.map(() => 18),
    is_day: points.map(() => 1),
  };
}

function hourly(probability: number, temperature = 2.8) {
  return hourlySeries([
    { at: HOUR_13_WARSAW, probability, temperature },
    { at: HOUR_14_WARSAW, probability, temperature },
  ]);
}

function feedbackRegion(): HTMLElement {
  const region = document.querySelector('.refresh-feedback');
  if (!(region instanceof HTMLElement)) {
    throw new Error('Missing refresh feedback region');
  }
  return region;
}

function feedbackText(): string {
  return feedbackRegion().textContent ?? '';
}

function liveText(): string {
  const region = document.querySelector('.refresh-feedback[aria-live="polite"]');
  expect(region).not.toBeNull();
  return region?.textContent ?? '';
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW_MS);
});

describe('manual refresh feedback', () => {
  it('does not show feedback on initial load', async () => {
    stubFetch(async () => createResponse(weatherPayload({ hourly: hourly(10) })));

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(feedbackText()).toBe('');
    expect(liveText()).toBe('');
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('confirms an identical refresh neutrally without claiming the timestamp or freshness changed', async () => {
    const { fetchMock } = stubFetch(async () =>
      createResponse(weatherPayload({ hourly: hourly(10) })),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const observedBefore = screen.getByText('12:30');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(
      await screen.findByText('Sprawdzono dane.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();
    expect(feedbackText()).toBe('Sprawdzono dane.');
    expect(liveText()).toBe('Sprawdzono dane.');
    expect(observedBefore).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.queryByText('Pobrano nowszy odczyt.')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reports a newer source reading and updates the source timestamp', async () => {
    stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
          ? weatherPayload({ hourly: hourly(10) })
          : weatherPayload({
              current: {
                time: OBSERVED_UNIX_SECONDS + 180,
                temperature_2m: 3.1,
              },
              hourly: hourly(10, 3.4),
            }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(
      await screen.findByText('Pobrano nowszy odczyt.', { selector: '.refresh-feedback' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('12:33')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(liveText()).toBe('Pobrano nowszy odczyt.');
  });

  it('updates the visible forecast with an unchanged source timestamp and reports a neutral check', async () => {
    stubFetch(async (_input, _init, callCount) =>
      createResponse(
        weatherPayload({
          hourly: callCount === 1 ? hourly(10) : hourly(70, 6.2),
        }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(
      await screen.findByText('Sprawdzono dane.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('12:30')).toBeInTheDocument();
    const firstRow = screen.getAllByRole('listitem')[0];
    expect(firstRow).toHaveTextContent(/Temperatura\s*6,2\s*°C/);
    expect(firstRow).toHaveTextContent(/Szansa opadów\s*70\s*%/);
    expect(screen.queryByText('Pobrano nowszy odczyt.')).not.toBeInTheDocument();
    expect(screen.queryByText('Zaktualizowano prognozę.')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('updates visible current and forecast values with an unchanged source timestamp and reports a neutral check', async () => {
    stubFetch(async (_input, _init, callCount) =>
      createResponse(
        weatherPayload({
          current: callCount === 1 ? {} : { apparent_temperature: -3.5 },
          hourly: callCount === 1 ? hourly(10) : hourly(70, 6.2),
        }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(
      await screen.findByText('Sprawdzono dane.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('12:30')).toBeInTheDocument();
    expect(screen.getByText('-3,5°')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent(/6,2\s*°/);
    expect(screen.queryByText('Pobrano nowszy odczyt.')).not.toBeInTheDocument();
    expect(liveText()).toBe('Sprawdzono dane.');
  });

  it('uses neutral feedback when a same-timestamp refresh removes and then restores the forecast', async () => {
    const { fetchMock } = stubFetch(async (_input, _init, callCount) => {
      if (callCount === 1) {
        return createResponse(weatherPayload({ hourly: hourly(10) }));
      }
      if (callCount === 2) {
        return createResponse(weatherPayload({ hourly: null }));
      }
      return createResponse(weatherPayload({ hourly: hourly(70, 6.2) }));
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(
      await screen.findByText('Prognoza jest chwilowo niedostępna.'),
    ).toBeInTheDocument();
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('12:30')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(feedbackText()).toBe('Sprawdzono dane.');
    expect(screen.queryByText('Zaktualizowano prognozę.')).not.toBeInTheDocument();
    expect(screen.queryByText('Pobrano nowszy odczyt.')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });
    const restoredRows = screen.getAllByRole('listitem');
    expect(restoredRows[0]).toHaveTextContent(/6,2\s*°/);
    expect(screen.queryByText('Prognoza jest chwilowo niedostępna.')).not.toBeInTheDocument();
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('12:30')).toBeInTheDocument();
    expect(feedbackText()).toBe('Sprawdzono dane.');
    expect(screen.queryByText('Pobrano nowszy odczyt.')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('ignores changes to expired forecast points when confirming the result', async () => {
    const { fetchMock } = stubFetch(async (_input, _init, callCount) =>
      createResponse(
        weatherPayload({
          hourly: hourlySeries([
            {
              at: HOUR_12_WARSAW,
              probability: 10,
              temperature: callCount === 1 ? 1 : 15,
            },
            { at: HOUR_13_WARSAW, probability: 10, temperature: 2.8 },
            { at: HOUR_14_WARSAW, probability: 10, temperature: 2.8 },
          ]),
        }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const visibleRowsBefore = screen
      .getAllByRole('listitem')
      .map((row) => row.textContent);
    const outlookBefore = document.querySelector('.outlook-text')?.textContent;

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(
      await screen.findByText('Sprawdzono dane.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual(
      visibleRowsBefore,
    );
    expect(document.querySelector('.outlook-text')?.textContent).toBe(outlookBefore);
    expect(screen.queryByText('15')).not.toBeInTheDocument();
    expect(screen.queryByText('Zaktualizowano prognozę.')).not.toBeInTheDocument();
    expect(screen.getByText('12:30')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('shows the scoped expiry message when a same-timestamp refresh returns only expired forecast points', async () => {
    stubFetch(async (_input, _init, callCount) =>
      createResponse(
        weatherPayload({
          hourly:
            callCount === 1
              ? hourly(10)
              : hourlySeries([
                  { at: HOUR_12_WARSAW, probability: 10, temperature: 1 },
                ]),
        }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(
      await screen.findByText(
        /Czas podanych godzin już minął\. Odśwież dane, aby zobaczyć prognozę/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('12:30')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(feedbackText()).toBe('Sprawdzono dane.');
    expect(screen.queryByText('Zaktualizowano prognozę.')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('clears prior feedback while checking, reports partial failure truthfully, then reports the retry outcome', async () => {
    let resolveRetry: ((response: Response) => void) | undefined;
    stubFetch((_input, _init, callCount) => {
      if (callCount === 1) {
        return Promise.resolve(createResponse(weatherPayload({ hourly: hourly(10) })));
      }
      if (callCount === 2) {
        return Promise.resolve(createResponse(weatherPayload({ hourly: hourly(10) })));
      }
      if (callCount === 3) {
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      return new Promise<Response>((resolve) => {
        resolveRetry = resolve;
      });
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    expect(
      await screen.findByText('Sprawdzono dane.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(feedbackText()).toBe('');
    expect(screen.getByText('Odświeżanie danych…')).toHaveAttribute(
      'aria-live',
      'polite',
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć.',
    );
    expect(feedbackText()).toBe('Odświeżono część danych.');
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByText('Odświeżanie danych…')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute(
      'aria-busy',
      'true',
    );

    await act(async () => {
      resolveRetry?.(
        createResponse(weatherPayload({ hourly: hourly(10) })),
      );
    });

    expect(
      await screen.findByText('Sprawdzono dane.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('keeps freshness separate from a successful check that returned the same stale reading', async () => {
    const staleObservedSeconds = OBSERVED_UNIX_SECONDS - 31 * 60;
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          current: { time: staleObservedSeconds },
          hourly: hourly(10),
        }),
      ),
    );

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(
      await screen.findByText('Sprawdzono dane.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');
    expect(screen.getByText('11:59')).toBeInTheDocument();
  });

  it('clears neutral success feedback after about four seconds while keeping a stale warning', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW_MS);
    const staleObservedSeconds = OBSERVED_UNIX_SECONDS - 31 * 60;
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          current: { time: staleObservedSeconds },
          hourly: hourly(10),
        }),
      ),
    );

    render(<App />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane sprzed ponad 30 min');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(feedbackText()).toBe('Sprawdzono dane.');
    expect(liveText()).toBe('Sprawdzono dane.');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(FEEDBACK_LIFETIME_MS - 1);
    });
    expect(feedbackText()).toBe('Sprawdzono dane.');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(feedbackText()).toBe('');
    expect(liveText()).toBe('');
    expect(screen.getByRole('status')).toHaveTextContent('Dane sprzed ponad 30 min');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');
    const refreshButton = screen.getByRole('button', { name: 'Odśwież dane' });
    expect(refreshButton).toHaveAttribute('aria-disabled', 'false');
    expect(refreshButton).toHaveAttribute('aria-busy', 'false');
  });

  it('clears newer-reading feedback after about four seconds', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW_MS);
    stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
          ? weatherPayload({ hourly: hourly(10) })
          : weatherPayload({
              current: {
                time: OBSERVED_UNIX_SECONDS + 180,
                temperature_2m: 3.1,
              },
              hourly: hourly(10, 3.4),
            }),
      ),
    );

    render(<App />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(feedbackText()).toBe('Pobrano nowszy odczyt.');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(FEEDBACK_LIFETIME_MS - 1);
    });
    expect(feedbackText()).toBe('Pobrano nowszy odczyt.');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(feedbackText()).toBe('');
    expect(screen.getByText('12:33')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('never lets an earlier success timer clear a later identical success', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW_MS);
    const { fetchMock } = stubFetch(async () =>
      createResponse(weatherPayload({ hourly: hourly(10) })),
    );

    render(<App />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(feedbackText()).toBe('Sprawdzono dane.');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(feedbackText()).toBe('Sprawdzono dane.');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(feedbackText()).toBe('Sprawdzono dane.');

    // The first timer would have fired 2 s after the second success.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(feedbackText()).toBe('Sprawdzono dane.');
    expect(liveText()).toBe('Sprawdzono dane.');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_999);
    });
    expect(feedbackText()).toBe('Sprawdzono dane.');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(feedbackText()).toBe('');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('supersedes a prior success notice when a new refresh starts and cleans up on unmount', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW_MS);
    let resolveSecond: ((response: Response) => void) | undefined;
    stubFetch((_input, _init, callCount) => {
      if (callCount <= 2) {
        return Promise.resolve(createResponse(weatherPayload({ hourly: hourly(10) })));
      }
      return new Promise<Response>((resolve) => {
        resolveSecond = resolve;
      });
    });

    const { unmount } = render(<App />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(feedbackText()).toBe('Sprawdzono dane.');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    expect(feedbackText()).toBe('');
    await act(async () => {
      resolveSecond?.(createResponse(weatherPayload({ hourly: hourly(10) })));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(feedbackText()).toBe('Sprawdzono dane.');
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps failure and rate-limit information after the success notice lifetime', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW_MS);
    stubFetch(async (_input, _init, callCount) => {
      if (callCount <= 2) {
        return createResponse(weatherPayload({ hourly: hourly(10) }));
      }
      if (callCount === 3) {
        throw new TypeError('Failed to fetch');
      }
      return createResponse(null, { status: 429, headers: { 'retry-after': '300' } });
    });

    render(<App />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    // Establish the precondition: a success notice is shown and its lifetime
    // actually elapses before failure and rate-limit states are checked.
    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(feedbackText()).toBe('Sprawdzono dane.');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(FEEDBACK_LIFETIME_MS);
    });
    expect(feedbackText()).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się odświeżyć.');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(FEEDBACK_LIFETIME_MS);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się odświeżyć.');
    expect(screen.getByRole('alert')).toHaveTextContent('Widzisz ostatnie dostępne dane.');
    expect(feedbackText()).toBe('');
    expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się odświeżyć.');
    expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
    expect(screen.getByText(/Możesz spróbować ponownie/)).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(FEEDBACK_LIFETIME_MS);
    });
    expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
    expect(screen.getByText(/Możesz spróbować ponownie/)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się odświeżyć.');
    expect(feedbackText()).toBe('');
  });
});
