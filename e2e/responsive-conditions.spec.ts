import { expect, test } from '@playwright/test';
import { overflowingElements } from './support/geometry';
import {
  fulfillWeather,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
} from './support/weather';

/**
 * Focused responsive checks for the expanded current-weather overview:
 * long Polish condition descriptions, negative double-digit temperatures,
 * zero measurements, partially unavailable readings and the reporting
 * interval that comes from the payload.
 */
test.beforeEach(async ({ page }) => {
  await setupWeatherPage(page);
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
    await mockWeather(page, (route) =>
      fulfillWeather(
        route,
        weatherPayload({
          current: {
            temperature_2m: -12.4,
            apparent_temperature: -18.7,
            weather_code: 81,
            precipitation: 0,
            wind_speed_10m: 0,
            is_day: 0,
          },
        }),
      ),
    );

    await page.goto('/bbcast/');

    const condition = page.getByText('Umiarkowany przelotny deszcz', { exact: true });
    await expect(condition).toBeVisible();
    await expect(page.getByText('-12,4', { exact: true })).toBeVisible();
    await expect(page.getByText('-18,7', { exact: true })).toBeVisible();

    // Zero measurements are values, not absences.
    await expect(page.getByText('0', { exact: true })).toHaveCount(2);
    await expect(page.getByText('Brak danych', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Suma z 15 min przed odczytem', { exact: true })).toBeVisible();

    const conditionBox = await condition.boundingBox();
    expect(conditionBox).not.toBeNull();
    expect(conditionBox!.x).toBeGreaterThanOrEqual(0);
    expect(conditionBox!.x + conditionBox!.width).toBeLessThanOrEqual(viewport.width + 1);

    expect(await overflowingElements(page)).toEqual([]);
  });

  test(`keeps a partially unavailable reading readable at ${viewport.width}px without horizontal overflow`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await mockWeather(page, (route) =>
      fulfillWeather(
        route,
        weatherPayload({
          current: {
            temperature_2m: -12.4,
            apparent_temperature: null,
            precipitation: null,
            wind_speed_10m: null,
            weather_code: 4,
            is_day: 3,
          },
          currentUnits: {
            apparent_temperature: '°F',
            precipitation: 'inch',
            wind_speed_10m: 'm/s',
            weather_code: '',
          },
        }),
      ),
    );

    await page.goto('/bbcast/');

    await expect(page.getByText('-12,4', { exact: true })).toBeVisible();
    await expect(page.getByText('Brak opisu pogody', { exact: true })).toBeVisible();
    await expect(page.getByText('Brak danych', { exact: true })).toHaveCount(3);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText('Część danych jest niedostępna');

    expect(await overflowingElements(page)).toEqual([]);
  });
}

test('shows the reporting interval sent by the provider', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockWeather(page, (route) =>
    fulfillWeather(route, weatherPayload({ current: { interval: 3600 } })),
  );

  await page.goto('/bbcast/');

  await expect(page.getByText('Suma z 1 godz. przed odczytem', { exact: true })).toBeVisible();
  await expect(page.getByText('Suma z 15 min przed odczytem', { exact: true })).toHaveCount(0);
});
