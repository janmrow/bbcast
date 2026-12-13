import { expect, test, type Page, type Route } from '@playwright/test';

/**
 * Focused responsive checks for the expanded current-weather overview:
 * long Polish condition descriptions, negative double-digit temperatures,
 * zero measurements, partially unavailable readings and the reporting
 * interval that comes from the payload.
 */
const API_URL = 'https://api.open-meteo.com/**';
const FIXED_NOW = new Date('2026-01-15T11:35:00Z');
const OBSERVED_SECONDS = Math.floor(Date.parse('2026-01-15T11:30:00Z') / 1000);

interface WeatherPayloadOptions {
  temperature?: number;
  current?: Record<string, unknown>;
  units?: Record<string, unknown>;
}

function weatherPayload({
  temperature = 2.4,
  current = {},
  units = {},
}: WeatherPayloadOptions = {}): unknown {
  return {
    latitude: 49.81663,
    longitude: 19.039642,
    timezone: 'Europe/Warsaw',
    current_units: {
      time: 'unixtime',
      interval: 'seconds',
      temperature_2m: '°C',
      apparent_temperature: '°C',
      weather_code: 'wmo code',
      precipitation: 'mm',
      wind_speed_10m: 'km/h',
      is_day: '',
      ...units,
    },
    current: {
      time: OBSERVED_SECONDS,
      interval: 900,
      temperature_2m: temperature,
      apparent_temperature: -1.2,
      weather_code: 61,
      precipitation: 0.2,
      wind_speed_10m: 12.6,
      is_day: 1,
      ...current,
    },
  };
}

async function mockWeather(page: Page, payload: unknown): Promise<void> {
  await page.route(API_URL, async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(payload),
    });
  });
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: FIXED_NOW });
  await page.route(API_URL, (route) => route.abort('failed'));
});

const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
];

for (const viewport of VIEWPORTS) {
  test(`shows a long Polish description with negative and zero values at ${viewport.width}px without horizontal overflow`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await mockWeather(
      page,
      weatherPayload({
        temperature: -12.4,
        current: {
          apparent_temperature: -18.7,
          weather_code: 81,
          precipitation: 0,
          wind_speed_10m: 0,
          is_day: 0,
        },
      }),
    );

    await page.goto('/bbcast/');

    const condition = page.getByText('Umiarkowane przelotne opady deszczu', { exact: true });
    await expect(condition).toBeVisible();
    await expect(page.getByText('-12,4', { exact: true })).toBeVisible();
    await expect(page.getByText('-18,7', { exact: true })).toBeVisible();

    // Zero measurements are values, not absences.
    await expect(page.getByText('0', { exact: true })).toHaveCount(2);
    await expect(page.getByText('Brak danych', { exact: true })).toHaveCount(0);
    await expect(page.getByText('w ciągu 15 min', { exact: true })).toBeVisible();

    const conditionBox = await condition.boundingBox();
    expect(conditionBox).not.toBeNull();
    expect(conditionBox!.x).toBeGreaterThanOrEqual(0);
    expect(conditionBox!.x + conditionBox!.width).toBeLessThanOrEqual(viewport.width + 1);

    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  test(`keeps a partially unavailable reading readable at ${viewport.width}px without horizontal overflow`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await mockWeather(
      page,
      weatherPayload({
        temperature: -12.4,
        current: {
          apparent_temperature: null,
          precipitation: null,
          wind_speed_10m: null,
          weather_code: 4,
          is_day: 3,
        },
        units: {
          apparent_temperature: '°F',
          precipitation: 'inch',
          wind_speed_10m: 'm/s',
          weather_code: '',
        },
      }),
    );

    await page.goto('/bbcast/');

    await expect(page.getByText('-12,4', { exact: true })).toBeVisible();
    await expect(page.getByText('Brak danych o warunkach', { exact: true })).toBeVisible();
    await expect(page.getByText('Brak danych', { exact: true })).toHaveCount(3);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText('Dane częściowo dostępne.');

    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });
}

test('shows the reporting interval sent by the provider', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockWeather(page, weatherPayload({ current: { interval: 3600 } }));

  await page.goto('/bbcast/');

  await expect(page.getByText('w ciągu 1 godz.', { exact: true })).toBeVisible();
  await expect(page.getByText('w ciągu 15 min', { exact: true })).toHaveCount(0);
});
