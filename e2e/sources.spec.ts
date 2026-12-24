import { expect, test } from '@playwright/test';
import { overflowingElements } from './support/geometry';
import {
  FIXED_NOW_MS,
  airQualityPayload,
  dailyForecast,
  fulfillAirQuality,
  fulfillWarnings,
  fulfillWeather,
  hourlyForecast,
  mockAirQuality,
  mockWarnings,
  mockWeather,
  setupWeatherPage,
  warningItem,
  warningsPayload,
  weatherPayload,
} from './support/weather';

const TODAY_AT = Date.UTC(2026, 0, 14, 23, 0) / 1000;
const TOMORROW_AT = Date.UTC(2026, 0, 15, 23, 0) / 1000;
const DAY_AFTER_AT = Date.UTC(2026, 0, 16, 23, 0) / 1000;
const DAILY = dailyForecast([
  { at: TODAY_AT, min: 1, max: 4, code: 3 },
  { at: TOMORROW_AT, min: -1.2, max: 5.1, code: 53 },
  { at: DAY_AFTER_AT, min: 10, max: 12, code: 0 },
]);

const ACTIVE_WARNING = warningItem({
  id: 'active-warning',
  stopien: '2',
  tresc:
    'Prognozowany silny wiatr, w porywach do 80 km/h, na obszarach powyżej 700 m n.p.m.',
});
const UPCOMING_WARNING = warningItem({
  id: 'upcoming-warning',
  nazwa_zdarzenia: 'Silny mróz',
  stopien: '1',
  obowiazuje_od: '2026-01-15 16:00:00',
  obowiazuje_do: '2026-01-15 20:00:00',
  tresc: 'Prognozowany silny mróz.',
});

test.beforeEach(async ({ page }) => {
  await setupWeatherPage(page);
});

