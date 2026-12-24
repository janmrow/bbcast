import { expect, test } from '@playwright/test';
import { overflowingElements } from './support/geometry';
import {
  fulfillWeather,
  hourlyForecast,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
  type ForecastPoint,
} from './support/weather';

// Europe/Warsaw in January is CET (UTC+1); 12:45 Warsaw is 11:45 UTC.
const NOW_1245_MS = Date.UTC(2026, 0, 15, 11, 45);
const W = (hour: number, minute = 0) =>
  Math.floor(Date.UTC(2026, 0, 15, hour - 1, minute) / 1000);

const CURRENT_A = {
  temperature_2m: 3,
  apparent_temperature: 0,
  weather_code: 61,
  precipitation: 0.2,
  wind_speed_10m: 16,
  is_day: 1,
  time: W(12, 45),
  interval: 900,
};

const POINTS_A: ForecastPoint[] = [
  { at: W(13), temperature: 2, apparentTemperature: -1, code: 61, probability: 80, precipitation: 1.2, windSpeed: 14, windGusts: 22 },
  { at: W(14), temperature: 4, apparentTemperature: 1, code: 3, probability: 30, precipitation: 0.2, windSpeed: 18, windGusts: 55 },
  { at: W(15), temperature: 5, apparentTemperature: 3, code: 45, probability: 10, precipitation: 0, windSpeed: 10, windGusts: 18 },
  { at: W(16), temperature: 6, apparentTemperature: 4, code: 2, probability: 20, precipitation: 0, windSpeed: 8, windGusts: 15 },
  { at: W(17), temperature: 4, apparentTemperature: 1, code: 63, probability: 60, precipitation: 0.8, windSpeed: 19, windGusts: 25 },
  { at: W(18), temperature: 3, apparentTemperature: 0, code: 3, probability: 5, precipitation: 0, windSpeed: 6, windGusts: 10 },
];

const POINTS_B: ForecastPoint[] = [
  { at: W(13), temperature: 2, apparentTemperature: -1, code: 61, probability: 10, precipitation: 0.1, windSpeed: 9, windGusts: 20 },
  { at: W(14), temperature: 3, apparentTemperature: 0, code: 3, probability: 10, precipitation: 0, windSpeed: 22, windGusts: 55 },
  { at: W(15), temperature: 6, apparentTemperature: 4, code: 63, probability: 70, precipitation: 0.9, windSpeed: 16, windGusts: 25 },
  { at: W(16), temperature: 4, apparentTemperature: 2, code: 61, probability: 20, precipitation: 0.2, windSpeed: 8, windGusts: 15 },
  { at: W(17), temperature: 3, apparentTemperature: 0, code: 3, probability: 60, precipitation: 0.8, windSpeed: 17, windGusts: 25 },
  { at: W(18), temperature: 3, apparentTemperature: 0, code: 2, probability: 5, precipitation: 0, windSpeed: 6, windGusts: 10 },
];

const QUIET_TAIL: ForecastPoint[] = [
  { at: W(15), temperature: 4, apparentTemperature: 2, code: 2, probability: 0, precipitation: 0, windSpeed: 7, windGusts: 10 },
  { at: W(16), temperature: 4, apparentTemperature: 2, code: 3, probability: 0, precipitation: 0, windSpeed: 8, windGusts: 12 },
  { at: W(17), temperature: 3, apparentTemperature: 1, code: 3, probability: 5, precipitation: 0, windSpeed: 9, windGusts: 14 },
  { at: W(18), temperature: 3, apparentTemperature: 0, code: 2, probability: 0, precipitation: 0, windSpeed: 5, windGusts: 8 },
];

const POINTS_C_GAP: ForecastPoint[] = [
  { at: W(14), temperature: 3, apparentTemperature: 0, code: 3, probability: 5, precipitation: 0, windSpeed: 8, windGusts: 12 },
  ...QUIET_TAIL,
];

const POINTS_C_MISSING_FIELD: ForecastPoint[] = [
  { at: W(13), temperature: 2, apparentTemperature: -1, code: 3, probability: null, precipitation: null, windSpeed: 10, windGusts: 34 },
  { at: W(14), temperature: 3, apparentTemperature: 0, code: 3, probability: 10, precipitation: 0, windSpeed: 8, windGusts: 16 },
  ...QUIET_TAIL.slice(0, 3),
];

