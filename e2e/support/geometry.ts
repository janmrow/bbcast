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
