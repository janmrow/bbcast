import { expect, test, type Page } from '@playwright/test';
import {
  captureRefreshButtonAppearance,
  captureRefreshLayout,
  expectAppearanceToggleWithinViewport,
  expectRefreshButtonAppearanceRestored,
  expectRefreshLayoutUnchanged,
  overflowingElements,
} from './support/geometry';
import {
  OBSERVED_UNIX_SECONDS,
  dailyForecast,
  fulfillWarnings,
  fulfillWeather,
  hourlyForecast,
  measurement,
  mockWarnings,
  mockWeather,
  openMeteoDailyTimestamp,
  setupWeatherPage,
  warningItem,
  warningsPayload,
  weatherPayload,
} from './support/weather';

const REFRESHED_LABEL = '12:33';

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

test.beforeEach(async ({ page }) => {
  await setupWeatherPage(page);
});

test('renders a complete Europe/Warsaw reading with touch-friendly roles in the mobile timezone', async ({
  page,
}) => {
  const mock = await mockDefaultWeather(page);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto('/bbcast/');

  await expect(page.getByRole('heading', { level: 1, name: 'BBcast' })).toBeVisible();
  await expect(page.getByText('Bielsko-Biała', { exact: true })).toBeVisible();
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(measurement(page, 'Odczuwalna')).toHaveText(/^-1,2°\s*Celsjusza$/);
  await expect(measurement(page, 'Wiatr')).toHaveText(/^12,6\s*km\/h$/);
  const shared = page.locator('.condition-block--precip');
  await expect(shared).toBeVisible();
  await expect(shared).toContainText('12:15–12:30');
  await expect(shared).toContainText('Słaby deszcz');
  await expect(shared).toContainText(/0,2\s*mm/);
  await expect(shared).toContainText('przed odczytem');
  await expect(page.locator('.observed time')).toHaveText('12:30');
  await expect(page.getByRole('status')).toHaveText('');
  await expectAppearanceToggleWithinViewport(page, 390);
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
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(page.locator('.observed time')).toHaveText('12:30');

  const initialRows = page.getByRole('listitem');
  await expect(initialRows).toHaveCount(2);
  await expect(initialRows.nth(0).locator('summary')).toHaveAccessibleName(
    /Temperatura o godzinie 15:00/,
  );
  await expect(initialRows.nth(1).locator('summary')).toHaveAccessibleName(
    /Temperatura o godzinie 16:00/,
  );
  await expect(initialRows.nth(0).locator('.forecast-condition-cell')).toContainText(
    'Umiarkowany deszcz',
  );
  await expect(initialRows.nth(0).locator('.forecast-note')).toHaveCount(0);
  await expect(page.getByText('09:00', { exact: true })).toHaveCount(0);
  expect(mock.requests()).toBe(1);

  await page.getByRole('button', { name: 'Odśwież dane' }).tap();

  await expect(page.locator('.temperature-value')).toHaveText('7,8');
  await expect(page.locator('.observed time')).toHaveText(REFRESHED_LABEL);
  await expect(page.locator('.temperature-value')).not.toHaveText('2,4');
  await expect(page.getByRole('status')).toHaveText('');
  await expect(page.locator('.refresh-feedback')).toHaveText(
    'Pobrano nowszy odczyt.',
  );

  const refreshedRows = page.getByRole('listitem');
  await expect(refreshedRows).toHaveCount(2);
  await expect(refreshedRows.nth(0).locator('summary')).toHaveAccessibleName(
    /Temperatura o godzinie 16:00/,
  );
  await expect(refreshedRows.nth(1).locator('summary')).toHaveAccessibleName(
    /Temperatura o godzinie 17:00/,
  );
  await expect(refreshedRows.nth(1).locator('.forecast-condition-cell')).toContainText(
    'Słabe opady śniegu',
  );
  await expect(refreshedRows.nth(1).locator('.forecast-note')).toHaveCount(0);
  await expect(page.getByText('Umiarkowany deszcz', { exact: true })).toHaveCount(0);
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
  const HOUR_18_WARSAW = HOUR_17_WARSAW + 3600;
  const payload = weatherPayload({
    hourly: hourlyForecast([
      { at: HOUR_13_WARSAW, temperature: -2, code: 71, probability: 40 },
      { at: HOUR_14_WARSAW, temperature: 0, code: 3, probability: 20 },
      { at: HOUR_15_WARSAW, temperature: 1, code: 3, probability: 10 },
      { at: HOUR_16_WARSAW, temperature: 2, code: 2, probability: 10 },
      { at: HOUR_17_WARSAW, temperature: 2, code: 3, probability: 20 },
      { at: HOUR_18_WARSAW, temperature: 1, code: 3, probability: 30 },
    ]),
  });
  const mock = await mockWeather(page, async (route, requestCount) => {
    if (requestCount > 1) {
      await refreshGate;
    }
    await fulfillWeather(route, payload);
  });

  await page.goto('/bbcast/');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(page.getByRole('listitem')).toHaveCount(6);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.scrollTo(0, 50));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(50);
  const before = await captureRefreshLayout(page);
  const beforeAppearance = await captureRefreshButtonAppearance(page);

  const refreshButton = page.getByRole('button', { name: 'Odśwież dane' });
  await refreshButton.tap();
  await expect(refreshButton).toHaveAttribute('aria-disabled', 'true');
  await expect(refreshButton).toHaveAttribute('aria-busy', 'true');
  await expect.poll(() => mock.requests()).toBe(2);
  expectRefreshLayoutUnchanged(await captureRefreshLayout(page), before);
  await expectRefreshButtonAppearanceRestored(page, beforeAppearance);
  await expect(page.getByRole('status')).toHaveText('');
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
  await expect(page.locator('.refresh-feedback')).toHaveText('Sprawdzono dane.');
  expect(mock.requests()).toBe(2);
});

