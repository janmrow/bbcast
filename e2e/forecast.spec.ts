import { expect, test, type Locator, type Page } from '@playwright/test';
import { overflowingElements } from './support/geometry';
import {
  fulfillWeather,
  hourlyForecast,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
  type ForecastPoint,
} from './support/weather';

const STARTED_HOUR = Math.floor(Date.UTC(2026, 0, 15, 11, 0) / 1000);
const HOUR_13 = Math.floor(Date.UTC(2026, 0, 15, 12, 0) / 1000);
const HOUR_14 = HOUR_13 + 3600;
const HOUR_15 = HOUR_14 + 3600;
const HOUR_16 = HOUR_15 + 3600;
const HOUR_17 = HOUR_16 + 3600;
const HOUR_18 = HOUR_17 + 3600;

const FORECAST_POINTS: ForecastPoint[] = [
  {
    at: STARTED_HOUR,
    temperature: 99,
    code: 95,
    probability: 66,
    apparentTemperature: 99,
    precipitation: 99,
    windSpeed: 99,
    windGusts: 99,
  },
  {
    at: HOUR_13,
    temperature: -2,
    code: 71,
    probability: 40,
    apparentTemperature: -5.5,
    precipitation: 0.4,
    windSpeed: 12,
    windGusts: 28,
  },
  {
    at: HOUR_14,
    temperature: 0,
    code: 3,
    probability: 55,
    apparentTemperature: -3,
    precipitation: 0.2,
    windSpeed: 14,
    windGusts: 30,
  },
  {
    at: HOUR_15,
    temperature: -1.5,
    code: 56,
    probability: 100,
    apparentTemperature: -5,
    precipitation: 1.2,
    windSpeed: 18,
    windGusts: 32,
  },
  {
    at: HOUR_16,
    temperature: -3,
    code: 2,
    probability: 0,
    apparentTemperature: -7,
    precipitation: 0,
    windSpeed: 22,
    windGusts: 45,
  },
  {
    at: HOUR_17,
    temperature: -4.25,
    code: 48,
    probability: 5,
    apparentTemperature: -8,
    precipitation: 0,
    windSpeed: 9,
    windGusts: 18,
  },
  {
    at: HOUR_18,
    temperature: -5,
    code: 0,
    probability: 20,
    apparentTemperature: -9,
    precipitation: 0,
    windSpeed: 6,
    windGusts: 12,
    isDay: 0,
  },
];

async function openAbout(page: Page): Promise<void> {
  await page.getByText('O danych', { exact: true }).click();
}

async function effectiveOpacity(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    let opacity = 1;
    for (
      let current: Element | null = element;
      current !== null;
      current = current.parentElement
    ) {
      opacity *= Number.parseFloat(getComputedStyle(current).opacity);
    }
    return opacity;
  });
}

test.beforeEach(async ({ page }) => {
  await setupWeatherPage(page);
});

