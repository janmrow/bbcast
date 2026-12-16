import { expect, test } from '@playwright/test';
import {
  captureRefreshButtonAppearance,
  captureRefreshLayout,
  expectRefreshButtonAppearanceRestored,
  expectRefreshLayoutUnchanged,
} from './support/geometry';
import {
  OBSERVED_UNIX_SECONDS,
  fulfillWeather,
  hourlyForecast,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
} from './support/weather';

const HOUR_13 = Math.floor(Date.UTC(2026, 0, 15, 12, 0) / 1000);
const HOUR_14 = HOUR_13 + 3600;

function completePayload(current: Record<string, unknown> = {}) {
  return weatherPayload({
    current,
    hourly: hourlyForecast([
      { at: HOUR_13, temperature: -2, code: 71, probability: 40, isDay: 1 },
      { at: HOUR_14, temperature: 0, code: 3, probability: 20, isDay: 1 },
    ]),
  });
}

test.beforeEach(async ({ page }) => {
  await setupWeatherPage(page);
});

test('keeps desktop geometry, focus and freshness stable during an identical keyboard refresh', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  let releaseRefresh: (() => void) | undefined;
  const refreshGate = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount > 1) {
      await refreshGate;
    }
    await fulfillWeather(route, completePayload());
  });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await page.evaluate(() => document.fonts.ready);

  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Systemowy' })).toBeFocused();
  await page.keyboard.press('Tab');
  const refreshButton = page.getByRole('button', { name: 'Odśwież' });
  await expect(refreshButton).toBeFocused();

  const iconAnimation = () =>
    page.locator('.refresh-icon').evaluate((icon) => {
      const iconStyle = getComputedStyle(icon);
      const dot = icon.querySelector('.refresh-icon-dot');
      const dotStyle = dot === null ? null : getComputedStyle(dot);
      return {
        iconName: iconStyle.animationName,
        iconDelay: iconStyle.animationDelay,
        dotName: dotStyle?.animationName ?? null,
        dotDelay: dotStyle?.animationDelay ?? null,
      };
    });

  expect(await iconAnimation()).toMatchObject({ iconName: 'none', dotName: 'none' });
  const before = await captureRefreshLayout(page);
  const beforeAppearance = await captureRefreshButtonAppearance(page);

  await page.keyboard.press('Enter');
  await expect(refreshButton).toHaveAttribute('aria-disabled', 'true');
  await expect(refreshButton).toHaveAttribute('aria-busy', 'true');
  await expect(refreshButton).toHaveAttribute('data-busy', 'true');
  await expect.poll(() => mock.requests()).toBe(2);

  expectRefreshLayoutUnchanged(await captureRefreshLayout(page), before);
  await expectRefreshButtonAppearanceRestored(page, beforeAppearance);
  await expect(refreshButton).toBeFocused();
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  await expect(page.locator('[aria-live="polite"]').filter({ hasText: 'Odświeżanie danych…' })).toHaveCount(1);
  expect(await iconAnimation()).toMatchObject({
    iconName: 'refresh-spin',
    iconDelay: '0.3s',
    dotName: 'refresh-cue',
    dotDelay: '0.3s',
  });

  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  expect(mock.requests()).toBe(2);

  releaseRefresh?.();

  await expect(refreshButton).not.toHaveAttribute('aria-busy', 'true');
  await expect(refreshButton).not.toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('[aria-live="polite"]').filter({ hasText: 'Odświeżanie danych…' })).toHaveCount(0);
  expectRefreshLayoutUnchanged(await captureRefreshLayout(page), before);
  await expectRefreshButtonAppearanceRestored(page, beforeAppearance);
  await expect(page.locator('.refresh-feedback')).toHaveText(
    'Sprawdzono dane.',
  );
  await expect(page.locator('.refresh-feedback')).toHaveAttribute(
    'aria-live',
    'polite',
  );
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  expect(await iconAnimation()).toMatchObject({ iconName: 'none', dotName: 'none' });
  await expect(refreshButton).toBeFocused();
  expect(mock.requests()).toBe(2);
});

test('keeps the failure notice stable during a manual retry and then applies changed weather', async ({
  page,
}) => {
  let releaseRetry: (() => void) | undefined;
  const retryGate = new Promise<void>((resolve) => {
    releaseRetry = resolve;
  });
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount === 1) {
      await fulfillWeather(route, completePayload());
      return;
    }
    if (requestCount === 2) {
      await fulfillWeather(route, { error: true }, 503);
      return;
    }
    await retryGate;
    await fulfillWeather(route, completePayload({ temperature_2m: 3.1 }));
  });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  const refreshButton = page.getByRole('button', { name: 'Odśwież' });
  await refreshButton.focus();
  await page.keyboard.press('Enter');
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Nie udało się odświeżyć danych.');
  await expect(page.getByText(/Prognoza nie została odświeżona/)).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveAttribute('data-tone', 'muted');
  const alertText = await alert.innerText();
  const beforeRetry = await captureRefreshLayout(page);

  await page.keyboard.press('Enter');
  await expect(refreshButton).toBeFocused();
  await expect(refreshButton).toHaveAttribute('aria-disabled', 'true');
  await expect(refreshButton).toHaveAttribute('aria-busy', 'true');
  await expect.poll(() => mock.requests()).toBe(3);

  await expect(page.getByRole('alert')).toHaveText(alertText);
  await expect(page.getByRole('alert')).toHaveCount(1);
  expectRefreshLayoutUnchanged(await captureRefreshLayout(page), beforeRetry);
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.locator('.refresh-feedback')).toHaveText('');

  releaseRetry?.();

  await expect(page.getByText('3,1', { exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.refresh-feedback')).toHaveText(
    'Sprawdzono dane.',
  );
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  await expect(page.getByRole('status')).toHaveAttribute('data-tone', 'fresh');
  expect(mock.requests()).toBe(3);
});

