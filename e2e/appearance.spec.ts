import { expect, test, type Page } from '@playwright/test';
import { expectAppearanceToggleWithinViewport } from './support/geometry';
import {
  fulfillWeather,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
} from './support/weather';

/**
 * Production-build scenarios for the single appearance action: the theme is
 * applied before application content renders, the effective theme chooses the
 * next action, only an explicit light/dark choice is stored, legacy/system
 * values follow prefers-color-scheme, and the choice survives a reload.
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
    background: 'rgb(250, 250, 247)',
    foreground: 'rgb(20, 39, 55)',
    colorScheme: 'light',
    themeColor: '#fafaf7',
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

test.beforeEach(async ({ page }) => {
  await setupWeatherPage(page);
});

test('applies the stored theme before the application renders', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });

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

  await mockDefaultWeather(page);
  await page.goto('/bbcast/');

  await expect(page.getByText('2,4')).toBeVisible();
  await expectRenderedTheme(page, 'dark');

  const probe = await page.evaluate(() => window.__bbcastThemeProbe);
  expect(probe?.theme).toBe('dark');
  expect(probe?.renderedElementsAtThemeChange).toBeLessThanOrEqual(0);

  const finalThemeColor = await page
    .locator('meta[name="theme-color"]')
    .getAttribute('content');
  expect(probe?.themeColor).toBe(finalThemeColor);
});

test('applies the dark system theme before the application renders when no explicit choice is stored', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });

  await page.addInitScript(() => {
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

  await mockDefaultWeather(page);
  await page.goto('/bbcast/');

  await expect(page.getByText('2,4')).toBeVisible();
  await expectRenderedTheme(page, 'dark');
  await expect(page.getByRole('button', { name: 'Włącz jasny motyw' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);

  const probe = await page.evaluate(() => window.__bbcastThemeProbe);
  expect(probe?.theme).toBe('dark');
  expect(probe?.renderedElementsAtThemeChange).toBeLessThanOrEqual(0);

  const finalThemeColor = await page
    .locator('meta[name="theme-color"]')
    .getAttribute('content');
  expect(probe?.themeColor).toBe(finalThemeColor);
});

test('shows the next action for the effective theme and changes it from the keyboard without another request', async ({
  page,
}) => {
  const requestedUrls: string[] = [];
  page.on('request', (request) => {
    requestedUrls.push(request.url());
  });

  const mock = await mockDefaultWeather(page);
  await page.emulateMedia({ colorScheme: 'dark' });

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
        !url.startsWith('https://api.open-meteo.com'),
    ),
  ).toEqual([]);
});

test('restores the explicit stored theme after a reload and starts on the system preference without storing it', async ({
  page,
}) => {
  const mock = await mockDefaultWeather(page);
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4')).toBeVisible();
  await expectRenderedTheme(page, 'light');
  await expect(page.getByRole('button', { name: 'Włącz ciemny motyw' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);

  await page.getByRole('button', { name: 'Włącz ciemny motyw' }).click();
  await expectRenderedTheme(page, 'dark');
  expect(await page.evaluate(() => localStorage.getItem('bbcast:appearance'))).toBe('dark');

  await page.reload();

  await expect(page.getByRole('button', { name: 'Włącz jasny motyw' })).toBeVisible();
  await expectRenderedTheme(page, 'dark');
  await expect(page.getByText('2,4')).toBeVisible();
  expect(mock.requests()).toBe(2);
});

test('follows live system colour-scheme changes for missing, invalid and legacy system values without persisting an inferred choice', async ({
  page,
}) => {
  const mock = await mockDefaultWeather(page);
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4')).toBeVisible();
  await expectRenderedTheme(page, 'light');
  await expect(page.getByRole('button', { name: 'Włącz ciemny motyw' })).toBeVisible();

  await page.emulateMedia({ colorScheme: 'dark' });
  await expectRenderedTheme(page, 'dark');
  await expect(page.getByRole('button', { name: 'Włącz jasny motyw' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);

  await page.evaluate(() => localStorage.setItem('bbcast:appearance', 'system'));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.reload();
  await expect(page.getByText('2,4')).toBeVisible();
  await expectRenderedTheme(page, 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expectRenderedTheme(page, 'dark');
  expect(await page.evaluate(() => localStorage.getItem('bbcast:appearance'))).toBe('system');

  await page.evaluate(() => localStorage.setItem('bbcast:appearance', 'sepia'));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await expect(page.getByText('2,4')).toBeVisible();
  await expectRenderedTheme(page, 'dark');
  await expect(page.getByRole('button', { name: 'Włącz jasny motyw' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('bbcast:appearance'))).toBe('sepia');
  expect(mock.requests()).toBe(3);
});

test('ignores system colour-scheme changes after an explicit choice', async ({ page }) => {
  const mock = await mockDefaultWeather(page);
  await page.emulateMedia({ colorScheme: 'dark' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4')).toBeVisible();
  await expectRenderedTheme(page, 'dark');

  await page.getByRole('button', { name: 'Włącz jasny motyw' }).click();
  await expectRenderedTheme(page, 'light');
  expect(await page.evaluate(() => localStorage.getItem('bbcast:appearance'))).toBe('light');

  await page.emulateMedia({ colorScheme: 'light' });
  await expect
    .poll(() => page.evaluate(() => window.matchMedia('(prefers-color-scheme: dark)').matches))
    .toBe(false);
  await expectRenderedTheme(page, 'light');

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect
    .poll(() => page.evaluate(() => window.matchMedia('(prefers-color-scheme: dark)').matches))
    .toBe(true);
  await expectRenderedTheme(page, 'light');
  await expect(page.getByRole('button', { name: 'Włącz ciemny motyw' })).toBeVisible();
  expect(mock.requests()).toBe(1);
});

test('keeps the single appearance action visible and distinct from focus in forced-colors mode', async ({
  page,
}) => {
  await mockDefaultWeather(page);
  await page.emulateMedia({ colorScheme: 'light', forcedColors: 'active' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4')).toBeVisible();

  const toggle = page.locator('.appearance-toggle');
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
  expect(style.label).toBe('Włącz ciemny motyw');

  await page.keyboard.press('Tab');
  await expect(toggle).toBeFocused();
  const outline = await toggle.evaluate((button) => {
    const computed = getComputedStyle(button);
    return { style: computed.outlineStyle, width: computed.outlineWidth };
  });
  expect(outline.style).not.toBe('none');
  expect(outline.width).not.toBe('0px');

  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-label', 'Włącz jasny motyw');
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