test('renders comparable disclosure rows, scoped symbols and full one-tap details', async ({
  page,
}) => {
  const mock = await mockWeather(page, (route) =>
    fulfillWeather(route, weatherPayload({ hourly: hourlyForecast(FORECAST_POINTS) })),
  );

  await page.goto('/bbcast/');

  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(page.locator('.condition-block--precip')).toContainText('Słaby deszcz');
  await expect(page.getByRole('status')).toHaveText('');
  await expect(
    page.getByRole('heading', { level: 2, name: 'Najbliższe godziny' }),
  ).toBeVisible();

  // The outlook is a plain sentence above the rows, with no redundant
  // "W skrócie: najbliższe zmiany" subheading or extra landmark.
  await expect(
    page.getByRole('heading', { name: 'W skrócie: najbliższe zmiany' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('region', { name: 'W skrócie: najbliższe zmiany' }),
  ).toHaveCount(0);
  const outlook = page.locator('.outlook-text');
  await expect(outlook).toBeVisible();
  await expect(outlook).toHaveText(
    'Szansa opadów wzrasta z 55% (13–14) do 100% (14–15).',
  );

  const columnHead = page.locator('.forecast-column-head');
  await expect(columnHead).toBeVisible();
  await expect(columnHead.getByText('Godzina', { exact: true })).toBeVisible();
  await expect(columnHead.getByText('Pogoda', { exact: true })).toBeVisible();
  await expect(columnHead.getByText('Szansa opadów', { exact: true })).toBeVisible();
  await expect(columnHead).toContainText('Temp. na koniec');
  await expect(page.getByText('W podanym przedziale', { exact: true })).toHaveCount(0);
  await expect(page.getByText('O wskazanej godzinie', { exact: true })).toHaveCount(0);

  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(6);
  const expected = [
    { time: '13:00', range: '12:00–13:00', compact: '12–13', probability: '40%', temperature: '-2°' },
    { time: '14:00', range: '13:00–14:00', compact: '13–14', probability: '55%', temperature: '0°' },
    { time: '15:00', range: '14:00–15:00', compact: '14–15', probability: '100%', temperature: '-1,5°' },
    { time: '16:00', range: '15:00–16:00', compact: '15–16', probability: '0%', temperature: '-3°' },
    { time: '17:00', range: '16:00–17:00', compact: '16–17', probability: '5%', temperature: '-4,25°' },
    { time: '18:00', range: '17:00–18:00', compact: '17–18', probability: '20%', temperature: '-5°' },
  ];

  for (const [index, expectedRow] of expected.entries()) {
    const row = rows.nth(index);
    const summary = row.locator('summary');
    // The visible range is compact; the full interval and the endpoint time
    // are carried by the summary's accessible name and the expanded details.
    await expect(row.locator('.forecast-range-compact')).toHaveText(
      expectedRow.compact,
    );
    await expect(summary).toHaveAccessibleName(
      new RegExp(`Godzina ${expectedRow.range}`),
    );
    await expect(summary).toHaveAccessibleName(
      new RegExp(`Temperatura o godzinie ${expectedRow.time}.*stopni Celsjusza`),
    );
    await expect(row.locator('.forecast-probability-value')).toHaveText(
      expectedRow.probability,
    );
    await expect(row.locator('.forecast-temperature')).toHaveText(
      expectedRow.temperature,
    );
    await expect(summary).toContainText(`Szansa opadów wynosi ${expectedRow.probability}`);
    await expect(summary).toContainText(`o godzinie ${expectedRow.time}`);
    await expect(summary).not.toContainText('W trakcie');
    await expect(summary).not.toContainText('pełna godzina');
    if (index === 0) {
      // Precipitation conditions are primary cells now: no repeated interval
      // inside the condition text and no second-line condition note.
      await expect(row.locator('.forecast-condition-cell')).toContainText(
        'Słabe opady śniegu',
      );
      await expect(row.locator('.forecast-condition-cell')).not.toContainText(
        '12:00–13:00',
      );
      await expect(row.locator('.forecast-note')).toHaveCount(0);
    } else if (index === 2) {
      await expect(row.locator('.forecast-condition-cell')).toContainText(
        'Słaba marznąca mżawka',
      );
      await expect(row.locator('.forecast-note')).toHaveCount(0);
    } else if (index === 3) {
      await expect(row.locator('.forecast-note')).toContainText('Porywy do 45 km/h');
    } else if (index === 4) {
      // Fog is an instant condition in the condition cell with its endpoint
      // time; the endpoint cell carries no day context on the same day.
      await expect(row.locator('.forecast-condition-cell')).toContainText(
        'Mgła osadzająca szadź o 17:00',
      );
      await expect(row.locator('.forecast-endpoint-context')).toHaveCount(0);
    } else {
      await expect(row.locator('.forecast-note')).toHaveCount(0);
    }
    await expect(row.locator('details')).not.toHaveAttribute('open', '');
  }

  // Every started/expired hour is omitted, including its values and code.
  await expect(
    page.locator('.forecast-summary').filter({ hasText: 'Temperatura o godzinie 12:00' }),
  ).toHaveCount(0);
  await expect(page.getByText('99', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Burza', { exact: true })).toHaveCount(0);
  await expect(page.getByText('66%', { exact: true })).toHaveCount(0);

  // Each row has exactly one meaningful symbol, in its condition cell,
  // whether the condition describes the preceding interval or the endpoint.
  const firstRow = rows.nth(0);
  const firstIcon = firstRow.locator('.forecast-condition-cell svg.weather-icon');
  await expect(firstIcon).toHaveCount(1);
  await expect(firstIcon).toBeVisible();
  expect(await effectiveOpacity(firstIcon)).toBeGreaterThan(0);
  await expect(firstRow.locator('.forecast-probability-cell svg.weather-icon')).toHaveCount(0);
  await expect(firstRow.locator('.forecast-endpoint-cell svg.weather-icon')).toHaveCount(0);
  await expect(firstRow.locator('.forecast-condition-cell')).toContainText(
    'Słabe opady śniegu',
  );
  const secondRow = rows.nth(1);
  const secondIcon = secondRow.locator('.forecast-condition-cell svg.weather-icon');
  await expect(secondRow.locator('.forecast-probability-cell svg.weather-icon')).toHaveCount(0);
  await expect(secondIcon).toHaveCount(1);
  await expect(secondIcon).toBeVisible();
  expect(await effectiveOpacity(secondIcon)).toBeGreaterThan(0);
  await expect(page.locator('.forecast-summary .weather-icon--compact')).toHaveCount(6);

  // One tap expands two labelled detail groups in place.
  await expect(firstRow.locator('.forecast-details')).toBeHidden();
  await firstRow.locator('summary').click();
  await expect(firstRow.locator('details')).toHaveAttribute('open', '');
  await expect(firstRow.locator('.forecast-details')).toBeVisible();
  await expect(firstRow.locator('.forecast-chevron svg')).toHaveCSS(
    'transform',
    /matrix/,
  );

  const intervalGroup = firstRow.locator('.forecast-detail-group').nth(0);
  await expect(intervalGroup.locator('.forecast-detail-heading')).toContainText(
    '12:00–13:00',
  );
  await expect(intervalGroup.locator('.forecast-detail-heading')).not.toContainText(
    'pełna godzina',
  );
  await expect(intervalGroup.locator('.forecast-detail-ongoing')).toHaveText(
    'Szansa opadów, ich suma i porywy dotyczą całej godziny, także czasu, który już minął.',
  );
  await expect(intervalGroup.locator('.forecast-detail-condition')).toContainText(
    'Słabe opady śniegu',
  );
  const intervalFact = (label: string) =>
    intervalGroup.locator('.forecast-detail-fact').filter({ hasText: label }).locator('dd');
  await expect(intervalFact('Szansa opadów')).toHaveText('40%');
  await expect(intervalFact('Suma opadów')).toHaveText('0,4 mm');
  await expect(intervalFact('Porywy do')).toHaveText('28 km/h');

  const instantGroup = firstRow.locator('.forecast-detail-group').nth(1);
  await expect(instantGroup.locator('.forecast-detail-heading')).toContainText(
    'O 13:00',
  );
  await expect(instantGroup.locator('.forecast-detail-ongoing')).toHaveCount(0);
  await expect(instantGroup.locator('.forecast-detail-condition')).toHaveCount(0);
  const instantFact = (label: string) =>
    instantGroup.locator('.forecast-detail-fact').filter({ hasText: label }).locator('dd');
  await expect(instantFact('Temperatura')).toHaveText('-2 °C');
  await expect(instantFact('Odczuwalna')).toHaveText('-5,5 °C');
  await expect(instantFact('Wiatr')).toHaveText('12 km/h');

  // The cloud row's instant condition appears in the expanded instant group.
  await secondRow.locator('summary').click();
  await expect(secondRow.locator('details')).toHaveAttribute('open', '');
  const secondInstant = secondRow.locator('.forecast-detail-group').nth(1);
  await expect(secondInstant.locator('.forecast-detail-condition')).toContainText(
    'Pochmurno',
  );
  const secondInterval = secondRow.locator('.forecast-detail-group').nth(0);
  await expect(secondInterval.locator('.forecast-detail-condition')).toHaveCount(0);

  await openAbout(page);
  const about = page.locator('.about-body');
  await expect(about.getByRole('heading', { level: 3 })).toHaveText([
    'Skąd znamy pogodę?',
    'Skąd znamy jakość powietrza?',
    'Ostrzeżenia IMGW',
    'Jak czytać godziny?',
    'Jak świeże są dane?',
    'Prywatność',
  ]);
  await expect(about).toContainText('Dane pochodzą z Open-Meteo');
  await expect(about).toContainText('nie służy do oceny bezpieczeństwa w górach');
  await expect(about).toContainText(
    'pogoda opadowa, szansa, suma opadów i porywy dotyczą całej godziny',
  );
  await expect(about).toContainText('starsze niż 30 minut');
  await expect(about).toContainText('CAMS');
  await expect(about).toContainText('EAQI');
  await expect(about).toContainText('TERYT 2461');
  await expect(about).toContainText('adres IP');
  await expect(about).toContainText('zapamiętuje tylko wybrany motyw');
  await expect(about).not.toContainText('bbcast:appearance');
  await expect(about).not.toContainText('49,82');

  expect(mock.requests()).toBe(1);
});

test('desktop uses one centered two-column composition aligned at the top with no data grid', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockWeather(page, (route) =>
    fulfillWeather(route, weatherPayload({ hourly: hourlyForecast(FORECAST_POINTS) })),
  );

  await page.goto('/bbcast/');
  await expect(
    page.getByRole('heading', { level: 2, name: 'Najbliższe godziny' }),
  ).toBeVisible();

  const panelBox = await page.locator('.current-panel').boundingBox();
  const forecastBox = await page.locator('.forecast').boundingBox();
  const layoutBox = await page.locator('.layout').boundingBox();
  expect(panelBox).not.toBeNull();
  expect(forecastBox).not.toBeNull();
  expect(layoutBox).not.toBeNull();
  expect(panelBox!.x + panelBox!.width).toBeLessThan(forecastBox!.x);
  expect(Math.abs(panelBox!.y - forecastBox!.y)).toBeLessThanOrEqual(8);
  expect(panelBox!.width).toBeLessThan(forecastBox!.width);
  expect(panelBox!.width + forecastBox!.width).toBeGreaterThan(700);
  const viewportWidth = await page.evaluate(() => document.documentElement.clientWidth);
  expect(
    Math.abs(
      layoutBox!.x - (viewportWidth - (layoutBox!.x + layoutBox!.width)),
    ),
  ).toBeLessThanOrEqual(1);
  await expect(page.getByRole('grid')).toHaveCount(0);
  await expect(page.getByRole('table')).toHaveCount(0);

  const columnHead = page.locator('.forecast-column-head');
  await expect(columnHead.getByText('Godzina', { exact: true })).toBeVisible();
  await expect(columnHead.getByText('Pogoda', { exact: true })).toBeVisible();
  await expect(columnHead.getByText('Szansa opadów', { exact: true })).toBeVisible();
  await expect(columnHead.getByText('Temp. na koniec przedziału', { exact: true })).toBeVisible();
  await expect(page.locator('.forecast-summary').first()).toBeVisible();
  await expect(page.locator('details.forecast-row').first()).not.toHaveAttribute(
    'open',
    '',
  );
  expect(await overflowingElements(page)).toEqual([]);
});

test('opens several rows, keeps open state on the absolute endpoint across refresh and expiry, and never transfers details', async ({
  page,
}) => {
  const basePoints: ForecastPoint[] = [
    { at: HOUR_13, temperature: -2, code: 71, probability: 40, precipitation: 0.4 },
    { at: HOUR_14, temperature: 0, code: 3, probability: 55, precipitation: 0.2 },
    { at: HOUR_15, temperature: 2, code: 2, probability: 10, precipitation: 0 },
  ];
  const refreshedPoints: ForecastPoint[] = [
    { at: HOUR_13, temperature: -1, code: 71, probability: 45, precipitation: 0.5 },
    { at: HOUR_14, temperature: 3, code: 3, probability: 60, precipitation: 0.1 },
    { at: HOUR_15, temperature: 4, code: 2, probability: 15, precipitation: 0 },
  ];
  let requests = 0;
  await mockWeather(page, async (route) => {
    requests += 1;
    await fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast(requests === 1 ? basePoints : refreshedPoints),
      }),
    );
  });

  await page.goto('/bbcast/');
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(3);

  await rows.nth(0).locator('summary').click();
  await rows.nth(1).locator('summary').click();
  await expect(rows.nth(0).locator('details')).toHaveAttribute('open', '');
  await expect(rows.nth(1).locator('details')).toHaveAttribute('open', '');
  await expect(rows.nth(2).locator('details')).not.toHaveAttribute('open', '');

  await page.getByRole('button', { name: 'Odśwież dane' }).click();
  await expect(page.locator('.refresh-feedback')).toHaveText('Sprawdzono dane.');
  await expect(rows.nth(0).locator('details')).toHaveAttribute('open', '');
  await expect(rows.nth(1).locator('details')).toHaveAttribute('open', '');
  await expect(rows.nth(2).locator('details')).not.toHaveAttribute('open', '');
  const refreshedEndpoint = await rows.nth(1)
    .locator('details.forecast-row')
    .getAttribute('data-endpoint');
  expect(refreshedEndpoint).toBe(String(HOUR_14));

  // The first row (13:00) expires without a fetch; the two later rows keep
  // their own open state and endpoints.
  await page.clock.fastForward(25 * 60 * 1000);
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator('details')).toHaveAttribute('open', '');
  await expect(rows.nth(1).locator('.forecast-details')).toBeHidden();
  await expect(
    rows.nth(0).locator('.forecast-detail-group').nth(1).locator('.forecast-detail-heading'),
  ).toContainText('O 14:00');
  expect(
    await rows.nth(0).locator('details.forecast-row').getAttribute('data-endpoint'),
  ).toBe(String(HOUR_14));
  expect(requests).toBe(2);
});

