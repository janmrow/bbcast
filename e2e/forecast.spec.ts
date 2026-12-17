import { expect, test, type Page } from '@playwright/test';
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

  const outlook = page.getByRole('region', { name: 'W najbliższych godzinach' });
  await expect(outlook).toBeVisible();
  await expect(outlook).toContainText('14:00–15:00 · Szansa opadów wzrasta do 100%, potem spada do 0%.');

  const columnHead = page.locator('.forecast-column-head');
  await expect(columnHead).toBeVisible();
  await expect(columnHead.getByText('Godzina', { exact: true })).toBeVisible();
  await expect(columnHead.getByText('Szansa opadów', { exact: true })).toBeVisible();
  await expect(columnHead.getByText('Temperatura', { exact: true })).toBeVisible();
  await expect(page.getByText('W podanym przedziale', { exact: true })).toHaveCount(0);
  await expect(page.getByText('O wskazanej godzinie', { exact: true })).toHaveCount(0);

  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(6);
  const expected = [
    { time: '13:00', range: '12:00–13:00', compact: '12–13', probability: '40%', temperature: '-2°', ongoing: true },
    { time: '14:00', range: '13:00–14:00', compact: '13–14', probability: '55%', temperature: '0°', ongoing: false },
    { time: '15:00', range: '14:00–15:00', compact: '14–15', probability: '100%', temperature: '-1,5°', ongoing: false },
    { time: '16:00', range: '15:00–16:00', compact: '15–16', probability: '0%', temperature: '-3°', ongoing: false },
    { time: '17:00', range: '16:00–17:00', compact: '16–17', probability: '5%', temperature: '-4,25°', ongoing: false },
    { time: '18:00', range: '17:00–18:00', compact: '17–18', probability: '20%', temperature: '-5°', ongoing: false },
  ];

  for (const [index, expectedRow] of expected.entries()) {
    const row = rows.nth(index);
    await expect(row.locator('.forecast-at')).toHaveText(`o ${expectedRow.time}`);
    await expect(row.locator('.forecast-range-cell')).toContainText(
      `Godzina ${expectedRow.range}`,
    );
    await expect(row.locator('.forecast-range-compact')).toHaveText(
      expectedRow.compact,
    );
    await expect(row.locator('.forecast-probability-value')).toHaveText(
      expectedRow.probability,
    );
    await expect(row.locator('.forecast-temperature')).toHaveText(
      expectedRow.temperature,
    );
    const summary = row.locator('summary');
    await expect(summary).toContainText(`Godzina ${expectedRow.range}`);
    await expect(summary).toContainText(`Szansa opadów ${expectedRow.probability}`);
    await expect(summary).toContainText(`O godzinie ${expectedRow.time}`);
    await expect(summary).toContainText('stopni Celsjusza');
    if (expectedRow.ongoing) {
      await expect(row.locator('.forecast-note')).toContainText(
        'W trakcie · pełna godzina',
      );
    } else if (index === 3) {
      await expect(row.locator('.forecast-note')).toContainText('Porywy do 45 km/h');
    } else if (index === 4) {
      await expect(row.locator('.forecast-note')).toContainText(
        'Mgła osadzająca szadź',
      );
    }
    await expect(row.locator('details')).not.toHaveAttribute('open', '');
  }

  // Every started/expired hour is omitted, including its values and code.
  await expect(page.locator('.forecast-at').filter({ hasText: 'o 12:00' })).toHaveCount(0);
  await expect(page.getByText('99', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Burza', { exact: true })).toHaveCount(0);
  await expect(page.getByText('66%', { exact: true })).toHaveCount(0);

  // Preceding-hour precipitation symbols sit with the interval/chance; cloud
  // symbols sit in the endpoint group; the endpoint slot stays empty for snow.
  const firstRow = rows.nth(0);
  await expect(firstRow.locator('.forecast-probability-cell svg.weather-icon')).toHaveCount(1);
  await expect(firstRow.locator('.forecast-endpoint-icon svg.weather-icon')).toHaveCount(0);
  await expect(firstRow.locator('.forecast-note')).toContainText(
    'Słabe opady śniegu (12:00–13:00)',
  );
  const secondRow = rows.nth(1);
  await expect(secondRow.locator('.forecast-probability-cell svg.weather-icon')).toHaveCount(0);
  await expect(secondRow.locator('.forecast-endpoint-icon svg.weather-icon')).toHaveCount(1);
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
  await expect(intervalGroup.locator('.forecast-detail-heading')).toContainText(
    'pełna godzina',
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
  await expect(instantGroup.locator('.forecast-detail-condition')).toHaveCount(0);
  const instantFact = (label: string) =>
    instantGroup.locator('.forecast-detail-fact').filter({ hasText: label }).locator('dd');
  await expect(instantFact('Temperatura')).toHaveText('-2 °C');
  await expect(instantFact('Odczuwalna')).toHaveText('-5,5 °C');
  await expect(instantFact('Wiatr')).toHaveText('12 km/h');

  // The cloud row's instant condition appears in the expanded instant group.
  await secondRow.locator('summary').click();
  const secondInstant = secondRow.locator('.forecast-detail-group').nth(1);
  await expect(secondInstant.locator('.forecast-detail-condition')).toContainText(
    'Pochmurno',
  );
  const secondInterval = secondRow.locator('.forecast-detail-group').nth(0);
  await expect(secondInterval.locator('.forecast-detail-condition')).toHaveCount(0);

  await openAbout(page);
  const about = page.locator('.about-body');
  await expect(about.getByRole('heading', { level: 3 })).toHaveText([
    'Skąd pochodzą dane?',
    'Jak czytać aktualną pogodę?',
    'Jak czytać najbliższe godziny?',
    'Kiedy dane są aktualne?',
    'Prywatność i ustawienia',
  ]);
  await expect(about).toContainText('Temperatura, temperatura odczuwalna i prędkość wiatru dotyczą podanej chwili');
  await expect(about).toContainText('Dotknij wiersza lub wybierz go klawiaturą');
  await expect(about).toContainText('ponad 0,1 mm');
  await expect(about).toContainText('nie jest intensywnością ani gwarancją');
  await expect(about).toContainText('brakujące wpisy wewnątrz listy');
  await expect(about).toContainText('adres IP');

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
  expect(panelBox).not.toBeNull();
  expect(forecastBox).not.toBeNull();
  expect(panelBox!.x + panelBox!.width).toBeLessThan(forecastBox!.x);
  expect(Math.abs(panelBox!.y - forecastBox!.y)).toBeLessThanOrEqual(8);
  expect(panelBox!.width).toBeLessThan(forecastBox!.width);
  expect(panelBox!.width + forecastBox!.width).toBeGreaterThan(700);

  const columnHeadTexts = await page
    .locator('.forecast-column-head span')
    .allTextContents();
  expect(columnHeadTexts).toEqual(['Godzina', 'Szansa opadów', 'Temperatura', '']);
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

  await page.getByRole('button', { name: 'Odśwież' }).click();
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

  const refresh = page.getByRole('button', { name: 'Odśwież' });
  await refresh.focus();
  await page.clock.fastForward(60 * 60 * 1000);
  await expect(page.getByRole('listitem')).toHaveCount(0);
  await expect(refresh).toBeFocused();
  await expect(page.getByText(/Czas podanych godzin już minął/)).toBeVisible();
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
  await expect(page.getByRole('region', { name: 'W najbliższych godzinach' })).toHaveCount(0);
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
  await expect(rows.nth(2).locator('.forecast-at')).toHaveText('o 15:00');
  await expect(rows.nth(3).locator('.forecast-at')).toHaveText('o 16:00');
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
  await expect(
    rows.nth(0).locator('.forecast-detail-fact').filter({ hasText: 'Suma opadów' }).locator('dd'),
  ).toHaveText('0 mm');
  await expect(
    rows.nth(0).locator('.forecast-detail-fact').filter({ hasText: 'Porywy do' }).locator('dd'),
  ).toHaveText('0 km/h');

  await rows.nth(1).locator('summary').click();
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
    /Godzina 12:00–13:00.*Szansa opadów 40%.*O godzinie 13:00.*stopni Celsjusza/s,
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
