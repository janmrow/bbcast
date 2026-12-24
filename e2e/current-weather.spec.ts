import { expect, test } from '@playwright/test';
import {
  fulfillWeather,
  measurement,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
} from './support/weather';

const WEATHER_API_ORIGIN = 'https://api.open-meteo.com';
const AIR_QUALITY_API_ORIGIN = 'https://air-quality-api.open-meteo.com';
const WARNINGS_API_ORIGIN = 'https://danepubliczne.imgw.pl';
const ALLOWED_API_ORIGINS = new Set([
  WEATHER_API_ORIGIN,
  AIR_QUALITY_API_ORIGIN,
  WARNINGS_API_ORIGIN,
]);

function isExternalHttpRequest(url: string, appOrigin: string): boolean {
  const parsed = new URL(url);
  return (
    (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
    parsed.origin !== appOrigin &&
    !ALLOWED_API_ORIGINS.has(parsed.origin)
  );
}

function isWeatherApiRequest(url: string): boolean {
  return new URL(url).origin === WEATHER_API_ORIGIN;
}

test.beforeEach(async ({ page }) => {
  await setupWeatherPage(page);
});

test('renders a complete current-weather reading, shared precipitation window and provenance', async ({
  page,
}) => {
  const mock = await mockWeather(page, (route) => fulfillWeather(route, weatherPayload()));

  await page.goto('/bbcast/');

  await expect(page.getByRole('heading', { level: 1, name: 'BBcast' })).toBeVisible();
  await expect(page.getByText('Bielsko-Biała', { exact: true })).toBeVisible();
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(page.locator('.temperature-unit')).toHaveText('°C');
  await expect(measurement(page, 'Odczuwalna')).toHaveText(/^-1,2°\s*Celsjusza$/);
  await expect(measurement(page, 'Wiatr')).toHaveText(/^12,6\s*km\/h$/);

  await expect(page.getByText('Słaby deszcz', { exact: true })).toBeVisible();
  const shared = page.locator('.condition-block--precip');
  await expect(shared).toContainText('12:15–12:30');
  await expect(shared).toContainText('Słaby deszcz');
  await expect(shared).toContainText(/0,2\s*mm/);
  await expect(shared).toContainText('przed odczytem');
  await expect(page.locator('.fact--precip')).toHaveCount(0);

  await expect(page.locator('.observed')).toContainText('Stan na');
  await expect(page.locator('.observed time')).toHaveText('12:30');
  await expect(page.locator('.observed')).toContainText('15 stycznia 2026, 12:30');
  await expect(page.getByRole('status')).toHaveText('');
  await expect(page.getByText('Aktualny odczyt', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Dane modelowe Open-Meteo', { exact: true })).toHaveCount(0);

  await expect(
    page.getByRole('link', { name: 'Open-Meteo', exact: true }),
  ).toHaveAttribute('href', 'https://open-meteo.com/');
  await expect(page.getByRole('link', { name: 'CC BY 4.0' })).toHaveAttribute(
    'href',
    'https://creativecommons.org/licenses/by/4.0/',
  );

  await page.getByText('O danych', { exact: true }).click();
  await expect(page.getByText(/centrum Bielska-Białej/)).toBeVisible();
  await expect(page.getByText(/Model szacuje pogodę/)).toBeVisible();
  await expect(page.getByText(/adres IP/)).toBeVisible();
  await expect(page.getByText(/zapamiętuje tylko wybrany motyw/i)).toBeVisible();
  await expect(page.getByText(/bbcast:appearance/)).toHaveCount(0);
  expect(mock.requests()).toBe(1);
});

test('keeps instant cloud precipitation on a separate Opady fact and shows an unambiguous older date', async ({
  page,
}) => {
  await page.clock.setFixedTime(Date.UTC(2026, 0, 15, 23, 30));
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        current: {
          weather_code: 45,
          precipitation: 0.2,
          time: Math.floor(Date.UTC(2026, 0, 14, 11, 30) / 1000),
        },
      }),
    ),
  );

  await page.goto('/bbcast/');

  await expect(page.getByText('Mgła', { exact: true })).toBeVisible();
  await expect(page.locator('.condition-block--precip')).toHaveCount(0);
  const precipFact = page.locator('.fact--precip');
  await expect(precipFact).toContainText('Opady');
  await expect(precipFact).toContainText(/0,2\s*mm/);
  await expect(precipFact).toContainText('12:15–12:30');
  await expect(page.locator('.observed')).toContainText('14 stycznia 2026, 12:30');
  await expect(page.getByRole('status')).toHaveText('Dane sprzed ponad 30 min');
  await expect(page.getByRole('status')).toHaveAttribute('data-tone', 'stale');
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
  await expect(page.locator('.temperature-placeholder').locator('xpath=ancestor::*[@aria-hidden="true"][1]')).not.toHaveCount(0);
  await expect(page.locator('.temperature-placeholder')).toHaveText('');

  releaseRequest?.();

  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(page.getByRole('status')).toHaveText('');
  await expect(page.getByRole('status')).toHaveAttribute('data-tone', 'fresh');
});

