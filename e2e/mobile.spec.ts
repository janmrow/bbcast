import { expect, test, type Page } from '@playwright/test';
import {
  captureRefreshLayout,
  expectAppearanceOptionsWithinViewport,
  expectRefreshLayoutUnchanged,
  overflowingElements,
} from './support/geometry';
import {
  OBSERVED_UNIX_SECONDS,
  fulfillWeather,
  hourlyForecast,
  measurement,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
} from './support/weather';

const OBSERVED_LABEL = '15 stycznia 2026, 12:30';
const REFRESHED_LABEL = '15 stycznia 2026, 12:33';

// Future Warsaw hours relative to the fixed 12:35 Warsaw clock; this browser
// runs in America/New_York, where the same instants read as 07:00-11:00.
const HOUR_13_WARSAW = Math.floor(Date.UTC(2026, 0, 15, 12, 0) / 1000);
const HOUR_14_WARSAW = HOUR_13_WARSAW + 3600;
const HOUR_15_WARSAW = HOUR_14_WARSAW + 3600;
const HOUR_16_WARSAW = HOUR_15_WARSAW + 3600;
const HOUR_17_WARSAW = HOUR_16_WARSAW + 3600;

async function mockDefaultWeather(page: Page) {
  return mockWeather(page, (route) => fulfillWeather(route, weatherPayload()));
}

/**
 * Focused mobile-project coverage: the browser runs with a non-Warsaw
 * timezone and a coarse-pointer device, while the product contract still uses
 * Europe/Warsaw and touch-friendly target sizing.
 */
test.beforeEach(async ({ page }) => {
  await setupWeatherPage(page);
});

test('renders a complete Europe/Warsaw reading and measurement associations in the mobile timezone', async ({
  page,
}) => {
  const mock = await mockDefaultWeather(page);

  await page.goto('/bbcast/');

  await expect(page.getByRole('heading', { level: 1, name: 'BBcast' })).toBeVisible();
  await expect(page.getByText('Bielsko-Biała', { exact: true })).toBeVisible();
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByText('°C', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Słaby deszcz', { exact: true })).toBeVisible();
  await expect(measurement(page, 'Odczuwalna')).toHaveText(/^-1,2\s*°C$/);
  await expect(measurement(page, 'Opady')).toHaveText(
    /^0,2\s*mm\s*Suma z 15 min przed odczytem$/,
  );
  await expect(measurement(page, 'Wiatr')).toHaveText(/^12,6\s*km\/h$/);
  await expect(page.getByText(OBSERVED_LABEL, { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Dane aktualne');
  expect(await overflowingElements(page)).toEqual([]);
  expect(mock.requests()).toBe(1);
});

test('replaces the displayed reading and forecast through touch on the refresh control', async ({
  page,
}) => {
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount === 1) {
      await fulfillWeather(
        route,
        weatherPayload({
          hourly: hourlyForecast([
            { at: HOUR_15_WARSAW, temperature: 3.3, code: 63, probability: 80 },
            { at: HOUR_16_WARSAW, temperature: 2.2, code: 3, probability: 20 },
          ]),
        }),
      );
      return;
    }
    await fulfillWeather(
      route,
      weatherPayload({
        current: {
          temperature_2m: 7.8,
          apparent_temperature: 5.6,
          time: OBSERVED_UNIX_SECONDS + 180,
        },
        hourly: hourlyForecast([
          { at: HOUR_16_WARSAW, temperature: 1.1, code: 2, probability: 10 },
          { at: HOUR_17_WARSAW, temperature: 0.6, code: 71, probability: 60 },
        ]),
      }),
    );
  });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByText(OBSERVED_LABEL, { exact: true })).toBeVisible();

  // Forecast hours read in Europe/Warsaw, not in this America/New_York browser.
  const initialRows = page.getByRole('listitem');
  await expect(initialRows.nth(0).locator('time')).toHaveText('15:00');
  await expect(initialRows.nth(1).locator('time')).toHaveText('16:00');
  await expect(page.getByText('09:00', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Umiarkowany deszcz', { exact: true })).toBeVisible();
  expect(mock.requests()).toBe(1);

  await page.getByRole('button', { name: 'Odśwież' }).tap();

  await expect(page.getByText('7,8', { exact: true })).toBeVisible();
  await expect(page.getByText(REFRESHED_LABEL, { exact: true })).toBeVisible();
  await expect(page.getByText('2,4', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('Dane aktualne');

  // The new snapshot replaces the forecast instead of merging old rows into it.
  const refreshedRows = page.getByRole('listitem');
  await expect(refreshedRows).toHaveCount(2);
  await expect(refreshedRows.nth(0).locator('time')).toHaveText('16:00');
  await expect(refreshedRows.nth(1).locator('time')).toHaveText('17:00');
  await expect(page.getByText('Słabe opady śniegu', { exact: true })).toBeVisible();
  await expect(page.getByText('Umiarkowany deszcz', { exact: true })).toHaveCount(0);
  await expect(page.getByText('3,3', { exact: true })).toHaveCount(0);
  expect(mock.requests()).toBe(2);
});

test('keeps mobile geometry, scroll position and freshness stable during an identical touch refresh', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let releaseRefresh: (() => void) | undefined;
  const refreshGate = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });
  const payload = weatherPayload({
    hourly: hourlyForecast([
      { at: HOUR_13_WARSAW, temperature: -2, code: 71, probability: 40 },
      { at: HOUR_14_WARSAW, temperature: 0, code: 3, probability: 20 },
    ]),
  });
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount > 1) {
      await refreshGate;
    }
    await fulfillWeather(route, payload);
  });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.scrollTo(0, 200));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(200);
  const before = await captureRefreshLayout(page);

  const refreshButton = page.getByRole('button', { name: 'Odśwież' });
  await refreshButton.tap();
  await expect(refreshButton).toHaveAttribute('aria-disabled', 'true');
  await expect(refreshButton).toHaveAttribute('aria-busy', 'true');
  await expect.poll(() => mock.requests()).toBe(2);
  expectRefreshLayoutUnchanged(await captureRefreshLayout(page), before);
  await expect(page.getByRole('status')).toHaveText('Dane aktualne');
  await expect(
    page.locator('[aria-live="polite"]').filter({ hasText: 'Odświeżanie danych…' }),
  ).toHaveCount(1);

  await refreshButton.tap({ force: true });
  expect(mock.requests()).toBe(2);

  releaseRefresh?.();

  await expect(refreshButton).not.toHaveAttribute('aria-busy', 'true');
  await expect(refreshButton).not.toHaveAttribute('aria-disabled', 'true');
  expectRefreshLayoutUnchanged(await captureRefreshLayout(page), before);
  expect(mock.requests()).toBe(2);
});

