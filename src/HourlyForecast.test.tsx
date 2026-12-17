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
    apparentTemperatureCelsius: -1,
    windSpeedKmh: 10,
    precipitationProbabilityPercent: 20,
    precipitationMillimetres: 0,
    windGustsKmh: 18,
    weatherCode: 3,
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

function rowTime(row: HTMLElement): string {
  return row.querySelector('.forecast-time time')?.textContent ?? '';
}

function rowRange(row: HTMLElement): HTMLElement {
  const range = row.querySelector('.forecast-range');
  if (!(range instanceof HTMLElement)) {
    throw new Error('Missing forecast range');
  }
  return range;
}

describe('HourlyForecast', () => {
  it('renders up to six upcoming points with instant and preceding-hour values locally associated', () => {
    renderForecast([
      point(HOUR_12_WARSAW, { temperatureCelsius: 99 }),
      point(HOUR_13_WARSAW, {
        temperatureCelsius: -2,
        apparentTemperatureCelsius: -5.5,
        windSpeedKmh: 18,
        weatherCode: 71,
        precipitationProbabilityPercent: 40,
        precipitationMillimetres: 0.4,
        windGustsKmh: 28,
        isDay: true,
      }),
      point(HOUR_14_WARSAW, {
        temperatureCelsius: -1,
        apparentTemperatureCelsius: -4,
        windSpeedKmh: 12,
        weatherCode: 73,
        precipitationProbabilityPercent: 70,
        precipitationMillimetres: 1.2,
        windGustsKmh: 35,
      }),
      point(HOUR_15_WARSAW, {
        temperatureCelsius: 0,
        apparentTemperatureCelsius: -3,
        windSpeedKmh: 9,
        weatherCode: 80,
        precipitationProbabilityPercent: 55,
        precipitationMillimetres: 0,
        windGustsKmh: 30,
      }),
      point(HOUR_16_WARSAW, {
        temperatureCelsius: 0,
        apparentTemperatureCelsius: -2,
        windSpeedKmh: 8,
        weatherCode: 3,
        precipitationProbabilityPercent: 20,
        precipitationMillimetres: 0,
        windGustsKmh: 16,
      }),
      point(HOUR_17_WARSAW, {
        temperatureCelsius: -1,
        apparentTemperatureCelsius: -4,
        windSpeedKmh: 11,
        weatherCode: 2,
        precipitationProbabilityPercent: 0,
        precipitationMillimetres: 0,
        windGustsKmh: 20,
      }),
      point(HOUR_18_WARSAW, {
        temperatureCelsius: -2,
        apparentTemperatureCelsius: -5,
        windSpeedKmh: 7,
        weatherCode: 0,
        precipitationProbabilityPercent: 0,
        precipitationMillimetres: 0,
        windGustsKmh: 14,
      }),
    ]);

    expect(screen.getByRole('heading', { level: 2, name: 'Godzina po godzinie' })).toBeInTheDocument();
    expect(screen.queryByText(/cały podany przedział/)).not.toBeInTheDocument();
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(6);
    expect(rowTime(rows[0])).toBe('13:00');
    expect(rows.map(rowTime)).not.toContain('12:00');
    expect(screen.queryByText('99')).not.toBeInTheDocument();

    const first = rows[0];
    expect(within(first).getByText('Słabe opady śniegu')).toBeInTheDocument();
    expect(first).toHaveTextContent(/Temperatura: -2\s*°C/);
    expect(first).toHaveTextContent(/Odczuwalna:.*-5,5\s*°C/);
    expect(first).toHaveTextContent(/Wiatr:.*18\s*km\/h/);
    expect(first).toHaveTextContent(/Szansa opadów:.*40\s*%/);
    expect(first).toHaveTextContent(/Suma opadów:.*0,4\s*mm/);
    expect(first).toHaveTextContent(/Porywy do:.*28\s*km\/h/);

    // Instant values stay in the "O …" group; probability, sum and gusts
    // belong to the preceding-hour group.
    expect(rowRange(first)).toHaveTextContent('12:00–13:00');
    expect(rowRange(first).querySelector('time[datetime="2026-01-15T11:00:00.000Z"]')).not.toBeNull();
    expect(rowRange(first).querySelector('time[datetime="2026-01-15T12:00:00.000Z"]')).not.toBeNull();
    expect(within(first).getAllByText('13:00')).toHaveLength(2); // row time and interval end
    expect(rowRange(rows[1])).toHaveTextContent('13:00–14:00');
    expect(rowRange(rows[1])).not.toHaveTextContent('w trakcie');

    // Precipitation conditions stay in the interval group, while cloud
    // conditions stay in the instant group.
    const firstIntervalCondition = first.querySelector('.forecast-condition--interval');
    expect(firstIntervalCondition).not.toBeNull();
    expect(firstIntervalCondition).toHaveTextContent('Słabe opady śniegu');
    expect(first.querySelector('.forecast-condition--instant')).toBeNull();
    expect(first.querySelector('.forecast-condition-scope')).toBeNull();
    expect(rows[3].querySelector('.forecast-condition--instant')).not.toBeNull();
    expect(rows[3].querySelector('.forecast-condition--interval')).toBeNull();
    expect(within(rows[3]).getByText('Pochmurno')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Pogoda w poprzedniej godzinie:')).toBeInTheDocument();
    expect(within(rows[3]).getByText('Pogoda o wskazanej godzinie:')).toBeInTheDocument();

    expect(rows[4]).toHaveTextContent(/Temperatura: -1\s*°C/);
    expect(rows[4]).toHaveTextContent(/Szansa opadów:.*0\s*%/);
    expect(within(rows[4]).getByText('Częściowe zachmurzenie')).toBeInTheDocument();
    expect(within(rows[5]).getByText('Bezchmurnie')).toBeInTheDocument();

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
        apparentTemperatureCelsius: null,
        windSpeedKmh: null,
        weatherCode: null,
        precipitationProbabilityPercent: 0,
        precipitationMillimetres: 0,
        windGustsKmh: null,
        isDay: null,
      }),
      point(HOUR_14_WARSAW, {
        temperatureCelsius: null,
        apparentTemperatureCelsius: -4,
        windSpeedKmh: 12,
        weatherCode: 71,
        precipitationProbabilityPercent: null,
        precipitationMillimetres: null,
        windGustsKmh: 35,
      }),
    ]);

    const rows = screen.getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent(/Temperatura: 0\s*°C/);
    expect(rows[0]).toHaveTextContent(/Odczuwalna:.*Brak danych/);
    expect(rows[0]).toHaveTextContent(/Wiatr:.*Brak danych/);
    expect(rows[0]).toHaveTextContent(/Pogoda: Brak danych/);
    expect(rows[0].querySelector('.forecast-condition-scope')).toBeNull();
    expect(rows[0]).toHaveTextContent(/Szansa opadów:.*0\s*%/);
    expect(rows[0]).toHaveTextContent(/Suma opadów:.*0\s*mm/);
    expect(rows[0]).toHaveTextContent(/Porywy do:.*Brak danych/);
    expect(rows[0].querySelector('.forecast-condition--interval')).toBeNull();
    expect(rows[0].querySelector('.forecast-condition--instant')).toHaveTextContent(
      'Brak danych',
    );
    expect(within(rows[0]).queryByText('Bezchmurnie')).not.toBeInTheDocument();

    expect(rows[1]).toHaveTextContent(/Temperatura: Brak danych/);
    expect(rows[1]).toHaveTextContent(/Odczuwalna:.*-4\s*°C/);
    expect(rows[1]).toHaveTextContent(/Wiatr:.*12\s*km\/h/);
    expect(within(rows[1]).getByText('Słabe opady śniegu')).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent(/Szansa opadów:.*Brak danych/);
    expect(rows[1]).toHaveTextContent(/Suma opadów:.*Brak danych/);
    expect(rows[1]).toHaveTextContent(/Porywy do:.*35\s*km\/h/);
    expect(rows[1].querySelector('.forecast-condition--interval')).not.toBeNull();
    expect(rows[1].querySelector('.forecast-condition--instant')).toBeNull();
    expect(document.querySelectorAll('svg.weather-icon--compact')).toHaveLength(1);
  });

  it('keeps the first upcoming point range explicit when its preceding hour is partly elapsed', () => {
    renderForecast([point(HOUR_13_WARSAW), point(HOUR_14_WARSAW)]);

    const rows = screen.getAllByRole('listitem');
    expect(rowRange(rows[0])).toHaveTextContent('12:00–13:00');
    expect(rowRange(rows[0])).toHaveTextContent('w trakcie');
    expect(rowRange(rows[1])).not.toHaveTextContent('w trakcie');
  });

  it('shows the whole-hour marker for a partly elapsed ongoing interval', () => {
    renderForecast([point(HOUR_13_WARSAW), point(HOUR_14_WARSAW)]);

    const rows = screen.getAllByRole('listitem');
    expect(rowRange(rows[0])).toHaveTextContent('12:00–13:00');
    expect(rowRange(rows[0])).toHaveTextContent('w trakcie');
    expect(rowRange(rows[0]).querySelector('.forecast-whole-hour')).toHaveTextContent(
      '· cała godzina',
    );
    expect(rowRange(rows[0]).querySelector('.forecast-ongoing')).not.toHaveAttribute(
      'aria-hidden',
    );
    expect(rowRange(rows[0])).not.toHaveTextContent('Podane wartości dotyczą całej godziny');
    expect(rowRange(rows[0])).not.toHaveTextContent('Część tego okresu już minęła');
    expect(rowRange(rows[1])).not.toHaveTextContent('w trakcie');
  });

  it('shows a leading coverage warning before any outlook and clears it at the coverage start', () => {
    const nowBeforeCoverage = HOUR_13_WARSAW * 1000 - 1;
    const { rerender, container } = render(
      <HourlyForecast
        hourly={[point(HOUR_14_WARSAW)]}
        nowMs={nowBeforeCoverage}
        outlook="Między 14:00 a 15:00 temperatura bez większych zmian."
      />,
    );

    const warning = screen.getByText('Brak prognozy godzinowej do 13:00.');
    const outlook = screen.getByRole('region', { name: 'W najbliższych godzinach' });
    expect(
      warning.compareDocumentPosition(outlook) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByText(/Brak prognozy godzinowej do 14:00/)).not.toBeInTheDocument();
    const rows = screen.getAllByRole('listitem');
    expect(rowTime(rows[0])).toBe('14:00');
    expect(rowRange(rows[0])).toHaveTextContent('13:00–14:00');
    expect(rowRange(rows[0])).not.toHaveTextContent('w trakcie');

    rerender(
      <HourlyForecast
        hourly={[point(HOUR_14_WARSAW)]}
        nowMs={HOUR_13_WARSAW * 1000}
        outlook="Między 14:00 a 15:00 temperatura bez większych zmian."
      />,
    );

    expect(container.querySelector('.forecast-coverage-warning')).toBeNull();
    expect(rowRange(screen.getAllByRole('listitem')[0])).not.toHaveTextContent('w trakcie');
  });

  it('derives a missing previous hour from the fixed preceding-hour contract rather than the previous available row', () => {
    // Only the 14:00 point is available; its range must still be 13:00-14:00.
    renderForecast([point(HOUR_14_WARSAW)]);

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(1);
    expect(rowRange(rows[0])).toHaveTextContent('13:00–14:00');
  });

  it('marks internal missing interval and endpoint values without hiding surrounding forecast rows', () => {
    renderForecast([
      point(HOUR_13_WARSAW, { weatherCode: 61, precipitationProbabilityPercent: 40 }),
      point(HOUR_15_WARSAW),
      point(HOUR_16_WARSAW),
    ]);

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(4);
    expect(rows.map((row) => row.querySelector('.forecast-time time')?.textContent)).toEqual([
      '13:00',
      undefined,
      '15:00',
      '16:00',
    ]);
    expect(rows[1]).toHaveClass('forecast-gap');
    expect(rows[1]).toHaveTextContent(
      'Brak danych za 13:00–14:00 i na godz. 14:00',
    );
    expect(rowRange(rows[2])).toHaveTextContent('14:00–15:00');
    expect(rows[2]).not.toHaveTextContent('Brak danych');
    expect(rows[0]).not.toHaveTextContent('Brak danych');
  });

  it('uses one concise range for consecutive missing points and their missing interval', () => {
    renderForecast([
      point(HOUR_13_WARSAW),
      point(HOUR_16_WARSAW),
    ]);

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent(
      'Brak danych za 13:00–15:00 i na godz. 14:00–15:00',
    );
    expect(rows[1]).toHaveClass('forecast-gap');
    expect(rowRange(rows[2])).toHaveTextContent('15:00–16:00');
  });

  it('keeps longer missing hourly gaps compact and bounded', () => {
    renderForecast([
      point(HOUR_13_WARSAW),
      point(HOUR_18_WARSAW),
    ]);

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent(
      'Brak danych za 13:00–17:00 i na godz. 14:00–17:00',
    );
    expect(rows[1]).not.toHaveTextContent('15:00');
    expect(rows[1]).not.toHaveTextContent('16:00');
  });

  it('stays compact at three missing entries instead of enumerating or sounding like one interval', () => {
    renderForecast([
      point(HOUR_13_WARSAW),
      point(HOUR_17_WARSAW),
    ]);

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent(
      'Brak danych za 13:00–16:00 i na godz. 14:00–16:00',
    );
    expect(rows[1]).toHaveClass('forecast-gap');
    expect(rows[1]).not.toHaveTextContent('15:00');
  });

  it('qualifies a two-entry gap across the spring daylight-saving jump', () => {
    // 2026-03-29: 02:00 CET jumps to 03:00 CEST, so the missing interval
    // spans 00:00 (czas zimowy)–03:00 (czas letni) and the missing point
    // values begin at 01:00 (czas zimowy) and end at 03:00 (czas letni).
    const beforeGap = Date.UTC(2026, 2, 28, 23, 0) / 1000;
    const afterGap = Date.UTC(2026, 2, 29, 2, 0) / 1000;

    renderForecast([point(beforeGap), point(afterGap)], {
      nowMs: Date.UTC(2026, 2, 28, 22, 30),
    });

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent(
      'Brak danych za 00:00 (czas zimowy)–03:00 (czas letni) i na godz. 01:00 (czas zimowy)–03:00 (czas letni)',
    );
  });

  it('qualifies repeated autumn hours in a two-entry gap', () => {
    const firstRepeatedHour = Date.UTC(2026, 9, 25, 0, 0) / 1000;
    const secondRepeatedHour = Date.UTC(2026, 9, 25, 1, 0) / 1000;
    const beforeGap = firstRepeatedHour - 3600;
    const afterGap = secondRepeatedHour + 3600;

    renderForecast(
      [point(beforeGap), point(afterGap)],
      { nowMs: Date.UTC(2026, 9, 24, 22, 30) },
    );

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent(
      'Brak danych za 01:00 (czas letni)–02:00 (czas zimowy) i na godz. 02:00 (czas letni)–02:00 (czas zimowy)',
    );
    expect(rows[1]).not.toHaveTextContent('Brak prognozy na 02:00');
  });

  it('keeps a gap crossing midnight explicit by interval and missing points', () => {
    const beforeMidnight = Date.UTC(2026, 0, 15, 21, 0) / 1000;
    const afterGap = Date.UTC(2026, 0, 16, 0, 0) / 1000;

    renderForecast(
      [point(beforeMidnight), point(afterGap)],
      { nowMs: Date.UTC(2026, 0, 15, 20, 30) },
    );

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent(
      'Brak danych za 22:00–00:00 i na godz. 23:00–00:00',
    );
  });

  it('marks a timestamped row without any useful measurement as a missing period', () => {
    renderForecast([
      point(HOUR_13_WARSAW),
      point(HOUR_14_WARSAW, {
        temperatureCelsius: null,
        apparentTemperatureCelsius: null,
        windSpeedKmh: null,
        precipitationProbabilityPercent: null,
        precipitationMillimetres: null,
        windGustsKmh: null,
        weatherCode: null,
        isDay: null,
      }),
      point(HOUR_15_WARSAW),
      point(HOUR_16_WARSAW),
    ]);

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(4);
    expect(rows.map(rowTime)).toEqual(['13:00', '', '15:00', '16:00']);
    expect(rows[1]).toHaveClass('forecast-gap');
    expect(rows[1]).toHaveTextContent(
      'Brak danych za 13:00–14:00 i na godz. 14:00',
    );
    expect(rowRange(rows[2])).toHaveTextContent('14:00–15:00');
  });

  it('keeps a partially available point as a real row instead of a gap marker', () => {
    renderForecast([
      point(HOUR_13_WARSAW),
      point(HOUR_14_WARSAW, {
        temperatureCelsius: -3,
        apparentTemperatureCelsius: null,
        windSpeedKmh: null,
        precipitationProbabilityPercent: null,
        precipitationMillimetres: null,
        windGustsKmh: null,
        weatherCode: null,
        isDay: null,
      }),
      point(HOUR_15_WARSAW),
    ]);

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[1]).not.toHaveClass('forecast-gap');
    expect(rowTime(rows[1])).toBe('14:00');
    expect(rowRange(rows[1])).toHaveTextContent('13:00–14:00');
    expect(rows[1]).toHaveTextContent(/Temperatura: -3\s*°C/);
    expect(rows[1]).toHaveTextContent(/Szansa opadów:.*Brak danych/);
    expect(rows[1]).toHaveTextContent(/Porywy do:.*Brak danych/);
  });

  it('associates the forecast list with an accessible description of both scopes', () => {
    renderForecast([point(HOUR_13_WARSAW)]);

    const scopes = document.querySelector('#forecast-scopes');
    expect(scopes).toHaveTextContent(
      'Wartości o godzinie podanej po „O” dotyczą tej chwili.',
    );
    expect(scopes).toHaveTextContent(
      'Szansa opadów, suma opadów i porywy dotyczą pełnej podanej godziny, także gdy już się rozpoczęła.',
    );
    expect(screen.getByRole('list')).toHaveAttribute('aria-describedby', 'forecast-scopes');
  });

  it('renders negative zero measurements as plain zero', () => {
    renderForecast([
      point(HOUR_13_WARSAW, {
        temperatureCelsius: -0,
        apparentTemperatureCelsius: -0,
        windSpeedKmh: -0,
        precipitationProbabilityPercent: -0,
        precipitationMillimetres: -0,
        windGustsKmh: -0,
      }),
    ]);

    const rows = screen.getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent(/Temperatura: 0\s*°C/);
    expect(rows[0]).toHaveTextContent(/Odczuwalna:.*0\s*°C/);
    expect(rows[0]).toHaveTextContent(/Wiatr:.*0\s*km\/h/);
    expect(rows[0]).toHaveTextContent(/Szansa opadów:.*0\s*%/);
    expect(rows[0]).toHaveTextContent(/Suma opadów:.*0\s*mm/);
    expect(rows[0]).toHaveTextContent(/Porywy do:.*0\s*km\/h/);
    expect(screen.queryByText('-0')).not.toBeInTheDocument();
  });

  it('shows a scoped unavailable message when forecast data is absent', () => {
    renderForecast(null);

    expect(screen.getByRole('heading', { name: 'Godzina po godzinie' })).toBeInTheDocument();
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
    expect(rowTime(rows[0])).toBe('23:00');
    expect(within(rows[0]).queryByText('Jutro')).not.toBeInTheDocument();
    expect(rowRange(rows[0])).toHaveTextContent('22:00–23:00');

    expect(rowTime(rows[1])).toBe('00:00');
    const visibleMarker = within(rows[1]).getByText('Jutro');
    expect(visibleMarker).toHaveClass('forecast-day');
    expect(rowRange(rows[1])).toHaveTextContent('23:00–00:00');

    expect(rowTime(rows[2])).toBe('01:00');
    const hiddenMarker = within(rows[2]).getByText('Jutro');
    expect(hiddenMarker).toHaveClass('visually-hidden');
    expect(screen.getAllByText('Jutro')).toHaveLength(2);
  });

  it('keeps repeated autumn local hours and their interval windows distinct across DST', () => {
    const firstRepeatedHour = Date.UTC(2026, 9, 25, 0, 30) / 1000;
    const secondRepeatedHour = Date.UTC(2026, 9, 25, 1, 30) / 1000;

    renderForecast([point(firstRepeatedHour), point(secondRepeatedHour)], {
      nowMs: Date.UTC(2026, 9, 24, 23, 0),
    });

    const rows = screen.getAllByRole('listitem');
    expect(rowTime(rows[0])).toBe('02:30');
    expect(rowTime(rows[1])).toBe('02:30');
    expect(within(rows[0]).getByText('czas letni')).toBeInTheDocument();
    expect(within(rows[1]).getByText('czas zimowy')).toBeInTheDocument();
    expect(rowRange(rows[0])).toHaveTextContent('01:30–02:30 (czas letni)');
    expect(rowRange(rows[1])).toHaveTextContent('02:30 (czas letni)–02:30 (czas zimowy)');
  });

  it('qualifies the precipitation interval across the repeated autumn hour', () => {
    const secondRepeatedHour = Date.UTC(2026, 9, 25, 1, 0) / 1000;

    renderForecast([point(secondRepeatedHour, { weatherCode: 61 })], {
      nowMs: Date.UTC(2026, 9, 24, 23, 15),
    });

    expect(document.querySelector('.forecast-condition-scope')).toBeNull();
    const header = document.querySelector('.forecast-interval-header');
    expect(header).not.toBeNull();
    expect(header).toHaveTextContent('02:00 (czas letni)–02:00 (czas zimowy)');
    expect(header?.querySelector('.forecast-condition--interval')).toHaveTextContent(
      'Słaby deszcz',
    );
  });

  it('keeps the spring DST interval explicit', () => {
    const springSkippedHour = Date.UTC(2026, 2, 29, 1, 0) / 1000;

    renderForecast([point(springSkippedHour)], {
      nowMs: Date.UTC(2026, 2, 28, 23, 0),
    });

    const rows = screen.getAllByRole('listitem');
    expect(rowTime(rows[0])).toBe('03:00');
    expect(rowRange(rows[0])).toHaveTextContent('01:00 (czas zimowy)–03:00 (czas letni)');
  });

  it('keeps the repeated-hour interval qualified after its twin row expired', () => {
    // Both "02:00" labels exist in the snapshot, but the first one has
    // already expired; the remaining row's window still spans the repeated
    // local hour and must stay qualified without its twin on screen.
    const firstRepeatedHour = Date.UTC(2026, 9, 25, 0, 0) / 1000;
    const secondRepeatedHour = Date.UTC(2026, 9, 25, 1, 0) / 1000;
    const afterHour = Date.UTC(2026, 9, 25, 2, 0) / 1000;

    renderForecast(
      [point(firstRepeatedHour), point(secondRepeatedHour), point(afterHour)],
      { nowMs: Date.UTC(2026, 9, 25, 0, 30) },
    );

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rowTime(rows[0])).toBe('02:00');
    expect(rows[0].querySelector('.forecast-time .forecast-zone')?.textContent).toBe(
      'czas zimowy',
    );
    expect(rowRange(rows[0])).toHaveTextContent(
      '02:00 (czas letni)–02:00 (czas zimowy)',
    );
    expect(rowRange(rows[0])).toHaveTextContent('w trakcie');
    expect(rowRange(rows[1])).toHaveTextContent('02:00 (czas zimowy)–03:00');
  });

  it('keeps a repeated autumn instant qualified when only one row is available', () => {
    const secondRepeatedHour = Date.UTC(2026, 9, 25, 1, 0) / 1000;

    renderForecast([point(secondRepeatedHour)], {
      nowMs: Date.UTC(2026, 9, 25, 0, 30),
    });

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(1);
    expect(rowTime(rows[0])).toBe('02:00');
    expect(rows[0].querySelector('.forecast-time .forecast-zone')?.textContent).toBe(
      'czas zimowy',
    );
    expect(rowRange(rows[0])).toHaveTextContent(
      '02:00 (czas letni)–02:00 (czas zimowy)',
    );
    expect(rowRange(rows[0])).toHaveTextContent('w trakcie');
  });

  it('keeps long Polish condition descriptions intact', () => {
    renderForecast([point(HOUR_13_WARSAW, { weatherCode: 56 })]);

    expect(screen.getByText('Słaba marznąca mżawka')).toBeInTheDocument();
  });

  it('names the uncovered stretch by its next-day midnight start and clears it there', () => {
    // 23:45 Warsaw on 15 January; the first usable point is 01:00 on 16
    // January, so coverage starts at 00:00 — not at the 01:00 point time.
    const nowLateEveningMs = Date.UTC(2026, 0, 15, 22, 45);
    const firstPointNextDay = Date.UTC(2026, 0, 16, 0, 0) / 1000;
    const coverageStartMs = Date.UTC(2026, 0, 15, 23, 0);
    const { rerender, container } = render(
      <HourlyForecast hourly={[point(firstPointNextDay)]} nowMs={nowLateEveningMs} />,
    );

    const warning = screen.getByText(/Brak prognozy godzinowej/);
    expect(warning).toHaveTextContent(/00:00/);
    expect(warning).not.toHaveTextContent(/01:00/);
    const rows = screen.getAllByRole('listitem');
    expect(rowRange(rows[0])).toHaveTextContent('00:00–01:00');

    rerender(
      <HourlyForecast hourly={[point(firstPointNextDay)]} nowMs={coverageStartMs} />,
    );

    expect(container.querySelector('.forecast-coverage-warning')).toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('reads the day reference of the uncovered stretch in natural Polish after "do"', () => {
    const nowLateEveningMs = Date.UTC(2026, 0, 15, 22, 45);
    const firstPointNextDay = Date.UTC(2026, 0, 16, 0, 0) / 1000;
    renderForecast([point(firstPointNextDay)], { nowMs: nowLateEveningMs });

    const warning = screen.getByText(/Brak prognozy godzinowej/);
    expect(warning).toHaveTextContent(/jut/i);
    expect(warning).toHaveTextContent(/00:00/);
    // After the preposition "do" the day word may not be the adverbial
    // "jutro" ("do jutro, 00:00"); natural Polish uses the genitive "jutra"
    // or places the day after the time ("do 00:00 jutro").
    expect(warning).not.toHaveTextContent(/do jutro/);
  });
});