test('moves focus to the next surviving row when a focused row expires, without stealing focus elsewhere', async ({
  page,
}) => {
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          { at: HOUR_13, temperature: -2, code: 3, probability: 40 },
          { at: HOUR_14, temperature: 0, code: 3, probability: 20 },
        ]),
      }),
    ),
  );

  await page.goto('/bbcast/');
  const rows = page.getByRole('listitem');
  await rows.nth(0).locator('summary').focus();
  await expect(rows.nth(0).locator('summary')).toBeFocused();

  await page.clock.fastForward(25 * 60 * 1000);
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0).locator('summary')).toBeFocused();

  const refresh = page.getByRole('button', { name: 'Odśwież dane' });
  await refresh.focus();
  await page.clock.fastForward(60 * 60 * 1000);
  await expect(page.getByRole('listitem')).toHaveCount(0);
  await expect(refresh).toBeFocused();
  await expect(page.getByText(/Czas podanych godzin już minął/)).toBeVisible();
});

test('leaves focus on the body when focus was deliberately left before the focused row expires', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // 20:59:53 Warsaw (CET, UTC+1): the 20:00–21:00 row is about to expire.
  await page.clock.pauseAt(Date.UTC(2026, 0, 15, 19, 59, 53));
  const endpoint2100 = Math.floor(Date.UTC(2026, 0, 15, 20, 0) / 1000);
  const endpoint2200 = endpoint2100 + 3600;

  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          {
            at: endpoint2100,
            temperature: -1,
            code: 3,
            probability: 20,
            apparentTemperature: -3,
            precipitation: 0,
            windSpeed: 8,
            windGusts: 12,
          },
          {
            at: endpoint2200,
            temperature: 0,
            code: 3,
            probability: 10,
            apparentTemperature: -2,
            precipitation: 0,
            windSpeed: 7,
            windGusts: 10,
          },
        ]),
      }),
    ),
  );

  await page.goto('/bbcast/');
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(2);
  const firstSummary = rows.nth(0).locator('summary');
  await expect(firstSummary).toContainText('20–21');
  await expect(firstSummary).not.toContainText('W trakcie');
  await expect(firstSummary).not.toContainText('pełna godzina');
  await expect(rows.nth(0).locator('.forecast-note')).toHaveCount(0);
  await expect(rows.nth(1).locator('.forecast-note')).toHaveCount(0);
  const routineHeights = await rows.evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.querySelector('.forecast-summary')?.getBoundingClientRect();
      return rect === undefined ? null : Math.round(rect.height);
    }),
  );
  expect(routineHeights[0]).toBe(routineHeights[1]);
  await firstSummary.click();
  await expect(firstSummary).toBeFocused();
  await expect(rows.nth(0).locator('details')).toHaveAttribute('open', '');

  await openAbout(page);
  await page.locator('.about-body p').first().click();
  await expect
    .poll(() => page.evaluate(() => document.activeElement === document.body))
    .toBe(true);

  await page.locator('.about-body').scrollIntoViewIfNeeded();
  await page.clock.fastForward(8_000);

  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0).locator('.forecast-range-compact')).toHaveText('21–22');
  await expect(rows.nth(0).locator('summary')).toHaveAccessibleName(
    /Temperatura o godzinie 22:00/,
  );

  const focus = await page.evaluate(() => ({
    tag: document.activeElement?.tagName ?? null,
    isBody: document.activeElement === document.body,
    focusedSummary: document.querySelectorAll('.forecast-summary:focus').length,
    focusedHeading: document.querySelectorAll('h2:focus, h3:focus').length,
  }));
  expect(focus).toEqual({
    tag: 'BODY',
    isBody: true,
    focusedSummary: 0,
    focusedHeading: 0,
  });
});

