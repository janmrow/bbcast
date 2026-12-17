import { expect, test } from '@playwright/test';
import { overflowingElements } from './support/geometry';
import {
  fulfillWeather,
  hourlyForecast,
  measurement,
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
  {
    at: W(13),
    temperature: 2,
    apparentTemperature: -1,
    code: 61,
    probability: 80,
    precipitation: 1.2,
    windSpeed: 14,
    windGusts: 22,
  },
  {
    at: W(14),
    temperature: 4,
    apparentTemperature: 1,
    code: 3,
    probability: 30,
    precipitation: 0.2,
    windSpeed: 18,
    windGusts: 55,
  },
  {
    at: W(15),
    temperature: 5,
    apparentTemperature: 3,
    code: 45,
    probability: 10,
    precipitation: 0,
    windSpeed: 10,
    windGusts: 18,
  },
  {
    at: W(16),
    temperature: 6,
    apparentTemperature: 4,
    code: 2,
    probability: 20,
    precipitation: 0,
    windSpeed: 8,
    windGusts: 15,
  },
  {
    at: W(17),
    temperature: 4,
    apparentTemperature: 1,
    code: 63,
    probability: 60,
    precipitation: 0.8,
    windSpeed: 19,
    windGusts: 25,
  },
  {
    at: W(18),
    temperature: 3,
    apparentTemperature: 0,
    code: 3,
    probability: 5,
    precipitation: 0,
    windSpeed: 6,
    windGusts: 10,
  },
];

const POINTS_B: ForecastPoint[] = [
  {
    at: W(13),
    temperature: 2,
    apparentTemperature: -1,
    code: 61,
    probability: 10,
    precipitation: 0.1,
    windSpeed: 9,
    windGusts: 20,
  },
  {
    at: W(14),
    temperature: 3,
    apparentTemperature: 0,
    code: 3,
    probability: 10,
    precipitation: 0,
    windSpeed: 22,
    windGusts: 55,
  },
  {
    at: W(15),
    temperature: 6,
    apparentTemperature: 4,
    code: 63,
    probability: 70,
    precipitation: 0.9,
    windSpeed: 16,
    windGusts: 25,
  },
  {
    at: W(16),
    temperature: 4,
    apparentTemperature: 2,
    code: 61,
    probability: 20,
    precipitation: 0.2,
    windSpeed: 8,
    windGusts: 15,
  },
  {
    at: W(17),
    temperature: 3,
    apparentTemperature: 0,
    code: 3,
    probability: 60,
    precipitation: 0.8,
    windSpeed: 17,
    windGusts: 25,
  },
  {
    at: W(18),
    temperature: 3,
    apparentTemperature: 0,
    code: 2,
    probability: 5,
    precipitation: 0,
    windSpeed: 6,
    windGusts: 10,
  },
];

const QUIET_TAIL: ForecastPoint[] = [
  {
    at: W(15),
    temperature: 4,
    apparentTemperature: 2,
    code: 2,
    probability: 0,
    precipitation: 0,
    windSpeed: 7,
    windGusts: 10,
  },
  {
    at: W(16),
    temperature: 4,
    apparentTemperature: 2,
    code: 3,
    probability: 0,
    precipitation: 0,
    windSpeed: 8,
    windGusts: 12,
  },
  {
    at: W(17),
    temperature: 3,
    apparentTemperature: 1,
    code: 3,
    probability: 5,
    precipitation: 0,
    windSpeed: 9,
    windGusts: 14,
  },
  {
    at: W(18),
    temperature: 3,
    apparentTemperature: 0,
    code: 2,
    probability: 0,
    precipitation: 0,
    windSpeed: 5,
    windGusts: 8,
  },
];

const POINTS_C_GAP: ForecastPoint[] = [
  {
    at: W(14),
    temperature: 3,
    apparentTemperature: 0,
    code: 3,
    probability: 5,
    precipitation: 0,
    windSpeed: 8,
    windGusts: 12,
  },
  ...QUIET_TAIL,
];