test('updates a forecast-only change while keeping the source timestamp and freshness separate', async ({
  page,
}) => {
  const mock = await mockWeather(page, async (route, requestCount) => {
    const probability = requestCount === 1 ? 20 : 75;
    const temperature = requestCount === 1 ? -2 : 4.5;
    await fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          {
            at: HOUR_13,
            temperature,
            code: requestCount === 1 ? 3 : 61,
            probability,
            apparentTemperature: temperature - 2,
            precipitation: requestCount === 1 ? 0 : 1.5,
            windSpeed: 12,
            windGusts: 24,
          },
          {
            at: HOUR_14,
            temperature,
            code: 3,
            probability: 10,
            apparentTemperature: temperature - 2,
            precipitation: 0,
            windSpeed: 10,
            windGusts: 20,
          },
        ]),
      }),
    );
  });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.locator('.observed')).toContainText('15 stycznia 2026, 12:30');

  const refreshButton = page.getByRole('button', { name: 'Odśwież' });
  await refreshButton.click();

  await expect(page.locator('.refresh-feedback')).toHaveText('Sprawdzono dane.');
  await expect(page.locator('.observed')).toContainText('15 stycznia 2026, 12:30');
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  await expect(page.locator('.refresh-feedback')).not.toHaveText(
    'Pobrano nowszy odczyt.',
  );
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByRole('listitem').first().locator('.forecast-probability')).toContainText(
    'Szansa opadów: 75',
  );
  await expect(page.getByRole('listitem').first().locator('.forecast-temp')).toContainText(
    'Temperatura: 4,5',
  );
  await expect(page.locator('.outlook-text')).toContainText('75%');
  expect(mock.requests()).toBe(2);
});

test('keeps current weather visible and reports a neutral check when a refresh loses and restores the forecast', async ({
  page,
}) => {
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount === 2) {
      await fulfillWeather(route, weatherPayload({ hourly: null }));
      return;
    }
    await fulfillWeather(route, completePayload());
  });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(2);

  const refreshButton = page.getByRole('button', { name: 'Odśwież' });
  await refreshButton.click();

  await expect(page.getByRole('listitem')).toHaveCount(0);
  await expect(
    page.getByText('Prognoza jest chwilowo niedostępna.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.locator('.observed')).toContainText('15 stycznia 2026, 12:30');
  await expect(page.locator('.refresh-feedback')).toHaveText('Sprawdzono dane.');
  await expect(page.locator('.refresh-feedback')).not.toHaveText(
    'Zaktualizowano prognozę.',
  );
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');

  await refreshButton.click();

  await expect(page.getByRole('listitem')).toHaveCount(2);
  await expect(
    page.getByText('Prognoza jest chwilowo niedostępna.', { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.locator('.refresh-feedback')).toHaveText('Sprawdzono dane.');
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  expect(mock.requests()).toBe(3);
});

test('respects reduced motion while providing a delayed non-motion busy cue and accessible status', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let releaseRefresh: (() => void) | undefined;
  const refreshGate = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount > 1) {
      await refreshGate;
    }
    await fulfillWeather(
      route,
      completePayload(
        requestCount > 1
          ? { temperature_2m: 3.1, time: OBSERVED_UNIX_SECONDS + 60 }
          : {},
      ),
    );
  });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  const refreshButton = page.getByRole('button', { name: 'Odśwież' });
  const dotState = () =>
    page.locator('.refresh-icon-dot').evaluate((dot) => {
      const dotStyle = getComputedStyle(dot);
      const icon = dot.closest('.refresh-icon');
      return {
        iconAnimationName: icon === null ? null : getComputedStyle(icon).animationName,
        dotAnimationName: dotStyle.animationName,
        dotAnimationDelay: dotStyle.animationDelay,
        dotOpacity: dotStyle.opacity,
      };
    });

  await expect.poll(async () => (await dotState()).dotOpacity).toBe('0');
  await refreshButton.click();
  await expect(refreshButton).toHaveAttribute('aria-busy', 'true');
  await expect.poll(() => mock.requests()).toBe(2);

  const pendingCue = await dotState();
  expect(pendingCue).toMatchObject({
    iconAnimationName: 'none',
    dotAnimationName: 'refresh-cue',
    dotAnimationDelay: '0.3s',
  });
  await expect(
    page.locator('[aria-live="polite"]').filter({ hasText: 'Odświeżanie danych…' }),
  ).toHaveCount(1);
  await expect.poll(async () => (await dotState()).dotOpacity, { timeout: 2_000 }).toBe('1');

  releaseRefresh?.();

  await expect(page.getByText('3,1', { exact: true })).toBeVisible();
  await expect(refreshButton).not.toHaveAttribute('aria-busy', 'true');
  await expect.poll(async () => (await dotState()).dotOpacity).toBe('0');
  expect(mock.requests()).toBe(2);
});
