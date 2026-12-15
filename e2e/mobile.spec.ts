import { expect, test, type Page } from '@playwright/test';
import {
  expectAppearanceOptionsWithinViewport,
  overflowingElements,
} from './support/geometry';
import {
  fulfillWeather,
  measurement,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
} from './support/weather';

const OBSERVED_LABEL = '15 stycznia 2026, 12:30';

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

test('marks data stale as time passes and never polls the provider', async ({ page }) => {
  const mock = await mockDefaultWeather(page);

  await page.goto('/bbcast/');
  await expect(page.getByRole('status')).toHaveText('Dane aktualne');
  expect(mock.requests()).toBe(1);

  await page.clock.fastForward(26 * 60 * 1000);

  await expect(page.getByRole('status')).toHaveText(
    'Dane są nieaktualne. Mają ponad 30 minut.',
  );
  expect(mock.requests()).toBe(1);
});

test('keeps appearance options on one row within coarse-pointer targets and viewport at 320px with larger text', async ({
  page,
}) => {
  await mockDefaultWeather(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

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