test('keeps focus ownership when focus moves from one summary to the next before the newly focused row expires', async ({
  page,
}) => {
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          { at: HOUR_13, temperature: -2, code: 3, probability: 40 },
          { at: HOUR_14, temperature: 0, code: 3, probability: 20 },
          { at: HOUR_15, temperature: -1, code: 3, probability: 10 },
        ]),
      }),
    ),
  );

  await page.goto('/bbcast/');
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(3);

  await rows.nth(0).locator('summary').focus();
  await expect(rows.nth(0).locator('summary')).toBeFocused();
  await rows.nth(1).locator('summary').focus();
  await expect(rows.nth(1).locator('summary')).toBeFocused();

  // The first row expires while focus rests on the second row: focus stays put.
  await page.clock.fastForward(25 * 60 * 1000);
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator('summary')).toBeFocused();

  // The transferred-to row then expires while focused: focus recovers onwards.
  await page.clock.fastForward(60 * 60 * 1000);
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0).locator('.forecast-range-compact')).toHaveText('14–15');
  await expect(rows.nth(0).locator('summary')).toBeFocused();

  await page.clock.fastForward(60 * 60 * 1000);
  await expect(rows).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Najbliższe godziny' }),
  ).toBeFocused();
});

test('groups midnight fog and Jutro with its endpoint at 390px and 320px without repeating the time', async ({
  page,
}) => {
  // 22:30 Warsaw (CET): endpoints 23:00 (today) and 00:00/01:00 (tomorrow).
  await page.clock.pauseAt(Date.UTC(2026, 0, 15, 21, 30));
  const endpoint23 = Math.floor(Date.UTC(2026, 0, 15, 22, 0) / 1000);
  const endpoint00 = endpoint23 + 3600;
  const endpoint01 = endpoint00 + 3600;
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          {
            at: endpoint23,
            temperature: 0.4,
            code: 3,
            probability: 10,
            apparentTemperature: -2,
            precipitation: 0,
            windSpeed: 6,
            windGusts: 12,
          },
          {
            at: endpoint00,
            temperature: -0.2,
            code: 48,
            probability: 20,
            apparentTemperature: -3,
            precipitation: 0,
            windSpeed: 5,
            windGusts: 10,
          },
          {
            at: endpoint01,
            temperature: -1.4,
            code: 45,
            probability: 5,
            apparentTemperature: -4,
            precipitation: 0,
            windSpeed: 4,
            windGusts: 8,
          },
        ]),
      }),
    ),
  );

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 640 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/bbcast/');
    const rows = page.getByRole('listitem');
    await expect(rows).toHaveCount(3);

    const todayRow = rows.nth(0);
    const midnightRow = rows.nth(1);
    const afterMidnightRow = rows.nth(2);
    await expect(todayRow.locator('.forecast-endpoint-context')).toHaveCount(0);
    await expect(midnightRow.locator('.forecast-range-compact')).toHaveText('23–00');
    // Fog sits in the condition cell with its endpoint time; the endpoint
    // cell carries only the day marker, without repeating the clock time.
    await expect(midnightRow.locator('.forecast-condition-cell')).toContainText(
      'Mgła osadzająca szadź o 00:00',
    );
    const midnightContext = midnightRow.locator('.forecast-endpoint-context');
    await expect(midnightContext).toHaveText('Jutro');
    await expect(midnightContext).not.toContainText('00:00');
    await expect(midnightRow.locator('.forecast-note')).toHaveCount(0);
    await expect(midnightRow.locator('summary')).toHaveAccessibleName(
      /Godzina 23:00–00:00\. Pogoda o godzinie 00:00, jutro: Mgła osadzająca szadź\. Szansa opadów wynosi 20%\. Temperatura o godzinie 00:00, jutro/s,
    );

    await expect(afterMidnightRow.locator('.forecast-condition-cell')).toContainText(
      'Mgła o 01:00',
    );
    const afterContext = afterMidnightRow.locator('.forecast-endpoint-context');
    await expect(afterContext).toHaveText('Jutro');
    await expect(afterContext).not.toContainText('01:00');
    await expect(afterMidnightRow.locator('summary')).toHaveAccessibleName(
      /Godzina 00:00–01:00\. Pogoda o godzinie 01:00, jutro: Mgła\. .*Temperatura o godzinie 01:00, jutro/s,
    );

    const geometry = await midnightRow.evaluate((row) => {
      const endpoint = row.querySelector('.forecast-endpoint-cell')?.getBoundingClientRect();
      const context = row
        .querySelector('.forecast-endpoint-context')
        ?.getBoundingClientRect();
      const range = row.querySelector('.forecast-range-cell')?.getBoundingClientRect();
      return endpoint && context && range
        ? {
            endpointRight: endpoint.right,
            contextRight: context.right,
            contextLeft: context.left,
            rangeRight: range.right,
          }
        : null;
    });
    expect(geometry).not.toBeNull();
    expect(Math.abs(geometry!.endpointRight - geometry!.contextRight)).toBeLessThanOrEqual(1);
    expect(geometry!.contextLeft).toBeGreaterThanOrEqual(geometry!.rangeRight);
    expect(await overflowingElements(page)).toEqual([]);
  }
});