const POINTS_C_MISSING_FIELD: ForecastPoint[] = [
  {
    at: W(13),
    temperature: 2,
    apparentTemperature: -1,
    code: 3,
    probability: null,
    precipitation: null,
    windSpeed: 10,
    windGusts: 34,
  },
  {
    at: W(14),
    temperature: 3,
    apparentTemperature: 0,
    code: 3,
    probability: 10,
    precipitation: 0,
    windSpeed: 8,
    windGusts: 16,
  },
  ...QUIET_TAIL.slice(0, 3),
];

const POINTS_C_QUIET: ForecastPoint[] = [
  {
    at: W(13),
    temperature: 2,
    apparentTemperature: 0,
    code: 3,
    probability: 0,
    precipitation: 0,
    windSpeed: 7,
    windGusts: 12,
  },
  {
    at: W(14),
    temperature: 3,
    apparentTemperature: 1,
    code: 3,
    probability: 0,
    precipitation: 0,
    windSpeed: 8,
    windGusts: 13,
  },
  {
    at: W(15),
    temperature: 3,
    apparentTemperature: 1,
    code: 2,
    probability: 5,
    precipitation: 0,
    windSpeed: 8,
    windGusts: 14,
  },
  {
    at: W(16),
    temperature: 4,
    apparentTemperature: 2,
    code: 2,
    probability: 0,
    precipitation: 0,
    windSpeed: 7,
    windGusts: 12,
  },
  {
    at: W(17),
    temperature: 4,
    apparentTemperature: 2,
    code: 3,
    probability: 0,
    precipitation: 0,
    windSpeed: 6,
    windGusts: 11,
  },
  {
    at: W(18),
    temperature: 3,
    apparentTemperature: 1,
    code: 3,
    probability: 0,
    precipitation: 0,
    windSpeed: 6,
    windGusts: 10,
  },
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

test('fixture A: current reading and both nearest intervals fit 390x844 and the first interval fits 360x640', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const mock = await mockWeather(page, (route) => fulfillWeather(route, payloadA()));
  await page.goto('/bbcast/');

  await expect(page.locator('.temperature-value')).toHaveText('3');
  await expect(measurement(page, 'Odczuwalna')).toHaveText(/^0\s*°C$/);
  await expect(measurement(page, 'Wiatr')).toHaveText(/^16\s*km\/h$/);
  await expect(page.locator('.reading-condition .condition-label')).toHaveText(
    'Słaby deszcz',
  );
  const sharedCondition = page.locator('.condition-shared');
  await expect(sharedCondition).toContainText('12:30–12:45 przed odczytem');
  await expect(sharedCondition).toContainText('Słaby deszcz');
  await expect(sharedCondition).toContainText(/0,2\s*mm/);
  await expect(page.locator('.precipitation-fact')).toHaveCount(0);
  const outlookText = page.locator('.outlook-text');
  await expect(outlookText).toBeVisible();
  await expect(outlookText).toContainText('13:00–14:00 • porywy do 55 km/h');
  await expect(outlookText).toContainText('16:00–17:00 • 60% szansy opadów');
  await expect(page.getByText('15 stycznia 2026, 12:45', { exact: true })).toBeVisible();
  await expect(page.getByText('Dane modelowe Open-Meteo', { exact: true })).toBeVisible();
  const refresh = page.getByRole('button', { name: 'Odśwież' });
  await expect(refresh).toBeVisible();

  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(6);
  const first = rows.nth(0);
  const second = rows.nth(1);
  await expect(first.locator('.forecast-range')).toContainText('12:00–13:00');
  await expect(first.locator('.forecast-partial')).toHaveText('w trakcie');
  await expect(first.locator('.forecast-whole-hour')).toContainText('cała godzina');
  await expect(first.locator('.forecast-probability')).toContainText('Szansa opadów: 80');
  await expect(first.locator('.forecast-gusts')).toContainText('Porywy do: 22');
  await expect(first.locator('.forecast-condition--interval')).toContainText('Słaby deszcz');
  await expect(second.locator('.forecast-range')).toContainText('13:00–14:00');
  await expect(second.locator('.forecast-time-prefix')).toHaveText('O');
  await expect(second.locator('.forecast-time time')).toHaveText('14:00');
  await expect(second.locator('.forecast-probability')).toContainText('Szansa opadów: 30');
  await expect(second.locator('.forecast-gusts')).toContainText('Porywy do: 55');
  await expect(second.locator('.forecast-condition--instant')).toContainText('Pochmurno');

  const [firstBox, secondBox, refreshBox] = await Promise.all([
    first.boundingBox(),
    second.boundingBox(),
    refresh.boundingBox(),
  ]);
  expect(firstBox).not.toBeNull();
  expect(secondBox).not.toBeNull();
  expect(refreshBox).not.toBeNull();
  expect(refreshBox!.y + refreshBox!.height).toBeLessThanOrEqual(844);
  expect(firstBox!.y + firstBox!.height).toBeLessThanOrEqual(844);
  expect(secondBox!.y + secondBox!.height).toBeLessThanOrEqual(844);
  expect(await overflowingElements(page)).toEqual([]);

  await page.setViewportSize({ width: 360, height: 640 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.clientWidth))
    .toBe(360);

  const condition = page.locator('.condition');
  const observed = page.locator('.observed');
  const [conditionBox, observedBox, refreshBox360, firstBox360, intervalValuesBox, outlookBox360] =
    await Promise.all([
      condition.boundingBox(),
      observed.boundingBox(),
      refresh.boundingBox(),
      first.boundingBox(),
      first.locator('.forecast-interval-values').boundingBox(),
      outlookText.boundingBox(),
    ]);
  for (const box of [
    conditionBox,
    observedBox,
    refreshBox360,
    firstBox360,
    intervalValuesBox,
    outlookBox360,
  ]) {
    expect(box).not.toBeNull();
  }
  expect(conditionBox!.y + conditionBox!.height).toBeLessThanOrEqual(640);
  expect(observedBox!.y + observedBox!.height).toBeLessThanOrEqual(640);
  expect(refreshBox360!.y + refreshBox360!.height).toBeLessThanOrEqual(640);
  expect(outlookBox360!.y + outlookBox360!.height).toBeLessThanOrEqual(640);
  expect(firstBox360!.y).toBeLessThan(640);
  expect(intervalValuesBox!.y + intervalValuesBox!.height).toBeLessThanOrEqual(640);
  expect(await overflowingElements(page)).toEqual([]);
  expect(mock.requests()).toBe(1);
});