test('keeps the appearance action and forecast rows readable within coarse-pointer targets at 320px with larger text', async ({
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
  await expect(page.locator('.temperature-value')).toHaveText('2,4');

  const forecastRows = page.getByRole('listitem');
  await expect(forecastRows).toHaveCount(3);
  await expect(forecastRows.nth(0).locator('.forecast-temperature')).toHaveText('-12,4°');
  await expect(forecastRows.nth(0).locator('.forecast-condition-cell')).toContainText(
    'Słaba marznąca mżawka',
  );
  await expect(forecastRows.nth(0).locator('.forecast-condition-cell')).not.toContainText(
    '12:00–13:00',
  );
  await expect(forecastRows.nth(0).locator('.forecast-note')).toHaveCount(0);
  await expect(forecastRows.nth(1).locator('.forecast-temperature')).toHaveText(
    'Brak danych',
  );
  await expect(forecastRows.nth(1).locator('.forecast-condition-cell')).toContainText(
    'Mgła osadzająca szadź o 14:00',
  );
  await expect(forecastRows.nth(1).locator('.forecast-endpoint-context')).toHaveCount(0);
  await expect(forecastRows.nth(2).locator('.forecast-probability-value')).toHaveText('100%');
  await expect(forecastRows.nth(2).locator('.forecast-temperature')).toHaveText('-0,5°');
  await expect(forecastRows.nth(2).locator('.forecast-note')).toContainText(
    'Porywy do 48 km/h',
  );

  // Every row keeps its one symbol in the condition cell, for both
  // preceding-hour precipitation and instant fog conditions.
  await expect(
    forecastRows.nth(0).locator('.forecast-condition-cell svg.weather-icon'),
  ).toHaveCount(1);
  await expect(
    forecastRows.nth(0).locator('.forecast-probability-cell svg.weather-icon'),
  ).toHaveCount(0);
  await expect(
    forecastRows.nth(0).locator('.forecast-endpoint-cell svg.weather-icon'),
  ).toHaveCount(0);
  await expect(
    forecastRows.nth(1).locator('.forecast-condition-cell svg.weather-icon'),
  ).toHaveCount(1);

  await forecastRows.nth(2).locator('summary').tap();
  await expect(forecastRows.nth(2).locator('.forecast-details')).toBeVisible();
  await expect(
    forecastRows.nth(2).locator('.forecast-detail-fact').filter({ hasText: 'Suma opadów' }).locator('dd'),
  ).toHaveText('3,4 mm');

  const largerText = await page.addStyleTag({ content: ':root { font-size: 125%; }' });
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe('20px');

  await expectAppearanceToggleWithinViewport(page, 320);
  const refreshButton = page.getByRole('button', { name: 'Odśwież dane' });
  await expect(refreshButton).toBeVisible();
  const refreshBox = await refreshButton.boundingBox();
  expect(refreshBox).not.toBeNull();
  expect(refreshBox!.width).toBeGreaterThanOrEqual(44);
  expect(refreshBox!.height).toBeGreaterThanOrEqual(44);
  const summaries = page.locator('.forecast-summary');
  // Guard the loop below: with zero summaries it would pass vacuously.
  await expect(summaries).toHaveCount(3);
  for (const summary of await summaries.all()) {
    await expect(summary).toBeVisible();
    const summaryBox = await summary.boundingBox();
    expect(summaryBox).not.toBeNull();
    expect(summaryBox!.height).toBeGreaterThanOrEqual(44);
    expect(summaryBox!.x).toBeGreaterThanOrEqual(0);
    expect(summaryBox!.x + summaryBox!.width).toBeLessThanOrEqual(320);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expectAppearanceToggleWithinViewport(page, 390);
  expect(await overflowingElements(page)).toEqual([]);

  await largerText.evaluate((element) => {
    element.parentNode?.removeChild(element);
  });
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe('16px');
  await expectAppearanceToggleWithinViewport(page, 390);
});

test('aligns shared comparison columns across hours with different content lengths', async ({
  page,
}) => {
  const hour = (offset: number) => HOUR_13_WARSAW + offset * 3600;
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          { at: hour(0), temperature: 8.2, code: 63, probability: 90, apparentTemperature: 6.5, precipitation: 3, windSpeed: 22, windGusts: 57 },
          { at: hour(1), temperature: 9.1, code: 3, probability: 10, apparentTemperature: 7, precipitation: 0, windSpeed: 8, windGusts: 14 },
          { at: hour(2), temperature: 7.4, code: 61, probability: 100, apparentTemperature: 5, precipitation: 0.2, windSpeed: 18, windGusts: 35 },
          { at: hour(3), temperature: 6.2, code: 45, probability: 0, apparentTemperature: 4, precipitation: 0, windSpeed: 5, windGusts: 20 },
          { at: hour(4), temperature: -0.5, code: 71, probability: 60, apparentTemperature: -4.2, precipitation: 1.8, windSpeed: 16, windGusts: 48 },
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

    for (const selector of [
      '.forecast-range-cell',
      '.forecast-condition-cell',
      '.forecast-probability-cell',
      '.forecast-endpoint-cell',
    ]) {
      const boxes = await page.locator(selector).evaluateAll((elements) =>
        elements.map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            center: Math.round((rect.left + rect.right) / 2),
          };
        }),
      );
      expect(boxes).toHaveLength(5);
      expect(new Set(boxes.map((box) => box.left)).size).toBe(1);
      expect(new Set(boxes.map((box) => box.right)).size).toBe(1);
    }

    // Every row places its one symbol in the condition cell; probability and
    // endpoint cells never carry a second symbol.
    const rows = page.getByRole('listitem');
    await expect(rows.nth(1).locator('.forecast-condition-cell svg.weather-icon')).toHaveCount(1);
    await expect(rows.nth(1).locator('.forecast-probability-cell svg.weather-icon')).toHaveCount(0);
    await expect(rows.nth(1).locator('.forecast-endpoint-cell svg.weather-icon')).toHaveCount(0);
    await expect(rows.nth(4).locator('.forecast-condition-cell svg.weather-icon')).toHaveCount(1);
    await expect(rows.nth(4).locator('.forecast-probability-cell svg.weather-icon')).toHaveCount(0);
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
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  const largerText = await page.addStyleTag({ content: ':root { font-size: 125%; }' });
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe('20px');

  const refreshButton = page.getByRole('button', { name: 'Odśwież dane' });
  await refreshButton.scrollIntoViewIfNeeded();
  const before = await captureRefreshLayout(page);
  const beforeAppearance = await captureRefreshButtonAppearance(page);
  await refreshButton.tap();

  await expect(page.locator('.refresh-feedback')).toHaveText('Pobrano nowszy odczyt.');
  expectRefreshLayoutUnchanged(await captureRefreshLayout(page), before);
  await expectRefreshButtonAppearanceRestored(page, beforeAppearance);
  expect(mock.requests()).toBe(2);
  expect(await overflowingElements(page)).toEqual([]);

  await largerText.evaluate((element) => {
    element.parentNode?.removeChild(element);
  });
});

