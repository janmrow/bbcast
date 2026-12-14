import { expect, test, type Page, type Route } from '@playwright/test';

/**
 * Production-build scenarios for the appearance preference: the theme is
 * applied before the application paints, the control works from the keyboard,
 * the choice survives a reload and no extra request leaves the browser when
 * the theme changes.
 */
const API_URL = 'https://api.open-meteo.com/**';
const FIXED_NOW = new Date('2026-01-15T11:35:00Z');
const OBSERVED_SECONDS = Math.floor(Date.parse('2026-01-15T11:30:00Z') / 1000);

function weatherPayload(): unknown {
  return {
    latitude: 49.81663,
    longitude: 19.039642,
    timezone: 'Europe/Warsaw',
    current_units: {
      temperature_2m: '°C',
      apparent_temperature: '°C',
      weather_code: 'wmo code',
      precipitation: 'mm',
      wind_speed_10m: 'km/h',
      interval: 'seconds',
      is_day: '',
    },
    current: {
      temperature_2m: 2.4,
      apparent_temperature: -1.2,
      weather_code: 61,
      precipitation: 0.2,
      wind_speed_10m: 12.6,
      is_day: 1,
      time: OBSERVED_SECONDS,
      interval: 900,
    },
  };
}

async function mockWeather(page: Page): Promise<() => number> {
  let requestCount = 0;

  await page.route(API_URL, async (route: Route) => {
    requestCount += 1;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(weatherPayload()),
    });
  });

  return () => requestCount;
}

interface ThemeProbe {
  theme: string | null;
  themeColor: string | null;
  renderedElementsAtThemeChange: number;
}

declare global {
  interface Window {
    __bbcastThemeProbe?: ThemeProbe;
  }
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: FIXED_NOW });
  await page.route(API_URL, (route) => route.abort('failed'));
});

test('applies the stored theme before the application renders', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });

  // The probe records the first moment the theme attribute appears and how
  // much of the application was rendered at that time.
  await page.addInitScript(() => {
    window.localStorage.setItem('bbcast:appearance', 'dark');
    const probe: ThemeProbe = {
      theme: null,
      themeColor: null,
      renderedElementsAtThemeChange: -1,
    };
    window.__bbcastThemeProbe = probe;

    const observer = new MutationObserver(() => {
      if (probe.theme !== null) {
        return;
      }
      const theme = document.documentElement.dataset.theme;
      if (theme === undefined) {
        return;
      }
      probe.theme = theme;
      probe.themeColor =
        document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? null;
      probe.renderedElementsAtThemeChange =
        document.getElementById('root')?.childElementCount ?? -1;
      observer.disconnect();
    });

    observer.observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-theme'],
    });
  });

  await mockWeather(page);
  await page.goto('/bbcast/');

  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  const probe = await page.evaluate(() => window.__bbcastThemeProbe);
  expect(probe?.theme).toBe('dark');
  // The theme was in place before the application rendered any content.
  expect(probe?.renderedElementsAtThemeChange).toBeLessThanOrEqual(0);

  // The early theme and the running application agree on the browser colour.
  const finalThemeColor = await page
    .locator('meta[name="theme-color"]')
    .getAttribute('content');
  expect(probe?.themeColor).toBe(finalThemeColor);
});

test('changes the theme from the keyboard without another request', async ({ page }) => {
  const requestedUrls: string[] = [];
  page.on('request', (request) => {
    requestedUrls.push(request.url());
  });

  const requests = await mockWeather(page);
  await page.emulateMedia({ colorScheme: 'dark' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Systemowy' })).toBeFocused();

  await page.keyboard.press('ArrowRight');

  await expect(page.getByRole('radio', { name: 'Jasny' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Jasny' })).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  expect(requests()).toBe(1);

  const appOrigin = new URL(page.url()).origin;
  expect(
    requestedUrls.filter(
      (url) =>
        url.startsWith('http') &&
        !url.startsWith(appOrigin) &&
        !url.startsWith('https://api.open-meteo.com'),
    ),
  ).toEqual([]);
});

test('restores the stored theme after a reload', async ({ page }) => {
  const requests = await mockWeather(page);

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  await page.getByText('Ciemny', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.reload();

  await expect(page.getByRole('radio', { name: 'Ciemny' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  expect(requests()).toBe(2);
});

test('follows a system colour-scheme change while the system preference is selected', async ({
  page,
}) => {
  const requests = await mockWeather(page);
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.emulateMedia({ colorScheme: 'dark' });

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('radio', { name: 'Systemowy' })).toBeChecked();
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  expect(requests()).toBe(1);
});

test('ignores a system colour-scheme change while an explicit choice is active', async ({
  page,
}) => {
  const requests = await mockWeather(page);
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  await page.getByText('Ciemny', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.emulateMedia({ colorScheme: 'light' });

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('radio', { name: 'Ciemny' })).toBeChecked();
  expect(requests()).toBe(1);
});

test('documents that the chosen theme stays in the browser', async ({ page }) => {
  await mockWeather(page);

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  await expect(
    page.getByText('Wybrany motyw zapisujemy tylko w Twojej przeglądarce.'),
  ).toBeVisible();
});