test('shows warnings near the top, model air quality and tomorrow forecast with radar link on mobile and desktop', async ({
  page,
}) => {
  await mockWeather(page, (route) =>
    fulfillWeather(route, weatherPayload({ daily: DAILY })),
  );
  await mockAirQuality(page, (route) =>
    fulfillAirQuality(route, airQualityPayload()),
  );
  await mockWarnings(page, (route) =>
    fulfillWarnings(
      route,
      warningsPayload([UPCOMING_WARNING, ACTIVE_WARNING]),
    ),
  );

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/bbcast/');

    await expect(page.locator('.temperature-value')).toHaveText('2,4');
    await expect(page.getByText('prognoza: centrum', { exact: true })).toBeVisible();
    const warnings = page.getByRole('region', { name: 'Ostrzeżenia IMGW' });
    const current = page.getByRole('region', { name: 'Aktualna pogoda' });
    await expect(warnings).toBeVisible();
    await expect(warnings).toContainText('Stopień 2');
    await expect(warnings).toContainText('Obowiązuje do 18:00');
    await expect(warnings).toContainText('Obszar: Bielsko-Biała');
    await expect(warnings).toContainText('obszar administracyjny');
    await expect(warnings).toContainText('TERYT 2461');
    // The visible lead restriction (the same phrase also appears verbatim in
    // the card's full-text details, which is a separate element).
    await expect(
      warnings.locator('.warning-lead .warning-altitude-restriction'),
    ).toHaveText('na obszarach powyżej 700 m n.p.m.');
    await expect(warnings).toContainText('Silny mróz');
    await expect(warnings).toContainText('Nadchodzące');
    const warningBox = await warnings.boundingBox();
    const currentBox = await current.boundingBox();
    expect(warningBox).not.toBeNull();
    expect(currentBox).not.toBeNull();
    expect(warningBox!.y).toBeLessThan(currentBox!.y);
    if (viewport.width === 390) {
      const refreshBox = await page.locator('.refresh').boundingBox();
      expect(refreshBox).not.toBeNull();
      expect(currentBox!.y + currentBox!.height).toBeLessThanOrEqual(viewport.height);
      expect(refreshBox!.y + refreshBox!.height).toBeLessThanOrEqual(viewport.height);
    }

    await expect(warnings.getByRole('link', { name: /Oficjalne ostrzeżenia IMGW/ })).toBeVisible();
    await expect(warnings.locator('.warning-card')).toHaveCount(2);

    const air = page.getByRole('region', { name: 'Jakość powietrza' });
    await expect(air).toBeVisible();
    // Meaning leads: numeric index with its human category as text, the
    // scale name, and the model-not-a-station note right under the result.
    await expect(air.locator('.air-quality-category')).toHaveText('Zadowalająca');
    await expect(air.locator('.air-quality-value')).toHaveText('34');
    await expect(air.locator('.air-quality-scale')).toHaveText('Europejski indeks AQI');
    await expect(air.locator('.air-quality-model-note')).toHaveText(
      'Prognoza modelowa CAMS, nie pomiar ze stacji.',
    );
    await expect(air.locator('.air-quality-time time')).toHaveText('12:00');
    await expect(air).toContainText(/6,4\s*μg\/m³/);
    await expect(air).toContainText(/13,7\s*μg\/m³/);
    // Source explanations are secondary, behind a named disclosure.
    await expect(air.locator('.air-quality-sources summary')).toContainText(
      'Źródła i pomiary GIOŚ',
    );
    await air.locator('.air-quality-sources summary').click();
    await expect(air).toContainText('Prognoza dla okolicy, nie pomiar ze stacji.');
    await expect(
      air.getByRole('link', { name: /CAMS ENSEMBLE przez Open-Meteo/ }),
    ).toHaveAttribute('href', 'https://open-meteo.com/en/docs/air-quality-api');
    await expect(
      air.getByRole('link', { name: /Oficjalne pomiary: GIOŚ Bielsko-Biała, ul. Partyzantów/ }),
    ).toHaveAttribute(
      'href',
      'https://powietrze.gios.gov.pl/pjp/current/station_details/info/10158',
    );

    const tomorrow = page.getByRole('region', { name: 'Jutro' });
    await expect(tomorrow).toBeVisible();
    await expect(tomorrow).toContainText('Jutro');
    await expect(tomorrow).toContainText('16 stycznia');
    await expect(tomorrow).toContainText('Umiarkowana mżawka');
    await expect(tomorrow).toContainText('nie przez całą dobę');
    await expect(tomorrow).toContainText(/Minimalna\s*-1,2\s*°C/);
    await expect(tomorrow).toContainText(/Maksymalna\s*5,1\s*°C/);
    await expect(tomorrow).not.toContainText('17 stycznia');

    const radarLink = page.getByRole('link', { name: /Sprawdź radar opadów IMGW/ });
    await expect(radarLink).toHaveAttribute(
      'href',
      'https://meteo.imgw.pl/dyn/index.html#group=radar&param=sri&loc=49.82,19.04,8',
    );
    await expect(radarLink).toHaveAttribute('target', '_blank');
    await expect(radarLink).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(
      page.getByText(
        'Radar pokazuje bieżące opady, nie czas ich początku ani końca.',
      ),
    ).toBeVisible();

    expect(await overflowingElements(page)).toEqual([]);
  }
});

test('shows verified no-warning state and treats failed or malformed warning responses as unavailable', async ({
  page,
}) => {
  await mockWeather(page, (route) => fulfillWeather(route, weatherPayload()));
  const warningsMock = await mockWarnings(page, (route) =>
    fulfillWarnings(route, []),
  );
  await page.goto('/bbcast/');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  const warnings = page.getByRole('region', { name: 'Ostrzeżenia IMGW' });
  await expect(warnings).toContainText(/brak ostrzeżeń dla Bielska-Białej/i);
  await expect(warnings).toContainText('sprawdzono 12:35');
  expect(warningsMock.requests()).toBe(1);

  await page.unroute('https://danepubliczne.imgw.pl/**');
  await mockWarnings(page, (route) => fulfillWarnings(route, { invalid: true }));
  await page.reload();
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(page.getByRole('region', { name: 'Ostrzeżenia IMGW' })).toContainText(
    'Nie udało się sprawdzić ostrzeżeń IMGW.',
  );
  await expect(page.getByRole('region', { name: 'Ostrzeżenia IMGW' })).not.toContainText(
    /brak ostrzeżeń/i,
  );
  await expect(page.getByRole('region', { name: 'Ostrzeżenia IMGW' }).getByRole('alert')).toContainText(
    'Nie udało się potwierdzić poprawności danych ostrzeżeń IMGW.',
  );
  await expect(page.getByRole('region', { name: 'Jakość powietrza' })).toContainText('34');

  await page.unroute('https://danepubliczne.imgw.pl/**');
  await mockWarnings(page, async (route) => {
    await fulfillWarnings(route, { error: true }, 503);
  });
  await page.reload();
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(page.getByRole('region', { name: 'Ostrzeżenia IMGW' })).toContainText(
    'Nie udało się sprawdzić ostrzeżeń IMGW.',
  );
  await expect(page.getByRole('region', { name: 'Ostrzeżenia IMGW' })).not.toContainText(
    /brak ostrzeżeń/i,
  );
  await expect(page.getByRole('region', { name: 'Ostrzeżenia IMGW' })).toContainText(
    'Serwer IMGW zwrócił błąd HTTP 503',
  );
});