test('fixture A: three adjacent intervals stay comparable in one 390x844 view of the forecast', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockWeather(page, (route) => fulfillWeather(route, payloadA()));
  await page.goto('/bbcast/');

  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(6);
  await page.evaluate(() => {
    document.querySelector('.forecast-heading')?.scrollIntoView({ block: 'start' });
  });

  const boxes = await rows.evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return { top: Math.round(rect.top), bottom: Math.round(rect.bottom) };
    }),
  );
  for (const box of boxes.slice(0, 3)) {
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(844);
  }

  // Each comparable interval keeps its own range and both summaries aligned
  // to the same labelled positions.
  for (const [index, range] of ['12:00–13:00', '13:00–14:00', '14:00–15:00'].entries()) {
    await expect(rows.nth(index).locator('.forecast-range')).toContainText(range);
    await expect(rows.nth(index).locator('.forecast-probability')).toContainText(
      'Szansa opadów:',
    );
    await expect(rows.nth(index).locator('.forecast-gusts')).toContainText('Porywy do:');
  }
  await expect(rows.nth(2).locator('.forecast-probability')).toContainText(
    'Szansa opadów: 10',
  );
  await expect(rows.nth(2).locator('.forecast-gusts')).toContainText('Porywy do: 18');
  expect(await overflowingElements(page)).toEqual([]);
});

