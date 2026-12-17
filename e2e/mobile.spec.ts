import { expect, test, type Page } from '@playwright/test';
import {
  captureRefreshButtonAppearance,
  captureRefreshLayout,
  expectAppearanceOptionsWithinViewport,
  expectRefreshButtonAppearanceRestored,
  expectRefreshLayoutUnchanged,
  overflowingElements,
} from './support/geometry';
import {
  OBSERVED_UNIX_SECONDS,
  fulfillWeather,
  hourlyForecast,
  measurement,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
} from './support/weather';

const OBSERVED_LABEL = '15 stycznia 2026, 12:30';
const REFRESHED_LABEL = '15 stycznia 2026, 12:33';

// Future Warsaw hours relative to the fixed 12:35 Warsaw clock; this browser
// runs in America/New_York, where the same instants read as 07:00-11:00.
const HOUR_13_WARSAW = Math.floor(Date.UTC(2026, 0, 15, 12, 0) / 1000);
const HOUR_14_WARSAW = HOUR_13_WARSAW + 3600;
const HOUR_15_WARSAW = HOUR_14_WARSAW + 3600;
const HOUR_16_WARSAW = HOUR_15_WARSAW + 3600;
const HOUR_17_WARSAW = HOUR_16_WARSAW + 3600;

async function mockDefaultWeather(page: Page) {
  return mockWeather(page, (route) => fulfillWeather(route, weatherPayload()));
}

/**
 * Focused mobile-project coverage: the browser runs with a non-Warsaw
 * timezone and a coarse-pointer device, while the product contract still uses
 * Europe/Warsaw and touch-friendly target sizing.
 */
test.beforeEach(async ({ page }) => {
  await setupWeatherPage(page);
});