test('keeps a qualified autumn-fold precipitation scope readable at 320px with larger text', async ({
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

  const row = page.locator('details.forecast-row');
  const compactRange = row.locator('.forecast-range-compact');
  await expect(compactRange).toBeVisible();
  await expect(compactRange).toHaveText('02:00 (czas letni)–02:00 (czas zimowy)');
  await expect(row.locator('.forecast-range-cell')).toContainText(
    '02:00 (czas letni)–02:00 (czas zimowy)',
  );
  // The repeated-hour qualifier belongs to the range/accessible name now,
  // not to a second-line note.
  await expect(row.locator('summary')).toHaveAccessibleName(/czas zimowy/);
  await expect(row.locator('.forecast-note')).toHaveCount(0);
  await row.locator('summary').click();
  await expect(row.locator('.forecast-details')).toBeVisible();
  await expect(row.locator('.forecast-detail-heading').first()).toContainText(
    '02:00 (czas letni)–02:00 (czas zimowy)',
  );
  await expect(row.locator('.forecast-detail-condition')).toContainText('Słaby deszcz');

  const [rowBox, rangeBox, endpointBox, detailsBox] = await Promise.all([
    row.boundingBox(),
    row.locator('.forecast-range-cell').boundingBox(),
    row.locator('.forecast-endpoint-cell').boundingBox(),
    row.locator('.forecast-details').boundingBox(),
  ]);
  for (const box of [rowBox, rangeBox, endpointBox, detailsBox]) {
    expect(box).not.toBeNull();
  }
  for (const box of [rangeBox!, endpointBox!, detailsBox!]) {
    expect(box.x).toBeGreaterThanOrEqual(rowBox!.x - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(rowBox!.x + rowBox!.width + 1);
  }
  expect(await overflowingElements(page)).toEqual([]);
});

test('uses the Warsaw calendar day for tomorrow and Warsaw warning times in a foreign browser timezone', async ({
  page,
}) => {
  const todayAt = Date.UTC(2026, 0, 14, 23, 0) / 1000;
  const tomorrowAt = Date.UTC(2026, 0, 15, 23, 0) / 1000;
  const dayAfterAt = Date.UTC(2026, 0, 16, 23, 0) / 1000;
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        daily: dailyForecast([
          { at: todayAt, min: 1, max: 4, code: 3 },
          { at: tomorrowAt, min: -1.2, max: 5.1, code: 53 },
          { at: dayAfterAt, min: 10, max: 12, code: 0 },
        ]),
      }),
    ),
  );
  await mockWarnings(page, (route) =>
    fulfillWarnings(route, warningsPayload([warningItem()])),
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/bbcast/');
  expect(
    await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
  ).toBe('America/New_York');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');

  const tomorrow = page.getByRole('region', { name: 'Jutro' });
  await expect(tomorrow).toContainText('16 stycznia');
  await expect(tomorrow).not.toContainText('15 stycznia');
  await expect(tomorrow).toContainText(/Minimalna\s*-1,2\s*°C/);
  await expect(tomorrow).toContainText(/Maksymalna\s*5,1\s*°C/);

  const warnings = page.getByRole('region', { name: 'Ostrzeżenia IMGW' });
  await expect(warnings).toContainText('Obowiązuje do 18:00');
  await expect(warnings).not.toContainText('Nadchodzące');
  // Full original timestamps sit behind the card's details disclosure.
  await warnings.locator('.warning-details summary').click();
  await expect(warnings).toContainText('15.01.2026, 10:00');
  await expect(warnings).toContainText('15.01.2026, 18:00');
});

