import { render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { replaceMatchMedia } from './test/appearance';
import { createResponse, stubFetch } from './test/http';
import { FIXED_NOW_MS, weatherPayload } from './test/weatherFixtures';

/**
 * The appearance preference must not make the application depend on optional
 * browser APIs. These scenarios cover browsers that cannot report a system
 * colour-scheme at all.
 */
const restores: Array<() => void> = [];

afterEach(() => {
  while (restores.length > 0) {
    restores.pop()?.();
  }
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FIXED_NOW_MS);
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe('the app in a browser without a usable media query', () => {
  it('renders the reading and uses the light theme when the query is unavailable', async () => {
    restores.push(replaceMatchMedia(undefined));
    stubFetch(async () => createResponse(weatherPayload()));

    render(createElement(App));

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByRole('radio', { name: 'Systemowy' })).toBeChecked();
  });

  it('renders the reading and uses the light theme when the query throws', async () => {
    restores.push(
      replaceMatchMedia(() => {
        throw new DOMException('Blocked', 'SecurityError');
      }),
    );
    stubFetch(async () => createResponse(weatherPayload()));

    render(createElement(App));

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByRole('radio', { name: 'Systemowy' })).toBeChecked();
  });
});