test('keeps radar, GIOŚ and IMGW links available through initial failure, recovery and failed refresh', async ({
  page,
}) => {
  let phase: 'fail' | 'success' = 'fail';
  const hour13 = Math.floor(Date.UTC(2026, 0, 15, 12, 0) / 1000);
  const weatherMock = await mockWeather(page, (route) =>
    phase === 'fail'
      ? fulfillWeather(route, { error: true }, 503)
      : fulfillWeather(
          route,
          weatherPayload({
            hourly: hourlyForecast([
              { at: hour13, temperature: -2, code: 71, probability: 40 },
            ]),
          }),
        ),
  );
  const airMock = await mockAirQuality(page, (route) =>
    phase === 'fail'
      ? fulfillAirQuality(route, { error: true }, 503)
      : fulfillAirQuality(route, airQualityPayload()),
  );
  const warningsMock = await mockWarnings(page, (route) =>
    phase === 'fail'
      ? fulfillWarnings(route, { error: true }, 503)
      : fulfillWarnings(route, warningsPayload([ACTIVE_WARNING])),
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/bbcast/');

  const warnings = page.getByRole('region', { name: 'Ostrzeżenia IMGW' });
  const air = page.getByRole('region', { name: 'Jakość powietrza' });
  const forecast = page.getByRole('region', { name: 'Najbliższe godziny' });
  await expect(
    page.getByText('Nie udało się pobrać danych', { exact: true }),
  ).toBeVisible();
  await expect(
    forecast.getByText('Prognoza jest chwilowo niedostępna.', { exact: true }),
  ).toBeVisible();
  const radar = forecast.getByRole('link', { name: /Sprawdź radar opadów IMGW/ });
  await expect(radar).toBeVisible();
  await expect(radar).toHaveAttribute(
    'href',
    'https://meteo.imgw.pl/dyn/index.html#group=radar&param=sri&loc=49.82,19.04,8',
  );
  await expect(radar).toHaveAttribute('target', '_blank');
  await expect(radar).toHaveAttribute('rel', 'noopener noreferrer');

  await expect(air).toContainText(
    'Nie udało się pobrać danych o jakości powietrza.',
  );
  const station = air.getByRole('link', {
    name: /Oficjalne pomiary: GIOŚ Bielsko-Biała, ul. Partyzantów/,
  });
  // The station and CAMS links live behind the named sources disclosure,
  // which stays discoverable in failure, recovery and retained states.
  await air.locator('.air-quality-sources summary').click();
  await expect(station).toBeVisible();
  await expect(station).toHaveAttribute(
    'href',
    'https://powietrze.gios.gov.pl/pjp/current/station_details/info/10158',
  );
  await expect(station).toHaveAttribute('target', '_blank');
  await expect(station).toHaveAttribute('rel', 'noopener noreferrer');

  await expect(warnings).toContainText('Nie udało się sprawdzić ostrzeżeń IMGW.');
  const official = warnings.getByRole('link', {
    name: /Oficjalne ostrzeżenia IMGW/,
  });
  await expect(official).toBeVisible();
  await expect(official).toHaveAttribute(
    'href',
    'https://meteo.imgw.pl/dyn/index.html?osmet=true',
  );
  await expect(official).toHaveAttribute('target', '_blank');
  await expect(official).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(warnings).not.toContainText(/brak ostrzeżeń/i);
  expect(await overflowingElements(page)).toEqual([]);

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(radar).toBeVisible();
  await expect(station).toBeVisible();
  await expect(official).toBeVisible();

  phase = 'success';
  await page.getByRole('button', { name: 'Odśwież dane' }).click();
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(page.locator('.forecast-summary').first()).toContainText('40%');
  await expect(air).toContainText('34');
  await expect(warnings).toContainText('Silny wiatr');
  await expect(radar).toBeVisible();
  await expect(station).toBeVisible();
  await expect(official).toBeVisible();

  phase = 'fail';
  await page.getByRole('button', { name: 'Odśwież dane' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Nie udało się odświeżyć.' }),
  ).toContainText('Widzisz ostatnie dostępne dane.');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(page.locator('.forecast-summary').first()).toContainText('40%');
  await expect(air).toContainText('34');
  await expect(warnings).toContainText('Silny wiatr');
  await expect(radar).toBeVisible();
  await expect(station).toBeVisible();
  await expect(official).toBeVisible();
  expect(weatherMock.requests()).toBe(3);
  expect(airMock.requests()).toBe(3);
  expect(warningsMock.requests()).toBe(3);
});

test('keeps altitude-restricted warnings understandable alongside a calm city-centre forecast', async ({
  page,
}) => {
  const altitudeText =
    'Prognozowany silny wiatr, w porywach do 85 km/h, na obszarach położonych powyżej 700 m n.p.m.';
  await mockWeather(page, (route) =>
    fulfillWeather(
      route,
      weatherPayload({
        current: {
          temperature_2m: 15,
          apparent_temperature: 14,
          weather_code: 0,
          wind_speed_10m: 4,
        },
      }),
    ),
  );
  await mockWarnings(page, (route) =>
    fulfillWarnings(
      route,
      warningsPayload([
        warningItem({
          id: 'altitude-warning',
          nazwa_zdarzenia: 'Silny wiatr',
          stopien: '2',
          tresc: altitudeText,
        }),
      ]),
    ),
  );

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/bbcast/');

    await expect(page.locator('.temperature-value')).toHaveText('15');
    await expect(page.getByText('Bezchmurnie', { exact: true })).toBeVisible();
    await expect(page.getByText('prognoza: centrum', { exact: true })).toBeVisible();
    const warnings = page.getByRole('region', { name: 'Ostrzeżenia IMGW' });
    await expect(warnings).toContainText('obszar administracyjny');
    await expect(warnings).toContainText('Obszar: Bielsko-Biała');
    await expect(warnings).toContainText(altitudeText);
    await expect(
      warnings.locator('.warning-lead .warning-altitude-restriction'),
    ).toHaveText('na obszarach położonych powyżej 700 m n.p.m.');
    await expect(
      warnings.locator('.warning-lead .warning-altitude-restriction'),
    ).toBeVisible();
    await expect(page.getByText('Bezchmurnie', { exact: true })).toBeVisible();
    expect(await overflowingElements(page)).toEqual([]);
  }
});

test('summarizes the real-world snow-accumulation warning and keeps the full official text in its details', async ({
  page,
}) => {
  const officialText =
    'Prognozowane są opady śniegu, okresami o natężeniu umiarkowanym, powodujące na obszarach położonych powyżej 700 m n.p.m. przyrost pokrywy śnieżnej o 20 cm do 30 cm.';
  await mockWeather(page, (route) => fulfillWeather(route, weatherPayload()));
  await mockWarnings(page, (route) =>
    fulfillWarnings(
      route,
      warningsPayload([
        warningItem({
          id: 'real-world-snow',
          nazwa_zdarzenia: 'Intensywne opady śniegu',
          stopien: '1',
          tresc: officialText,
        }),
      ]),
    ),
  );

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/bbcast/');
    await expect(page.locator('.temperature-value')).toHaveText('2,4');

    const warnings = page.getByRole('region', { name: 'Ostrzeżenia IMGW' });
    const lead = warnings.locator('.warning-lead');
    await expect(lead).toBeVisible();
    // The lead is a concise lift of the accumulation effect, not the whole
    // official sentence repeated verbatim.
    await expect(lead).not.toHaveText(officialText);
    await expect(lead).toContainText(/przyrost pokrywy śnieżnej/i);
    await expect(lead).toContainText('20');
    await expect(lead).toContainText('30');
    await expect(lead).toContainText('cm');

    const restriction = lead.locator('.warning-altitude-restriction');
    await expect(restriction).toBeVisible();
    await expect(restriction).toHaveText(
      'na obszarach położonych powyżej 700 m n.p.m.',
    );
    await expect(restriction).toHaveCSS('font-weight', '700');

    const summary = warnings.locator('.warning-details summary');
    await expect(summary).toContainText('Pełna treść ostrzeżenia IMGW');
    await summary.click();
    const fullText = warnings.locator('.warning-text');
    await expect(fullText).toBeVisible();
    await expect(fullText).toHaveText(officialText);

    expect(await overflowingElements(page)).toEqual([]);
  }
});

