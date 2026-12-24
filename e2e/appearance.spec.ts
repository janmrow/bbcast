import { expect, test, type Page } from '@playwright/test';
import { expectAppearanceToggleWithinViewport } from './support/geometry';
import {
  fulfillWeather,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
} from './support/weather';

/**
 * Production-build scenarios for the single appearance action: dark is the
 * default before application content renders even on a light OS, stored
 * explicit light/dark choices apply before React without a flash, legacy or
 * invalid values resolve to dark without being rewritten, system changes do
 * not alter the app theme, and toggle choices survive reloads.
 */
async function mockDefaultWeather(page: Page) {
  return mockWeather(page, (route) => fulfillWeather(route, weatherPayload()));
}

interface RenderedTheme {
  background: string;
  foreground: string;
  colorScheme: string;
  themeColor: string | null;
}

const EXPECTED_THEME: Record<'light' | 'dark', RenderedTheme> = {
  light: {
    background: 'rgb(244, 239, 230)',
    foreground: 'rgb(20, 39, 55)',
    colorScheme: 'light',
    themeColor: '#f4efe6',
  },
  dark: {
    background: 'rgb(16, 26, 36)',
    foreground: 'rgb(244, 246, 250)',
    colorScheme: 'dark',
    themeColor: '#101a24',
  },
};

async function readRenderedTheme(page: Page): Promise<RenderedTheme> {
  return page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const body = getComputedStyle(document.body);
    return {
      background: body.backgroundColor,
      foreground: body.color,
      colorScheme: root.colorScheme,
      themeColor:
        document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? null,
    };
  });
}

async function expectRenderedTheme(page: Page, expected: 'light' | 'dark'): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-theme', expected);
  expect(await readRenderedTheme(page)).toEqual(EXPECTED_THEME[expected]);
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

async function installThemeProbe(page: Page, storedValue?: string): Promise<void> {
  await page.addInitScript((stored) => {
    if (stored !== undefined) {
      try {
        window.localStorage.setItem('bbcast:appearance', stored);
      } catch {
        // Storage failure cases are exercised separately.
      }
    }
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
  }, storedValue);
}

async function readThemeProbe(page: Page): Promise<ThemeProbe | undefined> {
  return page.evaluate(() => window.__bbcastThemeProbe);
}

test.beforeEach(async ({ page }) => {
  await setupWeatherPage(page);
});

test('starts dark before React on a fresh light-OS visit and writes no preference', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await installThemeProbe(page);

  const mock = await mockDefaultWeather(page);
  await page.goto('/bbcast/');

  await expect(page.getByText('2,4')).toBeVisible();
  await expectRenderedTheme(page, 'dark');
  await expect(page.getByRole('button', { name: 'Włącz jasny motyw' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);

  const probe = await readThemeProbe(page);
  expect(probe?.theme).toBe('dark');
  expect(probe?.themeColor).toBe('#101a24');
  expect(probe?.renderedElementsAtThemeChange).toBeLessThanOrEqual(0);
  const finalThemeColor = await page
    .locator('meta[name="theme-color"]')
    .getAttribute('content');
  expect(probe?.themeColor).toBe(finalThemeColor);

  // The root CSS fallback itself is dark, matching the bootstrap default.
  const fallback = await page.evaluate(() => {
    document.documentElement.removeAttribute('data-theme');
    const root = getComputedStyle(document.documentElement);
    return {
      colorScheme: root.colorScheme,
      background: getComputedStyle(document.body).backgroundColor,
    };
  });
  expect(fallback).toEqual({
    colorScheme: 'dark',
    background: EXPECTED_THEME.dark.background,
  });
  expect(mock.requests()).toBe(1);
});

test('applies stored light before React on a dark OS without rewriting or following OS changes', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await installThemeProbe(page, 'light');

  await mockDefaultWeather(page);
  await page.goto('/bbcast/');

  await expect(page.getByText('2,4')).toBeVisible();
  await expectRenderedTheme(page, 'light');
  await expect(page.getByRole('button', { name: 'Włącz ciemny motyw' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('bbcast:appearance'))).toBe('light');
  expect(await page.evaluate(() => localStorage.length)).toBe(1);

  const probe = await readThemeProbe(page);
  expect(probe?.theme).toBe('light');
  expect(probe?.themeColor).toBe('#f4efe6');
  expect(probe?.renderedElementsAtThemeChange).toBeLessThanOrEqual(0);
  const finalThemeColor = await page
    .locator('meta[name="theme-color"]')
    .getAttribute('content');
  expect(probe?.themeColor).toBe(finalThemeColor);

  await page.emulateMedia({ colorScheme: 'light' });
  await expectRenderedTheme(page, 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expectRenderedTheme(page, 'light');
});

test('treats legacy system and invalid stored values as dark without rewriting them', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });

  for (const storedValue of ['system', 'sepia']) {
    await installThemeProbe(page, storedValue);
    const mock = await mockDefaultWeather(page);
    await page.goto('/bbcast/');

    await expect(page.getByText('2,4')).toBeVisible();
    await expectRenderedTheme(page, 'dark');
    await expect(page.getByRole('button', { name: 'Włącz jasny motyw' })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('bbcast:appearance'))).toBe(
      storedValue,
    );

    const probe = await readThemeProbe(page);
    expect(probe?.theme).toBe('dark');
    expect(probe?.themeColor).toBe('#101a24');
    expect(probe?.renderedElementsAtThemeChange).toBeLessThanOrEqual(0);
    expect(mock.requests()).toBe(1);
  }
});

