import { expect, test } from '@playwright/test';
import {
  fulfillWeather,
  measurement,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
} from './support/weather';

const OBSERVED_LABEL = '15 stycznia 2026, 12:30';

test.beforeEach(async ({ page }) => {
  await setupWeatherPage(page);
});

test('renders a complete current-weather reading and its Europe/Warsaw timestamp', async ({
  page,
}) => {
  const mock = await mockWeather(page, (route) => fulfillWeather(route, weatherPayload()));

  await page.goto('/bbcast/');

  await expect(page.getByRole('heading', { level: 1, name: 'BBcast' })).toBeVisible();
  await expect(page.getByText('Bielsko-Biała', { exact: true })).toBeVisible();
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByText('°C', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Słaby deszcz', { exact: true })).toBeVisible();
  const conditionLine = page.locator('.condition-line');
  await expect(conditionLine).toContainText('12:15–12:30');
  await expect(conditionLine).toContainText('Słaby deszcz');
  await expect(conditionLine).toContainText('0,2 mm');
  await expect(
    page.getByText(/opis i suma opadów dotyczą okresu 12:15–12:30 przed odczytem/),
  ).toBeAttached();
  await expect(measurement(page, 'Odczuwalna')).toHaveText(/^-1,2\s*°C$/);
  await expect(measurement(page, 'Wiatr')).toHaveText(/^12,6\s*km\/h$/);
  await expect(page.getByText('Dane modelowe Open-Meteo', { exact: true })).toBeVisible();
  await expect(page.getByText('Stan na', { exact: true })).toBeVisible();
  await expect(page.getByText(OBSERVED_LABEL, { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  await expect(page.getByRole('link', { name: 'Open-Meteo' })).toHaveAttribute(
    'href',
    'https://open-meteo.com/',
  );
  await page.getByText('O danych', { exact: true }).click();
  await expect(page.getByText(/Pogodę dla centrum Bielska-Białej/)).toBeVisible();
  await expect(page.getByText(/modele meteorologiczne|modeli meteorologicznych/)).toBeVisible();
  expect(mock.requests()).toBe(1);
});

test('transitions from loading to a valid result', async ({ page }) => {
  let releaseRequest: (() => void) | undefined;
  const requestGate = new Promise<void>((resolve) => {
    releaseRequest = resolve;
  });

  await mockWeather(page, async (route) => {
    await requestGate;
    await fulfillWeather(route, weatherPayload());
  });

  await page.goto('/bbcast/');
  await expect(page.getByRole('status')).toHaveText('Pobieranie danych…');
  await expect(page.locator('.temperature-placeholder')).toBeVisible();
  await expect(page.locator('.temperature--empty')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.temperature-placeholder')).toHaveText('');

  releaseRequest?.();

  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
});

test('recovers from an error through manual retry', async ({ page }) => {
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount === 1) {
      await fulfillWeather(route, { error: true }, 503);
      return;
    }
    await fulfillWeather(route, weatherPayload({ current: { temperature_2m: -5.2 } }));
  });

  await page.goto('/bbcast/');

  await expect(page.getByText('Nie udało się pobrać danych')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('HTTP 503');

  await page.getByRole('button', { name: 'Odśwież' }).click();

  await expect(page.getByText('-5,2', { exact: true })).toBeVisible();
  await expect(page.getByText('°C', { exact: true })).toHaveCount(2);
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  expect(mock.requests()).toBe(2);
});

test('preserves the last valid reading when a refresh fails', async ({ page }) => {
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount === 1) {
      await fulfillWeather(route, weatherPayload());
      return;
    }
    await fulfillWeather(route, { error: true }, 500);
  });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Odśwież' }).click();

  await expect(page.getByRole('alert')).toContainText('Nie udało się odświeżyć danych.');
  await expect(page.getByRole('alert')).toContainText('Nadal widzisz ostatnie dostępne dane.');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByText(OBSERVED_LABEL, { exact: true })).toBeVisible();
  await expect(page.getByText('Słaby deszcz', { exact: true })).toBeVisible();
  await expect(page.getByText('-1,2', { exact: true })).toBeVisible();
  await expect(page.getByText('0,2', { exact: true })).toBeVisible();
  await expect(page.getByText('12,6', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Odśwież' })).toBeEnabled();
  expect(mock.requests()).toBe(2);
});

test('marks data stale as time passes and never polls the provider', async ({ page }) => {
  const mock = await mockWeather(page, (route) => fulfillWeather(route, weatherPayload()));

  await page.goto('/bbcast/');
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  expect(mock.requests()).toBe(1);

  await page.clock.fastForward(26 * 60 * 1000);

  await expect(page.getByRole('status')).toHaveText(
    'Nieaktualny odczyt (ponad 30 min)',
  );
  expect(mock.requests()).toBe(1);
});

test('blocks manual retry until a Retry-After deadline and releases it in the browser', async ({
  page,
}) => {
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount === 1) {
      await fulfillWeather(route, { error: true }, 429, {
        'retry-after': '45',
        'access-control-expose-headers': 'retry-after',
      });
      return;
    }
    await fulfillWeather(route, weatherPayload({ current: { temperature_2m: 3.3 } }));
  });

  await page.goto('/bbcast/');

  const coolingButton = page.getByRole('button', { name: 'Odśwież' });
  await expect(coolingButton).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByText(/Możesz spróbować ponownie po godz. \d{2}:\d{2}:\d{2}\./)).toBeVisible();

  // A click during the cooldown must not start another request.
  await coolingButton.click({ force: true });
  expect(mock.requests()).toBe(1);

  // Freeze the clock slightly ahead of the current page time so the deadline
  // is measured against a stable reference without racing the running clock.
  const pauseAt = await page.evaluate(() => Date.now() + 1_000);
  await page.clock.pauseAt(pauseAt);

  await page.clock.runFor(30_000);
  await expect(page.getByRole('button', { name: 'Odśwież' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await expect(page.getByText(/Możesz spróbować ponownie po godz. \d{2}:\d{2}:\d{2}\./)).toBeVisible();
  expect(mock.requests()).toBe(1);

  await page.clock.runFor(15_001);
  const retryButton = page.getByRole('button', { name: 'Odśwież' });
  await expect(retryButton).not.toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByText(/Możesz spróbować ponownie/)).toHaveCount(0);
  expect(mock.requests()).toBe(1);

  await retryButton.click();
  await expect(page.getByText('3,3', { exact: true })).toBeVisible();
  expect(mock.requests()).toBe(2);
});