const POINTS_C_QUIET: ForecastPoint[] = [
  { at: W(13), temperature: 2, apparentTemperature: 0, code: 3, probability: 0, precipitation: 0, windSpeed: 7, windGusts: 12 },
  { at: W(14), temperature: 3, apparentTemperature: 1, code: 3, probability: 0, precipitation: 0, windSpeed: 8, windGusts: 13 },
  { at: W(15), temperature: 3, apparentTemperature: 1, code: 2, probability: 5, precipitation: 0, windSpeed: 8, windGusts: 14 },
  { at: W(16), temperature: 4, apparentTemperature: 2, code: 2, probability: 0, precipitation: 0, windSpeed: 7, windGusts: 12 },
  { at: W(17), temperature: 4, apparentTemperature: 2, code: 3, probability: 0, precipitation: 0, windSpeed: 6, windGusts: 11 },
  { at: W(18), temperature: 3, apparentTemperature: 1, code: 3, probability: 0, precipitation: 0, windSpeed: 6, windGusts: 10 },
];

function payloadA(current: Record<string, unknown> = {}) {
  return weatherPayload({
    current: { ...CURRENT_A, ...current },
    hourly: hourlyForecast(POINTS_A),
  });
}

test.beforeEach(async ({ page }) => {
  await setupWeatherPage(page, new Date(NOW_1245_MS));
});

test('fixture A: current facts, shared precipitation window, outlook and forecast rows stay readable on phones', async ({
  page,
}) => {
  await mockWeather(page, (route) => fulfillWeather(route, payloadA()));

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 360, height: 740 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/bbcast/');
    await expect(page.locator('.temperature-value')).toHaveText('3');
    await expect(page.locator('.temperature-unit')).toHaveText('°C');
    const shared = page.locator('.condition-block--precip');
    await expect(shared).toContainText('12:30–12:45');
    await expect(shared).toContainText('Słaby deszcz');
    await expect(shared).toContainText(/0,2\s*mm/);
    await expect(shared).toContainText('przed odczytem');
    await expect(page.locator('.observed time')).toHaveText('12:45');
    await expect(page.getByRole('status')).toHaveText('');

    const outlook = page.locator('.outlook-text');
    await expect(outlook).toBeVisible();
    await expect(outlook).toHaveText(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 80%. Później, w godzinie 13–14, porywy do 55 km/h.',
    );

    const rows = page.getByRole('listitem');
    await expect(rows).toHaveCount(6);
    await expect(rows.nth(0).locator('summary')).toHaveAccessibleName(
      /Temperatura o godzinie 13:00 wynosi 2 stopni Celsjusza/,
    );
    await expect(rows.nth(0).locator('.forecast-range-compact')).toHaveText('12–13');
    await expect(rows.nth(0).locator('.forecast-condition-cell')).toContainText(
      'Słaby deszcz',
    );
    await expect(rows.nth(0).locator('.forecast-condition-cell')).not.toContainText(
      '12:00–13:00',
    );
    await expect(rows.nth(0).locator('.forecast-note')).toHaveCount(0);
    await expect(rows.nth(1).locator('.forecast-note')).toContainText(
      'Porywy do 55 km/h',
    );

    await rows.nth(0).locator('summary').click();
    await expect(rows.nth(0).locator('details')).toHaveAttribute('open', '');
    const intervalGroup = rows.nth(0).locator('.forecast-detail-group').nth(0);
    await expect(intervalGroup).toContainText('12:00–13:00');
    await expect(intervalGroup).toContainText('Słaby deszcz');
    await expect(
      intervalGroup.locator('.forecast-detail-fact').filter({ hasText: 'Szansa opadów' }).locator('dd'),
    ).toHaveText('80%');
    await expect(
      intervalGroup.locator('.forecast-detail-fact').filter({ hasText: 'Porywy do' }).locator('dd'),
    ).toHaveText('22 km/h');
    const instantGroup = rows.nth(0).locator('.forecast-detail-group').nth(1);
    await expect(instantGroup).toContainText('O 13:00');
    await expect(
      instantGroup.locator('.forecast-detail-fact').filter({ hasText: 'Temperatura' }).locator('dd'),
    ).toHaveText('2 °C');
    await expect(
      instantGroup.locator('.forecast-detail-fact').filter({ hasText: 'Wiatr' }).locator('dd'),
    ).toHaveText('14 km/h');

    expect(await overflowingElements(page)).toEqual([]);
  }
});

