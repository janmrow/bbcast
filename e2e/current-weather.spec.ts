import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { overflowingElements } from './geometry';

const API_URL = 'https://api.open-meteo.com/**';
const FIXED_NOW = new Date('2026-01-15T11:35:00Z');
const OBSERVED_SECONDS = Math.floor(Date.parse('2026-01-15T11:30:00Z') / 1000);
const OBSERVED_LABEL = '15 stycznia 2026, 12:30';

interface WeatherPayloadOptions {
  temperature?: number | null;
  observedAtSeconds?: number;
  latitude?: number;
  longitude?: number;
  current?: Record<string, unknown>;
  units?: Record<string, unknown>;
}

function weatherPayload({
  temperature = 2.4,
  observedAtSeconds = OBSERVED_SECONDS,
  latitude = 49.81663,
  longitude = 19.039642,
  current = {},
  units = {},
}: WeatherPayloadOptions = {}): unknown {
  return {
    latitude,
    longitude,
    timezone: 'Europe/Warsaw',
    current_units: {
      temperature_2m: '°C',
      apparent_temperature: '°C',
      weather_code: 'wmo code',
      precipitation: 'mm',
      wind_speed_10m: 'km/h',
      interval: 'seconds',
      is_day: '',
      ...units,
    },
    current: {
      temperature_2m: temperature,
      apparent_temperature: -1.2,
      weather_code: 61,
      precipitation: 0.2,
      wind_speed_10m: 12.6,
      is_day: 1,
      time: observedAtSeconds,
      interval: 900,
      ...current,
    },
  };
}