test('ignores system colour-scheme changes without storing an inferred choice', async ({
  page,
}) => {
  const mock = await mockDefaultWeather(page);
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4')).toBeVisible();
  await expectRenderedTheme(page, 'dark');

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect
    .poll(() => page.evaluate(() => window.matchMedia('(prefers-color-scheme: dark)').matches))
    .toBe(true);
  await expectRenderedTheme(page, 'dark');

  await page.emulateMedia({ colorScheme: 'light' });
  await expect
    .poll(() => page.evaluate(() => window.matchMedia('(prefers-color-scheme: dark)').matches))
    .toBe(false);
  await expectRenderedTheme(page, 'dark');
  await expect(page.getByRole('button', { name: 'Włącz jasny motyw' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  expect(mock.requests()).toBe(1);
});

test('shows the next action and toggles from the keyboard without another request', async ({
  page,
}) => {
  const requestedUrls: string[] = [];
  page.on('request', (request) => {
    requestedUrls.push(request.url());
  });

  const mock = await mockDefaultWeather(page);
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4')).toBeVisible();
  await expectRenderedTheme(page, 'dark');

  const toLight = page.getByRole('button', { name: 'Włącz jasny motyw' });
  await expect(toLight).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);

  await page.keyboard.press('Tab');
  await expect(toLight).toBeFocused();

  await page.keyboard.press('Enter');
  await expectRenderedTheme(page, 'light');
  expect(await page.evaluate(() => localStorage.getItem('bbcast:appearance'))).toBe('light');
  const toDark = page.getByRole('button', { name: 'Włącz ciemny motyw' });
  await expect(toDark).toBeVisible();
  await expect(toDark).toBeFocused();

  await page.keyboard.press('Enter');
  await expectRenderedTheme(page, 'dark');
  expect(await page.evaluate(() => localStorage.getItem('bbcast:appearance'))).toBe('dark');
  await expect(page.getByRole('button', { name: 'Włącz jasny motyw' })).toBeVisible();

  await expect(page.getByText('2,4')).toBeVisible();
  expect(mock.requests()).toBe(1);

  const appOrigin = new URL(page.url()).origin;
  expect(
    requestedUrls.filter(
      (url) =>
        url.startsWith('http') &&
        !url.startsWith(appOrigin) &&
        !url.startsWith('https://api.open-meteo.com') &&
        !url.startsWith('https://air-quality-api.open-meteo.com') &&
        !url.startsWith('https://danepubliczne.imgw.pl'),
    ),
  ).toEqual([]);
});

test('restores explicit choices after reload in both directions', async ({ page }) => {
  const mock = await mockDefaultWeather(page);
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4')).toBeVisible();
  await expectRenderedTheme(page, 'dark');
  expect(await page.evaluate(() => localStorage.length)).toBe(0);

  await page.getByRole('button', { name: 'Włącz jasny motyw' }).click();
  await expectRenderedTheme(page, 'light');
  expect(await page.evaluate(() => localStorage.getItem('bbcast:appearance'))).toBe('light');

  await page.reload();
  await expect(page.getByRole('button', { name: 'Włącz ciemny motyw' })).toBeVisible();
  await expectRenderedTheme(page, 'light');
  await expect(page.getByText('2,4')).toBeVisible();

  await page.getByRole('button', { name: 'Włącz ciemny motyw' }).click();
  await expectRenderedTheme(page, 'dark');
  expect(await page.evaluate(() => localStorage.getItem('bbcast:appearance'))).toBe('dark');

  await page.reload();
  await expect(page.getByRole('button', { name: 'Włącz jasny motyw' })).toBeVisible();
  await expectRenderedTheme(page, 'dark');
  await expect(page.getByText('2,4')).toBeVisible();
  expect(mock.requests()).toBe(3);
});

test('falls back to dark and toggles in memory when storage is unavailable', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => {
      throw new DOMException('Blocked', 'SecurityError');
    };
    Storage.prototype.setItem = () => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    };
  });
  await page.emulateMedia({ colorScheme: 'light' });
  await mockDefaultWeather(page);

  await page.goto('/bbcast/');
  // Establish the precondition: storage access really throws in the page, so
  // the fallback below cannot pass because the init script silently failed.
  await expect
    .poll(() =>
      page.evaluate(() => {
        try {
          localStorage.getItem('bbcast:appearance');
          return 'available';
        } catch {
          return 'throws';
        }
      }),
    )
    .toBe('throws');
  await expect(page.getByText('2,4')).toBeVisible();
  await expectRenderedTheme(page, 'dark');

  await page.getByRole('button', { name: 'Włącz jasny motyw' }).click();
  await expectRenderedTheme(page, 'light');

  await page.getByRole('button', { name: 'Włącz ciemny motyw' }).click();
  await expectRenderedTheme(page, 'dark');

  await page.reload();
  await expect(page.getByRole('button', { name: 'Włącz jasny motyw' })).toBeVisible();
  await expectRenderedTheme(page, 'dark');
  // A missing try/catch in the pre-React script or the React storage helpers
  // would surface as an uncaught page error even if the theme still settles.
  expect(pageErrors).toEqual([]);
});