test('renders a complete Europe/Warsaw reading and measurement associations in the mobile timezone', async ({
  page,
}) => {
  const mock = await mockDefaultWeather(page);

  await page.goto('/bbcast/');

  await expect(page.getByRole('heading', { level: 1, name: 'BBcast' })).toBeVisible();
  await expect(page.getByText('Bielsko-Biała', { exact: true })).toBeVisible();
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByText('°C', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Słaby deszcz', { exact: true })).toBeVisible();
  const sharedCondition = page.locator('.condition-shared');
  await expect(sharedCondition).toBeVisible();
  await expect(sharedCondition).toContainText('12:15–12:30 przed odczytem');
  await expect(sharedCondition).toContainText('Słaby deszcz');
  await expect(sharedCondition).toContainText(/0,2\s*mm/);
  await expect(measurement(page, 'Odczuwalna')).toHaveText(/^-1,2\s*°C$/);
  await expect(measurement(page, 'Wiatr')).toHaveText(/^12,6\s*km\/h$/);
  await expect(page.getByText(OBSERVED_LABEL, { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  expect(await overflowingElements(page)).toEqual([]);
  expect(mock.requests()).toBe(1);
});

test('replaces the displayed reading and forecast through touch on the refresh control', async ({
  page,
}) => {
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount === 1) {
      await fulfillWeather(
        route,
        weatherPayload({
          hourly: hourlyForecast([
            { at: HOUR_15_WARSAW, temperature: 3.3, code: 63, probability: 80 },
            { at: HOUR_16_WARSAW, temperature: 2.2, code: 3, probability: 20 },
          ]),
        }),
      );
      return;
    }
    await fulfillWeather(
      route,
      weatherPayload({
        current: {
          temperature_2m: 7.8,
          apparent_temperature: 5.6,
          time: OBSERVED_UNIX_SECONDS + 180,
        },
        hourly: hourlyForecast([
          { at: HOUR_16_WARSAW, temperature: 1.1, code: 2, probability: 10 },
          { at: HOUR_17_WARSAW, temperature: 0.6, code: 71, probability: 60 },
        ]),
      }),
    );
  });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByText(OBSERVED_LABEL, { exact: true })).toBeVisible();

  // Forecast hours read in Europe/Warsaw, not in this America/New_York browser.
  const initialRows = page.getByRole('listitem');
  await expect(initialRows.nth(0).locator('.forecast-time time')).toHaveText('15:00');
  await expect(initialRows.nth(1).locator('.forecast-time time')).toHaveText('16:00');
  await expect(page.getByText('09:00', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Umiarkowany deszcz', { exact: true })).toBeVisible();
  expect(mock.requests()).toBe(1);

  await page.getByRole('button', { name: 'Odśwież' }).tap();

  await expect(page.getByText('7,8', { exact: true })).toBeVisible();
  await expect(page.getByText(REFRESHED_LABEL, { exact: true })).toBeVisible();
  await expect(page.getByText('2,4', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  await expect(page.locator('.refresh-feedback')).toHaveText(
    'Pobrano nowszy odczyt.',
  );

  // The new snapshot replaces the forecast instead of merging old rows into it.
  const refreshedRows = page.getByRole('listitem');
  await expect(refreshedRows).toHaveCount(2);
  await expect(refreshedRows.nth(0).locator('.forecast-time time')).toHaveText('16:00');
  await expect(refreshedRows.nth(1).locator('.forecast-time time')).toHaveText('17:00');
  await expect(page.getByText('Słabe opady śniegu', { exact: true })).toBeVisible();
  await expect(page.getByText('Umiarkowany deszcz', { exact: true })).toHaveCount(0);
  await expect(page.getByText('3,3', { exact: true })).toHaveCount(0);
  expect(mock.requests()).toBe(2);
});

test('keeps mobile geometry, scroll position and freshness stable during an identical touch refresh', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let releaseRefresh: (() => void) | undefined;
  const refreshGate = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });
  const payload = weatherPayload({
    hourly: hourlyForecast([
      { at: HOUR_13_WARSAW, temperature: -2, code: 71, probability: 40 },
      { at: HOUR_14_WARSAW, temperature: 0, code: 3, probability: 20 },
    ]),
  });
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount > 1) {
      await refreshGate;
    }
    await fulfillWeather(route, payload);
  });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.scrollTo(0, 200));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(200);
  const before = await captureRefreshLayout(page);
  const beforeAppearance = await captureRefreshButtonAppearance(page);

  const refreshButton = page.getByRole('button', { name: 'Odśwież' });
  await refreshButton.tap();
  await expect(refreshButton).toHaveAttribute('aria-disabled', 'true');
  await expect(refreshButton).toHaveAttribute('aria-busy', 'true');
  await expect.poll(() => mock.requests()).toBe(2);
  expectRefreshLayoutUnchanged(await captureRefreshLayout(page), before);
  await expectRefreshButtonAppearanceRestored(page, beforeAppearance);
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  await expect(
    page.locator('[aria-live="polite"]').filter({ hasText: 'Odświeżanie danych…' }),
  ).toHaveCount(1);

  await refreshButton.tap({ force: true });
  expect(mock.requests()).toBe(2);

  releaseRefresh?.();

  await expect(refreshButton).not.toHaveAttribute('aria-busy', 'true');
  await expect(refreshButton).not.toHaveAttribute('aria-disabled', 'true');
  expectRefreshLayoutUnchanged(await captureRefreshLayout(page), before);
  await expectRefreshButtonAppearanceRestored(page, beforeAppearance);
  await expect(page.locator('.refresh-feedback')).toHaveText(
    'Sprawdzono dane.',
  );
  expect(mock.requests()).toBe(2);
});