test('allows an immediate retry when the browser cannot read Retry-After', async ({ page }) => {
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount === 1) {
      // Retry-After is not a CORS-safelisted response header, so a cross-origin
      // response hides it from JavaScript unless it is explicitly exposed.
      await fulfillWeather(route, { error: true }, 429, { 'retry-after': '300' });
      return;
    }
    await fulfillWeather(route, weatherPayload({ current: { temperature_2m: 4.1 } }));
  });

  await page.goto('/bbcast/');

  const retryButton = page.getByRole('button', { name: 'Odśwież' });
  await expect(retryButton).not.toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByText(/Możesz spróbować ponownie/)).toHaveCount(0);

  await retryButton.click();
  await expect(page.getByText('4,1', { exact: true })).toBeVisible();
  expect(mock.requests()).toBe(2);
});

test('requests only the weather API and its own origin', async ({ page }) => {
  const requestedUrls: string[] = [];
  page.on('request', (request) => {
    requestedUrls.push(request.url());
  });

  await mockWeather(page, (route) => fulfillWeather(route, weatherPayload()));

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  const appOrigin = new URL(page.url()).origin;
  const externalRequests = requestedUrls.filter(
    (url) =>
      url.startsWith('http') &&
      !url.startsWith(appOrigin) &&
      !url.startsWith('https://api.open-meteo.com'),
  );

  expect(externalRequests).toEqual([]);
  expect(
    requestedUrls.some((url) => url.startsWith('https://api.open-meteo.com')),
  ).toBe(true);
});