test('keeps the recent 0 mm past window distinct from a 70% snow chance for the ongoing 19:00–20:00 hour at 19:35', async ({
  page,
}) => {
  await page.clock.pauseAt(Date.UTC(2026, 0, 15, 18, 35)); // 19:35 Warsaw
  const observed1930 = Math.floor(Date.UTC(2026, 0, 15, 18, 30) / 1000);
  const endpoint2000 = Math.floor(Date.UTC(2026, 0, 15, 19, 0) / 1000);
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        current: {
          time: observed1930,
          interval: 900,
          temperature_2m: -1.2,
          apparent_temperature: -3,
          weather_code: 71,
          precipitation: 0,
          wind_speed_10m: 9,
          is_day: 0,
        },
        hourly: hourlyForecast([
          {
            at: endpoint2000,
            temperature: -0.5,
            code: 71,
            probability: 70,
            apparentTemperature: -3,
            precipitation: null,
            windSpeed: 9,
            windGusts: 18,
            isDay: 0,
          },
        ]),
      }),
    ),
  );

  await page.goto('/bbcast/');
  await expect(page.locator('.temperature-value')).toHaveText('-1,2');
  await expect(page.locator('.observed time')).toHaveText('19:30');

  const shared = page.locator('.condition-block--precip');
  await expect(shared).toContainText('Słabe opady śniegu');
  await expect(shared).toContainText('19:15–19:30');
  await expect(shared.locator('.condition-amount')).toHaveText(/^Opady:\s*0\s*mm$/);
  await expect(shared).toContainText('przed odczytem');
  await expect(shared).not.toContainText('70%');
  await expect(page.locator('.current-panel')).not.toContainText(
    /Pada śnieg|Teraz pada|Nie pada/,
  );

  await expect(page.locator('.outlook-text')).toHaveText(
    'W trwającej godzinie 19:00–20:00 szansa opadów wynosi 70%.',
  );
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(1);
  const row = rows.nth(0);
  await expect(row.locator('.forecast-range-compact')).toHaveText('19–20');
  await expect(row.locator('.forecast-probability-value')).toHaveText('70%');
  await expect(row.locator('summary')).toHaveAccessibleName(
    /Temperatura o godzinie 20:00 wynosi -0,5 stopni Celsjusza/,
  );
  await expect(row.locator('.forecast-temperature')).toHaveText('-0,5°');
  await expect(row.locator('.forecast-condition-cell')).toContainText(
    'Słabe opady śniegu',
  );
  await expect(row.locator('.forecast-condition-cell')).not.toContainText('19:00–20:00');
  await expect(row.locator('.forecast-note')).toHaveCount(0);
  await expect(row.locator('summary')).not.toContainText('W trakcie');
  await expect(row.locator('summary')).not.toContainText('pewna');
  await expect(row.locator('summary')).not.toContainText(/Pada śnieg|Teraz pada/);

  await row.locator('summary').click();
  await expect(row.locator('details')).toHaveAttribute('open', '');
  const intervalGroup = row.locator('.forecast-detail-group').nth(0);
  await expect(intervalGroup.locator('.forecast-detail-heading')).toHaveText(
    'W przedziale 19:00–20:00',
  );
  await expect(intervalGroup.locator('.forecast-detail-ongoing')).toHaveText(
    'Szansa opadów, ich suma i porywy dotyczą całej godziny, także czasu, który już minął.',
  );
  await expect(intervalGroup.locator('.forecast-detail-condition')).toContainText(
    'Słabe opady śniegu',
  );
  const instantGroup = row.locator('.forecast-detail-group').nth(1);
  await expect(instantGroup.locator('.forecast-detail-heading')).toHaveText('O 20:00');
  await expect(instantGroup.locator('.forecast-detail-condition')).toHaveCount(0);
  await expect(
    instantGroup.locator('.forecast-detail-fact').filter({ hasText: 'Temperatura' }).locator('dd'),
  ).toHaveText('-0,5 °C');
});

