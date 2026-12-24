import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { installStorage } from './test/appearance';
import { createResponse, stubFetch } from './test/http';
import { FIXED_NOW_MS, OBSERVED_UNIX_SECONDS, weatherPayload } from './test/weatherFixtures';

/**
 * Behavioural coverage of the single appearance action inside the running app:
 * dark-first default, explicit light/dark persistence, legacy/invalid values,
 * unavailable browser storage and independence from weather state.
 */
const NOW_MS = FIXED_NOW_MS;
const OBSERVED_SECONDS = OBSERVED_UNIX_SECONDS;
const OBSERVED_LABEL = '12:30';
const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const APPEARANCE_STORAGE_KEY = 'bbcast:appearance';

const restores: Array<() => void> = [];

afterEach(() => {
  while (restores.length > 0) {
    restores.pop()?.();
  }
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW_MS);
});

describe('the appearance preference in the running app', () => {
  it('starts dark with one action toggle and writes nothing', async () => {
    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.length).toBe(0);
    expect(
      screen.getByRole('button', { name: 'Włącz jasny motyw' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByText('Systemowy')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('toggles between explicit light and dark and stores each choice', async () => {
    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.length).toBe(0);

    await userEvent.click(screen.getByRole('button', { name: 'Włącz jasny motyw' }));

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe('light');
    expect(window.localStorage.length).toBe(1);
    expect(
      screen.getByRole('button', { name: 'Włącz ciemny motyw' }),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Włącz ciemny motyw' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe('dark');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['restores an explicit stored light preference', 'light', 'light', 'Włącz ciemny motyw'],
    ['restores an explicit stored dark preference', 'dark', 'dark', 'Włącz jasny motyw'],
    ['falls back to dark for an invalid stored value', 'sepia', 'dark', 'Włącz jasny motyw'],
    ['treats a legacy system value as dark without rewriting it', 'system', 'dark', 'Włącz jasny motyw'],
  ] as ReadonlyArray<[string, string, 'light' | 'dark', string]>)(
    '%s',
    async (_label, storedValue, resolvedTheme, actionLabel) => {
      window.localStorage.setItem(APPEARANCE_STORAGE_KEY, storedValue);
      stubFetch(async () => createResponse(weatherPayload()));

      render(<App />);
      expect(await screen.findByText('2,4')).toBeInTheDocument();

      expect(document.documentElement.dataset.theme).toBe(resolvedTheme);
      expect(
        screen.getByRole('button', { name: actionLabel }),
      ).toBeInTheDocument();
      expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe(storedValue);
    },
  );

  it('stays usable in memory when the browser blocks reading and writing storage', async () => {
    restores.push(
      installStorage({
        getItem: () => {
          throw new DOMException('The operation is insecure.', 'SecurityError');
        },
        setItem: () => {
          throw new DOMException('Quota exceeded.', 'QuotaExceededError');
        },
      } as unknown as Storage),
    );
    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('dark');

    await userEvent.click(screen.getByRole('button', { name: 'Włącz jasny motyw' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(
      screen.getByRole('button', { name: 'Włącz ciemny motyw' }),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Włącz ciemny motyw' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('stays usable in memory when the browser does not expose storage at all', async () => {
    restores.push(installStorage(null));
    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('dark');

    await userEvent.click(screen.getByRole('button', { name: 'Włącz jasny motyw' }));

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(
      screen.getByRole('button', { name: 'Włącz ciemny motyw' }),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Włącz ciemny motyw' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the weather reading, its freshness and the request count when the theme changes', async () => {
    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Włącz jasny motyw' }));

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(
      screen.getByRole('button', { name: 'Włącz ciemny motyw' }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByText(OBSERVED_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'fresh');
  });

  it('does not reset the freshness of a stale reading when the theme changes', async () => {
    const staleSource = OBSERVED_SECONDS - Math.floor(THIRTY_MINUTES_MS / 1000) - 60;
    const { fetchMock } = stubFetch(async () =>
      createResponse(weatherPayload({ current: { time: staleSource } })),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane sprzed ponad 30 min');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');

    await userEvent.click(screen.getByRole('button', { name: 'Włącz jasny motyw' }));

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');
    expect(screen.getByRole('status')).toHaveTextContent('Dane sprzed ponad 30 min');
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not cancel or restart an in-flight request when the theme changes', async () => {
    let resolveRefresh: ((response: Response) => void) | undefined;
    const { fetchMock, calls } = stubFetch((_input, _init, requestCount) => {
      if (requestCount === 1) {
        return Promise.resolve(createResponse(weatherPayload()));
      }
      return new Promise<Response>((resolve) => {
        resolveRefresh = resolve;
      });
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute('aria-busy', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Włącz jasny motyw' }));

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(calls[1]?.signal?.aborted).toBe(false);

    await act(async () => {
      resolveRefresh?.(createResponse(weatherPayload({ current: { temperature_2m: 3.1 } })));
    });

    expect(screen.getByText('3,1')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps the retry deadline intact when the theme changes', async () => {
    const { fetchMock } = stubFetch(async () =>
      createResponse(null, { status: 429, headers: { 'retry-after': '60' } }),
    );

    render(<App />);
    expect(await screen.findByText('Nie udało się pobrać danych')).toBeInTheDocument();
    expect(screen.getByText('Możesz spróbować ponownie po godz. 12:36:00.')).toBeInTheDocument();

    // Advance the clock before changing the theme so a reset or shifted
    // Retry-After deadline would be observable rather than coinciding with now.
    vi.setSystemTime(NOW_MS + 30_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByText('Możesz spróbować ponownie po godz. 12:36:00.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Włącz jasny motyw' }));

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByText('Możesz spróbować ponownie po godz. 12:36:00.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Możesz spróbować ponownie po godz. 12:36:00.')).toBeInTheDocument();

    vi.setSystemTime(NOW_MS + 61_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    const releasedButton = screen.getByRole('button', { name: 'Odśwież dane' });
    expect(releasedButton).toHaveAttribute('aria-disabled', 'false');
    expect(releasedButton).toHaveAttribute('aria-busy', 'false');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(releasedButton);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps focus and the open data explanation when the theme changes', async () => {
    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    const summary = screen.getByText('O danych');
    await userEvent.click(summary);
    expect(summary.closest('details')).toHaveAttribute('open');

    const toggle = screen.getByRole('button', { name: 'Włącz jasny motyw' });
    await userEvent.click(toggle);

    expect(toggle).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Włącz ciemny motyw' })).toBe(toggle);
    expect(summary.closest('details')).toHaveAttribute('open');
  });

  it('keeps the interface theme independent of the provider day and night value', async () => {
    for (const isDay of [0, 1]) {
      stubFetch(async () => createResponse(weatherPayload({ current: { is_day: isDay } })));

      const defaultView = render(<App />);
      expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();
      expect(document.documentElement.dataset.theme).toBe('dark');
      expect(
        screen.getByRole('button', { name: 'Włącz jasny motyw' }),
      ).toBeInTheDocument();
      defaultView.unmount();
    }

    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, 'light');
    stubFetch(async () => createResponse(weatherPayload({ current: { is_day: 0 } })));

    render(<App />);
    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(
      screen.getByRole('button', { name: 'Włącz ciemny motyw' }),
    ).toBeInTheDocument();
  });
});
