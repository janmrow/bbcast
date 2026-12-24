import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HourlyForecast } from './HourlyForecast';
import { expectWeatherIconMeaning } from './test/dom';
import type { HourlyForecast as HourlyForecastPoint } from './weather/types';

const NOW_MS = Date.UTC(2026, 0, 15, 11, 35); // 12:35 Warsaw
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
  // The collapsed row shows only the compact interval; the endpoint clock is
  // in the endpoint detail heading (and the accessible summary). DST
  // qualifiers and day markers are asserted separately where they matter.
  const time =
    row.querySelector(
      '.forecast-detail-group:last-child .forecast-detail-heading time',
    )?.textContent ?? '';
  return /^\d{2}:\d{2}/.exec(time)?.[0] ?? '';
}

function rowRange(row: HTMLElement): HTMLElement {
  // The full, unambiguous range ("Godzina 12:00–13:00") is carried by the
  // summary's accessible text and the expanded details; the visible cell is
  // the compact form, asserted via .forecast-range-compact where relevant.
  return summaryOf(row);
}

function summaryOf(row: HTMLElement): HTMLElement {
  const summary = row.querySelector('.forecast-summary');
  if (!(summary instanceof HTMLElement)) {
    throw new Error('Missing forecast summary');
  }
  return summary;
}

function detailsOf(row: HTMLElement): HTMLDetailsElement {
  const details = row.querySelector('details.forecast-row');
  if (!(details instanceof HTMLDetailsElement)) {
    throw new Error('Missing forecast details element');
  }
  return details;
}

function detailValue(row: HTMLElement, label: string): string {
  const fact = [...row.querySelectorAll('.forecast-detail-fact')].find(
    (element) => element.querySelector('dt')?.textContent === label,
  );
  if (fact === undefined) {
    throw new Error(`Missing detail fact: ${label}`);
  }
  return fact.querySelector('dd')?.textContent ?? '';
}

function forecastRows(): HTMLElement[] {
  return [...document.querySelectorAll('.forecast-item')] as HTMLElement[];
}

