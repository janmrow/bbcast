import type { Page } from '@playwright/test';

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