test('keeps keyboard focus on the refresh control across successful refreshes', async ({
  page,
}) => {
  const releaseRequests: Array<() => void> = [];
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount > 1) {
      await new Promise<void>((resolve) => releaseRequests.push(resolve));
    }
    await fulfillWeather(route, weatherPayload());
  });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Systemowy' })).toBeFocused();
  await page.keyboard.press('Tab');
  const refreshButton = page.getByRole('button', { name: 'Odśwież' });
  await expect(refreshButton).toBeFocused();

  await page.keyboard.press('Enter');

  const busyButton = page.getByRole('button', { name: 'Odśwież' });
  await expect(busyButton).toBeFocused();
  await expect(busyButton).toHaveJSProperty('disabled', false);
  await expect(busyButton).toHaveAttribute('aria-disabled', 'true');
  await expect(busyButton).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  await expect.poll(() => mock.requests()).toBe(2);

  await page.keyboard.press('Enter');
  await expect(busyButton).toBeFocused();
  expect(mock.requests()).toBe(2);

  releaseRequests.shift()?.();

  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  await expect(refreshButton).toBeFocused();
  await expect(refreshButton).not.toHaveAttribute('aria-disabled', 'true');
  await expect(refreshButton).not.toHaveAttribute('aria-busy', 'true');
  expect(mock.requests()).toBe(2);

  await page.keyboard.press('Enter');

  await expect(busyButton).toBeFocused();
  await expect(busyButton).toHaveAttribute('aria-busy', 'true');
  await expect.poll(() => mock.requests()).toBe(3);

  await page.keyboard.press('Enter');
  await expect(busyButton).toBeFocused();
  expect(mock.requests()).toBe(3);

  releaseRequests.shift()?.();

  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  await expect(refreshButton).toBeFocused();
  expect(mock.requests()).toBe(3);
});

test('keeps keyboard focus on the refresh control after a failed refresh', async ({ page }) => {
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount === 2) {
      await fulfillWeather(route, { error: true }, 500);
      return;
    }
    await fulfillWeather(
      route,
      weatherPayload({
        current: { temperature_2m: requestCount === 1 ? 2.4 : 3.1 },
      }),
    );
  });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Systemowy' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Odśwież' })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.getByRole('alert')).toContainText('Nie udało się odświeżyć danych.');
  const retryButton = page.getByRole('button', { name: 'Odśwież' });
  await expect(retryButton).toBeFocused();
  expect(mock.requests()).toBe(2);

  await page.keyboard.press('Enter');

  await expect(page.getByText('3,1', { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  await expect(page.getByRole('button', { name: 'Odśwież' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Odśwież' })).not.toHaveAttribute(
    'aria-disabled',
    'true',
  );
  expect(mock.requests()).toBe(3);
});

test('does not steal focus when the user moves away during a refresh', async ({ page }) => {
  let releaseRequest: (() => void) | undefined;
  const requestGate = new Promise<void>((resolve) => {
    releaseRequest = resolve;
  });
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount > 1) {
      await requestGate;
    }
    await fulfillWeather(route, weatherPayload());
  });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Systemowy' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Odśwież' })).toBeFocused();
  await page.keyboard.press('Enter');

  const openMeteoLink = page.getByRole('link', { name: 'Open-Meteo' });
  await page.keyboard.press('Tab');
  await expect(page.getByText('O danych', { exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(openMeteoLink).toBeFocused();

  releaseRequest?.();

  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  await expect(openMeteoLink).toBeFocused();
  await expect(page.getByRole('button', { name: 'Odśwież' })).not.toBeFocused();
  expect(mock.requests()).toBe(2);
});