test('keeps a valid current reading when the forecast is unavailable', async ({
  page,
}) => {
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          { at: HOUR_13, temperature: -2, code: 71, probability: 40 },
        ]),
        hourlyUnits: { time: 'iso8601' },
      }),
    ),
  );
  await page.goto('/bbcast/');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(page.getByRole('status')).toHaveText('');
  await expect(
    page.getByText('Prognoza jest chwilowo niedostępna.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(0);
  await expect(
    page.getByRole('region', { name: 'W skrócie: najbliższe zmiany' }),
  ).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('marks internal forecast gaps without manufacturing a row', async ({ page }) => {
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          { at: HOUR_13, temperature: -2, code: 71, probability: 40 },
          { at: HOUR_15, temperature: -1, code: 3, probability: 0 },
          { at: HOUR_16, temperature: -1, code: 3, probability: 0 },
        ]),
      }),
    ),
  );
  await page.goto('/bbcast/');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(1)).toContainText(
    'Brak danych za 13:00–14:00 i na godz. 14:00',
  );
  await expect(rows.nth(1)).toHaveClass(/forecast-gap/);
  await expect(rows.nth(2).locator('summary')).toHaveAccessibleName(
    /Temperatura o godzinie 15:00/,
  );
  await expect(rows.nth(3).locator('summary')).toHaveAccessibleName(
    /Temperatura o godzinie 16:00/,
  );
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('keeps zero and missing values distinguishable and keeps a partially useful row real', async ({
  page,
}) => {
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          {
            at: HOUR_13,
            temperature: 0,
            code: 3,
            probability: 0,
            precipitation: 0,
            windGusts: 0,
            apparentTemperature: 0,
            windSpeed: 0,
          },
          {
            at: HOUR_14,
            temperature: null,
            code: 71,
            probability: null,
            precipitation: null,
            windGusts: 35,
            apparentTemperature: -4,
            windSpeed: 12,
          },
          {
            at: HOUR_15,
            temperature: 3,
            code: 61,
            probability: null,
            precipitation: 2.4,
            windGusts: 20,
            apparentTemperature: 1,
            windSpeed: 8,
          },
        ]),
      }),
    ),
  );

  await page.goto('/bbcast/');
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0).locator('.forecast-probability-value')).toHaveText('0%');
  await expect(rows.nth(0).locator('.forecast-temperature')).toHaveText('0°');
  await expect(rows.nth(1).locator('.forecast-probability-value')).toHaveText(
    'Brak danych',
  );
  await expect(rows.nth(1).locator('.forecast-temperature')).toHaveText(
    'Brak danych',
  );
  await expect(rows.nth(2).locator('.forecast-probability-value')).toHaveText(
    'Brak danych',
  );
  await expect(rows.nth(2).locator('.forecast-note')).toContainText(
    'Suma opadów 2,4 mm',
  );

  await rows.nth(0).locator('summary').click();
  await expect(rows.nth(0).locator('details')).toHaveAttribute('open', '');
  await expect(
    rows.nth(0).locator('.forecast-detail-fact').filter({ hasText: 'Suma opadów' }).locator('dd'),
  ).toHaveText('0 mm');
  await expect(
    rows.nth(0).locator('.forecast-detail-fact').filter({ hasText: 'Porywy do' }).locator('dd'),
  ).toHaveText('0 km/h');

  await rows.nth(1).locator('summary').click();
  await expect(rows.nth(1).locator('details')).toHaveAttribute('open', '');
  await expect(rows.nth(1).locator('.forecast-detail-condition')).toContainText(
    'Słabe opady śniegu',
  );
  await expect(
    rows.nth(1).locator('.forecast-detail-fact').filter({ hasText: 'Temperatura' }).locator('dd'),
  ).toHaveText('Brak danych');
  await expect(
    rows.nth(1).locator('.forecast-detail-fact').filter({ hasText: 'Suma opadów' }).locator('dd'),
  ).toHaveText('Brak danych');
  await expect(
    rows.nth(1).locator('.forecast-detail-fact').filter({ hasText: 'Porywy do' }).locator('dd'),
  ).toHaveText('35 km/h');
  await expect(rows.nth(1)).not.toHaveClass(/forecast-gap/);

  await rows.nth(2).locator('summary').click();
  await expect(rows.nth(2).locator('details')).toHaveAttribute('open', '');
  await expect(rows.nth(2).locator('.forecast-detail-condition')).toContainText(
    'Słaby deszcz',
  );
  await expect(
    rows.nth(2).locator('.forecast-detail-fact').filter({ hasText: 'Suma opadów' }).locator('dd'),
  ).toHaveText('2,4 mm');
  await expect(
    rows.nth(2).locator('.forecast-detail-fact').filter({ hasText: 'Szansa opadów' }).locator('dd'),
  ).toHaveText('Brak danych');
});