test('fixture A: desktop aligns current conditions and the same forecast list side by side', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockWeather(page, (route) => fulfillWeather(route, payloadA()));
  await page.goto('/bbcast/');

  const panelBox = await page.locator('.current-panel').boundingBox();
  const forecastBox = await page.locator('.forecast').boundingBox();
  expect(panelBox).not.toBeNull();
  expect(forecastBox).not.toBeNull();
  expect(panelBox!.x + panelBox!.width).toBeLessThan(forecastBox!.x);
  expect(Math.abs(panelBox!.y - forecastBox!.y)).toBeLessThanOrEqual(8);

  const headCells = page.locator('.forecast-column-head > span');
  const firstRow = page.locator('.forecast-summary').first();
  for (const [index, selector] of [
    [0, '.forecast-range-cell'],
    [1, '.forecast-condition-cell'],
    [2, '.forecast-probability-cell'],
    [3, '.forecast-endpoint-cell'],
  ] as const) {
    const [headBox, cellBox] = await Promise.all([
      headCells.nth(index).boundingBox(),
      firstRow.locator(selector).boundingBox(),
    ]);
    expect(headBox).not.toBeNull();
    expect(cellBox).not.toBeNull();
    expect(Math.abs(headBox!.x - cellBox!.x)).toBeLessThanOrEqual(1);
    expect(
      Math.abs(headBox!.x + headBox!.width - (cellBox!.x + cellBox!.width)),
    ).toBeLessThanOrEqual(1);
  }

  await expect(page.locator('.forecast-summary').first()).toBeVisible();
  expect(await overflowingElements(page)).toEqual([]);
});

test('fixture A: the 12:00–13:00 interval disappears at 13:00 without another request', async ({
  page,
}) => {
  const mock = await mockWeather(page, (route) => fulfillWeather(route, payloadA()));
  await page.goto('/bbcast/');

  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(0).locator('summary')).toHaveAccessibleName(
    /Godzina 12:00–13:00/,
  );

  await page.clock.fastForward(15 * 60 * 1000);

  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0).locator('summary')).toHaveAccessibleName(
    /Temperatura o godzinie 14:00/,
  );
  await expect(rows.nth(0).locator('summary')).toHaveAccessibleName(
    /Godzina 13:00–14:00/,
  );
  await expect(
    page.locator('.forecast-summary').filter({ hasText: 'Godzina 12:00–13:00' }),
  ).toHaveCount(0);
  expect(mock.requests()).toBe(1);
});

test('fixture B: compares gust and precipitation trade-offs without advice or misplaced symbols', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({ current: CURRENT_A, hourly: hourlyForecast(POINTS_B) }),
    ),
  );
  await page.goto('/bbcast/');

  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(0).locator('.forecast-probability-value')).toHaveText('10%');
  await expect(rows.nth(0).locator('.forecast-condition-cell')).toContainText('Słaby deszcz');
  // A contradictory amount at the low-probability boundary stays a note.
  await expect(rows.nth(0).locator('.forecast-note')).toContainText('Suma opadów 0,1 mm');
  await expect(rows.nth(1).locator('.forecast-note')).toContainText(
    'Porywy do 55 km/h',
  );
  await expect(rows.nth(2).locator('.forecast-probability-value')).toHaveText('70%');
  await expect(rows.nth(2).locator('.forecast-condition-cell')).toContainText(
    'Umiarkowany deszcz',
  );
  await expect(rows.nth(2).locator('summary')).toHaveAccessibleName(
    /Temperatura o godzinie 15:00 wynosi 6 stopni Celsjusza/,
  );
  await expect(rows.nth(2).locator('.forecast-temperature')).toHaveText('6°');
  await expect(rows.nth(3).locator('.forecast-probability-value')).toHaveText('20%');

  const outlookText = page.locator('.outlook-text');
  await expect(outlookText).toHaveText(
    'W godzinie 13–14 porywy do 55 km/h, a w godzinie 14–15 szansa opadów wynosi 70%.',
  );
  await expect(outlookText).not.toContainText('20%');
  await expect(page.locator('.forecast')).not.toContainText(
    /najlepsz|bezpieczn|polecam|zalecam/i,
  );

  // Every row carries its one symbol in the condition cell, regardless of
  // whether the condition describes the interval or the endpoint.
  await expect(
    rows.nth(2).locator('.forecast-condition-cell svg.weather-icon'),
  ).toHaveCount(1);
  await expect(
    rows.nth(2).locator('.forecast-probability-cell svg.weather-icon'),
  ).toHaveCount(0);
  await expect(
    rows.nth(2).locator('.forecast-endpoint-cell svg.weather-icon'),
  ).toHaveCount(0);
  await expect(
    rows.nth(1).locator('.forecast-probability-cell svg.weather-icon'),
  ).toHaveCount(0);
  await expect(
    rows.nth(1).locator('.forecast-condition-cell svg.weather-icon'),
  ).toHaveCount(1);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('.forecast-summary').first()).toBeVisible();
  expect(await overflowingElements(page)).toEqual([]);
});