test('selects the intended provider daily values across autumn DST in a foreign browser timezone', async ({
  page,
}) => {
  const offsetSeconds = 7200;
  await page.clock.setFixedTime(new Date(Date.UTC(2026, 9, 25, 11, 0)));
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        current: {
          time: Math.floor(Date.UTC(2026, 9, 25, 10, 45) / 1000),
        },
        utcOffsetSeconds: offsetSeconds,
        daily: dailyForecast([
          {
            at: openMeteoDailyTimestamp('2026-10-25', offsetSeconds),
            min: 1,
            max: 3,
            code: 3,
          },
          {
            at: openMeteoDailyTimestamp('2026-10-26', offsetSeconds),
            min: -4.5,
            max: 2.5,
            code: 71,
          },
          {
            at: openMeteoDailyTimestamp('2026-10-27', offsetSeconds),
            min: 10,
            max: 12,
            code: 0,
          },
        ]),
      }),
    ),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/bbcast/');

  expect(
    await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
  ).toBe('America/New_York');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(page.getByText('prognoza: centrum', { exact: true })).toBeVisible();
  const tomorrow = page.getByRole('region', { name: 'Jutro' });
  await expect(tomorrow).toContainText('26 października');
  await expect(tomorrow).not.toContainText('25 października');
  await expect(tomorrow).not.toContainText('27 października');
  await expect(tomorrow).toContainText(/Minimalna\s*-4,5\s*°C/);
  await expect(tomorrow).toContainText(/Maksymalna\s*2,5\s*°C/);
  await expect(tomorrow).toContainText('Słabe opady śniegu');
  await expect(tomorrow).not.toContainText('Bezchmurnie');
  expect(await overflowingElements(page)).toEqual([]);
});