test('recovers from an error through the visibly labelled manual retry', async ({ page }) => {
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
  const retry = page.getByRole('button', { name: 'Odśwież dane' });
  await expect(retry).toBeVisible();
  await expect(retry.locator('.refresh-label')).toBeVisible();

  await retry.click();

  await expect(page.locator('.temperature-value')).toHaveText('-5,2');
  await expect(page.getByRole('status')).toHaveText('');
  await expect(page.getByRole('status')).toHaveAttribute('data-tone', 'fresh');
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
  await expect(page.locator('.temperature-value')).toHaveText('2,4');

  await page.getByRole('button', { name: 'Odśwież dane' }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Nie udało się odświeżyć.');
  await expect(alert).toContainText('Widzisz ostatnie dostępne dane.');
  await expect(alert).toContainText('HTTP 500');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(page.locator('.observed time')).toHaveText('12:30');
  await expect(page.getByText('Słaby deszcz', { exact: true })).toBeVisible();
  await expect(measurement(page, 'Odczuwalna')).toHaveText(/^-1,2°\s*Celsjusza$/);
  await expect(measurement(page, 'Wiatr')).toHaveText(/^12,6\s*km\/h$/);
  await expect(page.locator('.condition-block--precip')).toContainText(/0,2\s*mm/);
  const refreshButton = page.getByRole('button', { name: 'Odśwież dane' });
  await expect(refreshButton).toHaveAttribute('aria-disabled', 'false');
  await expect(refreshButton).toHaveAttribute('aria-busy', 'false');
  expect(mock.requests()).toBe(2);
});

test('marks data stale as time passes and never polls the provider', async ({ page }) => {
  const mock = await mockWeather(page, (route) => fulfillWeather(route, weatherPayload()));

  await page.goto('/bbcast/');
  await expect(page.getByRole('status')).toHaveText('');
  expect(mock.requests()).toBe(1);

  await page.clock.fastForward(65 * 60 * 1000);

  await expect(page.getByRole('status')).toHaveText('Dane sprzed ponad 30 min');
  await expect(page.getByRole('status')).toHaveAttribute('data-tone', 'stale');
  expect(mock.requests()).toBe(1);
});

test('pauses the weather request until a Retry-After deadline while keeping other sources refreshable', async ({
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

  const coolingButton = page.getByRole('button', { name: 'Odśwież dane' });
  await expect(coolingButton).toHaveAttribute('aria-disabled', 'false');
  await expect(page.getByText(/Możesz spróbować ponownie po godz. \d{2}:\d{2}:\d{2}\./)).toBeVisible();

  await coolingButton.click({ force: true });
  expect(mock.requests()).toBe(1);

  const pauseAt = await page.evaluate(() => Date.now() + 1_000);
  await page.clock.pauseAt(pauseAt);

  await page.clock.runFor(30_000);
  await expect(page.getByRole('button', { name: 'Odśwież dane' })).toHaveAttribute(
    'aria-disabled',
    'false',
  );
  await expect(page.getByText(/Możesz spróbować ponownie/)).toBeVisible();
  expect(mock.requests()).toBe(1);

  await page.clock.runFor(15_001);
  const retryButton = page.getByRole('button', { name: 'Odśwież dane' });
  await expect(retryButton).not.toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByText(/Możesz spróbować ponownie/)).toHaveCount(0);
  expect(mock.requests()).toBe(1);

  await retryButton.click();
  await expect(page.locator('.temperature-value')).toHaveText('3,3');
  expect(mock.requests()).toBe(2);
});

test('allows an immediate retry when the browser cannot read Retry-After', async ({ page }) => {
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount === 1) {
      await fulfillWeather(route, { error: true }, 429, { 'retry-after': '300' });
      return;
    }
    await fulfillWeather(route, weatherPayload({ current: { temperature_2m: 4.1 } }));
  });

  await page.goto('/bbcast/');

  const retryButton = page.getByRole('button', { name: 'Odśwież dane' });
  await expect(retryButton).not.toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByText(/Możesz spróbować ponownie/)).toHaveCount(0);

  await retryButton.click();
  await expect(page.locator('.temperature-value')).toHaveText('4,1');
  expect(mock.requests()).toBe(2);
});