test('desktop column headers stay aligned with the values they label', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await mockWeather(page, (route) => fulfillWeather(route, payloadA()));
  await page.goto('/bbcast/');

  const headerCells = page.locator('.forecast-head--columns span');
  await expect(headerCells).toHaveCount(8);
  await page.evaluate(() => {
    document.querySelector('.forecast-heading')?.scrollIntoView({ block: 'start' });
  });

  const valueSelectors = [
    '.forecast-interval-header',
    '.forecast-probability',
    '.forecast-gusts',
    '.forecast-precipitation',
    '.forecast-instant-header',
    '.forecast-temp',
    '.forecast-apparent',
    '.forecast-wind',
  ];
  for (const [index, selector] of valueSelectors.entries()) {
    const [headerBox, valueBox] = await Promise.all([
      headerCells.nth(index).boundingBox(),
      page.locator(`.forecast-row ${selector}`).first().boundingBox(),
    ]);
    expect(headerBox).not.toBeNull();
    expect(valueBox).not.toBeNull();
    expect(Math.abs(headerBox!.x - valueBox!.x)).toBeLessThanOrEqual(1);
    expect(
      Math.abs(headerBox!.x + headerBox!.width - (valueBox!.x + valueBox!.width)),
    ).toBeLessThanOrEqual(1);
  }
  expect(await overflowingElements(page)).toEqual([]);
});

test('fixture A: the 12:00–13:00 interval disappears at 13:00 without another request', async ({
  page,
}) => {
  const mock = await mockWeather(page, (route) => fulfillWeather(route, payloadA()));
  await page.goto('/bbcast/');

  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(0).locator('.forecast-range')).toContainText('12:00–13:00');

  await page.clock.fastForward(15 * 60 * 1000);

  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0).locator('.forecast-time time')).toHaveText('14:00');
  await expect(rows.nth(0).locator('.forecast-range')).toContainText('13:00–14:00');
  await expect(
    page.locator('.forecast-range').filter({ hasText: '12:00–13:00' }),
  ).toHaveCount(0);
  expect(mock.requests()).toBe(1);
});