test('keeps the single appearance action visible and distinct from focus in forced-colors mode', async ({
  page,
}) => {
  await mockDefaultWeather(page);
  await page.emulateMedia({ colorScheme: 'light', forcedColors: 'active' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4')).toBeVisible();

  const toggle = page.locator('.appearance-toggle');
  await expect(toggle).toBeVisible();
  const unfocusedOutline = await toggle.evaluate((button) => {
    const computed = getComputedStyle(button);
    return { style: computed.outlineStyle, width: computed.outlineWidth };
  });
  const style = await toggle.evaluate((button) => {
    const computed = getComputedStyle(button);
    return {
      width: button.getBoundingClientRect().width,
      height: button.getBoundingClientRect().height,
      borderStyle: computed.borderTopStyle,
      label: button.getAttribute('aria-label'),
    };
  });
  expect(style.width).toBeGreaterThanOrEqual(44);
  expect(style.height).toBeGreaterThanOrEqual(44);
  expect(style.borderStyle).not.toBe('none');
  expect(style.label).toBe('Włącz jasny motyw');

  await page.keyboard.press('Tab');
  await expect(toggle).toBeFocused();
  const outline = await toggle.evaluate((button) => {
    const computed = getComputedStyle(button);
    return { style: computed.outlineStyle, width: computed.outlineWidth };
  });
  expect(outline.style).not.toBe('none');
  expect(outline.width).not.toBe('0px');
  expect(outline).not.toEqual(unfocusedOutline);

  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-label', 'Włącz ciemny motyw');
  await expect(toggle).toBeFocused();
});

test('keeps the appearance action within the viewport at 320px with larger text', async ({
  page,
}) => {
  await mockDefaultWeather(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4')).toBeVisible();

  const largerText = await page.addStyleTag({ content: ':root { font-size: 125%; }' });
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe('20px');

  await expectAppearanceToggleWithinViewport(page, 320);

  await page.setViewportSize({ width: 390, height: 844 });
  await expectAppearanceToggleWithinViewport(page, 390);

  await largerText.evaluate((element) => {
    element.parentNode?.removeChild(element);
  });
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe('16px');
  await expectAppearanceToggleWithinViewport(page, 390);
});
