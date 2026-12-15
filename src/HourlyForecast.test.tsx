import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HourlyForecast } from './HourlyForecast';
import type { HourlyForecast as HourlyForecastPoint } from './weather/types';

const NOW_MS = Date.UTC(2026, 0, 15, 11, 35);
const HOUR_12_WARSAW = Date.UTC(2026, 0, 15, 11, 0) / 1000;
const HOUR_13_WARSAW = HOUR_12_WARSAW + 3600;
const HOUR_14_WARSAW = HOUR_13_WARSAW + 3600;
const HOUR_15_WARSAW = HOUR_14_WARSAW + 3600;
const HOUR_16_WARSAW = HOUR_15_WARSAW + 3600;
const HOUR_17_WARSAW = HOUR_16_WARSAW + 3600;
const HOUR_18_WARSAW = HOUR_17_WARSAW + 3600;

function point(
  atUnixSeconds: number,
  overrides: Partial<HourlyForecastPoint> = {},
): HourlyForecastPoint {
  return {
    atUnixSeconds,
    temperatureCelsius: 1,
    weatherCode: 3,
    precipitationProbabilityPercent: 20,
    isDay: true,
    ...overrides,
  };
}

function renderForecast(
  hourly: readonly HourlyForecastPoint[] | null,
  overrides: Partial<{ nowMs: number }> = {},
) {
  return render(<HourlyForecast hourly={hourly} nowMs={overrides.nowMs ?? NOW_MS} />);
}