test('keeps appearance options on one row and forecast rows readable within coarse-pointer targets and viewport at 320px with larger text', async ({
  page,
}) => {
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          {
            at: HOUR_13_WARSAW,
            temperature: -12.4,
            code: 56,
            probability: 0,
            apparentTemperature: -20,
            precipitation: 0,
            windSpeed: 5,
            windGusts: 12,
          },
          {
            at: HOUR_14_WARSAW,
            temperature: null,
            code: 48,
            probability: null,
            apparentTemperature: null,
            precipitation: null,
            windSpeed: null,
            windGusts: null,
          },
          {
            at: HOUR_15_WARSAW,
            temperature: -0.5,
            code: 86,
            probability: 100,
            apparentTemperature: -6,
            precipitation: 3.4,
            windSpeed: 24,
            windGusts: 48,
          },
        ]),
      }),
    ),
  );
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  // Long forecast rows with honest missing values stay within the viewport.
  const forecastRows = page.getByRole('listitem');
  await expect(forecastRows).toHaveCount(3);
  await expect(forecastRows.nth(0).locator('.forecast-time time')).toHaveText('13:00');
  await expect(forecastRows.nth(0)).toContainText('Temperatura: -12,4');
  await expect(forecastRows.nth(0)).toContainText('Odczuwalna: -20');
  await expect(forecastRows.nth(0)).toContainText('Wiatr: 5');
  await expect(forecastRows.nth(0)).toContainText(
    'Pogoda w poprzedniej godzinie: Słaba marznąca mżawka',
  );
  await expect(forecastRows.nth(0)).toContainText('Szansa opadów: 0');
  await expect(forecastRows.nth(0)).toContainText('Suma opadów: 0');
  await expect(forecastRows.nth(0)).toContainText('Porywy do: 12');
  await expect(forecastRows.nth(1)).toContainText('Temperatura: Brak danych');
  await expect(forecastRows.nth(1)).toContainText('Odczuwalna: Brak danych');
  await expect(forecastRows.nth(1)).toContainText('Wiatr: Brak danych');
  await expect(forecastRows.nth(1)).toContainText(
    'Pogoda o wskazanej godzinie: Mgła osadzająca szadź',
  );
  await expect(forecastRows.nth(2)).toContainText(
    'Pogoda w poprzedniej godzinie: Silny przelotny śnieg',
  );
  await expect(forecastRows.nth(2)).toContainText('Szansa opadów: 100');
  await expect(forecastRows.nth(2)).toContainText('Suma opadów: 3,4');
  await expect(forecastRows.nth(2)).toContainText('Porywy do: 48');

  // Preceding-hour precipitation descriptions stay in the interval group with
  // their range; the instantaneous fog description stays in the instant group.
  await expect(forecastRows.nth(0).locator('.forecast-condition--interval')).toBeVisible();
  await expect(forecastRows.nth(0).locator('.forecast-condition--interval')).toContainText(
    'Słaba marznąca mżawka',
  );
  await expect(forecastRows.nth(0).locator('.forecast-range')).toContainText('12:00–13:00');
  await expect(forecastRows.nth(1).locator('.forecast-condition--instant')).toBeVisible();
  await expect(forecastRows.nth(1).locator('.forecast-condition--interval')).toHaveCount(0);
  await expect(forecastRows.nth(2).locator('.forecast-condition--interval')).toBeVisible();
  await expect(forecastRows.nth(2).locator('.forecast-condition--interval')).toContainText(
    'Silny przelotny śnieg',
  );
  await expect(forecastRows.nth(2).locator('.forecast-range')).toContainText('14:00–15:00');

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