test('keeps appearance options on one row and forecast rows readable within coarse-pointer targets and viewport at 320px with larger text', async ({
  page,
}) => {
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          { at: HOUR_13_WARSAW, temperature: -12.4, code: 56, probability: 0 },
          { at: HOUR_14_WARSAW, temperature: null, code: 48, probability: null },
          { at: HOUR_15_WARSAW, temperature: -0.5, code: 86, probability: 100 },
        ]),
      }),
    ),
  );
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  // Long forecast rows with honest missing values stay within the viewport.
  const forecastRows = page.getByRole('listitem');
  await expect(forecastRows).toHaveCount(3);
  await expect(forecastRows.nth(0).locator('time')).toHaveText('13:00');
  await expect(forecastRows.nth(0)).toContainText('Temperatura: -12,4');
  await expect(forecastRows.nth(0)).toContainText('Pogoda: Słaba marznąca mżawka');
  await expect(forecastRows.nth(1)).toContainText('Temperatura: Brak danych');
  await expect(forecastRows.nth(1)).toContainText('Pogoda: Mgła osadzająca szadź');
  await expect(forecastRows.nth(2)).toContainText('Pogoda: Silny przelotny śnieg');
  await expect(forecastRows.nth(2)).toContainText('Szansa opadów: 100');

  const largerText = await page.addStyleTag({ content: ':root { font-size: 125%; }' });
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe('20px');

  await expectAppearanceOptionsWithinViewport(page, 320);

  await page.setViewportSize({ width: 390, height: 844 });
  await expectAppearanceOptionsWithinViewport(page, 390);

  await largerText.evaluate((element) => {
    element.parentNode?.removeChild(element);
  });
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe('16px');
  await expectAppearanceOptionsWithinViewport(page, 390);
});
