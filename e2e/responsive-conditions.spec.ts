import { expect, test } from '@playwright/test';
import { overflowingElements } from './support/geometry';
import {
  fulfillWeather,
  hourlyForecast,
  measurement,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
} from './support/weather';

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
    await expect(condition).toHaveJSProperty('tagName', 'P');
    await expect(page.locator('.temperature-value')).toHaveText('-12,4');
    await expect(measurement(page, 'Odczuwalna')).toHaveText(/^-18,7°\s*Celsjusza$/);
    await expect(measurement(page, 'Wiatr')).toHaveText(/^0\s*km\/h$/);
    await expect(page.getByText('Brak danych', { exact: true })).toHaveCount(0);

    const shared = page.locator('.condition-block--precip');
    await expect(shared).toContainText('12:15–12:30');
    await expect(shared).toContainText('Umiarkowany przelotny deszcz');
    await expect(shared).toContainText(/0\s*mm/);
    await expect(shared).toContainText('przed odczytem');

    const box = await condition.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
    await expect(page.getByRole('button', { name: 'Odśwież dane' })).toBeInViewport();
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

  await expect(page.locator('.temperature-value')).toHaveText('-12,4');
  await expect(page.getByText('Brak opisu pogody', { exact: true })).toBeVisible();
  await expect(page.getByText('Brak danych', { exact: true })).toHaveCount(3);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('Część odczytu jest niedostępna');
  await expect(page.getByRole('button', { name: 'Odśwież dane' })).toBeInViewport();
  expect(await overflowingElements(page)).toEqual([]);
});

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
  test(`keeps long forecast rows and expanded details readable at ${viewport.width}px without horizontal overflow`, async ({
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
    const rows = page.getByRole('listitem');
    await expect(rows).toHaveCount(3);

    await expect(rows.nth(0).locator('.forecast-condition-cell')).toContainText(
      'Silny przelotny śnieg',
    );
    await expect(rows.nth(0).locator('.forecast-note')).toHaveCount(0);
    await expect(rows.nth(1).locator('.forecast-condition-cell')).toContainText(
      'Słaba marznąca mżawka',
    );
    await expect(rows.nth(1).locator('.forecast-note')).toHaveCount(0);
    await expect(rows.nth(2).locator('.forecast-condition-cell')).toContainText(
      'Mgła osadzająca szadź o 15:00',
    );
    await expect(rows.nth(2).locator('.forecast-endpoint-context')).toHaveCount(0);

    await expect(rows.nth(0).locator('.forecast-temperature')).toHaveText('-12,4°');
    await expect(rows.nth(0).locator('.forecast-probability-value')).toHaveText('0%');
    await expect(rows.nth(1).locator('.forecast-temperature')).toHaveText('Brak danych');
    await expect(rows.nth(1).locator('.forecast-probability-value')).toHaveText(
      'Brak danych',
    );
    await expect(rows.nth(2).locator('.forecast-temperature')).toHaveText('-0,5°');
    await expect(rows.nth(2).locator('.forecast-probability-value')).toHaveText('100%');
    await expect(rows.nth(2).locator('.forecast-note')).toContainText(
      'Porywy do 48 km/h',
    );

    // Open every row to exercise the actual expanded two-group reflow.
    for (let index = 0; index < 3; index += 1) {
      await rows.nth(index).locator('summary').click();
      await expect(rows.nth(index).locator('.forecast-details')).toBeVisible();
    }

    const factValue = (rowIndex: number, label: string) =>
      rows
        .nth(rowIndex)
        .locator('.forecast-detail-fact')
        .filter({ hasText: label })
        .locator('dd');
    await expect(factValue(0, 'Temperatura')).toHaveText('-12,4 °C');
    await expect(factValue(0, 'Wiatr')).toHaveText('5 km/h');
    await expect(factValue(0, 'Suma opadów')).toHaveText('0 mm');
    await expect(factValue(0, 'Porywy do')).toHaveText('12 km/h');
    await expect(factValue(1, 'Temperatura')).toHaveText('Brak danych');
    await expect(factValue(1, 'Suma opadów')).toHaveText('Brak danych');
    await expect(factValue(2, 'Suma opadów')).toHaveText('3,4 mm');
    await expect(factValue(2, 'Porywy do')).toHaveText('48 km/h');

    const rowBounds = await rows.evaluateAll((elements) =>
      elements.map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right };
      }),
    );
    for (const bounds of rowBounds) {
      expect(bounds.left).toBeGreaterThanOrEqual(-1);
      expect(bounds.right).toBeLessThanOrEqual(viewport.width + 1);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.getByRole('button', { name: 'Odśwież dane' })).toBeInViewport();
    expect(await overflowingElements(page)).toEqual([]);
  });
}

