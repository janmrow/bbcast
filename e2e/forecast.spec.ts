import { expect, test } from '@playwright/test';
import { overflowingElements } from './support/geometry';
import {
  fulfillWeather,
  hourlyForecast,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
} from './support/weather';

/**
 * Focused forecast coverage in the production build: one complete
 * "Godzina po godzinie" journey with local instant/preceding-hour time scopes,
 * new hourly values, summary consistency, and the scoped forecast-unavailable
 * state beside a valid current reading. The hourly validation matrix stays in
 * Vitest.
 */

// The clock is fixed at 12:35 Warsaw (11:35 UTC), so the 12:00 provider hour
// has already started and only 13:00 onwards counts as upcoming.
const STARTED_HOUR = Math.floor(Date.UTC(2026, 0, 15, 11, 0) / 1000);
const HOUR_13 = Math.floor(Date.UTC(2026, 0, 15, 12, 0) / 1000);
const HOUR_14 = HOUR_13 + 3600;
const HOUR_15 = HOUR_14 + 3600;
const HOUR_16 = HOUR_15 + 3600;
const HOUR_17 = HOUR_16 + 3600;
const HOUR_18 = HOUR_17 + 3600;

const EXPECTED_ROWS = [
  {
    label: '13:00',
    instant: '2026-01-15T12:00:00.000Z',
    rangeStart: '12:00',
    rangeEnd: '13:00',
    rangeStartInstant: '2026-01-15T11:00:00.000Z',
    rangeEndInstant: '2026-01-15T12:00:00.000Z',
    temperature: '-2',
    apparent: '-5,5',
    wind: '12',
    condition: 'Słabe opady śniegu',
    probability: '40',
    precipitation: '0,4',
    gusts: '28',
    partial: true,
  },
  {
    label: '14:00',
    instant: '2026-01-15T13:00:00.000Z',
    rangeStart: '13:00',
    rangeEnd: '14:00',
    rangeStartInstant: '2026-01-15T12:00:00.000Z',
    rangeEndInstant: '2026-01-15T13:00:00.000Z',
    temperature: '0',
    apparent: '-3',
    wind: '14',
    condition: 'Pochmurno',
    probability: '55',
    precipitation: '0,2',
    gusts: '30',
    partial: false,
  },
  {
    label: '15:00',
    instant: '2026-01-15T14:00:00.000Z',
    rangeStart: '14:00',
    rangeEnd: '15:00',
    rangeStartInstant: '2026-01-15T13:00:00.000Z',
    rangeEndInstant: '2026-01-15T14:00:00.000Z',
    temperature: '-1,5',
    apparent: '-5',
    wind: '18',
    condition: 'Słaba marznąca mżawka',
    probability: '100',
    precipitation: '1,2',
    gusts: '32',
    partial: false,
  },
  {
    label: '16:00',
    instant: '2026-01-15T15:00:00.000Z',
    rangeStart: '15:00',
    rangeEnd: '16:00',
    rangeStartInstant: '2026-01-15T14:00:00.000Z',
    rangeEndInstant: '2026-01-15T15:00:00.000Z',
    temperature: '-3',
    apparent: '-7',
    wind: '22',
    condition: 'Częściowe zachmurzenie',
    probability: '0',
    precipitation: '0',
    gusts: '45',
    partial: false,
  },
  {
    label: '17:00',
    instant: '2026-01-15T16:00:00.000Z',
    rangeStart: '16:00',
    rangeEnd: '17:00',
    rangeStartInstant: '2026-01-15T15:00:00.000Z',
    rangeEndInstant: '2026-01-15T16:00:00.000Z',
    temperature: '-4,25',
    apparent: '-8',
    wind: '9',
    condition: 'Mgła osadzająca szadź',
    probability: '5',
    precipitation: '0',
    gusts: '18',
    partial: false,
  },
  {
    label: '18:00',
    instant: '2026-01-15T17:00:00.000Z',
    rangeStart: '17:00',
    rangeEnd: '18:00',
    rangeStartInstant: '2026-01-15T16:00:00.000Z',
    rangeEndInstant: '2026-01-15T17:00:00.000Z',
    temperature: '-5',
    apparent: '-9',
    wind: '6',
    condition: 'Bezchmurnie',
    probability: '20',
    precipitation: '0',
    gusts: '12',
    partial: false,
  },
] as const;

const FORECAST_POINTS = [
  // The 12:00 hour has started; its values must not surface as upcoming.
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
] as const;

test.beforeEach(async ({ page }) => {
  await setupWeatherPage(page);
});

