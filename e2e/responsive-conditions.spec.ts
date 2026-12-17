import { expect, test } from '@playwright/test';
import { overflowingElements } from './support/geometry';
import {
  fulfillWeather,
  hourlyForecast,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
} from './support/weather';

/**
 * Focused responsive checks for the current-weather overview and the upcoming
 * forecast rows: long Polish descriptions, negative double-digit temperatures,
 * zero measurements and partially unavailable values use real element bounds,
 * not scrollWidth.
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
    await expect(page.getByText('Z 15 min przed odczytem', { exact: true })).toHaveCount(0);
    const sharedCondition = page.locator('.condition-shared');
    await expect(sharedCondition).toContainText('12:15–12:30 przed odczytem');
    await expect(sharedCondition).toContainText('Umiarkowany przelotny deszcz');
    await expect(sharedCondition).toContainText(/0\s*mm/);
    await expect(page.getByRole('button', { name: 'Odśwież' })).toBeInViewport();

    const conditionBox = await condition.boundingBox();
    expect(conditionBox).not.toBeNull();
    expect(conditionBox!.x).toBeGreaterThanOrEqual(0);
    expect(conditionBox!.x + conditionBox!.width).toBeLessThanOrEqual(viewport.width + 1);

    expect(await overflowingElements(page)).toEqual([]);
  });
}

test('keeps a partially unavailable reading readable at 320px without horizontal overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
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
  await expect(page.getByRole('status')).toHaveText('Część odczytu jest niedostępna');
  await expect(page.getByRole('button', { name: 'Odśwież' })).toBeInViewport();

  expect(await overflowingElements(page)).toEqual([]);
});

// Future Warsaw hours relative to the fixed 12:35 Warsaw clock.
const HOUR_13_WARSAW = Math.floor(Date.UTC(2026, 0, 15, 12, 0) / 1000);
const HOUR_14_WARSAW = HOUR_13_WARSAW + 3600;
const HOUR_15_WARSAW = HOUR_14_WARSAW + 3600;

const FORECAST_VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 768, height: 900 },
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
];

for (const viewport of FORECAST_VIEWPORTS) {
  test(`keeps long forecast rows readable at ${viewport.width}px without horizontal overflow`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await mockWeather(page, (route) =>
      fulfillWeather(
        route,
        weatherPayload({
          hourly: hourlyForecast([
            {
              at: HOUR_13_WARSAW,
              temperature: -12.4,
              code: 86,
              probability: 0,
              apparentTemperature: -20,
              precipitation: 0,
              windSpeed: 5,
              windGusts: 12,
            },
            {
              at: HOUR_14_WARSAW,
              temperature: null,
              code: 56,
              probability: null,
              apparentTemperature: null,
              precipitation: null,
              windSpeed: null,
              windGusts: null,
            },
            {
              at: HOUR_15_WARSAW,
              temperature: -0.5,
              code: 48,
              probability: 100,
              apparentTemperature: -6,
              precipitation: 3.4,
              windSpeed: 24,
              windGusts: 48,
            },
          ]),
        }),
      ),
    );

    await page.goto('/bbcast/');

    const forecastRows = page.getByRole('listitem');
    await expect(forecastRows).toHaveCount(3);

    // Long Polish descriptions wrap inside their rows instead of widening them.
    await expect(page.getByText('Silny przelotny śnieg', { exact: true })).toBeVisible();
    await expect(page.getByText('Słaba marznąca mżawka', { exact: true })).toBeVisible();
    await expect(page.getByText('Mgła osadzająca szadź', { exact: true })).toBeVisible();

    // Zero is a value; a missing measurement is an honest absence.
    const firstRow = forecastRows.nth(0);
    await expect(firstRow.locator('.forecast-temp')).toContainText('Temperatura: -12,4');
    await expect(firstRow.locator('.forecast-apparent')).toContainText('Odczuwalna: -20');
    await expect(firstRow.locator('.forecast-wind')).toContainText('Wiatr: 5');
    await expect(firstRow.locator('.forecast-probability')).toContainText('Szansa opadów: 0');
    await expect(firstRow.locator('.forecast-precipitation')).toContainText('Suma opadów: 0');
    await expect(firstRow.locator('.forecast-gusts')).toContainText('Porywy do: 12');
    await expect(firstRow.locator('.forecast-range')).toContainText('12:00–13:00');

    const secondRow = forecastRows.nth(1);
    await expect(secondRow.locator('.forecast-temp')).toContainText('Temperatura: Brak danych');
    await expect(secondRow.locator('.forecast-apparent')).toContainText('Odczuwalna: Brak danych');
    await expect(secondRow.locator('.forecast-wind')).toContainText('Wiatr: Brak danych');
    await expect(secondRow.locator('.forecast-probability')).toContainText(
      'Szansa opadów: Brak danych',
    );
    await expect(secondRow.locator('.forecast-precipitation')).toContainText(
      'Suma opadów: Brak danych',
    );
    await expect(secondRow.locator('.forecast-gusts')).toContainText('Porywy do: Brak danych');

    const thirdRow = forecastRows.nth(2);
    await expect(thirdRow.locator('.forecast-temp')).toContainText('Temperatura: -0,5');
    await expect(thirdRow.locator('.forecast-probability')).toContainText('Szansa opadów: 100');
    await expect(thirdRow.locator('.forecast-precipitation')).toContainText('Suma opadów: 3,4');
    await expect(thirdRow.locator('.forecast-gusts')).toContainText('Porywy do: 48');

    await expect(page.getByRole('button', { name: 'Odśwież' })).toBeInViewport();
    expect(await overflowingElements(page)).toEqual([]);
  });
}