test('keeps current facts, timestamp, refresh, outlook and the start of the forecast visible on representative phones', async ({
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
          { at: startedHour, temperature: 1, code: 3, probability: 10 },
          { at: forecastHours[0], temperature: 2.4, code: 61, probability: 70, apparentTemperature: -1.2, precipitation: 1.2, windSpeed: 12.6, windGusts: 24 },
          { at: forecastHours[1], temperature: 2.8, code: 3, probability: 30, apparentTemperature: -1, precipitation: 0, windSpeed: 14, windGusts: 28 },
          { at: forecastHours[2], temperature: 3.1, code: 2, probability: 10, apparentTemperature: -0.4, precipitation: 0, windSpeed: 18, windGusts: 32 },
          { at: forecastHours[3], temperature: 2.6, code: 61, probability: 60, apparentTemperature: -1.4, precipitation: 0.6, windSpeed: 22, windGusts: 45 },
          { at: forecastHours[4], temperature: 1.8, code: 71, probability: 80, apparentTemperature: -2.5, precipitation: 1.8, windSpeed: 15, windGusts: 33 },
          { at: forecastHours[5], temperature: 1.2, code: 3, probability: 20, apparentTemperature: -3, precipitation: 0, windSpeed: 9, windGusts: 18 },
        ]),
      }),
    ),
  );

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 360, height: 740 },
    { width: 320, height: 640 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/bbcast/');

    await expect(page.locator('.temperature-value')).toHaveText('2,4');
    const observed = page.locator('.observed');
    await expect(observed).toBeVisible();
    await expect(observed).toContainText('Stan na');
    await expect(observed.locator('time')).toBeVisible();
    await expect(page.locator('.refresh-feedback')).toBeVisible();

    const facts = page.locator('.current-facts');
    await expect(facts).toBeVisible();
    await expect(facts).toContainText('Wiatr');
    await expect(page.locator('.condition-block--precip')).toBeVisible();

    const refreshButton = page.getByRole('button', { name: 'Odśwież dane' });
    await expect(refreshButton).toBeVisible();

    await expect(
      page.getByRole('heading', { name: 'W skrócie: najbliższe zmiany' }),
    ).toHaveCount(0);
    const outlook = page.locator('.outlook-text');
    await expect(outlook).toBeVisible();
    await expect(outlook).toHaveText(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 70%. Później, w godzinie 15–16, porywy do 45 km/h.',
    );
    // The shared column head is intentionally hidden at the narrowest phone
    // widths (rows then carry their own cell labels); it must not leave a
    // gap between the outlook and the first row either way.
    const columnHead = page.locator('.forecast-column-head');
    if (viewport.width >= 390) {
      await expect(columnHead).toBeVisible();
    } else {
      await expect(columnHead).toBeHidden();
    }

    const refreshBox = await refreshButton.boundingBox();
    const outlookBox = await outlook.boundingBox();
    const columnHeadBox = await columnHead.boundingBox();
    const firstSummary = page.locator('.forecast-summary').first();
    await expect(firstSummary).toBeVisible();
    const firstSummaryBox = await firstSummary.boundingBox();
    expect(refreshBox).not.toBeNull();
    expect(outlookBox).not.toBeNull();
    expect(firstSummaryBox).not.toBeNull();

    if (columnHeadBox !== null) {
      expect(outlookBox!.y + outlookBox!.height).toBeLessThanOrEqual(columnHeadBox.y);
      expect(columnHeadBox.y + columnHeadBox.height).toBeLessThanOrEqual(
        firstSummaryBox!.y + 1,
      );
    } else {
      expect(outlookBox!.y + outlookBox!.height).toBeLessThanOrEqual(
        firstSummaryBox!.y + 1,
      );
    }
    expect(refreshBox!.y + refreshBox!.height).toBeLessThanOrEqual(viewport.height);
    expect(outlookBox!.y + outlookBox!.height).toBeLessThanOrEqual(viewport.height);
    await expect(page.locator('details.forecast-row').first()).not.toHaveAttribute(
      'open',
      '',
    );
    expect(await overflowingElements(page)).toEqual([]);
  }
});

