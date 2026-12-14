import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { DARK_SCHEME_QUERY } from './appearance';

/**
 * Behavioural coverage of the appearance preference inside the running app.
 *
 * The expectations come from the milestone requirements: a system default,
 * explicit light and dark choices, a way back to the system preference, a
 * namespaced local storage key, graceful behaviour when storage is blocked
 * or missing, and a theme that never interferes with the weather reading,
 * its freshness, its retry deadline or the user's focus.
 */
const NOW_MS = Date.UTC(2026, 0, 15, 11, 35);
const OBSERVED_SECONDS = Math.floor(Date.UTC(2026, 0, 15, 11, 30) / 1000);
const OBSERVED_LABEL = '15 stycznia 2026, 12:30';
const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const GRID_POINT = { latitude: 49.81663, longitude: 19.039642 };
const APPEARANCE_STORAGE_KEY = 'bbcast:appearance';

function weatherPayload(current: Record<string, unknown> = {}): unknown {
  return {
    ...GRID_POINT,
    current_units: {
      temperature_2m: '°C',
      apparent_temperature: '°C',
      weather_code: 'wmo code',
      precipitation: 'mm',
      wind_speed_10m: 'km/h',
      interval: 'seconds',
      is_day: '',
    },
    current: {
      temperature_2m: 2.4,
      apparent_temperature: -1.2,
      weather_code: 61,
      precipitation: 0.2,
      wind_speed_10m: 12.6,
      is_day: 1,
      time: OBSERVED_SECONDS,
      interval: 900,
      ...current,
    },
  };
}

function createResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => headers[name.toLowerCase()] ?? null,
    },
    json: async () => body,
  } as unknown as Response;
}

interface FetchCall {
  signal: AbortSignal | undefined;
}

function stubFetch(
  handler: (requestCount: number, call: FetchCall) => Promise<Response>,
): { fetchMock: ReturnType<typeof vi.fn<typeof fetch>>; calls: FetchCall[] } {
  const calls: FetchCall[] = [];
  const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
    const call: FetchCall = { signal: init?.signal ?? undefined };
    calls.push(call);
    return handler(calls.length, call);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, calls };
}

interface SystemAppearance {
  setPrefersDark: (prefersDark: boolean) => void;
  restore: () => void;
}

/**
 * Replaces `window.matchMedia` with a controllable colour-scheme query. The
 * query stays observable for the whole test, so a change emitted later is
 * delivered to the application exactly like a real system change.
 */
function installSystemAppearance(prefersDark: boolean): SystemAppearance {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  let matches = prefersDark;

  const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia');

  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList =>
      ({
        media: query,
        get matches() {
          return matches;
        },
        onchange: null,
        addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
          listeners.add(listener);
        },
        removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
          listeners.delete(listener);
        },
        addListener: (listener: (event: MediaQueryListEvent) => void) => {
          listeners.add(listener);
        },
        removeListener: (listener: (event: MediaQueryListEvent) => void) => {
          listeners.delete(listener);
        },
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  });

  return {
    setPrefersDark(next: boolean) {
      matches = next;
      const event = { matches: next, media: DARK_SCHEME_QUERY } as MediaQueryListEvent;
      for (const listener of [...listeners]) {
        listener(event);
      }
    },
    restore() {
      if (originalDescriptor !== undefined) {
        Object.defineProperty(window, 'matchMedia', originalDescriptor);
      }
    },
  };
}

/**
 * Replaces `window.localStorage`. `null` simulates a browser that refuses to
 * expose storage at all, which throws on property access.
 */
function installStorage(replacement: Storage | null): () => void {
  const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');

  if (replacement === null) {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    });
  } else {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      writable: true,
      value: replacement,
    });
  }

  return () => {
    if (originalDescriptor !== undefined) {
      Object.defineProperty(window, 'localStorage', originalDescriptor);
    }
  };
}

const restores: Array<() => void> = [];

