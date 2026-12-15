import { expect, test, type Page } from '@playwright/test';
import { expectAppearanceOptionsWithinViewport } from './support/geometry';
import {
  fulfillWeather,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
} from './support/weather';

/**
 * Production-build scenarios for the appearance preference: the theme is
 * applied before application content renders, the control works from the
 * keyboard, the rendered palette changes with the selected theme, the choice
 * survives a reload and no extra request leaves the browser when the theme
 * changes.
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
    background: 'rgb(243, 239, 230)',
    foreground: 'rgb(28, 26, 22)',
    colorScheme: 'light',
    themeColor: '#f3efe6',
  },
  dark: {
    background: 'rgb(25, 22, 19)',
    foreground: 'rgb(241, 237, 228)',
    colorScheme: 'dark',
    themeColor: '#191613',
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

/**
 * Verifies the theme actually changes the rendered palette rather than only
 * the attribute and metadata: computed colours, effective colour scheme and
 * theme-color agreement.
 */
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

  await mockDefaultWeather(page);
  await page.goto('/bbcast/');

  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expectRenderedTheme(page, 'dark');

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

  const mock = await mockDefaultWeather(page);
  await page.emulateMedia({ colorScheme: 'dark' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expectRenderedTheme(page, 'dark');

  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Systemowy' })).toBeFocused();

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Jasny' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Jasny' })).toBeFocused();
  await expectRenderedTheme(page, 'light');

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Ciemny' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Ciemny' })).toBeFocused();
  await expectRenderedTheme(page, 'dark');

  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('radio', { name: 'Jasny' })).toBeChecked();
  await expectRenderedTheme(page, 'light');

  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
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

test('restores the stored theme after a reload', async ({ page }) => {
  const mock = await mockDefaultWeather(page);
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expectRenderedTheme(page, 'light');

  await page.getByText('Ciemny', { exact: true }).click();
  await expectRenderedTheme(page, 'dark');

  await page.reload();

  await expect(page.getByRole('radio', { name: 'Ciemny' })).toBeChecked();
  await expectRenderedTheme(page, 'dark');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  expect(mock.requests()).toBe(2);
});

test('follows a system colour-scheme change while the system preference is selected', async ({
  page,
}) => {
  const mock = await mockDefaultWeather(page);
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expectRenderedTheme(page, 'light');

  await page.emulateMedia({ colorScheme: 'dark' });

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expectRenderedTheme(page, 'dark');
  await expect(page.getByRole('radio', { name: 'Systemowy' })).toBeChecked();
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  expect(mock.requests()).toBe(1);
});

test('ignores a system colour-scheme change while an explicit choice is active', async ({
  page,
}) => {
  const mock = await mockDefaultWeather(page);
  await page.emulateMedia({ colorScheme: 'dark' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expectRenderedTheme(page, 'dark');

  await page.getByText('Ciemny', { exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Ciemny' })).toBeChecked();
  await expectRenderedTheme(page, 'dark');

  await page.emulateMedia({ colorScheme: 'light' });
  await expect
    .poll(() => page.evaluate(() => window.matchMedia('(prefers-color-scheme: dark)').matches))
    .toBe(false);

  await expectRenderedTheme(page, 'dark');
  await expect(page.getByRole('radio', { name: 'Ciemny' })).toBeChecked();
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  expect(mock.requests()).toBe(1);
});

test('keeps the selected appearance visible and distinct from focus in forced-colors mode', async ({
  page,
}) => {
  await mockDefaultWeather(page);
  await page.emulateMedia({ colorScheme: 'light', forcedColors: 'active' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  const labelStyle = (label: string) =>
    page.getByText(label, { exact: true }).evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        backgroundColor: style.backgroundColor,
        textDecorationLine: style.textDecorationLine,
      };
    });

  const optionOutline = (name: string) =>
    page.getByRole('radio', { name }).evaluate((input) => {
      const option = input.closest('.appearance-option');
      if (option === null) {
        throw new Error('appearance option wrapper not found');
      }
      const style = getComputedStyle(option);
      return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
    });

  const selected = await labelStyle('Systemowy');
  const unselected = await labelStyle('Jasny');
  expect(selected.backgroundColor).not.toBe(unselected.backgroundColor);
  expect(selected.textDecorationLine).toContain('underline');

  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Systemowy' })).toBeFocused();
  expect((await optionOutline('Systemowy')).outlineStyle).not.toBe('none');

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Jasny' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Jasny' })).toBeFocused();
  const selectedJasny = await labelStyle('Jasny');
  expect(selectedJasny.backgroundColor).not.toBe((await labelStyle('Systemowy')).backgroundColor);
  expect(selectedJasny.textDecorationLine).toContain('underline');
  expect((await optionOutline('Jasny')).outlineStyle).not.toBe('none');

  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Odśwież' })).toBeFocused();
  expect((await optionOutline('Jasny')).outlineStyle).toBe('none');
  const selectedWithoutFocus = await labelStyle('Jasny');
  expect(selectedWithoutFocus.backgroundColor).toBe(selectedJasny.backgroundColor);
  expect(selectedWithoutFocus.textDecorationLine).toContain('underline');
});

test('keeps appearance options on one row within pointer targets and viewport at 320px with larger text', async ({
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