test('aligns mobile forecast metric columns across hours with different content lengths', async ({
  page,
}) => {
  const hour = (offset: number) => HOUR_13_WARSAW + offset * 3600;
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          {
            at: hour(0),
            temperature: 8.2,
            code: 63,
            probability: 90,
            apparentTemperature: 6.5,
            precipitation: 3,
            windSpeed: 22,
            windGusts: 57,
          },
          {
            at: hour(1),
            temperature: 9.1,
            code: 3,
            probability: 10,
            apparentTemperature: 7,
            precipitation: 0,
            windSpeed: 8,
            windGusts: 14,
          },
          {
            at: hour(2),
            temperature: 7.4,
            code: 61,
            probability: 100,
            apparentTemperature: 5,
            precipitation: 0.2,
            windSpeed: 18,
            windGusts: 35,
          },
          {
            at: hour(3),
            temperature: 6.2,
            code: 45,
            probability: 0,
            apparentTemperature: 4,
            precipitation: 0,
            windSpeed: 5,
            windGusts: 20,
          },
          {
            at: hour(4),
            temperature: -0.5,
            code: 71,
            probability: 60,
            apparentTemperature: -4.2,
            precipitation: 1.8,
            windSpeed: 16,
            windGusts: 48,
          },
        ]),
      }),
    ),
  );

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/bbcast/');
    await expect(page.getByRole('listitem')).toHaveCount(5);

    for (const metric of ['probability', 'precipitation', 'gusts']) {
      const cells = await page
        .locator(`.forecast-${metric}`)
        .evaluateAll((elements) =>
          elements.map((element) => {
            const label = element.querySelector('.forecast-mobile-label');
            const value = element.querySelector('.forecast-number');
            if (label === null || value === null) {
              throw new Error('Missing mobile label or value');
            }
            const labelRect = label.getBoundingClientRect();
            const valueRect = value.getBoundingClientRect();
            return {
              labelLeft: Math.round(labelRect.left),
              valueLeft: Math.round(valueRect.left),
              labelBottom: labelRect.bottom,
              valueTop: valueRect.top,
            };
          }),
        );
      expect(cells).toHaveLength(5);
      expect(new Set(cells.map((cell) => cell.labelLeft)).size).toBe(1);
      expect(new Set(cells.map((cell) => cell.valueLeft)).size).toBe(1);
      expect(cells.every((cell) => cell.valueTop >= cell.labelBottom - 0.5)).toBe(true);
    }

    const firstRow = page.getByRole('listitem').first();
    for (const band of ['.forecast-interval-values', '.forecast-instant-values']) {
      const metrics = await firstRow
        .locator(`${band} > p`)
        .evaluateAll((elements) =>
          elements.map((element) => {
            const value = element.querySelector('.forecast-number');
            if (value === null) {
              throw new Error('Missing band value');
            }
            return {
              cellTop: Math.round(element.getBoundingClientRect().top),
              valueTop: Math.round(value.getBoundingClientRect().top),
            };
          }),
        );
      expect(metrics).toHaveLength(3);
      const rowsByTop = new Map<number, number[]>();
      for (const metric of metrics) {
        const values = rowsByTop.get(metric.cellTop) ?? [];
        values.push(metric.valueTop);
        rowsByTop.set(metric.cellTop, values);
      }
      for (const values of rowsByTop.values()) {
        expect(new Set(values).size).toBe(1);
      }
    }

    const secondInterval = page.getByRole('listitem').nth(1);
    await expect(secondInterval.locator('.forecast-range')).toContainText('13:00–14:00');
    await expect(secondInterval.locator('.forecast-time time')).toHaveText('14:00');
    const gusts = secondInterval.locator(
      '.forecast-interval-group .forecast-gusts',
    );
    await expect(gusts.locator('.forecast-mobile-label')).toBeVisible();
    await expect(gusts.locator('.forecast-mobile-label')).toHaveText('Porywy do');
    await expect(gusts.locator('.forecast-value')).toBeVisible();
    await expect(gusts.locator('.forecast-value')).toHaveText('14');
    await expect(gusts.locator('.forecast-unit')).toBeVisible();
    await expect(gusts.locator('.forecast-unit')).toHaveText('km/h');
    const probability = secondInterval.locator(
      '.forecast-interval-group .forecast-probability',
    );
    await expect(probability.locator('.forecast-mobile-label')).toBeVisible();
    await expect(probability.locator('.forecast-mobile-label')).toHaveText(
      'Szansa opadów',
    );
    await expect(probability.locator('.forecast-value')).toBeVisible();
    await expect(probability.locator('.forecast-value')).toHaveText('10');
    await expect(probability.locator('.forecast-unit')).toBeVisible();
    await expect(probability.locator('.forecast-unit')).toHaveText('%');

    expect(await overflowingElements(page)).toEqual([]);
  }
});

