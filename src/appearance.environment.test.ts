import { render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

/**
 * The appearance preference must not make the application depend on optional
 * browser APIs. These scenarios cover browsers that cannot report a system
 * colour-scheme at all.
 */
const GRID_POINT = { latitude: 49.81663, longitude: 19.039642 };
const OBSERVED_SECONDS = Math.floor(Date.UTC(2026, 0, 15, 11, 30) / 1000);

function weatherPayload(): unknown {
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
    },
  };
}

function stubWeather(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => weatherPayload(),
    } as unknown as Response)),
  );
}

const restores: Array<() => void> = [];

function replaceMatchMedia(value: unknown): void {
  const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  Object.defineProperty(window, 'matchMedia', { configurable: true, value });
  restores.push(() => {
    if (originalDescriptor !== undefined) {
      Object.defineProperty(window, 'matchMedia', originalDescriptor);
    }
  });
}

afterEach(() => {
  while (restores.length > 0) {
    restores.pop()?.();
  }
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.UTC(2026, 0, 15, 11, 35));
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe('the app in a browser without a usable media query', () => {
  it('renders the reading and uses the light theme when the query is unavailable', async () => {
    replaceMatchMedia(undefined);
    stubWeather();

    render(createElement(App));

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByRole('radio', { name: 'Systemowy' })).toBeChecked();
  });

  it('renders the reading and uses the light theme when the query throws', async () => {
    replaceMatchMedia(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    stubWeather();

    render(createElement(App));

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByRole('radio', { name: 'Systemowy' })).toBeChecked();
  });
});