test('handles partial and missing air-quality values, zero, stale data and independent air failure', async ({
  page,
}) => {
  await mockWeather(page, (route) => fulfillWeather(route, weatherPayload()));
  await mockWarnings(page, (route) =>
    fulfillWarnings(route, warningsPayload([ACTIVE_WARNING])),
  );
  await mockAirQuality(page, (route) =>
    fulfillAirQuality(
      route,
      airQualityPayload({
        current: { european_aqi: null, pm2_5: 0, pm10: null },
      }),
    ),
  );
  await page.goto('/bbcast/');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  const air = page.getByRole('region', { name: 'Jakość powietrza' });
  await expect(air).toContainText('Indeks niedostępny');
  await expect(air).not.toContainText('Dobra');
  await expect(air).toContainText(/PM2\.5\s*0\s*μg\/m³/);
  await expect(air).toContainText(/PM10\s*Brak danych/);
  await expect(air).toContainText('Część danych jest niedostępna');
  await expect(page.getByRole('region', { name: 'Ostrzeżenia IMGW' })).toContainText(
    'Silny wiatr',
  );

  await page.unroute('https://air-quality-api.open-meteo.com/**');
  await mockAirQuality(page, (route) =>
    fulfillAirQuality(route, airQualityPayload()),
  );
  await page.reload();
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(air).toContainText('34');
  await page.clock.fastForward(2 * 60 * 60 * 1000 + 1);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(air).toContainText('Dane sprzed ponad 2 godz.');
  await expect(air).toContainText('6,4');

  await page.unroute('https://air-quality-api.open-meteo.com/**');
  await mockAirQuality(page, async (route) => {
    await fulfillAirQuality(route, { error: true }, 503);
  });
  await page.reload();
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  await expect(air).toContainText('Nie udało się pobrać danych o jakości powietrza.');
  await expect(air.getByRole('alert')).toContainText('HTTP 503');
  await expect(page.getByRole('region', { name: 'Ostrzeżenia IMGW' })).toContainText(
    'Silny wiatr',
  );
});