test('keeps the longest refresh outcome geometry stable at 320px with larger text', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const mock = await mockWeather(page, (route, requestCount) =>
    fulfillWeather(
      route,
      weatherPayload({
        current: requestCount > 1 ? { time: OBSERVED_UNIX_SECONDS + 1 } : {},
        hourly: hourlyForecast([
          { at: HOUR_13_WARSAW, temperature: 4.5, code: 61, probability: 70 },
          { at: HOUR_14_WARSAW, temperature: 3.2, code: 3, probability: 30 },
        ]),
      }),
    ),
  );

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  const largerText = await page.addStyleTag({ content: ':root { font-size: 125%; }' });
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe('20px');

  const refreshButton = page.getByRole('button', { name: 'Odśwież' });
  await refreshButton.scrollIntoViewIfNeeded();
  const before = await captureRefreshLayout(page);
  const beforeAppearance = await captureRefreshButtonAppearance(page);
  await refreshButton.tap();

  await expect(page.locator('.refresh-feedback')).toHaveText(
    'Pobrano nowszy odczyt.',
  );
  expectRefreshLayoutUnchanged(await captureRefreshLayout(page), before);
  await expectRefreshButtonAppearanceRestored(page, beforeAppearance);
  expect(mock.requests()).toBe(2);
  expect(await overflowingElements(page)).toEqual([]);

  await largerText.evaluate((element) => {
    element.parentNode?.removeChild(element);
  });
});

test('keeps a qualified autumn-fold precipitation scope inside its cell at 320px with larger text', async ({
  page,
}) => {
  const foldNowMs = Date.UTC(2026, 9, 24, 23, 15);
  const secondRepeatedHour = Math.floor(Date.UTC(2026, 9, 25, 1, 0) / 1000);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.setFixedTime(new Date(foldNowMs));
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          {
            at: secondRepeatedHour,
            temperature: 7.4,
            code: 61,
            probability: 80,
            apparentTemperature: 5.1,
            precipitation: 1.2,
            windSpeed: 14,
            windGusts: 27,
            isDay: 0,
          },
        ]),
      }),
    ),
  );

  await page.goto('/bbcast/');
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await page.addStyleTag({ content: ':root { font-size: 125%; }' });

  const header = page.locator('.forecast-interval-header');
  await expect(header).toContainText('02:00 (czas letni)–02:00 (czas zimowy)');
  await expect(header.locator('.forecast-condition--interval')).toContainText(
    'Słaby deszcz',
  );

  const [rowBox, rangeBox, conditionBox, tempBox] = await Promise.all([
    page.locator('.forecast-row').boundingBox(),
    page.locator('.forecast-range').boundingBox(),
    page.locator('.forecast-condition').boundingBox(),
    page.locator('.forecast-temp').boundingBox(),
  ]);
  for (const candidate of [rowBox, rangeBox, conditionBox, tempBox]) {
    expect(candidate).not.toBeNull();
  }
  expect(rangeBox!.x).toBeGreaterThanOrEqual(rowBox!.x);
  expect(rangeBox!.x + rangeBox!.width).toBeLessThanOrEqual(
    rowBox!.x + rowBox!.width + 1,
  );
  expect(conditionBox!.x).toBeGreaterThanOrEqual(rowBox!.x);
  expect(conditionBox!.x + conditionBox!.width).toBeLessThanOrEqual(
    rowBox!.x + rowBox!.width + 1,
  );
  expect(tempBox!.x + tempBox!.width).toBeLessThanOrEqual(
    rowBox!.x + rowBox!.width + 1,
  );
  expect(await overflowingElements(page)).toEqual([]);
});

