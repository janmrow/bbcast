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
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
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
    expectMeasurement('Opady', /^0,2\s*mm\s*Suma z 1 godz\. przed odczytem$/);
    expectMeasurement('Wiatr', /^12,6\s*km\/h$/);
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
    expectMeasurement('Opady', /^0\s*mm\s*Suma z 15 min przed odczytem$/);
    expectMeasurement('Wiatr', /^0\s*km\/h$/);
    expect(screen.queryByText('Brak danych')).not.toBeInTheDocument();
    expect(screen.queryByText('Brak opisu pogody')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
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
    expectMeasurement('Opady', /^Brak danych$/);
    expectMeasurement('Wiatr', /^Brak danych$/);
    expect(screen.getAllByText('Brak danych')).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('Część danych jest niedostępna');
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'partial');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText(OBSERVED_LABEL)).toBeInTheDocument();
    expect(screen.queryByText('mm')).not.toBeInTheDocument();
    expect(screen.queryByText('km/h')).not.toBeInTheDocument();
    expect(screen.queryByText(/Suma z/)).not.toBeInTheDocument();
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
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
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

    await userEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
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
    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeEnabled();
  });
});
