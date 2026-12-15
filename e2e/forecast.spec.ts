import { expect, test } from '@playwright/test';
import {
  fulfillWeather,
  hourlyForecast,
  mockWeather,
  setupWeatherPage,
  weatherPayload,
} from './support/weather';

/**
 * Focused forecast coverage in the production build: one complete
 * "Najbliższe godziny" journey with real hour/value/condition/probability
 * associations, and the scoped forecast-unavailable state beside a valid
 * current reading. The hourly validation matrix stays in Vitest.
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
    temperature: '-2',
    condition: 'Słabe opady śniegu',
    probability: '40',
  },
  {
    label: '14:00',
    instant: '2026-01-15T13:00:00.000Z',
    temperature: '0',
    condition: 'Pochmurno',
    probability: '55',
  },
  {
    label: '15:00',
    instant: '2026-01-15T14:00:00.000Z',
    temperature: '-1,5',
    condition: 'Słaba marznąca mżawka',
    probability: '100',
  },
  {
    label: '16:00',
    instant: '2026-01-15T15:00:00.000Z',
    temperature: '-3',
    condition: 'Częściowe zachmurzenie',
    probability: '0',
  },
  {
    label: '17:00',
    instant: '2026-01-15T16:00:00.000Z',
    temperature: '-4,25',
    condition: 'Mgła osadzająca szadź',
    probability: '5',
  },
  {
    label: '18:00',
    instant: '2026-01-15T17:00:00.000Z',
    temperature: '-5',
    condition: 'Bezchmurnie',
    probability: '20',
  },
] as const;

test.beforeEach(async ({ page }) => {
  await setupWeatherPage(page);
});

test('shows one upcoming hour per row with its own temperature, condition and probability', async ({
  page,
}) => {
  const mock = await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        hourly: hourlyForecast([
          // The 12:00 hour has started; its values must not surface as upcoming.
          { at: STARTED_HOUR, temperature: 99, code: 95, probability: 66 },
          { at: HOUR_13, temperature: -2, code: 71, probability: 40 },
          { at: HOUR_14, temperature: 0, code: 3, probability: 55 },
          { at: HOUR_15, temperature: -1.5, code: 56, probability: 100 },
          { at: HOUR_16, temperature: -3, code: 2, probability: 0 },
          { at: HOUR_17, temperature: -4.25, code: 48, probability: 5 },
          { at: HOUR_18, temperature: -5, code: 0, probability: 20, isDay: 0 },
        ]),
      }),
    ),
  );

  await page.goto('/bbcast/');

  // The current overview stays the primary reading of the same snapshot.
  await expect(page.getByText('2,4', { exact: true })).toBeVisible();
  await expect(page.getByText('Słaby deszcz', { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Dane aktualne');

  await expect(
    page.getByRole('heading', { level: 2, name: 'Najbliższe godziny' }),
  ).toBeVisible();
  await expect(
    page.getByText('Szansa opadów dotyczy godziny poprzedzającej podany czas.', {
      exact: true,
    }),
  ).toBeVisible();
  const forecastRows = page.getByRole('listitem');
  await expect(forecastRows).toHaveCount(6);

  for (const [index, expected] of EXPECTED_ROWS.entries()) {
    const row = forecastRows.nth(index);
    await expect(row.locator('time')).toHaveText(expected.label);
    await expect(row.locator('time')).toHaveAttribute('datetime', expected.instant);
    await expect(row).toContainText(`Temperatura: ${expected.temperature}`);
    await expect(row).toContainText(`Pogoda: ${expected.condition}`);
    await expect(row).toContainText(`Szansa opadów: ${expected.probability}`);
    await expect(row.getByText(expected.condition, { exact: true })).toBeVisible();
    await expect(row.getByText(expected.temperature, { exact: true })).toBeVisible();
    await expect(row.getByText(expected.probability, { exact: true })).toBeVisible();
  }

  // The started provider hour never appears as an upcoming hour.
  await expect(page.getByText('12:00', { exact: true })).toHaveCount(0);
  await expect(page.getByText('99', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Burza', { exact: true })).toHaveCount(0);
  await expect(page.getByText('66', { exact: true })).toHaveCount(0);

  // One decorative icon beside the Polish condition text per hour.
  await expect(page.locator('svg.weather-icon--compact')).toHaveCount(6);

  await page.getByText('O danych', { exact: true }).click();
  const about = page.locator('.about-body');
  await expect(about.getByRole('heading', { level: 3 })).toHaveText([
    'Skąd pochodzą dane?',
    'Jak czytać aktualną pogodę?',
    'Jak czytać prognozę?',
    'Kiedy dane są aktualne?',
  ]);
  await expect(about).toContainText('Temperatura dotyczy podanej godziny');
  await expect(about).toContainText(
    'w ciągu poprzedzającej godziny spadnie ponad 0,1 mm opadów',
  );
  await expect(about).toContainText('Procent nie określa intensywności opadów');
  await expect(about).toContainText('Odczyt starszy niż 30 minut');

  expect(mock.requests()).toBe(1);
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
  await expect(page.getByRole('status')).toHaveText('Dane aktualne');
  await expect(
    page.getByText('Prognoza jest chwilowo niedostępna.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(mock.requests()).toBe(1);
});
