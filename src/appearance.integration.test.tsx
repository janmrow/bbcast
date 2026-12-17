import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import {
  installStorage,
  installSystemAppearance,
  replaceMatchMedia,
} from './test/appearance';
import { createResponse, stubFetch } from './test/http';
import { FIXED_NOW_MS, OBSERVED_UNIX_SECONDS, weatherPayload } from './test/weatherFixtures';

/**
 * Behavioural coverage of the single appearance action inside the running app:
 * system-following default, explicit light/dark persistence, system-change
 * handling, unavailable browser APIs, and independence from weather state.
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
  it('starts on the system preference with one action toggle and writes nothing', async () => {
    restores.push(installSystemAppearance(false).restore);
    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.length).toBe(0);
    expect(
      screen.getByRole('button', { name: 'Włącz ciemny motyw' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByText('Systemowy')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['switches to explicit dark while the system prefers light', false, 'Włącz ciemny motyw', 'Włącz jasny motyw', 'dark'],
    ['switches to explicit light while the system prefers dark', true, 'Włącz jasny motyw', 'Włącz ciemny motyw', 'light'],
  ] as ReadonlyArray<[string, boolean, string, string, 'light' | 'dark']>)(
    '%s and stores the chosen theme under the namespaced key',
    async (_label, systemPrefersDark, actionLabel, nextActionLabel, resolvedTheme) => {
      restores.push(installSystemAppearance(systemPrefersDark).restore);
      const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

      render(<App />);
      expect(await screen.findByText('2,4')).toBeInTheDocument();
      expect(document.documentElement.dataset.theme).toBe(
        systemPrefersDark ? 'dark' : 'light',
      );

      await userEvent.click(screen.getByRole('button', { name: actionLabel }));

      expect(document.documentElement.dataset.theme).toBe(resolvedTheme);
      expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe(resolvedTheme);
      expect(window.localStorage.length).toBe(1);
      expect(
        screen.getByRole('button', { name: nextActionLabel }),
      ).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it('toggles back to the other explicit theme without a third system choice', async () => {
    restores.push(installSystemAppearance(false).restore);
    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Włącz ciemny motyw' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe('dark');

    await userEvent.click(screen.getByRole('button', { name: 'Włącz jasny motyw' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe('light');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('follows a system colour-scheme change while no explicit choice exists without storing it', async () => {
    const system = installSystemAppearance(false);
    restores.push(system.restore);
    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(
      screen.getByRole('button', { name: 'Włącz ciemny motyw' }),
    ).toBeInTheDocument();

    act(() => {
      system.setPrefersDark(true);
    });

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(
      screen.getByRole('button', { name: 'Włącz jasny motyw' }),
    ).toBeInTheDocument();
    expect(window.localStorage.length).toBe(0);
  });

  it('ignores a system colour-scheme change after an explicit choice', async () => {
    const system = installSystemAppearance(true);
    restores.push(system.restore);
    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('dark');

    await userEvent.click(screen.getByRole('button', { name: 'Włącz jasny motyw' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe('light');

    act(() => {
      system.setPrefersDark(false);
    });
    expect(document.documentElement.dataset.theme).toBe('light');
    act(() => {
      system.setPrefersDark(true);
    });
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it.each([
    ['restores an explicit stored preference', 'dark', 'dark', 'Włącz jasny motyw'],
    ['falls back to the system preference for an invalid stored value', 'sepia', 'light', 'Włącz ciemny motyw'],
    ['treats a legacy system value as following the system preference', 'system', 'light', 'Włącz ciemny motyw'],
  ] as ReadonlyArray<[string, string, 'light' | 'dark', string]>)(
    '%s',
    async (_label, storedValue, resolvedTheme, actionLabel) => {
      restores.push(installSystemAppearance(false).restore);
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

  it('stays usable when the browser blocks reading and writing storage', async () => {
    restores.push(installSystemAppearance(false).restore);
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

    await userEvent.click(screen.getByRole('button', { name: 'Włącz ciemny motyw' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(
      screen.getByRole('button', { name: 'Włącz jasny motyw' }),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Włącz jasny motyw' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('stays usable when the browser does not expose storage at all', async () => {
    restores.push(installSystemAppearance(false).restore);
    restores.push(installStorage(null));
    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Włącz ciemny motyw' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(
      screen.getByRole('button', { name: 'Włącz jasny motyw' }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the weather reading, its freshness and the request count when the theme changes', async () => {
    restores.push(installSystemAppearance(false).restore);
    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Włącz ciemny motyw' }));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByText(OBSERVED_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'fresh');
  });

  it('does not reset the freshness of a stale reading when the theme changes', async () => {
    restores.push(installSystemAppearance(false).restore);
    const staleSource = OBSERVED_SECONDS - Math.floor(THIRTY_MINUTES_MS / 1000) - 60;
    const { fetchMock } = stubFetch(async () =>
      createResponse(weatherPayload({ current: { time: staleSource } })),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane sprzed ponad 30 min');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');

    await userEvent.click(screen.getByRole('button', { name: 'Włącz ciemny motyw' }));

    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');
    expect(screen.getByRole('status')).toHaveTextContent('Dane sprzed ponad 30 min');
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not cancel or restart an in-flight request when the theme changes', async () => {
    restores.push(installSystemAppearance(false).restore);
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

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));
    expect(screen.getByRole('button', { name: 'Odśwież' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Odśwież' })).toHaveAttribute('aria-busy', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Włącz ciemny motyw' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(calls[1]?.signal?.aborted).toBe(false);

    await act(async () => {
      resolveRefresh?.(createResponse(weatherPayload({ current: { temperature_2m: 3.1 } })));
    });

    expect(screen.getByText('3,1')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps the retry deadline intact when the theme changes', async () => {
    restores.push(installSystemAppearance(false).restore);
    const { fetchMock } = stubFetch(async () =>
      createResponse(null, { status: 429, headers: { 'retry-after': '60' } }),
    );

    render(<App />);
    expect(await screen.findByText('Nie udało się pobrać danych')).toBeInTheDocument();
    expect(screen.getByText('Możesz spróbować ponownie po godz. 12:36:00.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Włącz ciemny motyw' }));

    expect(screen.getByText('Możesz spróbować ponownie po godz. 12:36:00.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Odśwież' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(NOW_MS + 61_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(screen.getByRole('button', { name: 'Odśwież' })).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps focus and the open data explanation when the theme changes', async () => {
    restores.push(installSystemAppearance(false).restore);
    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    const summary = screen.getByText('O danych');
    await userEvent.click(summary);
    expect(summary.closest('details')).toHaveAttribute('open');

    const toggle = screen.getByRole('button', { name: 'Włącz ciemny motyw' });
    await userEvent.click(toggle);

    expect(toggle).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Włącz jasny motyw' })).toBe(toggle);
    expect(summary.closest('details')).toHaveAttribute('open');
  });

  it('does not move focus when the system colour-scheme changes', async () => {
    const system = installSystemAppearance(false);
    restores.push(system.restore);
    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    const refreshButton = screen.getByRole('button', { name: 'Odśwież' });
    refreshButton.focus();

    act(() => {
      system.setPrefersDark(true);
    });

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(refreshButton).toHaveFocus();
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the interface theme independent of the provider day and night value', async () => {
    restores.push(installSystemAppearance(false).restore);
    stubFetch(async () => createResponse(weatherPayload({ current: { is_day: 0 } })));

    render(<App />);
    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(
      screen.getByRole('button', { name: 'Włącz ciemny motyw' }),
    ).toBeInTheDocument();
  });

  it.each([
    ['the media query is unavailable', undefined],
    [
      'the media query throws',
      () => {
        throw new DOMException('Blocked', 'SecurityError');
      },
    ],
  ] as ReadonlyArray<[string, unknown]>)(
    'renders the light fallback when %s',
    async (_label, matchMedia) => {
      restores.push(replaceMatchMedia(matchMedia));
      stubFetch(async () => createResponse(weatherPayload()));

      render(<App />);

      expect(await screen.findByText('2,4')).toBeInTheDocument();
      expect(document.documentElement.dataset.theme).toBe('light');
      expect(
        screen.getByRole('button', { name: 'Włącz ciemny motyw' }),
      ).toBeInTheDocument();
    },
  );
});
