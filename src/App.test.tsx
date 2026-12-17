import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { expectMeasurement } from './test/dom';
import { createResponse, stubFetch } from './test/http';
import { FIXED_NOW_MS as NOW_MS, weatherPayload } from './test/weatherFixtures';

const OBSERVED_LABEL = '15 stycznia 2026, 12:30';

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
    expect(screen.getByRole('status')).toHaveTextContent('Aktualny odczyt');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'fresh');
    expect(screen.getByRole('heading', { level: 1, name: 'BBcast' })).toBeInTheDocument();
    expect(screen.getByText('Bielsko-Biała', { exact: true })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open-Meteo' })).toHaveAttribute(
      'href',
      'https://open-meteo.com/',
    );
    expect(
      screen.getByText(/Wybrany motyw zapisujemy tylko w Twojej przeglądarce\./),
    ).toBeInTheDocument();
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
    expectMeasurement('Odczuwalna', /^-1,2\s*°C$/);
    expectMeasurement('Wiatr', /^12,6\s*km\/h$/);
    const condition = screen.getByText('Słaby deszcz').closest('.condition-line');
    expect(condition).not.toBeNull();
    expect(condition).toHaveTextContent(/^11:30–12:30·Słaby deszcz·Opady: 0,2\s*mm$/);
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

    render(<App />);

    expect(await screen.findByText('Bezchmurnie')).toBeInTheDocument();
    expectMainTemperature('0');
    expectMeasurement('Odczuwalna', /^0\s*°C$/);
    expectMeasurement('Opady', /^0\s*mm\s*12:15–12:30$/);
    expectMeasurement('Wiatr', /^0\s*km\/h$/);
    expect(screen.queryByText('Brak danych')).not.toBeInTheDocument();
    expect(screen.queryByText('Brak opisu pogody')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Aktualny odczyt');
  });

  it('shows the exact validated reporting period beside a precipitation condition', async () => {
    stubFetch(async () => createResponse(weatherPayload()));

    const { container } = render(<App />);

    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();
    // Anchored to the 12:30 Warsaw source timestamp and its 15-minute
    // provider interval, not to the 12:35 browser clock.
    const line = container.querySelector('.condition-line');
    expect(line).toHaveTextContent('12:15–12:30');
    expect(line).toHaveTextContent('Słaby deszcz');
    expect(line).toHaveTextContent('0,2 mm');
    expect(
      screen.getByText(/opis i suma opadów dotyczą okresu 12:15–12:30 przed odczytem/),
    ).toBeInTheDocument();
    expect(screen.queryByText('12:20–12:35')).not.toBeInTheDocument();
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
    expect(screen.getByText('11:30–12:30')).toBeInTheDocument();
    expect(screen.queryByText('12:15–12:30')).not.toBeInTheDocument();
    expect(screen.getByText('Słabe opady śniegu').closest('.condition-line')).toHaveTextContent(
      /11:30–12:30·Słabe opady śniegu·Opady: 1,2\s*mm/,
    );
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
    expect(screen.getByText('23:55–00:10')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Aktualny odczyt');
  });

  it('falls back to an honest scope and keeps the amount when the interval is unavailable', async () => {
    stubFetch(async () =>
      createResponse(weatherPayload({ current: { interval: 0 } })),
    );

    render(<App />);

    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();
    expect(screen.getByText('w poprzednim okresie')).toBeInTheDocument();
    expect(screen.getByText('Długość okresu nieznana')).toBeInTheDocument();
    expect(
      screen.getByText(/opis dotyczy okresu poprzedzającego odczyt/),
    ).toBeInTheDocument();
    expect(screen.getByText('Słaby deszcz').closest('.condition-line')).toHaveTextContent(
      /w poprzednim okresie·Słaby deszcz·Opady: 0,2\s*mm·Długość okresu nieznana/,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Część odczytu jest niedostępna');
  });

  it('names a full-day reporting interval instead of repeating the same clock time', async () => {
    stubFetch(async () =>
      createResponse(weatherPayload({ current: { interval: 86_400 } })),
    );

    render(<App />);

    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();
    expect(screen.getByText('24 godz. przed odczytem')).toBeInTheDocument();
    expect(screen.queryByText('12:30–12:30 przed odczytem')).not.toBeInTheDocument();
    expect(screen.getByText('Słaby deszcz').closest('.condition-line')).toHaveTextContent(
      /24 godz\. przed odczytem·Słaby deszcz·Opady: 0,2\s*mm/,
    );
  });

  it('keeps the reporting period visible when the precipitation sum is unavailable', async () => {
    stubFetch(async () =>
      createResponse(weatherPayload({ current: { precipitation: null } })),
    );

    render(<App />);

    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();
    // The validated interval survives independently of the missing sum.
    const line = screen.getByText('Słaby deszcz').closest('.condition-line');
    expect(line).toHaveTextContent(/12:15–12:30·Słaby deszcz·Opady: Brak danych/);
    expect(screen.getByRole('status')).toHaveTextContent('Część odczytu jest niedostępna');
  });

  it('keeps instant cloud and fog conditions free of a reporting period scope', async () => {
    stubFetch(async () =>
      createResponse(weatherPayload({ current: { weather_code: 45 } })),
    );

    const { container } = render(<App />);

    expect(await screen.findByText('Mgła')).toBeInTheDocument();
    expect(container.querySelector('.condition-scope')).toBeNull();
    expect(container.querySelector('.condition-line')).toBeNull();
    expect(screen.queryByText(/przed odczytem/)).not.toBeInTheDocument();
    // The amount window note is independent of the condition scope.
    expectMeasurement('Opady', /^0,2\s*mm\s*12:15–12:30$/);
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

    render(<App />);

    expect(await screen.findByText('Bezchmurnie')).toBeInTheDocument();
    expectMainTemperature('0');
    expectMeasurement('Odczuwalna', /^0\s*°C$/);
    expectMeasurement('Opady', /^0\s*mm\s*12:15–12:30$/);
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
    expectMeasurement('Opady', /^Brak danych\s*12:15–12:30$/);
    expectMeasurement('Wiatr', /^Brak danych$/);
    expect(screen.getAllByText('Brak danych')).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('Część odczytu jest niedostępna');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'partial');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText(OBSERVED_LABEL)).toBeInTheDocument();
    expect(screen.queryByText('mm')).not.toBeInTheDocument();
    expect(screen.queryByText('km/h')).not.toBeInTheDocument();
    expect(screen.queryByText(/przed odczytem/)).not.toBeInTheDocument();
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
  });

  it('renders a neutral icon with valid condition text when day/night is unavailable', async () => {
    stubFetch(async () =>
      createResponse(weatherPayload({ current: { weather_code: 61, is_day: 3 } })),
    );

    const { container } = render(<App />);

    expect(await screen.findByText('Słaby deszcz')).toBeInTheDocument();
    const icon = container.querySelector('svg.weather-icon');
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon?.childElementCount).toBeGreaterThan(0);
    expect(screen.queryByText('Bezchmurnie')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Aktualny odczyt');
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

    await userEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Aktualny odczyt');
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
    expect(screen.getByRole('button', { name: 'Odśwież' })).toBeEnabled();
  });

  it('explains the outlook and gap markers without promising summary completeness', async () => {
    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const section = screen
      .getByRole('heading', { name: 'Jak czytać prognozę?' })
      .closest('section');
    expect(section).not.toBeNull();

    // Instant values, preceding-hour values and the probability definition
    // keep their precise scopes.
    expect(section).toHaveTextContent('prędkość wiatru dotyczą podanej godziny');
    expect(section).toHaveTextContent('czyli godziny poprzedzającej podaną godzinę');
    expect(section).toHaveTextContent('spadnie ponad 0,1 mm');
    expect(section).toHaveTextContent('nie jest intensywnością ani gwarancją');

    // The outlook names selected changes and defers precipitation detail to
    // the hourly rows instead of claiming to cover every interval.
    expect(section).toHaveTextContent('wskazuje wybrane zmiany pogody');
    expect(section).toHaveTextContent(
      'Szczegółowe informacje o opadach znajdziesz w prognozie godzinowej.',
    );
    expect(section).toHaveTextContent('brakujące wpisy godzinowe');
    expect(section).not.toHaveTextContent('nie pomija');
  });
});