afterEach(() => {
  while (restores.length > 0) {
    restores.pop()?.();
  }
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW_MS);
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe('the appearance preference in the running app', () => {
  it('starts on the system preference and stores nothing before the user chooses', async () => {
    restores.push(installSystemAppearance(false).restore);

    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Systemowy' })).toBeChecked();
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.length).toBe(0);
  });

  it('applies an explicit dark choice and stores it under the namespaced key', async () => {
    restores.push(installSystemAppearance(false).restore);

    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Ciemny' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('radio', { name: 'Ciemny' })).toBeChecked();
    expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe('dark');
    expect(window.localStorage.length).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps an explicit light choice while the system prefers dark', async () => {
    restores.push(installSystemAppearance(true).restore);

    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('dark');

    await userEvent.click(screen.getByRole('radio', { name: 'Jasny' }));

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe('light');
  });

  it('returns to the system preference', async () => {
    restores.push(installSystemAppearance(false).restore);

    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Ciemny' }));
    expect(document.documentElement.dataset.theme).toBe('dark');

    await userEvent.click(screen.getByRole('radio', { name: 'Systemowy' }));

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByRole('radio', { name: 'Systemowy' })).toBeChecked();
    expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe('system');
  });

  it('follows a system colour-scheme change while the system preference is selected', async () => {
    const system = installSystemAppearance(false);
    restores.push(system.restore);

    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('light');

    act(() => {
      system.setPrefersDark(true);
    });

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('radio', { name: 'Systemowy' })).toBeChecked();
  });

  it('ignores a system colour-scheme change while an explicit choice is active', async () => {
    const system = installSystemAppearance(true);
    restores.push(system.restore);

    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('dark');

    await userEvent.click(screen.getByRole('radio', { name: 'Ciemny' }));
    expect(document.documentElement.dataset.theme).toBe('dark');

    // The system switches to light; the explicit dark choice wins.
    act(() => {
      system.setPrefersDark(false);
    });

    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('starts from the stored preference', async () => {
    restores.push(installSystemAppearance(false).restore);
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, 'dark');

    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    expect(screen.getByRole('radio', { name: 'Ciemny' })).toBeChecked();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('falls back to the system preference for an invalid stored value', async () => {
    restores.push(installSystemAppearance(false).restore);
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, 'sepia');

    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    expect(screen.getByRole('radio', { name: 'Systemowy' })).toBeChecked();
    expect(document.documentElement.dataset.theme).toBe('light');
  });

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
    expect(screen.getByRole('radio', { name: 'Systemowy' })).toBeChecked();

    await userEvent.click(screen.getByRole('radio', { name: 'Ciemny' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('radio', { name: 'Ciemny' })).toBeChecked();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('stays usable when the browser does not expose storage at all', async () => {
    restores.push(installSystemAppearance(false).restore);
    restores.push(installStorage(null));

    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Ciemny' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('radio', { name: 'Ciemny' })).toBeChecked();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the weather reading, its freshness and the request count when the theme changes', async () => {
    restores.push(installSystemAppearance(false).restore);

    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Ciemny' }));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByText(OBSERVED_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'fresh');
  });

  it('does not reset the freshness of the displayed reading when the theme changes', async () => {
    restores.push(installSystemAppearance(false).restore);

    const staleSource = OBSERVED_SECONDS - Math.floor(THIRTY_MINUTES_MS / 1000) - 60;
    const { fetchMock } = stubFetch(async () =>
      createResponse(weatherPayload({ time: staleSource })),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');

    await userEvent.click(screen.getByRole('radio', { name: 'Ciemny' }));

    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not cancel or restart an in-flight request when the theme changes', async () => {
    restores.push(installSystemAppearance(false).restore);

    let resolveRefresh: ((response: Response) => void) | undefined;
    const { fetchMock, calls } = stubFetch((requestCount) => {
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
    expect(await screen.findByRole('button', { name: 'Odświeżanie…' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Ciemny' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(calls[1]?.signal?.aborted).toBe(false);

    await act(async () => {
      resolveRefresh?.(createResponse(weatherPayload({ temperature_2m: 3.1 })));
    });

    expect(screen.getByText('3,1')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps the retry deadline intact when the theme changes', async () => {
    restores.push(installSystemAppearance(false).restore);

    const { fetchMock } = stubFetch(async () =>
      createResponse(null, 429, { 'retry-after': '60' }),
    );

    render(<App />);
    expect(await screen.findByText('Nie udało się pobrać danych')).toBeInTheDocument();
    expect(
      screen.getByText('Możesz spróbować ponownie po godz. 12:36:00.'),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Ciemny' }));

    expect(
      screen.getByText('Możesz spróbować ponownie po godz. 12:36:00.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Poczekaj chwilę…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // The original deadline still expires at the original time.
    vi.setSystemTime(NOW_MS + 61_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the focus and the open data explanation when the theme changes', async () => {
    restores.push(installSystemAppearance(false).restore);

    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    const summary = screen.getByText('O danych');
    await userEvent.click(summary);
    expect(summary.closest('details')).toHaveAttribute('open');

    await userEvent.click(screen.getByRole('radio', { name: 'Ciemny' }));

    expect(screen.getByRole('radio', { name: 'Ciemny' })).toHaveFocus();
    expect(summary.closest('details')).toHaveAttribute('open');
  });

  it('does not move the focus when the system colour-scheme changes', async () => {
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

    stubFetch(async () => createResponse(weatherPayload({ is_day: 0 })));

    render(<App />);
    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByRole('radio', { name: 'Systemowy' })).toBeChecked();
  });

  it('names the appearance control and its three options', async () => {
    restores.push(installSystemAppearance(false).restore);

    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    const group = screen.getByRole('group', { name: 'Motyw' });
    expect(within(group).getByRole('radio', { name: 'Systemowy' })).toBeInTheDocument();
    expect(within(group).getByRole('radio', { name: 'Jasny' })).toBeInTheDocument();
    expect(within(group).getByRole('radio', { name: 'Ciemny' })).toBeInTheDocument();
  });
});