test('fixture C: warns about an uncovered start before the outlook and clears at 13:00 without fetching', async ({
  page,
}) => {
  const mock = await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({ current: CURRENT_A, hourly: hourlyForecast(POINTS_C_GAP) }),
    ),
  );
  await page.goto('/bbcast/');

  const warning = page.locator('.forecast-coverage-warning');
  await expect(warning).toBeVisible();
  await expect(warning).toHaveText('Brak prognozy godzinowej do 13:00.');
  const warningPrecedesOutlook = await page.evaluate(() => {
    const warningElement = document.querySelector('.forecast-coverage-warning');
    const outlookElement = document.querySelector('.outlook-text');
    return (
      warningElement !== null &&
      outlookElement !== null &&
      Boolean(
        warningElement.compareDocumentPosition(outlookElement) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      )
    );
  });
  expect(warningPrecedesOutlook).toBe(true);
  const [warningBox, outlookBox] = await Promise.all([
    warning.boundingBox(),
    page.locator('.outlook-text').boundingBox(),
  ]);
  expect(warningBox).not.toBeNull();
  expect(outlookBox).not.toBeNull();
  expect(warningBox!.y + warningBox!.height).toBeLessThanOrEqual(outlookBox!.y);
  await expect(page.locator('.outlook-text')).toContainText('Między 14:00 a 18:00');

  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0).locator('summary')).toHaveAccessibleName(
    /Godzina 13:00–14:00/,
  );

  await page.clock.fastForward(15 * 60 * 1000);
  await expect(page.locator('.forecast-coverage-warning')).toHaveCount(0);
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0).locator('.forecast-range-compact')).toHaveText('13–14');

  await page.clock.fastForward(60 * 1000);
  await expect(rows.nth(0).locator('.forecast-note')).toHaveCount(0);
  await expect(rows.nth(0).locator('summary')).not.toContainText('W trakcie');
  expect(mock.requests()).toBe(1);
});

test('fixture C: an isolated missing probability keeps valid gusts and shows missing values honestly', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        current: CURRENT_A,
        hourly: hourlyForecast(POINTS_C_MISSING_FIELD),
      }),
    ),
  );
  await page.goto('/bbcast/');

  await expect(page.locator('.forecast-coverage-warning')).toHaveCount(0);
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0).locator('summary')).toHaveAccessibleName(
    /Godzina 12:00–13:00/,
  );
  await expect(rows.nth(0).locator('.forecast-probability-value')).toHaveText(
    'Brak danych',
  );
  await expect(rows.nth(0).locator('.forecast-note')).toHaveCount(0);
  await expect(rows.nth(0).locator('summary')).not.toContainText('W trakcie');
  await rows.nth(0).locator('summary').click();
  await expect(rows.nth(0).locator('details')).toHaveAttribute('open', '');
  await expect(rows.nth(0).locator('.forecast-detail-ongoing')).toContainText(
    'Szansa opadów, ich suma i porywy dotyczą całej godziny, także czasu, który już minął.',
  );
  const facts = rows.nth(0).locator('.forecast-detail-fact');
  await expect(facts.filter({ hasText: 'Szansa opadów' }).locator('dd')).toHaveText(
    'Brak danych',
  );
  await expect(facts.filter({ hasText: 'Suma opadów' }).locator('dd')).toHaveText(
    'Brak danych',
  );
  await expect(facts.filter({ hasText: 'Porywy do' }).locator('dd')).toHaveText(
    '34 km/h',
  );
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('');
});

test('fixture C: a complete quiet day shows no manufactured warning and a short stable outlook', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const mock = await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({ current: CURRENT_A, hourly: hourlyForecast(POINTS_C_QUIET) }),
    ),
  );
  await page.goto('/bbcast/');

  await expect(page.locator('.forecast-coverage-warning')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('');
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(0).locator('summary')).toHaveAccessibleName(
    /Godzina 12:00–13:00/,
  );
  await expect(page.locator('.outlook-text')).toHaveText(
    'Między 13:00 a 18:00 opady są mało prawdopodobne, a temperatura i wiatr bez większych zmian.',
  );
  expect(mock.requests()).toBe(1);
});
