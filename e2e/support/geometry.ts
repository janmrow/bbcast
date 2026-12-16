import { expect, type Page } from '@playwright/test';

const FINE_POINTER_MIN_LABEL_HEIGHT_PX = 36;
const COARSE_POINTER_MIN_LABEL_HEIGHT_PX = 44;

/**
 * Returns rendered elements whose border boxes extend past the viewport.
 * `scrollWidth` cannot prove this once `overflow-x: clip` is applied, so the
 * geometry checks use real element bounds instead.
 */
export async function overflowingElements(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const viewportWidth = document.documentElement.clientWidth;

    return [...document.querySelectorAll('body *')]
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          (rect.left < -1 || rect.right > viewportWidth + 1)
        );
      })
      .slice(0, 5)
      .map((element) => {
        const className = element.getAttribute('class');
        return `${element.tagName.toLowerCase()}${className ? `.${className}` : ''}`;
      });
  });
}

interface ElementBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RefreshLayoutSnapshot {
  button: ElementBox;
  observed: ElementBox;
  forecastHeading: ElementBox;
  firstRow: ElementBox;
  status: ElementBox;
  feedback: ElementBox;
  scrollY: number;
  statusText: string;
  statusTone: string | null;
}

export interface RefreshButtonAppearance {
  background: string;
  color: string;
  borderColor: string;
}

export async function captureRefreshLayout(page: Page): Promise<RefreshLayoutSnapshot> {
  return page.evaluate(() => {
    const box = (selector: string): ElementBox => {
      const element = document.querySelector(selector);
      if (element === null) {
        throw new Error(`Missing layout element: ${selector}`);
      }
      const rect = element.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    };
    const button = document.querySelector('.refresh');
    const status = document.querySelector('.status');
    if (button === null || status === null) {
      throw new Error('Missing refresh or status element.');
    }
    return {
      button: box('.refresh'),
      observed: box('.observed'),
      forecastHeading: box('.forecast-heading'),
      firstRow: box('.forecast-row'),
      status: box('.status'),
      feedback: box('.refresh-feedback'),
      scrollY: window.scrollY,
      statusText: status.textContent?.trim() ?? '',
      statusTone: status.getAttribute('data-tone'),
    };
  });
}

export async function captureRefreshButtonAppearance(
  page: Page,
): Promise<RefreshButtonAppearance> {
  return page.locator('.refresh').evaluate((button) => {
    const style = getComputedStyle(button);
    return {
      background: style.backgroundColor,
      color: style.color,
      borderColor: style.borderColor,
    };
  });
}

export function expectRefreshLayoutUnchanged(
  actual: RefreshLayoutSnapshot,
  expected: RefreshLayoutSnapshot,
): void {
  for (const key of [
    'button',
    'observed',
    'forecastHeading',
    'firstRow',
    'status',
    'feedback',
  ] as const) {
    for (const property of ['x', 'y', 'width', 'height'] as const) {
      expect(actual[key][property], `${key}.${property}`).toBeCloseTo(
        expected[key][property],
        0,
      );
    }
  }
  expect(actual.scrollY).toBeCloseTo(expected.scrollY, 0);
  expect(actual.statusText).toBe(expected.statusText);
  expect(actual.statusTone).toBe(expected.statusTone);
}

/**
 * Touch interaction can leave the button transitioning from its transient
 * :active style, and the control has a short colour transition. Geometry and
 * status are checked immediately; the resting appearance is polled so a
 * legitimate transient style is not sampled as final, while a stuck active or
 * busy style or a persistent visual change still fails.
 */
export async function expectRefreshButtonAppearanceRestored(
  page: Page,
  expected: RefreshButtonAppearance,
): Promise<void> {
  await expect
    .poll(() => captureRefreshButtonAppearance(page))
    .toEqual(expected);
}

export async function expectAppearanceOptionsWithinViewport(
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
