import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { expectSharedCondition } from './test/dom';
import { createResponse, stubFetch } from './test/http';
import {
  FIXED_NOW_MS as NOW_MS,
  OBSERVED_UNIX_SECONDS as OBSERVED_SECONDS,
  weatherPayload,
} from './test/weatherFixtures';

const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const STALE_SOURCE_SECONDS = OBSERVED_SECONDS - Math.floor(THIRTY_MINUTES_MS / 1000) - 60;
const STALE_LABEL = '11:59';

async function flushFakeTimerWork(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW_MS);
});

describe('freshness from the source timestamp', () => {
  it('marks data stale as time passes and never polls the provider', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    await flushFakeTimerWork();

    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(THIRTY_MINUTES_MS);
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Continuous multi-cycle execution: recurring timers fire repeatedly rather
    // than once per jump, so a delayed polling defect cannot hide behind its
    // first timer cycle or a single fast-forward-like jump.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000);
    });

    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps a reading fresh at exactly 30 minutes and marks it stale immediately afterwards', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    const exactlyThirtyMinutesOld = Math.floor((NOW_MS - THIRTY_MINUTES_MS) / 1000);
    const { fetchMock } = stubFetch(async () =>
      createResponse(weatherPayload({ current: { time: exactlyThirtyMinutesOld } })),
    );

    render(<App />);
    await flushFakeTimerWork();

    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');

    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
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
      resolveFetch(
        createResponse(weatherPayload({ current: { time: observedAtSeconds } })),
      );
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );
  });

  it('recomputes freshness when the page becomes visible again', async () => {
    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');

    vi.setSystemTime(NOW_MS + THIRTY_MINUTES_MS + 60_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('marks an already old source reading as stale on load', async () => {
    stubFetch(async () =>
      createResponse(weatherPayload({ current: { time: STALE_SOURCE_SECONDS } })),
    );

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );
  });

  it('keeps a stale reading clearly marked while a refresh is pending', async () => {
    let resolveRefresh!: (response: Response) => void;
    stubFetch((_input, _init, callCount) => {
      if (callCount === 1) {
        return Promise.resolve(
          createResponse(weatherPayload({ current: { time: STALE_SOURCE_SECONDS } })),
        );
      }
      return new Promise<Response>((resolve) => {
        resolveRefresh = resolve;
      });
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');
    expect(screen.getByText('2,4')).toBeInTheDocument();
    // A stale reading keeps the reporting window of its own source reading.
    expectSharedCondition('11:44–11:59', 'Słaby deszcz', /0,2\s*mm/);

    await act(async () => {
      resolveRefresh(
        createResponse(weatherPayload({ current: { temperature_2m: 3.2 } })),
      );
    });

    expect(await screen.findByText('3,2')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('reports the freshness of the reading a successful refresh actually received', async () => {
    stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
          ? weatherPayload()
          : weatherPayload({
              current: { temperature_2m: 3.2, time: STALE_SOURCE_SECONDS },
            }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(await screen.findByText('3,2')).toBeInTheDocument();
    expect(screen.getByText(STALE_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );
    expect(screen.getByRole('status')).not.toHaveTextContent('Odświeżanie');
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  it('marks the displayed reading stale if it ages during an active refresh', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    const nearlyStale = Math.floor((NOW_MS - THIRTY_MINUTES_MS + 2_000) / 1000);
    let resolveRefresh!: (response: Response) => void;
    stubFetch((_input, _init, callCount) => {
      if (callCount === 1) {
        return Promise.resolve(
          createResponse(weatherPayload({ current: { time: nearlyStale } })),
        );
      }
      return new Promise<Response>((resolve) => {
        resolveRefresh = resolve;
      });
    });

    render(<App />);
    await flushFakeTimerWork();
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');

    await act(async () => {
      resolveRefresh(
        createResponse(weatherPayload({ current: { temperature_2m: 2.8 } })),
      );
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByText('2,8')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });
});

describe('Retry-After cooldown', () => {
  it.each([
    ['delta-seconds', NOW_MS, '5', 5_000],
    ['HTTP-date', NOW_MS, new Date(NOW_MS + 5_000).toUTCString(), 5_000],
    [
      'HTTP-date received between whole seconds',
      NOW_MS + 900,
      new Date(NOW_MS + 5_000).toUTCString(),
      4_100,
    ],
  ] as ReadonlyArray<[string, number, string, number]>)(
    'keeps the weather request paused until the %s deadline and releases it exactly',
    async (_label, nowMs, value, delayMs) => {
      vi.useFakeTimers();
      vi.setSystemTime(nowMs);
      const { fetchMock } = stubFetch(async (_input, _init, callCount) =>
        createResponse(
          callCount === 1
            ? null
            : weatherPayload({ current: { temperature_2m: 3.3 } }),
          callCount === 1 ? { status: 429, headers: { 'retry-after': value } } : {},
        ),
      );

      render(<App />);
      await flushFakeTimerWork();

      expect(screen.getByRole('alert')).toHaveTextContent(
        'Open-Meteo ogranicza liczbę zapytań',
      );
      expect(screen.getByText('Możesz spróbować ponownie po godz. 12:35:05.')).toBeInTheDocument();
      const coolingButton = screen.getByRole('button', { name: 'Odśwież dane' });
      expect(coolingButton).toHaveAttribute('aria-disabled', 'false');
      expect(coolingButton).toHaveAttribute(
        'aria-describedby',
        'refresh-scope retry-note',
      );

      fireEvent.click(coolingButton);
      fireEvent.click(coolingButton);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(delayMs - 1);
      });

      expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute(
        'aria-disabled',
        'false',
      );
      expect(screen.getByText('Możesz spróbować ponownie po godz. 12:35:05.')).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });

      const retryButton = screen.getByRole('button', { name: 'Odśwież dane' });
      expect(retryButton).toHaveAttribute('aria-disabled', 'false');
      expect(retryButton).toHaveAttribute('aria-busy', 'false');
      expect(screen.queryByText(/Możesz spróbować ponownie/)).not.toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      fireEvent.click(retryButton);
      await flushFakeTimerWork();

      expect(screen.getByText('3,3')).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    },
  );

  it('shows a retry cooldown on a failed refresh while retaining the reading', async () => {
    const { fetchMock } = stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
          ? weatherPayload()
          : null,
        callCount === 1
          ? {}
          : { status: 429, headers: { 'retry-after': '60' } },
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Nie udało się odświeżyć.');
    expect(alert).toHaveTextContent('Open-Meteo ogranicza liczbę zapytań');
    expect(alert).toHaveTextContent('Możesz spróbować ponownie po godz. 12:36:00.');
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'muted');

    const coolingButton = screen.getByRole('button', { name: 'Odśwież dane' });
    expect(coolingButton).toHaveAttribute('aria-disabled', 'false');
    expect(coolingButton).toHaveAttribute(
      'aria-describedby',
      'refresh-scope retry-note',
    );
    expect(screen.getByText('Możesz spróbować ponownie po godz. 12:36:00.')).toHaveAttribute(
      'id',
      'retry-note',
    );

    fireEvent.click(coolingButton);
    await flushFakeTimerWork();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    vi.setSystemTime(NOW_MS + 61_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    const releasedButton = screen.getByRole('button', { name: 'Odśwież dane' });
    expect(releasedButton).toHaveAttribute('aria-disabled', 'false');
    expect(releasedButton).toHaveAttribute('aria-busy', 'false');
    expect(screen.queryByText(/Możesz spróbować ponownie/)).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fireEvent.click(releasedButton);
    await flushFakeTimerWork();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('keeps a long Retry-After cooldown in force until its deadline', async () => {
    // Only Date and timeouts are faked: the 30-second freshness tick is not
    // under test here and would flood the fake clock with timer callbacks.
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW_MS);
    const thirtyDaysInSeconds = 2_592_000;
    const { fetchMock } = stubFetch(async () =>
      createResponse(null, {
        status: 429,
        headers: { 'retry-after': String(thirtyDaysInSeconds) },
      }),
    );

    render(<App />);
    await flushFakeTimerWork();

    expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
    expect(
      screen.getByText('Możesz spróbować ponownie po godz. 12:35:00.'),
    ).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(25 * 24 * 60 * 60 * 1000);
    });

    expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
    expect(
      screen.getByText(/Możesz spróbować ponownie po godz\./),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5 * 24 * 60 * 60 * 1000 + 1000);
    });

    const releasedButton = screen.getByRole('button', { name: 'Odśwież dane' });
    expect(releasedButton).toHaveAttribute('aria-disabled', 'false');
    expect(releasedButton).toHaveAttribute('aria-busy', 'false');
    expect(screen.queryByText(/Możesz spróbować ponownie/)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(releasedButton);
    await flushFakeTimerWork();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('clears its deadline timer when the view goes away', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW_MS);
    stubFetch(async () =>
      createResponse(null, { status: 429, headers: { 'retry-after': '600' } }),
    );

    const { unmount } = render(<App />);
    await flushFakeTimerWork();

    expect(vi.getTimerCount()).toBeGreaterThan(0);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });

  it('reconciles the retry deadline when the page becomes visible before and after expiry', async () => {
    const { fetchMock } = stubFetch(async () =>
      createResponse(null, { status: 429, headers: { 'retry-after': '60' } }),
    );

    render(<App />);
    expect(await screen.findByText('Nie udało się pobrać danych')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
    expect(screen.getByText('Możesz spróbować ponownie po godz. 12:36:00.')).toBeInTheDocument();

    vi.setSystemTime(NOW_MS + 30_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
    expect(screen.getByText('Możesz spróbować ponownie po godz. 12:36:00.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(NOW_MS + 61_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    const releasedButton = screen.getByRole('button', { name: 'Odśwież dane' });
    expect(releasedButton).toHaveAttribute('aria-disabled', 'false');
    expect(releasedButton).toHaveAttribute('aria-busy', 'false');
    expect(screen.queryByText(/Możesz spróbować ponownie/)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(releasedButton);
    await flushFakeTimerWork();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['missing', null],
    ['zero', '0'],
    ['expired', new Date(NOW_MS - 60_000).toUTCString()],
    ['invalid', 'not-a-date'],
    ['unrepresentable', String(8_640_000_000_001)],
  ] as ReadonlyArray<[string, string | null]>)(
    'allows immediate retry for a %s Retry-After value',
    async (_label, value) => {
      const { fetchMock } = stubFetch(async (_input, _init, callCount) =>
        createResponse(
          callCount === 1
            ? null
            : weatherPayload({ current: { temperature_2m: 3.3 } }),
          callCount === 1
            ? {
                status: 429,
                headers: value === null ? {} : { 'retry-after': value },
              }
            : {},
        ),
      );

      render(<App />);
      expect(await screen.findByText('Nie udało się pobrać danych')).toBeInTheDocument();

      const retryButton = screen.getByRole('button', { name: 'Odśwież dane' });
      expect(retryButton).toHaveAttribute('aria-disabled', 'false');
      expect(retryButton).toHaveAttribute('aria-busy', 'false');
      expect(screen.queryByText(/Możesz spróbować ponownie/)).not.toBeInTheDocument();

      fireEvent.click(retryButton);

      expect(await screen.findByText('3,3')).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    },
  );
});