test('reveals outlook, refresh and the start of the forecast earlier on representative phones', async ({
  page,
}) => {
  const startedHour = Math.floor(Date.UTC(2026, 0, 15, 11, 0) / 1000);
  const forecastHours = Array.from(
    { length: 6 },
    (_, index) => Math.floor(Date.UTC(2026, 0, 15, 12 + index, 0) / 1000),
  );
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          {
            at: startedHour,
            temperature: 1,
            code: 3,
            probability: 10,
            apparentTemperature: 0,
            precipitation: 0,
            windSpeed: 5,
            windGusts: 10,
          },
          {
            at: forecastHours[0],
            temperature: 2.4,
            code: 61,
            probability: 70,
            apparentTemperature: -1.2,
            precipitation: 1.2,
            windSpeed: 12.6,
            windGusts: 24,
          },
          {
            at: forecastHours[1],
            temperature: 2.8,
            code: 3,
            probability: 30,
            apparentTemperature: -1,
            precipitation: 0,
            windSpeed: 14,
            windGusts: 28,
          },
          {
            at: forecastHours[2],
            temperature: 3.1,
            code: 2,
            probability: 10,
            apparentTemperature: -0.4,
            precipitation: 0,
            windSpeed: 18,
            windGusts: 32,
          },
          {
            at: forecastHours[3],
            temperature: 2.6,
            code: 61,
            probability: 60,
            apparentTemperature: -1.4,
            precipitation: 0.6,
            windSpeed: 22,
            windGusts: 45,
          },
          {
            at: forecastHours[4],
            temperature: 1.8,
            code: 71,
            probability: 80,
            apparentTemperature: -2.5,
            precipitation: 1.8,
            windSpeed: 15,
            windGusts: 33,
          },
          {
            at: forecastHours[5],
            temperature: 1.2,
            code: 3,
            probability: 20,
            apparentTemperature: -3,
            precipitation: 0,
            windSpeed: 9,
            windGusts: 18,
          },
        ]),
      }),
    ),
  );

  for (const viewport of [
    { width: 390, height: 844, expectForecastRow: true },
    { width: 360, height: 740, expectForecastRow: true },
    { width: 320, height: 568, expectForecastRow: false },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/bbcast/');

    await expect(page.locator('.temperature-value')).toHaveText('2,4');
    const outlook = page.getByRole('region', { name: 'W najbliższych godzinach' });
    await expect(outlook).toBeVisible();
    await expect(outlook).toContainText(
      'Między 16:00 a 17:00 szansa opadów wzrasta do 80%, potem spada do 20%.',
    );

    const refreshButton = page.getByRole('button', { name: 'Odśwież' });
    const refreshBox = await refreshButton.boundingBox();
    const outlookBox = await outlook.boundingBox();
    const factsBox = await page.locator('.reading-facts').boundingBox();
    const conditionBox = await page.locator('.condition').boundingBox();
    const observedBox = await page.locator('.observed').boundingBox();
    const firstRowBox = await page.getByRole('listitem').first().boundingBox();
    const firstIntervalBox = await page
      .getByRole('listitem')
      .first()
      .locator('.forecast-interval-values')
      .boundingBox();
    expect(refreshBox).not.toBeNull();
    expect(outlookBox).not.toBeNull();
    expect(factsBox).not.toBeNull();
    expect(conditionBox).not.toBeNull();
    expect(observedBox).not.toBeNull();
    expect(firstRowBox).not.toBeNull();
    expect(firstIntervalBox).not.toBeNull();

    // First-screen priority: current reading and refresh, then forecast
    // outlook and rows. The numbers/units of the first interval stay visible.
    expect(factsBox!.y + factsBox!.height).toBeLessThanOrEqual(refreshBox!.y + 66);
    expect(conditionBox!.y + conditionBox!.height).toBeLessThanOrEqual(
      refreshBox!.y + refreshBox!.height + 1,
    );
    expect(observedBox!.y + observedBox!.height).toBeLessThanOrEqual(
      refreshBox!.y + refreshBox!.height + 1,
    );
    expect(refreshBox!.y + refreshBox!.height).toBeLessThanOrEqual(
      outlookBox!.y + outlookBox!.height,
    );
    expect(outlookBox!.y + outlookBox!.height).toBeLessThanOrEqual(
      firstRowBox!.y + 1,
    );
    expect(refreshBox!.y + refreshBox!.height).toBeLessThanOrEqual(viewport.height + 1);
    expect(outlookBox!.y + outlookBox!.height).toBeLessThanOrEqual(viewport.height);

    if (viewport.expectForecastRow) {
      expect(firstIntervalBox!.y + firstIntervalBox!.height).toBeLessThanOrEqual(
        viewport.height + 1,
      );
    }
    expect(await overflowingElements(page)).toEqual([]);
  }
});