describe('HourlyForecast', () => {
  it('renders up to six upcoming points with shared headers, compact comparison and full details', () => {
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
        isDay: false,
      }),
    ]);

    expect(
      screen.getByRole('heading', { level: 2, name: 'Najbliższe godziny' }),
    ).toBeInTheDocument();
    const headers = document.querySelector('.forecast-column-head');
    expect(headers).toHaveTextContent('Godzina');
    expect(headers).toHaveTextContent('Pogoda');
    expect(headers).toHaveTextContent('Szansa opadów');
    expect(headers).toHaveTextContent('Temp. na koniec');

    const rows = forecastRows();
    expect(rows).toHaveLength(6);
    expect(rowTime(rows[0])).toBe('13:00');
    expect(rows.map(rowTime)).not.toContain('12:00');
    expect(screen.queryByText('99')).not.toBeInTheDocument();

    const first = rows[0];
    const firstSummary = summaryOf(first);
    expect(rowRange(first)).toHaveTextContent('Godzina 12:00–13:00');
    expect(first.querySelector('.forecast-range-compact')).toHaveTextContent('12–13');
    expect(firstSummary).toHaveTextContent('Szansa opadów wynosi 40%');
    expect(first.querySelector('.forecast-probability-value')).toHaveTextContent(
      /^40%$/,
    );
    expect(firstSummary).toHaveTextContent('o godzinie 13:00');
    expect(firstSummary).toHaveTextContent('-2 stopni Celsjusza');
    expect(firstSummary).not.toHaveTextContent('W trakcie');
    expect(firstSummary).not.toHaveTextContent('pełna godzina');
    expect(first).not.toHaveAttribute('open');
    // The condition is a primary cell now, not a second-line note, and the
    // interval is not repeated inside the condition text.
    expect(first.querySelector('.forecast-condition-cell')).toHaveTextContent(
      'Słabe opady śniegu',
    );
    expect(first.querySelector('.forecast-condition-cell')).not.toHaveTextContent(
      '12:00',
    );
    expect(first.querySelector('.forecast-note')).toBeNull();

    // Expanded details stay in one group; instant details in the other.
    expect(detailsOf(first).open).toBe(false);
    fireEvent.click(summaryOf(first));
    expect(detailsOf(first).open).toBe(true);
    expect(first.querySelector('.forecast-detail-heading')).toHaveTextContent(
      '12:00–13:00',
    );
    expect(first.querySelector('.forecast-detail-heading')).not.toHaveTextContent(
      'pełna godzina',
    );
    expect(
      first.querySelector('.forecast-detail-group:first-child .forecast-detail-ongoing'),
    ).toHaveTextContent(
      'Szansa opadów, ich suma i porywy dotyczą całej godziny, także czasu, który już minął.',
    );
    expect(
      first.querySelector('.forecast-detail-group:last-child .forecast-detail-ongoing'),
    ).toBeNull();
    expect(
      first.querySelector(
        '.forecast-detail-group:first-child .forecast-detail-heading',
      )?.querySelector('time[datetime="2026-01-15T11:00:00.000Z"]'),
    ).not.toBeNull();
    expect(
      first.querySelector(
        '.forecast-detail-group:first-child .forecast-detail-heading',
      )?.querySelector('time[datetime="2026-01-15T12:00:00.000Z"]'),
    ).not.toBeNull();
    expect(first.querySelector('.forecast-detail-condition')).toHaveTextContent(
      'Słabe opady śniegu',
    );
    expect(detailValue(first, 'Szansa opadów')).toBe('40%');
    expect(detailValue(first, 'Suma opadów')).toBe('0,4 mm');
    expect(detailValue(first, 'Porywy do')).toBe('28 km/h');
    expect(detailValue(first, 'Temperatura')).toBe('-2 °C');
    expect(detailValue(first, 'Odczuwalna')).toBe('-5,5 °C');
    expect(detailValue(first, 'Wiatr')).toBe('18 km/h');
    expect(
      first.querySelector(
        '.forecast-detail-group:last-child .forecast-detail-heading',
      )?.querySelector('time[datetime="2026-01-15T12:00:00.000Z"]'),
    ).not.toBeNull();

    // One meaningful icon per row, in the condition cell; there is no second
    // icon slot in the probability or endpoint cells.
    expect(
      first.querySelector('.forecast-condition-cell .weather-icon--compact'),
    ).not.toBeNull();
    expect(
      first.querySelectorAll('.forecast-summary .weather-icon--compact'),
    ).toHaveLength(1);
    expect(first.querySelector('.forecast-endpoint-cell')).not.toHaveTextContent(
      'Słabe opady śniegu',
    );

    expect(rowRange(rows[1])).toHaveTextContent('13:00–14:00');
    expect(rows[1].querySelector('.forecast-condition-cell')).toHaveTextContent(
      'Umiarkowane opady śniegu',
    );
    expect(rows[1].querySelector('.forecast-note')).toBeNull();
    fireEvent.click(summaryOf(rows[1]));
    expect(detailsOf(rows[1]).open).toBe(true);
    expect(rows[1].querySelector('.forecast-detail-ongoing')).toBeNull();

    // Cloud and clear conditions are instant conditions: in the expanded
    // details they appear in the endpoint group, while the collapsed row
    // shows the same single condition icon in its condition cell.
    fireEvent.click(summaryOf(rows[3]));
    expect(detailsOf(rows[3]).open).toBe(true);
    expect(rows[3].querySelector('.forecast-detail-condition')).toHaveTextContent(
      'Pochmurno',
    );
    expect(
      rows[3].querySelector('.forecast-condition-cell .weather-icon--compact'),
    ).not.toBeNull();
    expect(
      rows[3].querySelectorAll('.forecast-summary .weather-icon--compact'),
    ).toHaveLength(1);
    fireEvent.click(summaryOf(rows[4]));
    expect(detailsOf(rows[4]).open).toBe(true);
    expect(detailValue(rows[4], 'Temperatura')).toBe('-1 °C');
    expect(rows[4].querySelector('.forecast-detail-condition')).toHaveTextContent(
      'Częściowe zachmurzenie',
    );
    fireEvent.click(summaryOf(rows[5]));
    expect(detailsOf(rows[5]).open).toBe(true);
    expect(rows[5].querySelector('.forecast-detail-condition')).toHaveTextContent(
      'Bezchmurnie',
    );

    const summaryIcons = document.querySelectorAll(
      '.forecast-summary .weather-icon--compact',
    );
    expect(summaryIcons).toHaveLength(6);
    for (const icon of summaryIcons) {
      expect(icon).toHaveAttribute('aria-hidden', 'true');
      expect(icon).toHaveAttribute('focusable', 'false');
    }
    expectWeatherIconMeaning(
      rows[0].querySelector('.forecast-condition-cell .weather-icon--compact'),
      'snow',
      true,
    );
    expectWeatherIconMeaning(
      rows[1].querySelector('.forecast-condition-cell .weather-icon--compact'),
      'snow',
      true,
    );
    expectWeatherIconMeaning(
      rows[2].querySelector('.forecast-condition-cell .weather-icon--compact'),
      'rain',
      true,
    );
    expectWeatherIconMeaning(
      rows[3].querySelector('.forecast-condition-cell .weather-icon--compact'),
      'cloudy',
      true,
    );
    expectWeatherIconMeaning(
      rows[4].querySelector('.forecast-condition-cell .weather-icon--compact'),
      'partly-cloudy',
      true,
    );
    expectWeatherIconMeaning(
      rows[5].querySelector('.forecast-condition-cell .weather-icon--compact'),
      'clear',
      false,
    );

    // Representative expanded-detail icons keep their semantic family,
    // day/night association and group placement: precipitation in the interval
    // group, a clear night crescent in the endpoint group.
    const firstGroups = first.querySelectorAll('.forecast-detail-group');
    expect(firstGroups).toHaveLength(2);
    expect(
      firstGroups[0].querySelectorAll('.forecast-detail-condition .weather-icon--compact'),
    ).toHaveLength(1);
    expectWeatherIconMeaning(
      firstGroups[0].querySelector(
        '.forecast-detail-condition .weather-icon--compact',
      ),
      'snow',
      true,
    );
    expect(
      firstGroups[1].querySelectorAll('.forecast-detail-condition .weather-icon--compact'),
    ).toHaveLength(0);

    const lastRow = rows[5];
    const lastGroups = lastRow.querySelectorAll('.forecast-detail-group');
    expect(lastGroups).toHaveLength(2);
    expect(
      lastGroups[0].querySelectorAll('.forecast-detail-condition .weather-icon--compact'),
    ).toHaveLength(0);
    expect(
      lastGroups[1].querySelectorAll('.forecast-detail-condition .weather-icon--compact'),
    ).toHaveLength(1);
    expectWeatherIconMeaning(
      lastGroups[1].querySelector(
        '.forecast-detail-condition .weather-icon--compact',
      ),
      'clear',
      false,
    );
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

    const rows = forecastRows();
    const first = rows[0];
    expect(
      first.querySelector('.forecast-probability-cell .forecast-probability-value'),
    ).toHaveTextContent(/^0%$/);
    expect(
      first.querySelector('.forecast-endpoint-cell .forecast-temperature'),
    ).toHaveTextContent(/^0°$/);
    // A missing weather code is the condition cell itself, with no icon and
    // no second-line note inventing a condition.
    expect(first.querySelector('.forecast-condition-label--unavailable')).toHaveTextContent(
      'Brak opisu pogody',
    );
    expect(first.querySelector('.forecast-note')).toBeNull();
    expect(
      first.querySelector('.forecast-summary .weather-icon--compact'),
    ).toBeNull();
    fireEvent.click(summaryOf(first));
    expect(detailsOf(first).open).toBe(true);
    expect(detailValue(first, 'Temperatura')).toBe('0 °C');
    expect(detailValue(first, 'Odczuwalna')).toBe('Brak danych');
    expect(detailValue(first, 'Wiatr')).toBe('Brak danych');
    expect(detailValue(first, 'Szansa opadów')).toBe('0%');
    expect(detailValue(first, 'Suma opadów')).toBe('0 mm');
    expect(detailValue(first, 'Porywy do')).toBe('Brak danych');
    expect(first.querySelector('.forecast-detail-condition')).toHaveTextContent(
      'Brak danych',
    );
    expect(within(first).queryByText('Bezchmurnie')).not.toBeInTheDocument();

    const second = rows[1];
    expect(
      second.querySelector('.forecast-probability-cell .forecast-probability-value'),
    ).toHaveTextContent(/^Brak danych$/);
    expect(
      second.querySelector('.forecast-endpoint-cell .forecast-temperature'),
    ).toHaveTextContent(/^Brak danych$/);
    expect(second.querySelector('.forecast-summary')).toHaveTextContent(
      'Słabe opady śniegu',
    );
    fireEvent.click(summaryOf(second));
    expect(detailsOf(second).open).toBe(true);
    expect(detailValue(second, 'Temperatura')).toBe('Brak danych');
    expect(detailValue(second, 'Odczuwalna')).toBe('-4 °C');
    expect(detailValue(second, 'Wiatr')).toBe('12 km/h');
    expect(detailValue(second, 'Szansa opadów')).toBe('Brak danych');
    expect(detailValue(second, 'Suma opadów')).toBe('Brak danych');
    expect(detailValue(second, 'Porywy do')).toBe('35 km/h');
    expect(second.querySelector('.forecast-detail-condition')).toHaveTextContent(
      'Słabe opady śniegu',
    );
    expect(document.querySelectorAll('.forecast-summary .weather-icon--compact')).toHaveLength(
      1,
    );
  });

  it('keeps the first upcoming point range explicit without an ongoing note and explains interval scope only in its open details', () => {
    renderForecast([point(HOUR_13_WARSAW), point(HOUR_14_WARSAW)]);

    const rows = forecastRows();
    expect(rowRange(rows[0])).toHaveTextContent('12:00–13:00');
    expect(summaryOf(rows[0])).not.toHaveTextContent('W trakcie');
    expect(summaryOf(rows[0])).not.toHaveTextContent('pełna godzina');
    expect(rows[0].querySelector('.forecast-note')).toBeNull();
    fireEvent.click(summaryOf(rows[0]));
    expect(detailsOf(rows[0]).open).toBe(true);
    expect(rows[0].querySelector('.forecast-detail-ongoing')).toHaveTextContent(
      'Szansa opadów, ich suma i porywy dotyczą całej godziny, także czasu, który już minął.',
    );
    expect(rows[0].querySelector('.forecast-detail-ongoing')).not.toHaveAttribute(
      'aria-hidden',
    );
    expect(rows[1].querySelector('.forecast-note')).toBeNull();
    fireEvent.click(summaryOf(rows[1]));
    expect(detailsOf(rows[1]).open).toBe(true);
    expect(rows[1].querySelector('.forecast-detail-ongoing')).toBeNull();
    expect(document.querySelector('.forecast-detail-heading')).not.toHaveTextContent(
      'pełna godzina',
    );
  });

  it('shows a leading coverage warning before any outlook and clears it at the coverage start', () => {
    const nowBeforeCoverage = HOUR_13_WARSAW * 1000 - 1;
    const { rerender, container } = render(
      <HourlyForecast
        hourly={[point(HOUR_14_WARSAW)]}
        nowMs={nowBeforeCoverage}
        outlook="14:00–15:00 · Temperatura bez większych zmian."
      />,
    );

    const warning = screen.getByText('Brak prognozy godzinowej do 13:00.');
    // The outlook is a plain sentence above the rows, with no redundant
    // "W skrócie: najbliższe zmiany" subheading or extra landmark.
    expect(
      screen.queryByRole('heading', { name: 'W skrócie: najbliższe zmiany' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'W skrócie: najbliższe zmiany' }),
    ).not.toBeInTheDocument();
    const outlook = screen.getByText('14:00–15:00 · Temperatura bez większych zmian.');
    expect(
      warning.compareDocumentPosition(outlook) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByText(/Brak prognozy godzinowej do 14:00/)).not.toBeInTheDocument();
    const rows = forecastRows();
    expect(rowTime(rows[0])).toBe('14:00');
    expect(rowRange(rows[0])).toHaveTextContent('13:00–14:00');
    expect(rows[0].querySelector('.forecast-note')).toBeNull();

    rerender(
      <HourlyForecast
        hourly={[point(HOUR_14_WARSAW)]}
        nowMs={HOUR_13_WARSAW * 1000}
        outlook="14:00–15:00 · Temperatura bez większych zmian."
      />,
    );

    expect(container.querySelector('.forecast-coverage-warning')).toBeNull();
    expect(forecastRows()[0].querySelector('.forecast-note')).toBeNull();
  });

  it('derives a missing previous hour from the fixed preceding-hour contract rather than the previous available row', () => {
    renderForecast([point(HOUR_13_WARSAW), point(HOUR_15_WARSAW)]);

    const rows = forecastRows();
    expect(rows).toHaveLength(2);
    expect(rowRange(rows[0])).toHaveTextContent('12:00–13:00');
    expect(rowRange(rows[1])).toHaveTextContent('14:00–15:00');
    expect(rowRange(rows[1])).not.toHaveTextContent('13:00–14:00');
  });

  it('marks internal missing interval and endpoint values without hiding surrounding forecast rows', () => {
    renderForecast([
      point(HOUR_13_WARSAW, { weatherCode: 61, precipitationProbabilityPercent: 40 }),
      point(HOUR_15_WARSAW),
      point(HOUR_16_WARSAW),
    ]);

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items.map((row) => rowTime(row))).toEqual([
      '13:00',
      '',
      '15:00',
      '16:00',
    ]);
    expect(items[1]).toHaveClass('forecast-gap');
    expect(items[1]).toHaveTextContent(
      'Brak danych za 13:00–14:00 i na godz. 14:00',
    );
    expect(rowRange(items[2])).toHaveTextContent('14:00–15:00');
    expect(items[2]).not.toHaveTextContent('Brak danych');
    expect(items[0]).not.toHaveTextContent('Brak danych');
  });

  it('uses one concise range for consecutive missing points and their missing interval', () => {
    renderForecast([point(HOUR_13_WARSAW), point(HOUR_16_WARSAW)]);

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent(
      'Brak danych za 13:00–15:00 i na godz. 14:00–15:00',
    );
    expect(rows[1]).toHaveClass('forecast-gap');
    expect(rowRange(rows[2])).toHaveTextContent('15:00–16:00');
  });

  it('keeps longer missing hourly gaps compact and bounded', () => {
    renderForecast([point(HOUR_13_WARSAW), point(HOUR_18_WARSAW)]);

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent(
      'Brak danych za 13:00–17:00 i na godz. 14:00–17:00',
    );
    expect(rows[1]).not.toHaveTextContent('15:00');
    expect(rows[1]).not.toHaveTextContent('16:00');
  });

  it('stays compact at three missing entries instead of enumerating or sounding like one interval', () => {
    renderForecast([point(HOUR_13_WARSAW), point(HOUR_17_WARSAW)]);

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent(
      'Brak danych za 13:00–16:00 i na godz. 14:00–16:00',
    );
    expect(rows[1]).toHaveClass('forecast-gap');
    expect(rows[1]).not.toHaveTextContent('15:00');
  });

  it('qualifies a two-entry gap across the spring daylight-saving jump', () => {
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

    renderForecast([point(beforeGap), point(afterGap)], {
      nowMs: Date.UTC(2026, 9, 24, 22, 30),
    });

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

    renderForecast([point(beforeMidnight), point(afterGap)], {
      nowMs: Date.UTC(2026, 0, 15, 20, 30),
    });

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
    expect(detailValue(rows[1], 'Temperatura')).toBe('-3 °C');
    expect(detailValue(rows[1], 'Odczuwalna')).toBe('Brak danych');
    expect(detailValue(rows[1], 'Wiatr')).toBe('Brak danych');
    expect(detailValue(rows[1], 'Szansa opadów')).toBe('Brak danych');
    expect(detailValue(rows[1], 'Suma opadów')).toBe('Brak danych');
    expect(detailValue(rows[1], 'Porywy do')).toBe('Brak danych');
  });

  it('associates the forecast list with a concise accessible description of both scopes', () => {
    renderForecast([point(HOUR_13_WARSAW)]);

    const scopes = document.querySelector('#forecast-scopes');
    expect(scopes).toHaveTextContent(
      'Każdy wiersz podaje przedział godzinowy, pogodę, szansę opadów i temperaturę na koniec przedziału.',
    );
    expect(scopes).toHaveTextContent(
      'Pogoda opadowa i szansa opadów dotyczą całego przedziału, także gdy już się rozpoczął.',
    );
    expect(scopes).toHaveTextContent(
      'Temperatura, wiatr, odczuwalna oraz pogoda bez opadów dotyczą godziny na końcu przedziału.',
    );
    expect(scopes).toHaveTextContent('Rozwiń wiersz, żeby zobaczyć szczegóły.');
    expect(scopes).not.toHaveTextContent(/po lewej|po prawej|drugiej linii/);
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

    const row = forecastRows()[0];
    expect(detailValue(row, 'Temperatura')).toBe('0 °C');
    expect(detailValue(row, 'Odczuwalna')).toBe('0 °C');
    expect(detailValue(row, 'Wiatr')).toBe('0 km/h');
    expect(detailValue(row, 'Szansa opadów')).toBe('0%');
    expect(detailValue(row, 'Suma opadów')).toBe('0 mm');
    expect(detailValue(row, 'Porywy do')).toBe('0 km/h');
    expect(row).not.toHaveTextContent('-0');
  });

  it('shows a scoped unavailable message when forecast data is absent', () => {
    renderForecast(null);

    expect(
      screen.getByRole('heading', { name: 'Najbliższe godziny' }),
    ).toBeInTheDocument();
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

  it('marks every next-day row as Jutro with its endpoint without hiding the full accessible range', () => {
    const nowMs = Date.UTC(2026, 0, 15, 21, 35);
    const latePoint = Date.UTC(2026, 0, 15, 22, 0) / 1000;
    const midnightPoint = Date.UTC(2026, 0, 15, 23, 0) / 1000;
    const earlyPoint = Date.UTC(2026, 0, 16, 0, 0) / 1000;

    renderForecast(
      [point(latePoint), point(midnightPoint), point(earlyPoint)],
      { nowMs },
    );

    const rows = forecastRows();
    expect(rowTime(rows[0])).toBe('23:00');
    expect(rows[0].querySelector('.forecast-note')).toBeNull();
    expect(rows[0].querySelector('.forecast-endpoint-context')).toBeNull();
    expect(rowRange(rows[0])).toHaveTextContent('22:00–23:00');

    expect(rowTime(rows[1])).toBe('00:00');
    expect(rows[1].querySelector('.forecast-endpoint-context')).toHaveTextContent(
      'Jutro',
    );
    expect(rows[1].querySelector('.forecast-endpoint-context')).not.toHaveTextContent(
      '23:00',
    );
    expect(rowRange(rows[1])).toHaveTextContent('23:00–00:00');
    expect(rows[1].querySelector('.forecast-range-compact')).toHaveTextContent(
      '23–00',
    );

    expect(rowTime(rows[2])).toBe('01:00');
    expect(rows[2].querySelector('.forecast-endpoint-context')).toHaveTextContent(
      'Jutro',
    );
    expect(rows[2].querySelector('.forecast-range-compact')).toHaveTextContent(
      '00–01',
    );
  });

  it('shows fog in the condition cell with its endpoint, stated once per scope', () => {
    const nowMs = Date.UTC(2026, 0, 15, 22, 30); // 23:30 Warsaw
    const midnightPoint = Math.floor(Date.UTC(2026, 0, 15, 23, 0) / 1000);

    renderForecast(
      [point(midnightPoint, { weatherCode: 48, temperatureCelsius: -2 })],
      { nowMs },
    );

    const row = forecastRows()[0];
    const context = row.querySelector('.forecast-endpoint-context');
    expect(row.querySelector('.forecast-range-compact')).toHaveTextContent('23–00');
    // Fog is an instant condition, so the collapsed condition cell carries
    // the concise label plus its endpoint time; the endpoint cell carries
    // only the day marker, not a repeated fog label.
    expect(row.querySelector('.forecast-condition-cell')).toHaveTextContent(
      'Mgła osadzająca szadź o 00:00',
    );
    expect(context).toHaveTextContent(/^Jutro$/);
    expect(context).not.toHaveTextContent('00:00');
    expect(row.querySelector('.forecast-note')).toBeNull();
    expect(summaryOf(row)).toHaveAccessibleName(
      /Godzina 23:00–00:00\. Pogoda o godzinie 00:00, jutro: Mgła osadzająca szadź\. Szansa opadów wynosi 20%\. Temperatura o godzinie 00:00, jutro wynosi -2 stopni Celsjusza\./s,
    );
    // Each clause names tomorrow once; the day marker is neither omitted
    // from the fog clause nor duplicated inside it.
    const accessibleText =
      row.querySelector('.forecast-summary .visually-hidden')?.textContent ?? '';
    expect(accessibleText.match(/jutro/g)).toHaveLength(2);
    expect(accessibleText).not.toMatch(/jutro, jutro|jutro jutro/);
    expect(row.querySelector('.forecast-condition-label')?.textContent).toBe(
      'Mgła osadzająca szadź o 00:00',
    );
    expectWeatherIconMeaning(
      row.querySelector('.forecast-condition-cell .weather-icon--compact'),
      'fog',
      true,
    );
  });

  it('keeps repeated autumn local hours and their interval windows distinct across DST', () => {
    const firstRepeatedHour = Date.UTC(2026, 9, 25, 0, 30) / 1000;
    const secondRepeatedHour = Date.UTC(2026, 9, 25, 1, 30) / 1000;

    renderForecast([point(firstRepeatedHour), point(secondRepeatedHour)], {
      nowMs: Date.UTC(2026, 9, 24, 23, 0),
    });

    const rows = forecastRows();
    expect(rowTime(rows[0])).toBe('02:30');
    expect(rowTime(rows[1])).toBe('02:30');
    // Identical clock labels stay distinct through their zone qualifiers in
    // the (unabbreviated) range and accessible summary, not a second note.
    expect(rows[0].querySelector('.forecast-range-compact')).toHaveTextContent(
      'czas letni',
    );
    expect(rows[1].querySelector('.forecast-range-compact')).toHaveTextContent(
      'czas zimowy',
    );
    expect(summaryOf(rows[0])).toHaveAccessibleName(/czas letni/);
    expect(summaryOf(rows[1])).toHaveAccessibleName(/czas zimowy/);
    expect(rowRange(rows[0])).toHaveTextContent('01:30–02:30 (czas letni)');
    expect(rowRange(rows[1])).toHaveTextContent(
      '02:30 (czas letni)–02:30 (czas zimowy)',
    );
    expect(rows[0].querySelector('.forecast-range-compact')).toHaveTextContent(
      '01:30–02:30 (czas letni)',
    );
    expect(rows[1].querySelector('.forecast-range-compact')).toHaveTextContent(
      '02:30 (czas letni)–02:30 (czas zimowy)',
    );
  });

  it('qualifies the precipitation interval across the repeated autumn hour', () => {
    const secondRepeatedHour = Date.UTC(2026, 9, 25, 1, 0) / 1000;

    renderForecast([point(secondRepeatedHour, { weatherCode: 61 })], {
      nowMs: Date.UTC(2026, 9, 24, 23, 15),
    });

    const row = forecastRows()[0];
    expect(rowRange(row)).toHaveTextContent(
      '02:00 (czas letni)–02:00 (czas zimowy)',
    );
    expect(row.querySelector('.forecast-range-compact')).toHaveTextContent(
      '02:00 (czas letni)–02:00 (czas zimowy)',
    );
    fireEvent.click(summaryOf(row));
    expect(detailsOf(row).open).toBe(true);
    expect(row.querySelector('.forecast-detail-heading')).toHaveTextContent(
      '02:00 (czas letni)–02:00 (czas zimowy)',
    );
    expect(row.querySelector('.forecast-detail-condition')).toHaveTextContent(
      'Słaby deszcz',
    );
  });

  it('keeps the spring DST interval explicit', () => {
    const springSkippedHour = Date.UTC(2026, 2, 29, 1, 0) / 1000;

    renderForecast([point(springSkippedHour)], {
      nowMs: Date.UTC(2026, 2, 28, 23, 0),
    });

    const row = forecastRows()[0];
    expect(rowTime(row)).toBe('03:00');
    expect(rowRange(row)).toHaveTextContent('01:00 (czas zimowy)–03:00 (czas letni)');
    expect(row.querySelector('.forecast-range-compact')).toHaveTextContent(
      '01:00 (czas zimowy)–03:00 (czas letni)',
    );
  });

  it('keeps the repeated-hour interval qualified after its twin row expired', () => {
    const firstRepeatedHour = Date.UTC(2026, 9, 25, 0, 0) / 1000;
    const secondRepeatedHour = Date.UTC(2026, 9, 25, 1, 0) / 1000;
    const afterHour = Date.UTC(2026, 9, 25, 2, 0) / 1000;

    renderForecast(
      [point(firstRepeatedHour), point(secondRepeatedHour), point(afterHour)],
      { nowMs: Date.UTC(2026, 9, 25, 0, 30) },
    );

    const rows = forecastRows();
    expect(rows).toHaveLength(2);
    expect(rowTime(rows[0])).toBe('02:00');
    expect(rowRange(rows[0])).toHaveTextContent(
      '02:00 (czas letni)–02:00 (czas zimowy)',
    );
    expect(rows[0].querySelector('.forecast-range-compact')).toHaveTextContent(
      '02:00 (czas letni)–02:00 (czas zimowy)',
    );
    expect(rows[0].querySelector('.forecast-note')).toBeNull();
    expect(rowRange(rows[1])).toHaveTextContent('02:00 (czas zimowy)–03:00');
    expect(rows[1].querySelector('.forecast-range-compact')).toHaveTextContent(
      '02:00 (czas zimowy)–03:00',
    );
  });

  it('keeps a repeated autumn instant qualified when only one row is available', () => {
    const secondRepeatedHour = Date.UTC(2026, 9, 25, 1, 0) / 1000;

    renderForecast([point(secondRepeatedHour)], {
      nowMs: Date.UTC(2026, 9, 25, 0, 30),
    });

    const row = forecastRows()[0];
    expect(rowTime(row)).toBe('02:00');
    expect(summaryOf(row)).toHaveAccessibleName(
      /Temperatura o godzinie 02:00 \(czas zimowy\)/,
    );
    expect(row.querySelector('.forecast-note')).toBeNull();
    expect(rowRange(row)).toHaveTextContent(
      '02:00 (czas letni)–02:00 (czas zimowy)',
    );
    expect(row.querySelector('.forecast-range-compact')).toHaveTextContent(
      '02:00 (czas letni)–02:00 (czas zimowy)',
    );
    fireEvent.click(summaryOf(row));
    expect(detailsOf(row).open).toBe(true);
    expect(
      row.querySelectorAll('.forecast-detail-heading')[1],
    ).toHaveTextContent('O 02:00 (czas zimowy)');
  });

  it('keeps long Polish condition descriptions intact', () => {
    renderForecast([point(HOUR_13_WARSAW, { weatherCode: 56 })]);
    const row = forecastRows()[0];

    expect(document.querySelector('.forecast-summary')).toHaveTextContent(
      'Słaba marznąca mżawka',
    );
    fireEvent.click(summaryOf(row));
    expect(detailsOf(row).open).toBe(true);
    expect(document.querySelector('.forecast-detail-condition')).toHaveTextContent(
      'Słaba marznąca mżawka',
    );
  });

  it('names the uncovered stretch by its next-day midnight start and clears it there', () => {
    const nowLateEveningMs = Date.UTC(2026, 0, 15, 22, 45);
    const firstPointNextDay = Date.UTC(2026, 0, 16, 0, 0) / 1000;
    const coverageStartMs = Date.UTC(2026, 0, 15, 23, 0);
    const { rerender, container } = render(
      <HourlyForecast hourly={[point(firstPointNextDay)]} nowMs={nowLateEveningMs} />,
    );

    const warning = screen.getByText(/Brak prognozy godzinowej/);
    expect(warning).toHaveTextContent(/00:00/);
    expect(warning).not.toHaveTextContent(/01:00/);
    const rows = forecastRows();
    expect(rowRange(rows[0])).toHaveTextContent('00:00–01:00');

    rerender(
      <HourlyForecast hourly={[point(firstPointNextDay)]} nowMs={coverageStartMs} />,
    );

    expect(container.querySelector('.forecast-coverage-warning')).toBeNull();
    expect(forecastRows()).toHaveLength(1);
  });

  it('reads the day reference of the uncovered stretch in natural Polish after "do"', () => {
    const nowLateEveningMs = Date.UTC(2026, 0, 15, 22, 45);
    const firstPointNextDay = Date.UTC(2026, 0, 16, 0, 0) / 1000;
    renderForecast([point(firstPointNextDay)], { nowMs: nowLateEveningMs });

    const warning = screen.getByText(/Brak prognozy godzinowej/);
    expect(warning).toHaveTextContent(/jut/i);
    expect(warning).toHaveTextContent(/00:00/);
    expect(warning).not.toHaveTextContent(/do jutro/);
  });

  it('opens and closes one row in place and allows several rows open for comparison', () => {
    renderForecast([
      point(HOUR_13_WARSAW),
      point(HOUR_14_WARSAW),
      point(HOUR_15_WARSAW),
    ]);

    const rows = forecastRows();
    expect(rows.map((row) => detailsOf(row).open)).toEqual([false, false, false]);

    fireEvent.click(summaryOf(rows[0]));
    expect(detailsOf(rows[0]).open).toBe(true);

    fireEvent.click(summaryOf(rows[2]));
    expect(detailsOf(rows[0]).open).toBe(true);
    expect(detailsOf(rows[2]).open).toBe(true);
    expect(detailsOf(rows[1]).open).toBe(false);

    fireEvent.click(summaryOf(rows[0]));
    expect(detailsOf(rows[0]).open).toBe(false);
    expect(detailsOf(rows[2]).open).toBe(true);
  });

  it('preserves open rows by absolute endpoint across data refresh and earlier-row expiry without transferring details', () => {
    let first = point(HOUR_13_WARSAW);
    const second = point(HOUR_14_WARSAW, { temperatureCelsius: 1 });
    const third = point(HOUR_15_WARSAW, { temperatureCelsius: 3 });
    const { rerender } = renderForecast([first, second, third]);

    let rows = forecastRows();
    fireEvent.click(summaryOf(rows[1]));
    expect(detailsOf(rows[1]).open).toBe(true);

    // A refresh replaces values for the same absolute endpoint; the open
    // details stay on that endpoint and the neighbor stays closed.
    const refreshedSecond = { ...second, temperatureCelsius: 7 };
    const refreshedThird = { ...third, temperatureCelsius: 8 };
    first = { ...first, temperatureCelsius: 5 };
    rerender(
      <HourlyForecast
        hourly={[first, refreshedSecond, refreshedThird]}
        nowMs={NOW_MS}
      />,
    );
    rows = forecastRows();
    const refreshedOpenRow = rows.find(
      (row) => row.querySelector('[data-endpoint]')?.getAttribute('data-endpoint') === String(HOUR_14_WARSAW),
    );
    expect(refreshedOpenRow).toBeDefined();
    expect(detailsOf(refreshedOpenRow as HTMLElement).open).toBe(true);
    expect(detailValue(refreshedOpenRow as HTMLElement, 'Temperatura')).toBe(
      '7 °C',
    );
    expect(detailsOf(rows[2]).open).toBe(false);

    // The earlier row expires; the open later row keeps its endpoint and state.
    rerender(
      <HourlyForecast
        hourly={[refreshedSecond, refreshedThird]}
        nowMs={HOUR_13_WARSAW * 1000}
      />,
    );
    const remaining = forecastRows();
    expect(remaining).toHaveLength(2);
    expect(detailsOf(remaining[0]).open).toBe(true);
    expect(detailValue(remaining[0], 'Temperatura')).toBe('7 °C');
    expect(detailsOf(remaining[1]).open).toBe(false);
  });

  it('moves focus to the next surviving row when a focused row expires, but never steals focus elsewhere', () => {
    const otherButtonLabel = 'Inny element';
    const { rerender } = render(
      <>
        <button type="button">{otherButtonLabel}</button>
        <HourlyForecast
          hourly={[
            point(HOUR_13_WARSAW),
            point(HOUR_14_WARSAW),
            point(HOUR_15_WARSAW),
          ]}
          nowMs={NOW_MS}
        />
      </>,
    );

    let rows = forecastRows();
    summaryOf(rows[0]).focus();
    expect(summaryOf(rows[0])).toHaveFocus();

    rerender(
      <>
        <button type="button">{otherButtonLabel}</button>
        <HourlyForecast
          hourly={[point(HOUR_14_WARSAW), point(HOUR_15_WARSAW)]}
          nowMs={HOUR_13_WARSAW * 1000}
        />
      </>,
    );
    rows = forecastRows();
    expect(rows).toHaveLength(2);
    expect(summaryOf(rows[0])).toHaveFocus();

    const otherButton = screen.getByRole('button', { name: otherButtonLabel });
    otherButton.focus();
    expect(otherButton).toHaveFocus();

    rerender(
      <>
        <button type="button">{otherButtonLabel}</button>
        <HourlyForecast
          hourly={[point(HOUR_15_WARSAW)]}
          nowMs={HOUR_14_WARSAW * 1000}
        />
      </>,
    );
    expect(otherButton).toHaveFocus();
    expect(forecastRows()).toHaveLength(1);
  });

  it('does not recover focus when the user deliberately leaves a summary before its row expires', async () => {
    const { rerender } = renderForecast([
      point(HOUR_13_WARSAW),
      point(HOUR_14_WARSAW),
    ]);

    let rows = forecastRows();
    summaryOf(rows[0]).focus();
    expect(summaryOf(rows[0])).toHaveFocus();
    summaryOf(rows[0]).blur();
    await Promise.resolve();
    expect(document.activeElement).toBe(document.body);

    rerender(
      <HourlyForecast
        hourly={[point(HOUR_14_WARSAW)]}
        nowMs={HOUR_13_WARSAW * 1000}
      />,
    );
    rows = forecastRows();
    expect(rows).toHaveLength(1);
    expect(summaryOf(rows[0])).not.toHaveFocus();
    expect(document.activeElement).toBe(document.body);
  });

  it('moves focus to the previous surviving row when the focused last row disappears, then to the heading when none remain', () => {
    const { rerender } = renderForecast([
      point(HOUR_13_WARSAW),
      point(HOUR_14_WARSAW),
      point(HOUR_15_WARSAW),
    ]);

    let rows = forecastRows();
    summaryOf(rows[2]).focus();
    expect(summaryOf(rows[2])).toHaveFocus();

    rerender(
      <HourlyForecast
        hourly={[point(HOUR_13_WARSAW), point(HOUR_14_WARSAW)]}
        nowMs={NOW_MS}
      />,
    );
    rows = forecastRows();
    expect(rows).toHaveLength(2);
    expect(summaryOf(rows[1])).toHaveFocus();

    rerender(
      <HourlyForecast hourly={[]} nowMs={HOUR_15_WARSAW * 1000} />,
    );
    expect(forecastRows()).toHaveLength(0);
    expect(
      screen.getByRole('heading', { level: 2, name: 'Najbliższe godziny' }),
    ).toHaveFocus();
  });
});
