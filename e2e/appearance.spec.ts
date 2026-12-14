import { expect, test, type Page, type Route } from '@playwright/test';
import { overflowingElements } from './geometry';

/**
 * Production-build scenarios for the appearance preference: the theme is
 * applied before application content renders, the control works from the
 * keyboard, the rendered palette changes with the selected theme, the choice
 * survives a reload and no extra request leaves the browser when the theme
 * changes.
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

interface RenderedTheme {
  background: string;
  foreground: string;
  colorScheme: string;
  themeColor: string | null;
}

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

function parseRgb(color: string): [number, number, number] {
  const match = color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (match === null) {
    throw new Error(`Unexpected computed colour: ${color}`);
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function relativeLuminance(color: string): number {
  const channel = (value: number) => {
    const normalized = value / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  const [red, green, blue] = parseRgb(color).map(channel);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(first: string, second: string): number {
  const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
  const darker = Math.min(relativeLuminance(first), relativeLuminance(second));
  return (lighter + 0.05) / (darker + 0.05);
}

function rgbToHex(color: string): string {
  const [red, green, blue] = parseRgb(color);
  return `#${[red, green, blue].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Verifies the theme actually changes the rendered palette rather than only
 * the attribute and metadata: effective colour scheme, light/dark background
 * polarity, readable foreground contrast and agreement with theme-color.
 */
async function expectRenderedTheme(page: Page, expected: 'light' | 'dark'): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-theme', expected);
  const rendered = await readRenderedTheme(page);

  expect(rendered.colorScheme).toBe(expected);
  const background = relativeLuminance(rendered.background);
  const foreground = relativeLuminance(rendered.foreground);
  if (expected === 'dark') {
    expect(background).toBeLessThan(0.1);
    expect(foreground).toBeGreaterThan(background);
  } else {
    expect(background).toBeGreaterThan(0.5);
    expect(foreground).toBeLessThan(background);
  }
  expect(contrastRatio(rendered.background, rendered.foreground)).toBeGreaterThanOrEqual(4.5);
  expect(rendered.themeColor?.toLowerCase()).toBe(rgbToHex(rendered.background));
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

/**
 * Minimum rendered height of an appearance option. The stylesheet keeps
 * `2.25rem` for precise pointers and `2.75rem` for coarse pointers, which is
 * at least the 44 px touch target once the root font size is enlarged.
 */
const FINE_POINTER_MIN_LABEL_HEIGHT_PX = 36;
const COARSE_POINTER_MIN_LABEL_HEIGHT_PX = 44;

async function expectAppearanceLabelsWithinViewport(
  page: Page,
  viewportWidth: number,
): Promise<void> {
  const coarsePointer = await page.evaluate(() => window.matchMedia('(pointer: coarse)').matches);
  const minimumHeight = coarsePointer
    ? COARSE_POINTER_MIN_LABEL_HEIGHT_PX
    : FINE_POINTER_MIN_LABEL_HEIGHT_PX;

  const rows = new Set<number>();
  for (const label of ['Systemowy', 'Jasny', 'Ciemny']) {
    const text = page.getByText(label, { exact: true });
    await expect(text).toBeVisible();
    const box = await text.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewportWidth);
    expect(box!.height).toBeGreaterThanOrEqual(minimumHeight);
    rows.add(Math.round(box!.y));
  }
  // The options stay on one row. Wrapping them into two rows is a silent
  // layout change that no clipping or overflow check would notice.
  expect(rows.size).toBe(1);
  expect(await overflowingElements(page)).toEqual([]);
}

test('keeps the appearance control usable at 320px with larger text and on mobile', async ({
  page,
}) => {
  await mockWeather(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  const largerText = await page.addStyleTag({ content: ':root { font-size: 125%; }' });
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe('20px');

  await expectAppearanceLabelsWithinViewport(page, 320);

  await page.setViewportSize({ width: 390, height: 844 });
  await expectAppearanceLabelsWithinViewport(page, 390);

  await largerText.evaluate((element) => {
    element.parentNode?.removeChild(element);
  });
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe('16px');
  await expectAppearanceLabelsWithinViewport(page, 390);
});

test('keeps the selected appearance visible and distinct from focus in forced-colors mode', async ({
  page,
}) => {
  await mockWeather(page);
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
