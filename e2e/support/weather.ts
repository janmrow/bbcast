import type { Locator, Page, Route } from '@playwright/test';
import {
  airQualityPayload,
  type AirQualityPayloadOptions,
} from '../../src/test/airQualityFixtures';
import {
  FIXED_NOW_MS,
  OBSERVED_UNIX_SECONDS,
  dailyForecast,
  openMeteoDailyTimestamp,
  weatherPayload,
  type DailyPoint,
  type WeatherPayloadOptions,
} from '../../src/test/weatherFixtures';
import {
  warningItem,
  warningsPayload,
} from '../../src/test/warningsFixtures';

export {
  FIXED_NOW_MS,
  OBSERVED_UNIX_SECONDS,
  airQualityPayload,
  dailyForecast,
  openMeteoDailyTimestamp,
  warningItem,
  warningsPayload,
  weatherPayload,
  type AirQualityPayloadOptions,
  type DailyPoint,
  type WeatherPayloadOptions,
};

export const API_URL = 'https://api.open-meteo.com/**';
export const AIR_QUALITY_API_URL = 'https://air-quality-api.open-meteo.com/**';
export const WARNINGS_API_URL = 'https://danepubliczne.imgw.pl/**';
export const FIXED_NOW = new Date(FIXED_NOW_MS);

export async function setupWeatherPage(
  page: Page,
  now: Date = FIXED_NOW,
): Promise<void> {
  await page.clock.install({ time: now });

  // Safety net: no unmocked external request may escape to a live provider.
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (
      url.protocol === 'http:' &&
      (url.hostname === '127.0.0.1' || url.hostname === 'localhost')
    ) {
      await route.continue();
      return;
    }
    await route.abort('failed');
  });
  await page.route(API_URL, (route) => route.abort('failed'));
  await page.route(AIR_QUALITY_API_URL, (route) => route.abort('failed'));
  await page.route(WARNINGS_API_URL, (route) => route.abort('failed'));

  // Valid quiet defaults for secondary sources keep unrelated scenarios
  // deterministic. Feature tests register their own route handlers later.
  await page.route(AIR_QUALITY_API_URL, (route) =>
    fulfillAirQuality(route, airQualityPayload()),
  );
  await page.route(WARNINGS_API_URL, (route) => fulfillWarnings(route, []));
}

export async function fulfillJson(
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

export async function fulfillWeather(
  route: Route,
  payload: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Promise<void> {
  await fulfillJson(route, payload, status, headers);
}

export async function fulfillAirQuality(
  route: Route,
  payload: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Promise<void> {
  await fulfillJson(route, payload, status, headers);
}

export async function fulfillWarnings(
  route: Route,
  payload: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Promise<void> {
  await fulfillJson(route, payload, status, headers);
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

export async function mockAirQuality(
  page: Page,
  handler: (route: Route, requestCount: number) => Promise<void> | void,
): Promise<WeatherMock> {
  let requestCount = 0;
  await page.route(AIR_QUALITY_API_URL, async (route) => {
    requestCount += 1;
    await handler(route, requestCount);
  });
  return { requests: () => requestCount };
}

export async function mockWarnings(
  page: Page,
  handler: (route: Route, requestCount: number) => Promise<void> | void,
): Promise<WeatherMock> {
  let requestCount = 0;
  await page.route(WARNINGS_API_URL, async (route) => {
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