test('serves the static ridge favicon from the built base path', async ({ page }) => {
  const response = await page.request.get('/bbcast/favicon.svg');
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toContain('image/svg+xml');
  const favicon = await response.text();
  expect(favicon).toContain('viewBox="0 0 32 32"');
  expect(favicon).toContain('stroke="#8bd1fb"');
  expect(favicon).toContain('M2 18 10 6l8 12');
  expect(favicon).toContain('M15 14 21.5 4 30 18h-6.5');
  expect(favicon).not.toContain('>BB<');

  await mockWeather(page, (route) => fulfillWeather(route, weatherPayload()));
  await page.goto('/bbcast/');
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    'href',
    '/bbcast/favicon.svg',
  );
});

test('requests only the documented provider APIs and its own origin', async ({ page }) => {
  const requestedUrls: string[] = [];
  page.on('request', (request) => {
    requestedUrls.push(request.url());
  });

  await mockWeather(page, (route) => fulfillWeather(route, weatherPayload()));

  await page.goto('/bbcast/');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');

  const appOrigin = new URL(page.url()).origin;
  const initialRequests = [...requestedUrls];
  const externalRequests = initialRequests.filter((url) =>
    isExternalHttpRequest(url, appOrigin),
  );

  expect(externalRequests).toEqual([]);
  const weatherRequests = initialRequests.filter(isWeatherApiRequest);
  expect(weatherRequests).toHaveLength(1);
  const weatherUrl = new URL(weatherRequests[0]);
  expect(weatherUrl.pathname).toBe('/v1/forecast');
  expect(weatherUrl.searchParams.get('latitude')).toBe('49.82');
  expect(weatherUrl.searchParams.get('longitude')).toBe('19.04');
  expect(weatherUrl.searchParams.get('timezone')).toBe('Europe/Warsaw');
  expect(weatherUrl.searchParams.get('forecast_hours')).toBe('7');
  expect(weatherUrl.searchParams.get('forecast_days')).toBe('3');
  expect(weatherUrl.searchParams.get('daily')).toBe(
    'temperature_2m_max,temperature_2m_min,weather_code',
  );
  expect(weatherUrl.searchParams.get('temperature_unit')).toBe('celsius');
  expect(weatherUrl.searchParams.get('wind_speed_unit')).toBe('kmh');
  expect(weatherUrl.searchParams.get('precipitation_unit')).toBe('mm');
  expect(weatherUrl.searchParams.get('timeformat')).toBe('unixtime');

  const airRequests = initialRequests.filter(
    (url) => new URL(url).origin === AIR_QUALITY_API_ORIGIN,
  );
  expect(airRequests).toHaveLength(1);
  const airUrl = new URL(airRequests[0]);
  expect(airUrl.pathname).toBe('/v1/air-quality');
  expect(airUrl.searchParams.get('latitude')).toBe('49.82');
  expect(airUrl.searchParams.get('longitude')).toBe('19.04');
  expect(airUrl.searchParams.get('current')).toBe('pm10,pm2_5,european_aqi');
  expect(airUrl.searchParams.get('timezone')).toBe('Europe/Warsaw');
  expect(airUrl.searchParams.get('timeformat')).toBe('unixtime');

  const warningRequests = initialRequests.filter(
    (url) => new URL(url).origin === WARNINGS_API_ORIGIN,
  );
  expect(warningRequests).toHaveLength(1);
  expect(new URL(warningRequests[0]).pathname).toBe('/api/data/warningsmeteo');

  // Unrelated origins that merely share a textual prefix with an allowed
  // origin must still count as external. Both synthetic probes are fulfilled
  // locally and never reach an external service.
  const appPrefixOrigin = new URL(appOrigin);
  appPrefixOrigin.port = `${appPrefixOrigin.port}0`;
  const syntheticUrls = [
    `${WEATHER_API_ORIGIN}.evil.example/network-origin-probe`,
    `${appPrefixOrigin.origin}/network-origin-probe`,
  ];
  for (const url of syntheticUrls) {
    await page.route(`${new URL(url).origin}/**`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/plain',
        headers: { 'access-control-allow-origin': '*' },
        body: 'ok',
      }),
    );
  }
  for (const url of syntheticUrls) {
    const status = await page.evaluate(
      async (target) => (await fetch(target)).status,
      url,
    );
    expect(status).toBe(200);
  }

  expect(
    requestedUrls.filter((url) => isExternalHttpRequest(url, appOrigin)),
  ).toEqual(syntheticUrls);
  expect(requestedUrls.filter(isWeatherApiRequest)).toEqual(weatherRequests);
  expect(
    requestedUrls.filter(
      (url) => new URL(url).origin === AIR_QUALITY_API_ORIGIN,
    ),
  ).toEqual(airRequests);
  expect(
    requestedUrls.filter((url) => new URL(url).origin === WARNINGS_API_ORIGIN),
  ).toEqual(warningRequests);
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
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(page.getByText(/brak ostrzeżeń dla Bielska-Białej/)).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Włącz jasny motyw' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    page
      .getByRole('region', { name: 'Ostrzeżenia IMGW' })
      .getByRole('link', { name: /Oficjalne ostrzeżenia IMGW/ }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  const refreshButton = page.getByRole('button', { name: 'Odśwież dane' });
  await expect(refreshButton).toBeFocused();

  await page.keyboard.press('Enter');

  const busyButton = page.getByRole('button', { name: 'Odśwież dane' });
  await expect(busyButton).toBeFocused();
  await expect(busyButton).toHaveJSProperty('disabled', false);
  await expect(busyButton).toHaveAttribute('aria-disabled', 'true');
  await expect(busyButton).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByRole('status')).toHaveText('');
  await expect.poll(() => mock.requests()).toBe(2);

  await page.keyboard.press('Enter');
  await expect(busyButton).toBeFocused();
  expect(mock.requests()).toBe(2);

  releaseRequests.shift()?.();

  await expect(page.getByRole('status')).toHaveText('');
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

  await expect(page.getByRole('status')).toHaveText('');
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
      weatherPayload({ current: { temperature_2m: requestCount === 1 ? 2.4 : 3.1 } }),
    );
  });

  await page.goto('/bbcast/');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  // Reading/keyboard order is warnings before current weather: the quiet
  // warnings line's official link is the first Tab stop after the header.
  await expect(page.getByText(/brak ostrzeżeń dla Bielska-Białej/)).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Włącz jasny motyw' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    page
      .getByRole('region', { name: 'Ostrzeżenia IMGW' })
      .getByRole('link', { name: /Oficjalne ostrzeżenia IMGW/ }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Odśwież dane' })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.getByRole('alert')).toContainText('Nie udało się odświeżyć.');
  const retryButton = page.getByRole('button', { name: 'Odśwież dane' });
  await expect(retryButton).toBeFocused();
  expect(mock.requests()).toBe(2);

  await page.keyboard.press('Enter');

  await expect(page.locator('.temperature-value')).toHaveText('3,1');
  await expect(page.getByRole('status')).toHaveText('');
  await expect(page.getByRole('button', { name: 'Odśwież dane' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Odśwież dane' })).not.toHaveAttribute(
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
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  // Reading/keyboard order is warnings before current weather: the quiet
  // warnings line's official link is the first Tab stop after the header.
  await expect(page.getByText(/brak ostrzeżeń dla Bielska-Białej/)).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Włącz jasny motyw' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    page
      .getByRole('region', { name: 'Ostrzeżenia IMGW' })
      .getByRole('link', { name: /Oficjalne ostrzeżenia IMGW/ }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Odśwież dane' })).toBeFocused();
  await page.keyboard.press('Enter');

  const openMeteoLink = page.getByRole('link', {
    name: 'Open-Meteo',
    exact: true,
  });
  await page.getByText('O danych', { exact: true }).focus();
  await expect(page.getByText('O danych', { exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(openMeteoLink).toBeFocused();

  releaseRequest?.();

  await expect(page.getByRole('status')).toHaveText('');
  await expect(openMeteoLink).toBeFocused();
  await expect(page.getByRole('button', { name: 'Odśwież dane' })).not.toBeFocused();
  expect(mock.requests()).toBe(2);
});