test('keeps the reading and keyboard order warnings, current, forecast, tomorrow, air and about on phones and desktop', async ({
  page,
}) => {
  const todayAt = Date.UTC(2026, 0, 14, 23, 0) / 1000;
  const tomorrowAt = Date.UTC(2026, 0, 15, 23, 0) / 1000;
  const dayAfterAt = Date.UTC(2026, 0, 16, 23, 0) / 1000;
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        daily: dailyForecast([
          { at: todayAt, min: 1, max: 4, code: 3 },
          { at: tomorrowAt, min: -1.2, max: 5.1, code: 53 },
          { at: dayAfterAt, min: 10, max: 12, code: 0 },
        ]),
      }),
    ),
  );
  await mockWarnings(page, (route) =>
    fulfillWarnings(route, warningsPayload([warningItem()])),
  );

  const sectionLocators = () => [
    page.getByRole('region', { name: 'Ostrzeżenia IMGW' }),
    page.getByRole('region', { name: 'Aktualna pogoda' }),
    page.locator('.forecast'),
    page.getByRole('region', { name: 'Jutro' }),
    page.getByRole('region', { name: 'Jakość powietrza' }),
    page.locator('.footer'),
  ];

  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/bbcast/');
    await expect(page.locator('.temperature-value')).toHaveText('2,4');

    // DOM order is the reading/keyboard order: warnings first, then current
    // weather focal, forecast with outlook and radar, tomorrow before air,
    // and the consolidated "O danych" sources last.
    const domOrderIsReadingOrder = await page.evaluate(() => {
      const sections = [
        document.querySelector('.warnings'),
        document.querySelector('.current-column'),
        document.querySelector('.forecast'),
        document.querySelector('.tomorrow'),
        document.querySelector('.air-quality'),
        document.querySelector('.footer'),
      ];
      return sections.every(
        (section, index) =>
          section !== null &&
          (index === 0 ||
            Boolean(
              sections[index - 1]!.compareDocumentPosition(section) &
                Node.DOCUMENT_POSITION_FOLLOWING,
            )),
      );
    });
    expect(domOrderIsReadingOrder).toBe(true);

    const boxes = [];
    for (const locator of sectionLocators()) {
      const box = await locator.boundingBox();
      expect(box).not.toBeNull();
      boxes.push(box!);
    }
    for (let index = 1; index < boxes.length; index += 1) {
      expect(boxes[index]!.y).toBeGreaterThanOrEqual(boxes[index - 1]!.y);
    }
    expect(await overflowingElements(page)).toEqual([]);
  }

  // Desktop keeps the same DOM/reading order in its two-column layout:
  // tomorrow still precedes air quality in the left column.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/bbcast/');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  const tomorrowBox = await page.getByRole('region', { name: 'Jutro' }).boundingBox();
  const airBox = await page
    .getByRole('region', { name: 'Jakość powietrza' })
    .boundingBox();
  expect(tomorrowBox).not.toBeNull();
  expect(airBox).not.toBeNull();
  expect(tomorrowBox!.y).toBeLessThan(airBox!.y);
  expect(await overflowingElements(page)).toEqual([]);
});
