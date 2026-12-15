import type { Locator, Page, Route } from '@playwright/test';
import {
  FIXED_NOW_MS,
  OBSERVED_UNIX_SECONDS,
  weatherPayload,
} from '../../src/test/weatherFixtures';

export { FIXED_NOW_MS, OBSERVED_UNIX_SECONDS, weatherPayload };

export const API_URL = 'https://api.open-meteo.com/**';
export const FIXED_NOW = new Date(FIXED_NOW_MS);

export async function setupWeatherPage(page: Page): Promise<void> {
  await page.clock.install({ time: FIXED_NOW });
  // Safety net: an unmocked weather request fails instead of reaching the live API.
  await page.route(API_URL, (route) => route.abort('failed'));
}

export async function fulfillWeather(
  route: Route,
  payload: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Promise<void> {
  await route.fulfill({
    status,
    contentType: 'application/json',
    headers: {
      'access-control-allow-origin': '*',
      ...headers,
    },
    body: JSON.stringify(payload),
  });
}

export interface WeatherMock {
  requests: () => number;
}

export async function mockWeather(
  page: Page,
  handler: (route: Route, requestCount: number) => Promise<void> | void,
): Promise<WeatherMock> {
  let requestCount = 0;

  // Registered after the safety-net abort route so this handler takes precedence.
  await page.route(API_URL, async (route) => {
    requestCount += 1;
    await handler(route, requestCount);
  });

  return { requests: () => requestCount };
}

export function measurement(page: Page, label: string): Locator {
  return page
    .getByRole('term')
    .filter({ hasText: label })
    .locator('xpath=..')
    .getByRole('definition');
}
