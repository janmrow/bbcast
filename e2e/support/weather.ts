import type { Locator, Page, Route } from '@playwright/test';
import {
  FIXED_NOW_MS,
  OBSERVED_UNIX_SECONDS,
  weatherPayload,
} from '../../src/test/weatherFixtures';

export { FIXED_NOW_MS, OBSERVED_UNIX_SECONDS, weatherPayload };

export const API_URL = 'https://api.open-meteo.com/**';
export const FIXED_NOW = new Date(FIXED_NOW_MS);

export async function setupWeatherPage(
  page: Page,
  now: Date = FIXED_NOW,
): Promise<void> {
  await page.clock.install({ time: now });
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

export interface ForecastPoint {
  at: number;
  temperature: number | null;
  code: number | null;
  probability: number | null;
  isDay?: number | null;
  apparentTemperature?: number | null;
  precipitation?: number | null;
  windSpeed?: number | null;
  windGusts?: number | null;
}

/**
 * Builds the provider's parallel hourly arrays, each index describing the same
 * hour as `time[index]`. Values are supplied explicitly per point so scenarios
 * can express zero, negative and missing measurements without a hidden
 * "perfect forecast" default. Omitted supplementary fields become an explicit
 * unavailable value at that index.
 */
export function hourlyForecast(points: readonly ForecastPoint[]): Record<string, unknown> {
  return {
    time: points.map((point) => point.at),
    temperature_2m: points.map((point) => point.temperature),
    apparent_temperature: points.map((point) => point.apparentTemperature ?? null),
    weather_code: points.map((point) => point.code),
    precipitation_probability: points.map((point) => point.probability),
    precipitation: points.map((point) => point.precipitation ?? null),
    wind_speed_10m: points.map((point) => point.windSpeed ?? null),
    wind_gusts_10m: points.map((point) => point.windGusts ?? null),
    is_day: points.map((point) => (point.isDay === undefined ? 1 : point.isDay)),
  };
}

export function measurement(page: Page, label: string): Locator {
  return page
    .getByRole('term')
    .filter({ hasText: label })
    .locator('xpath=..')
    .getByRole('definition');
}