test('fixture B: compares gust, chance and point temperature trade-offs without advice', async ({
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
  await expect(rows.nth(0).locator('.forecast-probability')).toContainText(
    'Szansa opadów: 10',
  );
  await expect(rows.nth(0).locator('.forecast-gusts')).toContainText('Porywy do: 20');
  await expect(rows.nth(1).locator('.forecast-gusts')).toContainText('Porywy do: 55');
  await expect(rows.nth(2).locator('.forecast-probability')).toContainText(
    'Szansa opadów: 70',
  );
  await expect(rows.nth(2).locator('.forecast-condition--interval')).toContainText(
    'Umiarkowany deszcz',
  );
  await expect(rows.nth(3).locator('.forecast-probability')).toContainText(
    'Szansa opadów: 20',
  );
  await expect(rows.nth(3).locator('.forecast-gusts')).toContainText('Porywy do: 15');
  await expect(rows.nth(2).locator('.forecast-time-prefix')).toHaveText('O');
  await expect(rows.nth(2).locator('.forecast-time time')).toHaveText('15:00');
  await expect(rows.nth(2).locator('.forecast-temp')).toContainText('Temperatura: 6');
  const outlookText = page.locator('.outlook-text');
  await expect(outlookText).toContainText('13:00–14:00 • porywy do 55 km/h');
  await expect(outlookText).toContainText('14:00–15:00 • 70% szansy opadów');
  await expect(outlookText).not.toContainText('20%');
  await expect(page.locator('.forecast')).not.toContainText(
    /najlepsz|bezpieczn|polecam|zalecam/i,
  );

  await page.evaluate(() => {
    document.querySelector('.forecast-heading')?.scrollIntoView({ block: 'start' });
  });
  const rowBoxes = await rows.evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom };
    }),
  );
  expect(rowBoxes).toHaveLength(6);
  expect(rowBoxes.every((box) => box.top >= 0 && box.bottom <= 768)).toBe(true);
  expect(await overflowingElements(page)).toEqual([]);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(
    await page
      .getByRole('button', { name: 'Odśwież' })
      .evaluate((button) => button.getBoundingClientRect().bottom),
  ).toBeLessThanOrEqual(844);
  const [firstBox, secondBox] = await Promise.all([
    rows.nth(0).boundingBox(),
    rows.nth(1).boundingBox(),
  ]);
  expect(firstBox).not.toBeNull();
  expect(secondBox).not.toBeNull();
  expect(secondBox!.y + secondBox!.height).toBeLessThanOrEqual(844);
  await expect(rows.nth(1).locator('.forecast-gusts')).toContainText('Porywy do: 55');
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
  await expect(warning).toHaveText('Brak prognozy godzinowej do 13:00.');
  await expect(warning).not.toContainText('do 14:00');
  const warningPrecedesOutlook = await page.evaluate(() => {
    const warningElement = document.querySelector('.forecast-coverage-warning');
    const outlookElement = document.querySelector('.outlook');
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
  await expect(page.locator('.outlook-text')).toContainText('Między 14:00 a 18:00');

  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0).locator('.forecast-range')).toContainText('13:00–14:00');
  await expect(
    page.locator('.forecast-range').filter({ hasText: '12:00–13:00' }),
  ).toHaveCount(0);

  await page.clock.fastForward(15 * 60 * 1000);
  await expect(page.locator('.forecast-coverage-warning')).toHaveCount(0);
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0).locator('.forecast-range')).toContainText('13:00–14:00');

  await page.clock.fastForward(60 * 1000);
  await expect(rows.nth(0).locator('.forecast-partial')).toHaveText('w trakcie');
  await expect(rows.nth(0)).toContainText('cała godzina');
  expect(mock.requests()).toBe(1);
});

test('fixture C: an isolated missing probability keeps valid gusts and shows an unavailable value calmly', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const mock = await mockWeather(page, (route) =>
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
  await expect(rows.nth(0).locator('.forecast-range')).toContainText('12:00–13:00');
  await expect(rows.nth(0).locator('.forecast-partial')).toHaveText('w trakcie');
  await expect(rows.nth(0).locator('.forecast-probability')).toContainText(
    'Szansa opadów: Brak danych',
  );
  await expect(rows.nth(0).locator('.forecast-gusts')).toContainText('Porywy do: 34');
  await expect(rows.nth(0).locator('.forecast-precipitation')).toContainText(
    'Suma opadów: Brak danych',
  );
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  expect(mock.requests()).toBe(1);
});

test('fixture C: a complete quiet day shows no coverage warning or manufactured alert', async ({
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
  await expect(page.getByRole('status')).toHaveText('Aktualny odczyt');
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(0).locator('.forecast-range')).toContainText('12:00–13:00');
  await expect(rows.nth(0).locator('.forecast-gusts')).toContainText('Porywy do: 12');
  await expect(page.locator('.outlook-text')).toContainText('13:00');
  await expect(page.locator('.outlook-text')).toContainText('18:00');
  expect(mock.requests()).toBe(1);
});