test('operates a forecast disclosure from the keyboard under its full accessible name', async ({
  page,
}) => {
  const mock = await mockWeather(page, (route) =>
    fulfillWeather(route, weatherPayload({ hourly: hourlyForecast(FORECAST_POINTS) })),
  );

  await page.goto('/bbcast/');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');

  // The summary's accessible name carries the full interval, chance and
  // endpoint temperature with units, not only the compact visible range.
  const summary = page
    .locator('details.forecast-row')
    .first()
    .locator('summary');
  await expect(summary).toHaveAccessibleName(
    /Godzina 12:00–13:00\. Pogoda w przedziale: Słabe opady śniegu\. Szansa opadów wynosi 40%\. Temperatura o godzinie 13:00 wynosi -2 stopni Celsjusza\./s,
  );
  await expect(summary).toBeVisible();
  const details = page.getByRole('listitem').first().locator('details.forecast-row');
  await expect(details).not.toHaveAttribute('open', '');

  await summary.focus();
  await expect(summary).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(details).toHaveAttribute('open', '');
  await expect(page.getByRole('listitem').first().locator('.forecast-details')).toBeVisible();

  await page.keyboard.press('Space');
  await expect(details).not.toHaveAttribute('open', '');
  expect(mock.requests()).toBe(1);
});