test('refreshes all sources, reports partial failure truthfully and keeps retained data', async ({
  page,
}) => {
  const weatherMock = await mockWeather(page, async (route, requestCount) => {
    await fulfillWeather(
      route,
      weatherPayload(
        requestCount === 1
          ? {}
          : { current: { time: FIXED_NOW_MS / 1000, temperature_2m: 3.1 } },
      ),
    );
  });
  const airMock = await mockAirQuality(page, async (route, requestCount) => {
    if (requestCount === 1) {
      await fulfillAirQuality(route, airQualityPayload());
      return;
    }
    await fulfillAirQuality(route, { error: true }, 503);
  });
  const warningsMock = await mockWarnings(page, async (route, requestCount) => {
    await fulfillWarnings(
      route,
      requestCount === 1 ? [] : warningsPayload([ACTIVE_WARNING]),
    );
  });

  await page.goto('/bbcast/');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  const air = page.getByRole('region', { name: 'Jakość powietrza' });
  const warnings = page.getByRole('region', { name: 'Ostrzeżenia IMGW' });
  await expect(air).toContainText('34');
  await expect(warnings).toContainText(/brak ostrzeżeń/i);

  await page.getByRole('button', { name: 'Odśwież dane' }).click();
  await expect(page.locator('.temperature-value')).toHaveText('3,1');
  await expect(air.getByRole('alert')).toContainText(
    'Nie udało się odświeżyć jakości powietrza.',
  );
  await expect(air).toContainText('34');
  await expect(air.locator('.air-quality-time time')).toHaveText('12:00');
  await expect(air.locator('.air-quality-model-note')).toHaveText(
    'Prognoza modelowa CAMS, nie pomiar ze stacji.',
  );
  await expect(warnings).toContainText('Silny wiatr');
  await expect(page.locator('.refresh-feedback')).toHaveText(
    'Odświeżono część danych.',
  );
  expect(weatherMock.requests()).toBe(2);
  expect(airMock.requests()).toBe(2);
  expect(warningsMock.requests()).toBe(2);
});