describe('HourlyForecast', () => {
  it('renders up to six upcoming points with associated time, temperature, condition and probability', () => {
    renderForecast([
      point(HOUR_12_WARSAW, { temperatureCelsius: 99 }),
      point(HOUR_13_WARSAW, {
        temperatureCelsius: -2,
        weatherCode: 71,
        precipitationProbabilityPercent: 40,
        isDay: true,
      }),
      point(HOUR_14_WARSAW, {
        temperatureCelsius: -1,
        weatherCode: 73,
        precipitationProbabilityPercent: 70,
      }),
      point(HOUR_15_WARSAW, {
        temperatureCelsius: 0,
        weatherCode: 80,
        precipitationProbabilityPercent: 55,
      }),
      point(HOUR_16_WARSAW, {
        temperatureCelsius: 0,
        weatherCode: 3,
        precipitationProbabilityPercent: 20,
      }),
      point(HOUR_17_WARSAW, {
        temperatureCelsius: -1,
        weatherCode: 2,
        precipitationProbabilityPercent: 0,
      }),
      point(HOUR_18_WARSAW, {
        temperatureCelsius: -2,
        weatherCode: 0,
        precipitationProbabilityPercent: 0,
      }),
    ]);

    expect(screen.getByRole('heading', { level: 2, name: 'Najbliższe godziny' })).toBeInTheDocument();
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(6);

    expect(within(rows[0]).getByText('13:00')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Słabe opady śniegu')).toBeInTheDocument();
    expect(rows[0]).toHaveTextContent(/Temperatura: -2\s*°C/);
    expect(rows[0]).toHaveTextContent(/Szansa opadów: 40\s*%/);
    expect(within(rows[0]).queryByText('99')).not.toBeInTheDocument();

    expect(rows[1]).toHaveTextContent(/14:00/);
    expect(rows[1]).toHaveTextContent(/Temperatura: -1\s*°C/);
    expect(within(rows[1]).getByText('Umiarkowane opady śniegu')).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent(/Szansa opadów: 70\s*%/);

    expect(rows[4]).toHaveTextContent(/17:00/);
    expect(rows[4]).toHaveTextContent(/Temperatura: -1\s*°C/);
    expect(rows[4]).toHaveTextContent(/Szansa opadów: 0\s*%/);
    expect(within(rows[4]).getByText('Częściowe zachmurzenie')).toBeInTheDocument();
    expect(within(rows[5]).getByText('Bezchmurnie')).toBeInTheDocument();
    expect(screen.queryByText('12:00')).not.toBeInTheDocument();

    const icons = document.querySelectorAll('svg.weather-icon--compact');
    expect(icons).toHaveLength(6);
    for (const icon of icons) {
      expect(icon).toHaveAttribute('aria-hidden', 'true');
      expect(icon).toHaveAttribute('focusable', 'false');
    }
  });

  it('shows honest missing values beside valid fields and keeps zero values visible', () => {
    renderForecast([
      point(HOUR_13_WARSAW, {
        temperatureCelsius: 0,
        weatherCode: null,
        precipitationProbabilityPercent: 0,
        isDay: null,
      }),
      point(HOUR_14_WARSAW, {
        temperatureCelsius: null,
        weatherCode: 71,
        precipitationProbabilityPercent: null,
      }),
    ]);

    const rows = screen.getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent(/Temperatura: 0\s*°C/);
    expect(rows[0]).toHaveTextContent(/Pogoda: Brak danych/);
    expect(rows[0]).toHaveTextContent(/Szansa opadów: 0\s*%/);
    expect(within(rows[0]).queryByText('Bezchmurnie')).not.toBeInTheDocument();
    expect(document.querySelectorAll('svg.weather-icon--compact')).toHaveLength(1);

    expect(rows[1]).toHaveTextContent(/Temperatura: Brak danych/);
    expect(within(rows[1]).getByText('Słabe opady śniegu')).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent(/Szansa opadów: Brak danych/);
  });

  it('explains the preceding-hour probability meaning once near the forecast', () => {
    renderForecast([
      point(HOUR_13_WARSAW, { precipitationProbabilityPercent: 40 }),
      point(HOUR_14_WARSAW, { precipitationProbabilityPercent: 0 }),
    ]);

    expect(
      screen.getAllByText('Szansa opadów dotyczy godziny poprzedzającej podany czas.'),
    ).toHaveLength(1);
    const rows = screen.getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent(/Szansa opadów: 40\s*%/);
    expect(rows[1]).toHaveTextContent(/Szansa opadów: 0\s*%/);
    expect(within(rows[0]).getByText('Szansa')).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows a scoped unavailable message when forecast data is absent', () => {
    renderForecast(null);

    expect(screen.getByRole('heading', { name: 'Najbliższe godziny' })).toBeInTheDocument();
    expect(screen.getByText('Prognoza jest chwilowo niedostępna.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('explains an expired forecast horizon without showing elapsed points', () => {
    renderForecast([point(HOUR_12_WARSAW), point(HOUR_13_WARSAW)], {
      nowMs: HOUR_13_WARSAW * 1000,
    });

    expect(
      screen.getByText(/Czas podanych godzin już minął\. Odśwież dane, aby zobaczyć prognozę/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('marks the first point of the next Warsaw day as Jutro and keeps it for assistive technology on later rows', () => {
    const nowMs = Date.UTC(2026, 0, 15, 21, 35);
    const latePoint = Date.UTC(2026, 0, 15, 22, 0) / 1000;
    const midnightPoint = Date.UTC(2026, 0, 15, 23, 0) / 1000;
    const earlyPoint = Date.UTC(2026, 0, 16, 0, 0) / 1000;

    renderForecast(
      [point(latePoint), point(midnightPoint), point(earlyPoint)],
      { nowMs },
    );

    const rows = screen.getAllByRole('listitem');
    expect(within(rows[0]).getByText('23:00')).toBeInTheDocument();
    expect(within(rows[0]).queryByText('Jutro')).not.toBeInTheDocument();

    expect(within(rows[1]).getByText('00:00')).toBeInTheDocument();
    const visibleMarker = within(rows[1]).getByText('Jutro');
    expect(visibleMarker).toHaveClass('forecast-day');

    expect(within(rows[2]).getByText('01:00')).toBeInTheDocument();
    const hiddenMarker = within(rows[2]).getByText('Jutro');
    expect(hiddenMarker).toHaveClass('visually-hidden');
    expect(screen.getAllByText('Jutro')).toHaveLength(2);
  });

  it('keeps repeated autumn local hours distinct with their time-zone notes', () => {
    const firstRepeatedHour = Date.UTC(2026, 9, 25, 0, 30) / 1000;
    const secondRepeatedHour = Date.UTC(2026, 9, 25, 1, 30) / 1000;

    renderForecast([point(firstRepeatedHour), point(secondRepeatedHour)], {
      nowMs: Date.UTC(2026, 9, 24, 23, 0),
    });

    const rows = screen.getAllByRole('listitem');
    expect(within(rows[0]).getByText('02:30')).toBeInTheDocument();
    expect(within(rows[1]).getByText('02:30')).toBeInTheDocument();
    expect(within(rows[0]).getByText('czas letni')).toBeInTheDocument();
    expect(within(rows[1]).getByText('czas zimowy')).toBeInTheDocument();
  });

  it('keeps long Polish condition descriptions intact', () => {
    renderForecast([point(HOUR_13_WARSAW, { weatherCode: 56 })]);

    expect(screen.getByText('Słaba marznąca mżawka')).toBeInTheDocument();
  });
});