test('stacks long wind and precipitation facts on a shared left edge at 320px while normal phone and desktop stay side by side', async ({
  page,
}) => {
  let normal = false;
  const extremeCurrent = {
    temperature_2m: -18.4,
    apparent_temperature: -25.4,
    weather_code: 48,
    precipitation: 12.4,
    wind_speed_10m: 123.4,
    interval: 900,
  };
  const normalCurrent = {
    temperature_2m: -2.4,
    apparent_temperature: -5,
    weather_code: 45,
    precipitation: 0.2,
    wind_speed_10m: 12.6,
    interval: 900,
  };
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        current: normal ? normalCurrent : extremeCurrent,
        hourly: hourlyForecast([
          { at: HOUR_13_WARSAW, temperature: -17.8, code: 71, probability: 80 },
        ]),
      }),
    ),
  );

  const factGeometry = () =>
    page.locator('.current-facts .fact').evaluateAll((facts) =>
      facts.map((fact) => {
        const rect = fact.getBoundingClientRect();
        return {
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          bottom: Math.round(rect.bottom),
          right: Math.round(rect.right),
        };
      }),
    );

  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/bbcast/');
  await expect(page.locator('.temperature-value')).toHaveText('-18,4');
  await expect(measurement(page, 'Wiatr')).toHaveText(/^123,4\s*km\/h$/);
  await expect(measurement(page, 'Opady')).toHaveText(
    /^12,4\s*mm,\s*okres 12:15–12:30\s*$/,
  );
  const stacked = await factGeometry();
  expect(stacked).toHaveLength(2);
  expect(stacked[1]!.top).toBeGreaterThanOrEqual(stacked[0]!.bottom - 1);
  expect(Math.abs(stacked[0]!.left - stacked[1]!.left)).toBeLessThanOrEqual(1);
  expect(await overflowingElements(page)).toEqual([]);

  normal = true;
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/bbcast/');
    await expect(page.locator('.temperature-value')).toHaveText('-2,4');
    const sideBySide = await factGeometry();
    expect(sideBySide).toHaveLength(2);
    expect(Math.abs(sideBySide[0]!.top - sideBySide[1]!.top)).toBeLessThanOrEqual(2);
    expect(sideBySide[1]!.left).toBeGreaterThan(sideBySide[0]!.right);
    expect(await overflowingElements(page)).toEqual([]);
  }
});

test('reflows at 200% root text at 320px and 960px without losing controls or clipping values', async ({
  page,
}) => {
  const payload = weatherPayload({
    current: {
      temperature_2m: -8.4,
      apparent_temperature: -14.2,
      weather_code: 56,
      precipitation: 0.8,
      wind_speed_10m: 23,
      is_day: 0,
    },
    hourly: hourlyForecast([
      { at: HOUR_13_WARSAW, temperature: -9.2, code: 67, probability: 90, apparentTemperature: -15, precipitation: 1.8, windSpeed: 24, windGusts: 38, isDay: 0 },
      { at: HOUR_14_WARSAW, temperature: -10.1, code: 73, probability: 80, apparentTemperature: -16.4, precipitation: 2.4, windSpeed: 22, windGusts: 41, isDay: 0 },
      { at: HOUR_15_WARSAW, temperature: -11.2, code: 48, probability: 20, apparentTemperature: -18, precipitation: 0, windSpeed: 18, windGusts: 34, isDay: 0 },
    ]),
  });
  await mockWeather(page, (route) => fulfillWeather(route, payload));

  for (const viewport of [
    { width: 320, height: 640 },
    { width: 960, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/bbcast/');
    await expect(page.locator('.temperature-value')).toHaveText('-8,4');

    const style = await page.addStyleTag({ content: ':root { font-size: 200%; }' });
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
      .toBe('32px');

    await expect(page.getByText('Słaba marznąca mżawka', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Odśwież dane' })).toBeVisible();
    await expect(page.locator('.appearance-toggle')).toBeVisible();
    const summaries = page.locator('.forecast-summary');
    await expect(summaries).toHaveCount(3);
    await summaries.first().click();
    await expect(page.locator('.forecast-details').first()).toBeVisible();
    await expect(page.locator('.forecast-detail-condition').first()).toBeVisible();

    expect(await overflowingElements(page)).toEqual([]);
    const clippedLeaves = await page.evaluate(() =>
      [...document.querySelectorAll('.current-column *, .forecast *, .masthead *')]
        .filter((element) => {
          if (
            element.closest('.visually-hidden') ||
            element.matches('.refresh-label')
          ) {
            return false;
          }
          if (element.children.length > 0) return false;
          if (getComputedStyle(element).overflowX === 'visible') return false;
          return element.clientWidth > 0 && element.scrollWidth > element.clientWidth + 1;
        })
        .length,
    );
    expect(clippedLeaves).toBe(0);

    if (viewport.width === 960) {
      const panel = await page.locator('.current-panel').boundingBox();
      const forecast = await page.locator('.forecast').boundingBox();
      expect(panel).not.toBeNull();
      expect(forecast).not.toBeNull();
      expect(panel!.y + panel!.height).toBeLessThanOrEqual(forecast!.y + 1);
    }

    await style.evaluate((element) => element.parentNode?.removeChild(element));
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
      .toBe('16px');
  }
});