test('shows upcoming hours with locally associated instant and preceding-hour values', async ({
  page,
}) => {
  const mock = await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({ hourly: hourlyForecast(FORECAST_POINTS) }),
    ),
  );

  await page.goto('/bbcast/');

  // The current overview stays the primary reading of the same snapshot.
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByText('Słaby deszcz', { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');

  // The outlook is discoverable in the current overview and summarizes the
  // same peak probability visible in the rows below.
  const outlook = page.getByRole('region', { name: 'W najbliższych godzinach' });
  await expect(outlook).toBeVisible();
  await expect(outlook).toContainText(
    'Między 14:00 a 15:00 szansa opadów wzrasta do 100%, potem spada do 0%.',
  );

  await expect(
    page.getByRole('heading', { level: 2, name: 'Godzina po godzinie' }),
  ).toBeVisible();
  await expect(
    page.getByText('W podanym przedziale', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('O wskazanej godzinie', { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator('.forecast-head--columns').getByText('Suma opadów', { exact: true }),
  ).toBeVisible();

  const forecastRows = page.getByRole('listitem');
  await expect(forecastRows).toHaveCount(6);

  for (const [index, expected] of EXPECTED_ROWS.entries()) {
    const row = forecastRows.nth(index);
    const time = row.locator('.forecast-time time');
    await expect(time).toHaveText(expected.label);
    await expect(time).toHaveAttribute('datetime', expected.instant);

    await expect(row.locator('.forecast-temp')).toContainText(
      `Temperatura: ${expected.temperature}`,
    );
    await expect(row.locator('.forecast-apparent')).toContainText(
      `Odczuwalna: ${expected.apparent}`,
    );
    await expect(row.locator('.forecast-wind')).toContainText(
      `Wiatr: ${expected.wind}`,
    );
    await expect(row.locator('.forecast-condition-text')).toHaveText(
      expected.condition,
    );
    await expect(row.locator('.forecast-probability')).toContainText(
      `Szansa opadów: ${expected.probability}`,
    );
    await expect(row.locator('.forecast-precipitation')).toContainText(
      `Suma opadów: ${expected.precipitation}`,
    );
    await expect(row.locator('.forecast-gusts')).toContainText(
      `Porywy do: ${expected.gusts}`,
    );

    const rangeTimes = row.locator('.forecast-range time');
    await expect(rangeTimes).toHaveCount(2);
    await expect(rangeTimes.nth(0)).toHaveText(expected.rangeStart);
    await expect(rangeTimes.nth(0)).toHaveAttribute(
      'datetime',
      expected.rangeStartInstant,
    );
    await expect(rangeTimes.nth(1)).toHaveText(expected.rangeEnd);
    await expect(rangeTimes.nth(1)).toHaveAttribute(
      'datetime',
      expected.rangeEndInstant,
    );
    if (expected.partial) {
      await expect(row.locator('.forecast-partial')).toHaveText('w trakcie');
    } else {
      await expect(row.locator('.forecast-partial')).toHaveCount(0);
    }
  }

  // Precipitation conditions stay in the interval group with their explicit
  // range; cloud and fog conditions stay in the "O …" instant group.
  await expect(forecastRows.nth(0).locator('.forecast-condition--interval')).toBeVisible();
  await expect(forecastRows.nth(0).locator('.forecast-condition--interval')).toContainText(
    'Słabe opady śniegu',
  );
  await expect(forecastRows.nth(0).locator('.forecast-range')).toContainText(
    '12:00–13:00',
  );
  await expect(forecastRows.nth(0).locator('.forecast-condition--instant')).toHaveCount(0);
  await expect(forecastRows.nth(1).locator('.forecast-condition--instant')).toContainText(
    'Pochmurno',
  );
  await expect(forecastRows.nth(1).locator('.forecast-condition--interval')).toHaveCount(0);
  await expect(forecastRows.nth(2).locator('.forecast-condition--interval')).toContainText(
    'Słaba marznąca mżawka',
  );
  await expect(forecastRows.nth(2).locator('.forecast-range')).toContainText(
    '14:00–15:00',
  );
  await expect(forecastRows.nth(4).locator('.forecast-condition--instant')).toContainText(
    'Mgła osadzająca szadź',
  );
  await expect(forecastRows.nth(4).locator('.forecast-condition--interval')).toHaveCount(0);

  // One decorative icon beside the Polish condition text per hour.
  await expect(page.locator('svg.weather-icon--compact')).toHaveCount(6);

  // The started provider hour never appears as an upcoming hour or summary.
  await expect(
    forecastRows.locator('.forecast-time time').filter({ hasText: '12:00' }),
  ).toHaveCount(0);
  await expect(page.getByText('99', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Burza', { exact: true })).toHaveCount(0);
  await expect(page.getByText('66', { exact: true })).toHaveCount(0);
  await expect(outlook).not.toContainText('99%');

  await page.getByText('O danych', { exact: true }).click();
  const about = page.locator('.about-body');
  await expect(about.getByRole('heading', { level: 3 })).toHaveText([
    'Skąd pochodzą dane?',
    'Jak czytać aktualną pogodę?',
    'Jak czytać prognozę?',
    'Kiedy dane są aktualne?',
  ]);
  await expect(about).toContainText('Temperatura, temperatura odczuwalna i prędkość wiatru dotyczą podanej godziny');
  await expect(about).toContainText('wpis 14:00 opisuje okres od 13:00 do 14:00');
  await expect(about).toContainText('pierwsza widoczna godzina może obejmować czas, który już częściowo minął');
  await expect(about).toContainText('Porywy to maksimum z tej godziny');
  await expect(about).toContainText('ponad 0,1 mm');
  await expect(about).toContainText('nie jest intensywnością ani gwarancją');
  await expect(about).toContainText('Krótkie podsumowanie najbliższych godzin');
  await expect(about).toContainText(
    'wskazuje wybrane zmiany pogody. Szczegółowe informacje o opadach znajdziesz w prognozie godzinowej.',
  );
  await expect(about).not.toContainText('nie pomija też opadów');
  await expect(about).toContainText('brakujące wpisy godzinowe');
  await expect(about).toContainText('Odczyt starszy niż 30 minut');

  expect(mock.requests()).toBe(1);
});

test('uses horizontal desktop space for aligned comparison and exposes several upcoming hours', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({ hourly: hourlyForecast(FORECAST_POINTS) }),
    ),
  );

  await page.goto('/bbcast/');
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();

  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(6);
  await expect(page.locator('.forecast-head--groups')).toBeVisible();
  await expect(page.locator('.forecast-head--columns')).toBeVisible();

  // The first screen shows several hours without scrolling.
  const visibleRows = await page.evaluate(() => {
    return [...document.querySelectorAll('.forecast-row')].filter((row) => {
      const rect = row.getBoundingClientRect();
      return rect.top < window.innerHeight && rect.bottom > 0;
    }).length;
  });
  expect(visibleRows).toBeGreaterThanOrEqual(3);

  // The instant and preceding-hour groups are separated quietly but visibly.
  const intervalSeparatorWidths = await page
    .locator(
      '.forecast-head-group--instant, .forecast-head--columns span:nth-child(5), .forecast-instant-header',
    )
    .evaluateAll((elements) =>
      elements.map((element) =>
        Number.parseFloat(getComputedStyle(element).borderLeftWidth),
      ),
    );
  expect(intervalSeparatorWidths.length).toBeGreaterThan(0);
  expect(intervalSeparatorWidths.every((width) => width > 0)).toBe(true);

  // Comparable numeric values align to the same column edge across rows.
  for (const selector of [
    '.forecast-temp',
    '.forecast-apparent',
    '.forecast-wind',
    '.forecast-probability',
    '.forecast-precipitation',
    '.forecast-gusts',
  ]) {
    const edges = await page.locator(selector).evaluateAll((elements) =>
      elements.map((element) => Math.round(element.getBoundingClientRect().right)),
    );
    expect(edges.length).toBe(6);
    expect(new Set(edges).size).toBe(1);
  }

  // Related data stays in compact rows instead of a wide empty middle column.
  const [conditionBox, probabilityBox] = await Promise.all([
    rows.nth(0).locator('.forecast-condition').boundingBox(),
    rows.nth(0).locator('.forecast-probability').boundingBox(),
  ]);
  expect(conditionBox).not.toBeNull();
  expect(probabilityBox).not.toBeNull();
  expect(probabilityBox!.x - (conditionBox!.x + conditionBox!.width)).toBeLessThan(700);

  expect(await overflowingElements(page)).toEqual([]);
});

test('keeps a valid current reading with a scoped message when the forecast is unusable', async ({
  page,
}) => {
  const mock = await mockWeather(page, (route) =>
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

  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  await expect(
    page.getByText('Prognoza jest chwilowo niedostępna.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'W najbliższych godzinach' })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(mock.requests()).toBe(1);
});

test('marks a missing forecast period between valid hours without manufacturing a row', async ({
  page,
}) => {
  const mock = await mockWeather(page, (route) =>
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

  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0).locator('.forecast-time time')).toHaveText('13:00');
  await expect(rows.nth(1)).toContainText(
    'Brak danych za 13:00–14:00 i na godz. 14:00',
  );
  await expect(rows.nth(2).locator('.forecast-time time')).toHaveText('15:00');
  await expect(rows.nth(3).locator('.forecast-time time')).toHaveText('16:00');
  await expect(
    rows.locator('.forecast-time time').filter({ hasText: '14:00' }),
  ).toHaveCount(0);
  expect(mock.requests()).toBe(1);
});