test('skips only a cooling source during refresh and disables the control when all sources are cooling', async ({
  page,
}) => {
  const weatherMock = await mockWeather(page, (route) =>
    fulfillWeather(route, weatherPayload()),
  );
  const airMock = await mockAirQuality(page, async (route, requestCount) => {
    if (requestCount === 1) {
      await fulfillAirQuality(route, { error: true }, 429, {
        'retry-after': '60',
        'access-control-expose-headers': 'retry-after',
      });
      return;
    }
    await fulfillAirQuality(route, airQualityPayload());
  });
  const warningsMock = await mockWarnings(page, (route) =>
    fulfillWarnings(route, []),
  );

  await page.goto('/bbcast/');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  const air = page.getByRole('region', { name: 'Jakość powietrza' });
  await expect(air).toContainText('Możesz spróbować ponownie po godz. 12:36:00.');
  const refresh = page.getByRole('button', { name: 'Odśwież dane' });
  await expect(refresh).toHaveAttribute('aria-disabled', 'false');

  await refresh.click();
  await expect(page.locator('.refresh-feedback')).toHaveText(
    'Sprawdzono dostępne dane.',
  );
  expect(weatherMock.requests()).toBe(2);
  expect(airMock.requests()).toBe(1);
  expect(warningsMock.requests()).toBe(2);

  await page.clock.fastForward(61_000);
  await expect(air).not.toContainText('Możesz spróbować ponownie');
  await refresh.click();
  await expect(air).toContainText('34');
  expect(airMock.requests()).toBe(2);

  await page.unroute('https://api.open-meteo.com/**');
  await page.unroute('https://air-quality-api.open-meteo.com/**');
  await page.unroute('https://danepubliczne.imgw.pl/**');
  const allWeather = await mockWeather(page, async (route) => {
    await fulfillWeather(route, { error: true }, 429, {
      'retry-after': '60',
      'access-control-expose-headers': 'retry-after',
    });
  });
  const allAir = await mockAirQuality(page, async (route) => {
    await fulfillAirQuality(route, { error: true }, 429, {
      'retry-after': '60',
      'access-control-expose-headers': 'retry-after',
    });
  });
  const allWarnings = await mockWarnings(page, async (route) => {
    await fulfillWarnings(route, { error: true }, 429, {
      'retry-after': '60',
      'access-control-expose-headers': 'retry-after',
    });
  });
  await page.reload();
  await expect(page.locator('.temperature-value')).toHaveCount(0);
  const blocked = page.getByRole('button', { name: 'Odśwież dane' });
  await expect(blocked).toHaveAttribute('aria-disabled', 'true');
  await blocked.click({ force: true });
  expect(allWeather.requests()).toBe(1);
  expect(allAir.requests()).toBe(1);
  expect(allWarnings.requests()).toBe(1);
});

test('keeps new sections readable at 320px with 200% text and supports keyboard focus in both themes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await mockWeather(page, (route) =>
    fulfillWeather(route, weatherPayload({ daily: DAILY })),
  );
  await mockAirQuality(page, (route) =>
    fulfillAirQuality(route, airQualityPayload()),
  );
  await mockWarnings(page, (route) =>
    fulfillWarnings(route, warningsPayload([ACTIVE_WARNING])),
  );

  await page.goto('/bbcast/');
  await expect(page.locator('.temperature-value')).toHaveText('2,4');
  const radar = page.getByRole('link', {
    name: /Sprawdź radar opadów IMGW.*otwiera się w nowej karcie/,
  });
  await radar.focus();
  await expect(radar).toBeFocused();
  await expect(radar).toHaveCSS('outline-style', /solid/);
  const radarBox = await radar.boundingBox();
  expect(radarBox).not.toBeNull();
  expect(radarBox!.height).toBeGreaterThanOrEqual(44);

  // Toggle to the warm light theme and keep the new content readable.
  await page.getByRole('button', { name: 'Włącz jasny motyw' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('region', { name: 'Jakość powietrza' })).toContainText(
    'Zadowalająca',
  );
  await expect(page.getByRole('region', { name: 'Ostrzeżenia IMGW' })).toContainText(
    'Silny wiatr',
  );
  await expect(page.getByRole('region', { name: 'Jutro' })).toContainText(
    '16 stycznia',
  );

  const style = await page.addStyleTag({ content: ':root { font-size: 200%; }' });
  await expect
    .poll(() =>
      page.evaluate(() => getComputedStyle(document.documentElement).fontSize),
    )
    .toBe('32px');
  await expect(page.getByRole('heading', { name: 'Ostrzeżenia IMGW' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Jakość powietrza' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Jutro' })).toBeVisible();
  await expect(radar).toBeVisible();
  expect(await overflowingElements(page)).toEqual([]);

  await page.setViewportSize({ width: 960, height: 800 });
  expect(await overflowingElements(page)).toEqual([]);
  await style.evaluate((element) => element.parentNode?.removeChild(element));
});
