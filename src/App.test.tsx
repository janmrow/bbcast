import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import {
  expectMeasurement,
  expectSharedCondition,
  expectWeatherIconMeaning,
} from './test/dom';
import { createResponse, stubFetch } from './test/http';
import { FIXED_NOW_MS as NOW_MS, weatherPayload } from './test/weatherFixtures';

const OBSERVED_LABEL = '12:30';

function expectMainTemperature(value: string): void {
  const valueElement = screen.getByText(value, { selector: '.temperature-value' });
  expect(valueElement.closest('p')).toHaveTextContent(
    new RegExp(`${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*°C`),
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW_MS);
});

describe('App', () => {
  it('transitions from loading to a validated complete reading with attribution', async () => {
    const { fetchMock } = stubFetch(async () => createResponse(weatherPayload()));

    const { container } = render(<App />);

    expect(screen.getByRole('status')).toHaveTextContent('Pobieranie danych…');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'loading');
    const placeholder = container.querySelector('.temperature-placeholder');
    expect(placeholder).not.toBeNull();
    expect(placeholder?.textContent).toBe('');
    expect(placeholder?.closest('[aria-hidden="true"]')).not.toBeNull();

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expectMainTemperature('2,4');
    expect(screen.getByText('Słaby deszcz')).toBeInTheDocument();
    expect(screen.getByText(OBSERVED_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'fresh');
    expect(screen.getByRole('heading', { level: 1, name: 'BBcast' })).toBeInTheDocument();
    expect(screen.getByText('Bielsko-Biała', { exact: true })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open-Meteo' })).toHaveAttribute(
      'href',
      'https://open-meteo.com/',
    );
    await userEvent.click(screen.getByText('O danych'));
    expect(
      screen.getByText(/Przeglądarka pobiera pogodę i jakość powietrza z Open-Meteo/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/serwisy otrzymują m\.in\. Twój adres IP i informacje o przeglądarce/),
    ).toBeInTheDocument();
    expect(screen.getByText(/zapamiętuje tylko wybrany motyw/i)).toBeInTheDocument();
    expect(screen.queryByText(/bbcast:appearance/)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('associates each measurement label with its value, unit and reporting interval', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          current: { temperature_2m: -5.25, interval: 3600 },
        }),
      ),
    );

    render(<App />);

    expect(await screen.findByText('-5,25')).toBeInTheDocument();
    expectMainTemperature('-5,25');
    expect(screen.getByRole('region', { name: 'Aktualna pogoda' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Aktualna pogoda' }),
    ).toBeInTheDocument();
    expectMeasurement('Odczuwalna', /^-1,2° Celsjusza$/);
    expectSharedCondition('11:30–12:30', 'Słaby deszcz', /0,2\s*mm/);
    expectMeasurement('Wiatr', /^12,6\s*km\/h$/);
    expect(screen.getByText('Słaby deszcz')).toHaveClass('condition-label');
    expect(document.querySelector('.fact--precip')).toBeNull();
  });

  it('renders zero measurements as values with their units', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          current: {
            temperature_2m: 0,
            apparent_temperature: 0,
            precipitation: 0,
            wind_speed_10m: 0,
            weather_code: 0,
            is_day: 0,
          },
        }),
      ),
    );

    const { container } = render(<App />);

    expect(await screen.findByText('Bezchmurnie')).toBeInTheDocument();
    expectWeatherIconMeaning(
      container.querySelector('.current-column .weather-icon'),
      'clear',
      false,
    );
    expectMainTemperature('0');
    expectMeasurement('Odczuwalna', /^0° Celsjusza$/);
    expectMeasurement('Opady', /^0\s*mm, okres 12:15–12:30$/);
    expectMeasurement('Wiatr', /^0\s*km\/h$/);
    expect(screen.queryByText('Brak danych')).not.toBeInTheDocument();
    expect(screen.queryByText('Brak opisu pogody')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('shows the exact validated backward-looking reporting period beside a precipitation condition', async () => {
    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);

    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();
    // Anchored to the 12:30 Warsaw source timestamp and its 15-minute
    // provider interval, not to the 12:35 browser clock. The shared line
    // visibly applies the period to the condition and amount together.
    expectSharedCondition('12:15–12:30', 'Słaby deszcz', /0,2\s*mm/);
    expect(document.querySelector('.condition-block--precip')).toHaveTextContent(
      'Słaby deszcz',
    );
    expect(screen.queryByText(/12:20–12:35/)).not.toBeInTheDocument();
  });

  it('shares one period label for precipitation conditions and keeps instant fog separate', async () => {
    stubFetch(async () => createResponse(weatherPayload()));

    const { container, unmount } = render(<App />);
    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();
    expect(container.querySelectorAll('.condition-block--precip')).toHaveLength(1);
    expectSharedCondition('12:15–12:30', 'Słaby deszcz', /0,2\s*mm/);
    expect(container.querySelector('.fact--precip')).toBeNull();
    expect(
      within(document.querySelector('.current-column') as HTMLElement)
        .getAllByRole('term')
        .map((term) => term.textContent),
    ).toEqual(['Odczuwalna', 'Wiatr']);
    unmount();

    stubFetch(async () =>
      createResponse(weatherPayload({ current: { weather_code: 45, precipitation: 0.2 } })),
    );
    const instantRender = render(<App />);
    expect(await screen.findByText('Mgła')).toBeInTheDocument();
    expect(instantRender.container.querySelector('.condition-block--precip')).toBeNull();
    expect(instantRender.container.querySelector('.condition--preceding')).toBeNull();
    expect(instantRender.container.querySelector('.condition-block')).not.toHaveTextContent(
      'przed odczytem',
    );
    expect(
      within(document.querySelector('.current-column') as HTMLElement)
        .getAllByRole('term')
        .map((term) => term.textContent),
    ).toEqual(['Odczuwalna', 'Wiatr', 'Opady']);
    expect(instantRender.container.querySelectorAll('.fact--precip')).toHaveLength(1);
    expect(instantRender.container.querySelector('.fact--precip')).toHaveTextContent(
      /Opady\s*0,2\s*mm, okres 12:15–12:30/,
    );
  });

  it('derives the reporting period from the provider interval and covers other precipitation families', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          current: { weather_code: 71, interval: 3600, precipitation: 1.2 },
        }),
      ),
    );

    render(<App />);

    expect(await screen.findByText('Słabe opady śniegu')).toBeInTheDocument();
    expectSharedCondition('11:30–12:30', 'Słabe opady śniegu', /1,2\s*mm/);
    expect(screen.queryByText(/12:15–12:30/)).not.toBeInTheDocument();
  });

  it('keeps the reporting period across a midnight boundary', async () => {
    vi.setSystemTime(Date.UTC(2026, 0, 15, 23, 40));
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          current: {
            time: Math.floor(Date.UTC(2026, 0, 15, 23, 10) / 1000),
            interval: 900,
          },
        }),
      ),
    );

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expectSharedCondition('23:55–00:10 przed odczytem', 'Słaby deszcz', /0,2\s*mm/);
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('falls back to an honest scope and keeps the amount when the interval is unavailable', async () => {
    stubFetch(async () =>
      createResponse(weatherPayload({ current: { interval: 0 } })),
    );

    render(<App />);

    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();
    expectSharedCondition('w poprzednim okresie', 'Słaby deszcz', /0,2\s*mm/);
    expect(screen.getByText('Długość okresu nieznana')).toBeInTheDocument();
    expect(document.querySelector('.fact--precip')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Część odczytu jest niedostępna');
  });

  it('names a full-day reporting interval instead of repeating the same clock time', async () => {
    stubFetch(async () =>
      createResponse(weatherPayload({ current: { interval: 86_400 } })),
    );

    render(<App />);

    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();
    expectSharedCondition('24 godz. przed odczytem', 'Słaby deszcz', /0,2\s*mm/);
    expect(screen.queryByText(/12:30–12:30/)).not.toBeInTheDocument();
  });

  it('keeps the reporting period visible when the precipitation sum is unavailable', async () => {
    stubFetch(async () =>
      createResponse(weatherPayload({ current: { precipitation: null } })),
    );

    render(<App />);

    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();
    // The validated interval survives independently of the missing sum.
    expectSharedCondition('12:15–12:30', 'Słaby deszcz', /Brak danych/);
    expect(screen.getByRole('status')).toHaveTextContent('Część odczytu jest niedostępna');
  });

  it('keeps instant fog conditions free of a reporting period scope', async () => {
    stubFetch(async () =>
      createResponse(weatherPayload({ current: { weather_code: 45 } })),
    );

    const { container } = render(<App />);

    expect(await screen.findByText('Mgła')).toBeInTheDocument();
    expectWeatherIconMeaning(
      container.querySelector('.current-column .weather-icon'),
      'fog',
      true,
    );
    expect(container.querySelector('.condition-block')?.textContent).toBe('Mgła');
    expect(container.querySelector('.condition-block--precip')).toBeNull();
    expect(container.querySelector('.condition-block .visually-hidden')).toBeNull();
    // The precipitation fact carries its own backward-looking period.
    expectMeasurement('Opady', /^0,2\s*mm, okres 12:15–12:30$/);
  });

  it('renders negative zero measurements as plain zero', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          current: {
            temperature_2m: -0,
            apparent_temperature: -0,
            precipitation: -0,
            wind_speed_10m: -0,
            weather_code: 0,
            is_day: 1,
          },
        }),
      ),
    );

    const { container } = render(<App />);

    expect(await screen.findByText('Bezchmurnie')).toBeInTheDocument();
    expectWeatherIconMeaning(
      container.querySelector('.current-column .weather-icon'),
      'clear',
      true,
    );
    expectMainTemperature('0');
    expectMeasurement('Odczuwalna', /^0° Celsjusza$/);
    expectMeasurement('Opady', /^0\s*mm, okres 12:15–12:30$/);
    expectMeasurement('Wiatr', /^0\s*km\/h$/);
    expect(screen.queryByText('-0')).not.toBeInTheDocument();
  });

  it('keeps a valid core visible when every supplementary value is unavailable', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          current: {
            apparent_temperature: null,
            precipitation: null,
            wind_speed_10m: -1,
            weather_code: 4,
            is_day: 3,
          },
          currentUnits: {
            apparent_temperature: '°F',
            precipitation: 'inch',
            wind_speed_10m: 'm/s',
            weather_code: '',
          },
        }),
      ),
    );

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expectMainTemperature('2,4');
    expect(screen.getByText('Brak opisu pogody')).toBeInTheDocument();
    expectMeasurement('Odczuwalna', /^Brak danych$/);
    expectMeasurement('Opady', /^Brak danych, okres 12:15–12:30$/);
    expectMeasurement('Wiatr', /^Brak danych$/);
    expect(screen.getAllByText('Brak danych')).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('Część odczytu jest niedostępna');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'partial');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText(OBSERVED_LABEL)).toBeInTheDocument();
    expect(screen.queryByText('mm')).not.toBeInTheDocument();
    expect(screen.queryByText('km/h')).not.toBeInTheDocument();
    const currentColumn = document.querySelector('.current-column');
    expect(currentColumn).not.toBeNull();
    expect(
      within(currentColumn as HTMLElement).queryByText(/opis dotyczy/),
    ).not.toBeInTheDocument();
  });

  it('renders the Polish condition as text next to a decorative icon', async () => {
    stubFetch(async () => createResponse(weatherPayload()));

    const { container } = render(<App />);

    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();
    const description = screen.getByText('Słaby deszcz');
    expect(description).not.toHaveAttribute('aria-hidden');
    expect(description.closest('p')).not.toHaveAttribute('aria-hidden');

    const icon = container.querySelector('svg.weather-icon');
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveAttribute('focusable', 'false');
    expect(icon?.textContent).toBe('');
    expect(icon?.querySelector('title')).toBeNull();
    expectWeatherIconMeaning(icon, 'rain', true);
  });

  it('renders a neutral icon with valid condition text when day/night is unavailable', async () => {
    stubFetch(async () =>
      createResponse(weatherPayload({ current: { weather_code: 2, is_day: 3 } })),
    );

    const { container } = render(<App />);

    expect(await screen.findByText('Częściowe zachmurzenie')).toBeInTheDocument();
    const icon = container.querySelector('svg.weather-icon');
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expectWeatherIconMeaning(icon, 'partly-cloudy', null);
    expect(screen.queryByText('Bezchmurnie')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('shows no condition icon or clear-sky wording when the weather code is unavailable', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          current: { weather_code: 4 },
          currentUnits: { weather_code: '' },
        }),
      ),
    );

    const { container } = render(<App />);

    expect(await screen.findByText('Brak opisu pogody')).toBeInTheDocument();
    expect(container.querySelector('svg.weather-icon')).toBeNull();
    expect(screen.queryByText('Bezchmurnie')).not.toBeInTheDocument();
  });

  it('shows an honest unavailable state for invalid data and recovers on retry', async () => {
    const { fetchMock } = stubFetch(async (_input, _init, callCount) =>
      callCount === 1
        ? createResponse(weatherPayload({ current: { temperature_2m: null } }))
        : createResponse(weatherPayload()),
    );

    render(<App />);

    expect(await screen.findByText('Nie udało się pobrać danych')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Nie udało się potwierdzić poprawności danych z Open-Meteo',
    );
    expect(screen.queryByText('°C')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Brak aktualnych danych');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'error');

    await userEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'fresh');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('announces one status message next to the failure detail for an HTTP error', async () => {
    stubFetch(async () => createResponse(null, { status: 503 }));

    render(<App />);

    expect(await screen.findByText('Nie udało się pobrać danych')).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent('HTTP 503');
    expect(screen.getByRole('status')).toHaveTextContent('Brak aktualnych danych');
    expect(screen.getByRole('status')).not.toHaveTextContent('Open-Meteo');
    const refreshButton = screen.getByRole('button', { name: 'Odśwież dane' });
    expect(refreshButton).toHaveAttribute('aria-disabled', 'false');
    expect(refreshButton).toHaveAttribute('aria-busy', 'false');
  });

  it('explains data, time scopes, freshness and privacy concisely for residents', async () => {
    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    await userEvent.click(screen.getByText('O danych'));
    const body = document.querySelector('.about-body');
    expect(body).not.toBeNull();
    expect(
      [...(body as HTMLElement).querySelectorAll('h3')].map((heading) => heading.textContent),
    ).toEqual([
      'Skąd znamy pogodę?',
      'Skąd znamy jakość powietrza?',
      'Ostrzeżenia IMGW',
      'Jak czytać godziny?',
      'Jak świeże są dane?',
      'Prywatność',
    ]);

    const wordCount = ((body as HTMLElement).textContent ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    expect(wordCount).toBeGreaterThanOrEqual(120);
    // The bottom section now also carries the source explanations moved out
    // of the weather/air/warning sections, so the conciseness bound grows
    // with that consolidation rather than disappearing.
    expect(wordCount).toBeLessThanOrEqual(300);

    expect(body).toHaveTextContent('centrum Bielska-Białej');
    expect(body).toHaveTextContent(/nie służy do oceny bezpieczeństwa w górach/i);
    expect(body).toHaveTextContent(
      'Opis na jutro to możliwa pogoda w ciągu dnia (najbardziej znaczący warunek), a nie pogoda całodobowa',
    );
    expect(body).toHaveTextContent('20–21');
    expect(body).toHaveTextContent(
      'pogoda opadowa, szansa, suma opadów i porywy dotyczą całej godziny, także części, która już minęła',
    );
    expect(body).toHaveTextContent(
      'Temperatura, wiatr i odczuwalna oraz pogoda bez opadów (mgła, zachmurzenie, słońce) dotyczą godziny na końcu przedziału, czyli 21:00',
    );
    expect(body).toHaveTextContent('starsze niż 30 minut');
    expect(body).toHaveTextContent('czasu w Polsce');
    expect(body).toHaveTextContent(
      'Przycisk „Odśwież dane” sprawdza pogodę, jakość powietrza i ostrzeżenia IMGW.',
    );
    expect(body).toHaveTextContent('adres IP');
    expect(body).toHaveTextContent('niezależni administratorzy');
    expect(body).toHaveTextContent('tylko wybrany motyw');
    expect(body).toHaveTextContent('CAMS');
    expect(body).toHaveTextContent('EAQI');
    expect(body).toHaveTextContent('nie polski indeks GIOŚ');
    expect(body).toHaveTextContent('w sekcji jakości powietrza, pod „Źródła i pomiary GIOŚ”');
    expect(body).toHaveTextContent('TERYT 2461');
    expect(body).toHaveTextContent('Ostrzeżenia obejmują obszar administracyjny i góry');
    expect(body).toHaveTextContent(
      'pełna treść, terminy i prawdopodobieństwo są zawsze dostępne w szczegółach',
    );
    expect(body).not.toHaveTextContent(/49,82|19,04|siatk|bbcast:appearance|po lewej|po prawej/);
    expect(screen.getByRole('link', { name: 'Open-Meteo' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toBeVisible();
  });
});