test('fixture D: long winter copy and negative temperatures reflow at 320px with 200% text', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const winterPoints: ForecastPoint[] = [
    {
      at: W(13),
      temperature: -9.2,
      apparentTemperature: -15,
      code: 67,
      probability: 90,
      precipitation: 1.8,
      windSpeed: 24,
      windGusts: 38,
      isDay: 0,
    },
    {
      at: W(14),
      temperature: -10.1,
      apparentTemperature: -16.4,
      code: 73,
      probability: 80,
      precipitation: 2.4,
      windSpeed: 22,
      windGusts: 41,
      isDay: 0,
    },
    {
      at: W(15),
      temperature: -11.2,
      apparentTemperature: -18,
      code: 48,
      probability: 20,
      precipitation: 0,
      windSpeed: 18,
      windGusts: 34,
      isDay: 0,
    },
    {
      at: W(16),
      temperature: -12.4,
      apparentTemperature: -20,
      code: 86,
      probability: 60,
      precipitation: 1.2,
      windSpeed: 26,
      windGusts: 52,
      isDay: 0,
    },
    {
      at: W(17),
      temperature: -13.1,
      apparentTemperature: -21.5,
      code: 75,
      probability: 70,
      precipitation: 2.1,
      windSpeed: 20,
      windGusts: 44,
      isDay: 0,
    },
    {
      at: W(18),
      temperature: -12.8,
      apparentTemperature: -20.2,
      code: 99,
      probability: 40,
      precipitation: 0.6,
      windSpeed: 18,
      windGusts: 36,
      isDay: 0,
    },
  ];
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        current: {
          temperature_2m: -8.4,
          apparent_temperature: -14.2,
          weather_code: 56,
          precipitation: 0.8,
          wind_speed_10m: 23,
          is_day: 0,
          time: W(12, 45),
          interval: 900,
        },
        hourly: hourlyForecast(winterPoints),
      }),
    ),
  );
  await page.goto('/bbcast/');

  const style = await page.addStyleTag({ content: ':root { font-size: 200%; }' });
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe('32px');

  await expect(page.getByText('Słaba marznąca mżawka', { exact: true })).toBeVisible();
  await expect(page.locator('.temperature-value')).toHaveText('-8,4');
  await expect(page.locator('.forecast-condition-text').first()).toBeVisible();
  await expect(page.locator('.forecast-condition-text').last()).toContainText(
    'Burza z silnym gradem',
  );
  expect(await overflowingElements(page)).toEqual([]);
  const clippedLeaves = await page.evaluate(() =>
    [...document.querySelectorAll('.reading *, .forecast *')]
      .filter((element) => {
        if (element.closest('.visually-hidden')) return false;
        if (element.children.length > 0) return false;
        if (getComputedStyle(element).overflowX === 'visible') return false;
        return (
          element.clientWidth > 0 && element.scrollWidth > element.clientWidth + 1
        );
      })
      .length,
  );
  expect(clippedLeaves).toBe(0);
  await style.evaluate((element) => element.parentNode?.removeChild(element));
});

test('uses the narrow forecast layout at 960px with 200% root text', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 800 });
  await mockWeather(page, (route) => fulfillWeather(route, payloadA()));
  await page.goto('/bbcast/');

  const enlargedText = await page.addStyleTag({ content: ':root { font-size: 200%; }' });
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe('32px');

  // Root text scaling, unlike browser zoom, leaves the CSS viewport width
  // unchanged; the forecast must fall back to narrow bands instead of
  // squeezing the eight-column desktop grid into split words.
  await expect(page.locator('.forecast-head--groups')).toBeHidden();
  await expect(page.locator('.forecast-head--columns')).toBeHidden();
  const firstRow = page.getByRole('listitem').first();
  await expect(firstRow.locator('.forecast-probability .forecast-mobile-label')).toBeVisible();
  await expect(firstRow.locator('.forecast-gusts .forecast-mobile-label')).toBeVisible();
  await expect(firstRow.locator('.forecast-temp .forecast-mobile-label')).toBeVisible();
  await expect(firstRow.locator('.forecast-condition-text')).toHaveText('Słaby deszcz');
  await expect(page.locator('.condition-shared')).toContainText(
    '12:30–12:45 przed odczytem',
  );
  expect(await overflowingElements(page)).toEqual([]);

  await enlargedText.evaluate((element) => element.parentNode?.removeChild(element));
});