async function fulfillWeather(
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

interface WeatherMock {
  requests: () => number;
}

async function mockWeather(
  page: Page,
  handler: (route: Route, requestCount: number) => Promise<void>,
): Promise<WeatherMock> {
  let requestCount = 0;

  await page.route(API_URL, async (route) => {
    requestCount += 1;
    await handler(route, requestCount);
  });

  return { requests: () => requestCount };
}

function measurement(page: Page, label: string): Locator {
  return page
    .getByRole('term')
    .filter({ hasText: label })
    .locator('xpath=..')
    .getByRole('definition');
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: FIXED_NOW });
  // Safety net: an unmocked weather request fails instead of reaching the live API.
  await page.route(API_URL, (route) => route.abort('failed'));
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
  await expect(measurement(page, 'Odczuwalna')).toHaveText(/^-1,2\s*°C$/);
  await expect(measurement(page, 'Opady')).toHaveText(/^0,2\s*mm\s*Suma z 15 min przed odczytem$/);
  await expect(measurement(page, 'Wiatr')).toHaveText(/^12,6\s*km\/h$/);
  await expect(page.getByText('Dane z', { exact: true })).toBeVisible();
  await expect(page.getByText(OBSERVED_LABEL, { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Dane aktualne');
  await expect(page.getByRole('link', { name: 'Open-Meteo' })).toHaveAttribute(
    'href',
    'https://open-meteo.com/',
  );
  await page.getByText('O danych', { exact: true }).click();
  await expect(page.getByText(/modelu meteorologicznego Open-Meteo/)).toBeVisible();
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
  await expect(page.getByRole('status')).toHaveText('Dane aktualne');
});

test('does not turn invalid data into a temperature', async ({ page }) => {
  await mockWeather(page, (route) => fulfillWeather(route, weatherPayload({ temperature: null })));

  await page.goto('/bbcast/');

  await expect(page.getByText('Nie udało się pobrać danych')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Nie udało się potwierdzić poprawności danych z Open-Meteo');
  await expect(page.getByText('°C', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('Brak aktualnych danych');
});

test('rejects a reading returned for a clearly different location', async ({ page }) => {
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({ temperature: 9.9, latitude: 52.2297, longitude: 21.0122 }),
    ),
  );

  await page.goto('/bbcast/');

  await expect(page.getByText('Nie udało się pobrać danych')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Nie udało się potwierdzić poprawności danych z Open-Meteo');
  await expect(page.getByText('9,9', { exact: true })).toHaveCount(0);
  await expect(page.getByText('°C', { exact: true })).toHaveCount(0);
});

test('rejects a materially future weather timestamp', async ({ page }) => {
  const futureSeconds = Math.floor(FIXED_NOW.getTime() / 1000) + 2 * 60 * 60;
  await mockWeather(page, (route) =>
    fulfillWeather(route, weatherPayload({ observedAtSeconds: futureSeconds })),
  );

  await page.goto('/bbcast/');

  await expect(page.getByText('Nie udało się pobrać danych')).toBeVisible();
  await expect(page.getByText('°C', { exact: true })).toHaveCount(0);
});

test('recovers from an error through manual retry', async ({ page }) => {
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount === 1) {
      await fulfillWeather(route, { error: true }, 503);
      return;
    }
    await fulfillWeather(route, weatherPayload({ temperature: -5.2 }));
  });

  await page.goto('/bbcast/');

  await expect(page.getByText('Nie udało się pobrać danych')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('HTTP 503');

  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click();

  await expect(page.getByText('-5,2', { exact: true })).toBeVisible();
  await expect(page.getByText('°C', { exact: true })).toHaveCount(2);
  await expect(page.getByRole('status')).toHaveText('Dane aktualne');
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
  await expect(page.getByRole('button', { name: 'Spróbuj ponownie' })).toBeEnabled();
  expect(mock.requests()).toBe(2);
});

test('marks data stale as time passes and never polls the provider', async ({ page }) => {
  const mock = await mockWeather(page, (route) => fulfillWeather(route, weatherPayload()));

  await page.goto('/bbcast/');
  await expect(page.getByRole('status')).toHaveText('Dane aktualne');
  expect(mock.requests()).toBe(1);

  await page.clock.fastForward(26 * 60 * 1000);

  await expect(page.getByRole('status')).toHaveText(
    'Dane są nieaktualne. Mają ponad 30 minut.',
  );
  expect(mock.requests()).toBe(1);
});

test('serializes repeated refresh interactions into one active request', async ({ page }) => {
  const mock = await mockWeather(page, (route, requestCount) =>
    fulfillWeather(
      route,
      weatherPayload({ temperature: requestCount === 1 ? 2.4 : 3.1 }),
    ),
  );

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Odśwież' }).evaluate((element) => {
    const button = element as HTMLButtonElement;
    button.click();
    button.click();
    button.click();
  });

  await expect(page.getByText('3,1', { exact: true })).toBeVisible();
  expect(mock.requests()).toBe(2);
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
    await fulfillWeather(route, weatherPayload({ temperature: 3.3 }));
  });

  await page.goto('/bbcast/');

  const coolingButton = page.getByRole('button', { name: 'Poczekaj chwilę…' });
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
  await expect(page.getByRole('button', { name: 'Poczekaj chwilę…' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await expect(page.getByText(/Możesz spróbować ponownie po godz. \d{2}:\d{2}:\d{2}\./)).toBeVisible();
  expect(mock.requests()).toBe(1);

  await page.clock.runFor(15_001);
  const retryButton = page.getByRole('button', { name: 'Spróbuj ponownie' });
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
    await fulfillWeather(route, weatherPayload({ temperature: 4.1 }));
  });

  await page.goto('/bbcast/');

  const retryButton = page.getByRole('button', { name: 'Spróbuj ponownie' });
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

for (const viewport of [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
]) {
  test(`fits ${viewport.width}px without horizontal overflow and keeps the overview in view`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await mockWeather(page, (route) =>
      fulfillWeather(
        route,
        weatherPayload({
          temperature: -12.4,
          current: {
            apparent_temperature: -18.7,
            weather_code: 81,
            precipitation: 1.8,
            wind_speed_10m: 24.3,
            is_day: 0,
          },
        }),
      ),
    );

    await page.goto('/bbcast/');

    await expect(
      page.getByText('Umiarkowany przelotny deszcz', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText('-12,4', { exact: true })).toBeVisible();
    await expect(page.getByText('24,3', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Odśwież' })).toBeInViewport();
    expect(await overflowingElements(page)).toEqual([]);
  });
}

test('keeps a valid core visible when supplementary values are unavailable', async ({ page }) => {
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        current: {
          apparent_temperature: null,
          precipitation: null,
          wind_speed_10m: -1,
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
    ),
  );

  await page.goto('/bbcast/');

  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByText('Brak opisu pogody', { exact: true })).toBeVisible();
  await expect(page.getByText('Brak danych', { exact: true })).toHaveCount(3);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('Część danych jest niedostępna');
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

  const busyButton = page.getByRole('button', { name: 'Odświeżanie…' });
  await expect(busyButton).toBeFocused();
  await expect(busyButton).toHaveJSProperty('disabled', false);
  await expect(busyButton).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('status')).toHaveText('Dane aktualne. Odświeżanie danych…');
  await expect.poll(() => mock.requests()).toBe(2);

  await page.keyboard.press('Enter');
  await expect(busyButton).toBeFocused();
  expect(mock.requests()).toBe(2);

  releaseRequests.shift()?.();

  await expect(page.getByRole('status')).toHaveText('Dane aktualne');
  await expect(refreshButton).toBeFocused();
  expect(mock.requests()).toBe(2);

  await page.keyboard.press('Enter');

  await expect(busyButton).toBeFocused();
  await expect.poll(() => mock.requests()).toBe(3);

  await page.keyboard.press('Enter');
  await expect(busyButton).toBeFocused();
  expect(mock.requests()).toBe(3);

  releaseRequests.shift()?.();

  await expect(page.getByRole('status')).toHaveText('Dane aktualne');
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
      weatherPayload({ temperature: requestCount === 1 ? 2.4 : 3.1 }),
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
  const retryButton = page.getByRole('button', { name: 'Spróbuj ponownie' });
  await expect(retryButton).toBeFocused();
  expect(mock.requests()).toBe(2);

  await page.keyboard.press('Enter');

  await expect(page.getByText('3,1', { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Dane aktualne');
  await expect(page.getByRole('button', { name: 'Odśwież' })).toBeFocused();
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

  await expect(page.getByRole('status')).toHaveText('Dane aktualne');
  await expect(openMeteoLink).toBeFocused();
  await expect(page.getByRole('button', { name: 'Odśwież' })).not.toBeFocused();
  expect(mock.requests()).toBe(2);
});
