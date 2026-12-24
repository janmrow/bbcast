import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { expectWeatherIconMeaning } from './test/dom';
import { createResponse, stubFetch } from './test/http';
import {
  FIXED_NOW_MS as NOW_MS,
  OBSERVED_UNIX_SECONDS,
  weatherPayload,
} from './test/weatherFixtures';

const HOUR_12_WARSAW = Math.floor(Date.UTC(2026, 0, 15, 11, 0) / 1000);
const HOUR_13_WARSAW = HOUR_12_WARSAW + 3600;
const HOUR_14_WARSAW = HOUR_13_WARSAW + 3600;
const HOUR_15_WARSAW = HOUR_14_WARSAW + 3600;
const HOUR_16_WARSAW = HOUR_15_WARSAW + 3600;

interface ForecastPoint {
  at: number;
  temperature: number | null;
  code: number | null;
  probability: number | null;
  isDay?: number | null;
  apparentTemperature?: number | null;
  precipitation?: number | null;
  windSpeed?: number | null;
  windGusts?: number | null;
}

function hourlyData(points: readonly ForecastPoint[]): Record<string, unknown> {
  return {
    time: points.map((point) => point.at),
    temperature_2m: points.map((point) => point.temperature),
    apparent_temperature: points.map((point) => point.apparentTemperature ?? null),
    weather_code: points.map((point) => point.code),
    precipitation_probability: points.map((point) => point.probability),
    precipitation: points.map((point) => point.precipitation ?? null),
    wind_speed_10m: points.map((point) => point.windSpeed ?? null),
    wind_gusts_10m: points.map((point) => point.windGusts ?? null),
    is_day: points.map((point) => (point.isDay === undefined ? 1 : point.isDay)),
  };
}

function payloadWith(points: readonly ForecastPoint[], current: Record<string, unknown> = {}) {
  return weatherPayload({
    current,
    hourly: hourlyData(points),
  });
}

function rowTime(row: HTMLElement): string {
  const time =
    row.querySelector(
      '.forecast-detail-group:last-child .forecast-detail-heading time',
    )?.textContent ?? '';
  return /^\d{2}:\d{2}/.exec(time)?.[0] ?? '';
}

function rowRange(row: HTMLElement): HTMLElement {
  // The full range is in the summary's accessible text and expanded details;
  // the visible cell is the compact form.
  const summary = row.querySelector('.forecast-summary');
  if (!(summary instanceof HTMLElement)) {
    throw new Error('Missing forecast summary');
  }
  return summary;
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

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW_MS);
});

describe('forecast integration with the weather snapshot', () => {
  it('shows current and upcoming forecast data together while keeping the started hour out', async () => {
    const { fetchMock } = stubFetch(async () =>
      createResponse(
        payloadWith([
          {
            at: HOUR_12_WARSAW,
            temperature: 99,
            code: 0,
            probability: 100,
            apparentTemperature: 99,
            precipitation: 99,
            windSpeed: 99,
            windGusts: 99,
          },
          {
            at: HOUR_13_WARSAW,
            temperature: -2,
            code: 71,
            probability: 40,
            apparentTemperature: -5.5,
            precipitation: 0.4,
            windSpeed: 12,
            windGusts: 28,
          },
          {
            at: HOUR_14_WARSAW,
            temperature: 0,
            code: 3,
            probability: 0,
            apparentTemperature: -2,
            precipitation: 0,
            windSpeed: 8,
            windGusts: 16,
          },
        ]),
      ),
    );

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('Słaby deszcz')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(
      screen.getByRole('heading', { name: 'Najbliższe godziny' }),
    ).toBeInTheDocument();

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rowTime(rows[0])).toBe('13:00');
    expect(rows[0].querySelector('.forecast-summary')).toHaveTextContent(
      'Słabe opady śniegu',
    );
    expect(rowRange(rows[0])).toHaveTextContent('12:00–13:00');
    expect(rows[0].querySelector('.forecast-range-compact')).toHaveTextContent('12–13');
    expect(rows[0].querySelector('.forecast-condition-cell')).toHaveTextContent(
      'Słabe opady śniegu',
    );
    expect(rows[0].querySelector('.forecast-condition-cell')).not.toHaveTextContent(
      '12:00–13:00',
    );
    expect(rows[0].querySelector('.forecast-note')).toBeNull();
    fireEvent.click(rows[0].querySelector('.forecast-summary') as HTMLElement);
    expect(rows[0].querySelector('details.forecast-row')).toHaveAttribute('open');
    expect(
      rows[0].querySelector('.forecast-detail-group:first-child .forecast-detail-ongoing'),
    ).toHaveTextContent(
      'Szansa opadów, ich suma i porywy dotyczą całej godziny, także czasu, który już minął.',
    );
    expect(
      rows[0].querySelector('.forecast-detail-group:nth-child(2) .forecast-detail-ongoing'),
    ).toBeNull();
    expect(detailValue(rows[0], 'Temperatura')).toBe('-2 °C');
    expect(detailValue(rows[0], 'Odczuwalna')).toBe('-5,5 °C');
    expect(detailValue(rows[0], 'Wiatr')).toBe('12 km/h');
    expect(detailValue(rows[0], 'Szansa opadów')).toBe('40%');
    expect(detailValue(rows[0], 'Suma opadów')).toBe('0,4 mm');
    expect(detailValue(rows[0], 'Porywy do')).toBe('28 km/h');
    expect(rows[0].querySelector('.forecast-detail-condition')).toHaveTextContent(
      'Słabe opady śniegu',
    );
    expect(
      rows[0].querySelectorAll('.forecast-summary .weather-icon--compact'),
    ).toHaveLength(1);
    expect(
      rows[0].querySelector('.forecast-condition-cell .weather-icon--compact'),
    ).not.toBeNull();

    expect(rowTime(rows[1])).toBe('14:00');
    expect(detailValue(rows[1], 'Temperatura')).toBe('0 °C');
    expect(detailValue(rows[1], 'Szansa opadów')).toBe('0%');
    expect(rowRange(rows[1])).toHaveTextContent('13:00–14:00');
    expect(rows[1].querySelector('.forecast-note')).toBeNull();
    fireEvent.click(rows[1].querySelector('.forecast-summary') as HTMLElement);
    expect(rows[1].querySelector('details.forecast-row')).toHaveAttribute('open');
    expect(rows[1].querySelector('.forecast-detail-condition')).toHaveTextContent(
      'Pochmurno',
    );
    expect(screen.queryByText('99')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps a valid current reading when the forecast is unavailable', async () => {
    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('Prognoza jest chwilowo niedostępna.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'W skrócie: najbliższe zmiany' })).not.toBeInTheDocument();
  });

  it('replaces current and forecast together on a successful refresh', async () => {
    const { fetchMock } = stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
          ? payloadWith([
              {
                at: HOUR_13_WARSAW,
                temperature: -2,
                code: 71,
                probability: 40,
                apparentTemperature: -5.5,
                precipitation: 0.4,
                windSpeed: 12,
                windGusts: 28,
              },
            ])
          : payloadWith(
              [
                {
                  at: HOUR_14_WARSAW,
                  temperature: 4.5,
                  code: 3,
                  probability: 10,
                  apparentTemperature: 2,
                  precipitation: 0,
                  windSpeed: 9,
                  windGusts: 18,
                },
                {
                  at: HOUR_14_WARSAW + 3600,
                  temperature: 4,
                  code: 2,
                  probability: 0,
                  apparentTemperature: 1.5,
                  precipitation: 0,
                  windSpeed: 7,
                  windGusts: 14,
                },
              ],
              { temperature_2m: 3.1, time: OBSERVED_UNIX_SECONDS + 180 },
            ),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.querySelector('.forecast-summary')).toHaveTextContent(
      'Słabe opady śniegu',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(await screen.findByText('3,1')).toBeInTheDocument();
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rowTime(rows[0])).toBe('14:00');
    fireEvent.click(rows[0].querySelector('.forecast-summary') as HTMLElement);
    expect(rows[0].querySelector('details.forecast-row')).toHaveAttribute('open');
    expect(rows[0].querySelector('.forecast-detail-condition')).toHaveTextContent(
      'Pochmurno',
    );
    expect(detailValue(rows[0], 'Temperatura')).toBe('4,5 °C');
    expect(detailValue(rows[0], 'Odczuwalna')).toBe('2 °C');
    expect(detailValue(rows[0], 'Wiatr')).toBe('9 km/h');
    expect(detailValue(rows[0], 'Szansa opadów')).toBe('10%');
    expect(rowRange(rows[0])).toHaveTextContent('13:00–14:00');
    expect(screen.queryByText('Słabe opady śniegu')).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map(rowTime)).not.toContain('13:00');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('clears the previous forecast when a newer successful response has no usable forecast', async () => {
    const { fetchMock } = stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
          ? payloadWith([
              { at: HOUR_13_WARSAW, temperature: -2, code: 71, probability: 40 },
            ])
          : weatherPayload({
              current: { temperature_2m: 3.1, time: OBSERVED_UNIX_SECONDS + 180 },
            }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(document.querySelector('.forecast-summary')).toHaveTextContent(
      'Słabe opady śniegu',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(await screen.findByText('3,1')).toBeInTheDocument();
    expect(screen.getByText('Prognoza jest chwilowo niedostępna.')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.queryByText('Słabe opady śniegu')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'W skrócie: najbliższe zmiany' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retains the previous forecast values after a failed refresh and shows one retained-data notice', async () => {
    const { fetchMock } = stubFetch(async (_input, _init, callCount) => {
      if (callCount === 1) {
        return createResponse(
          payloadWith([
            { at: HOUR_13_WARSAW, temperature: -2, code: 71, probability: 40 },
          ]),
        );
      }
      throw new TypeError('Failed to fetch');
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    const alerts = await screen.findAllByRole('alert');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toHaveTextContent('Nie udało się odświeżyć.');
    expect(alerts[0]).toHaveTextContent('Widzisz ostatnie dostępne dane.');
    expect(alerts[0]).toHaveTextContent('Nie udało się połączyć z Open-Meteo.');
    const retainedRow = document.querySelector('.forecast-summary');
    expect(retainedRow).toHaveTextContent('Słabe opady śniegu');
    expect(retainedRow?.querySelector('.forecast-temperature')).toHaveTextContent(/^-2°$/);
    expect(retainedRow?.querySelector('.forecast-probability-value')).toHaveTextContent(/^40%$/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps an old current reading warning separate from a successfully refreshed forecast', async () => {
    const staleObservedSeconds = OBSERVED_UNIX_SECONDS - 31 * 60;
    const { fetchMock } = stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
          ? payloadWith([
              { at: HOUR_13_WARSAW, temperature: -2, code: 71, probability: 40 },
            ])
          : payloadWith(
              [
                { at: HOUR_15_WARSAW, temperature: -5, code: 3, probability: 10 },
              ],
              { time: staleObservedSeconds, temperature_2m: 3.1 },
            ),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(await screen.findByText('3,1')).toBeInTheDocument();
    const refreshedRow = screen.getByRole('listitem');
    expect(rowTime(refreshedRow)).toBe('15:00');
    expect(refreshedRow.querySelector('.forecast-temperature')).toHaveTextContent(/^-5°$/);
    expect(refreshedRow.querySelector('.forecast-probability-value')).toHaveTextContent(/^10%$/);
    expect(screen.queryByText('Słabe opady śniegu')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );
    expect(screen.queryByText(/Prognoza nie została odświeżona/)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reconciles elapsed forecast points on visibility change without polling', async () => {
    const { fetchMock } = stubFetch(async () =>
      createResponse(
        payloadWith([
          { at: HOUR_13_WARSAW, temperature: -2, code: 71, probability: 40 },
          { at: HOUR_14_WARSAW, temperature: 0, code: 3, probability: 20 },
        ]),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);

    vi.setSystemTime(HOUR_13_WARSAW * 1000 + 60_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    const remainingRows = screen.getAllByRole('listitem');
    expect(remainingRows).toHaveLength(1);
    expect(rowTime(remainingRows[0])).toBe('14:00');
    expect(screen.getAllByRole('listitem').map(rowTime)).not.toContain('13:00');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(HOUR_14_WARSAW * 1000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Czas podanych godzin już minął\. Odśwież dane, aby zobaczyć prognozę/),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('removes an elapsed forecast row at its exact boundary without visibility changes', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const startMs = NOW_MS + 7_000;
    vi.setSystemTime(startMs);
    const { fetchMock } = stubFetch(async () =>
      createResponse(
        payloadWith([
          { at: HOUR_13_WARSAW, temperature: -2, code: 71, probability: 40 },
          { at: HOUR_14_WARSAW, temperature: 0, code: 3, probability: 20 },
        ]),
      ),
    );
    render(<App />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(HOUR_13_WARSAW * 1000 - startMs - 1);
    });
    expect(screen.getAllByRole('listitem')).toHaveLength(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });

    const remainingRows = screen.getAllByRole('listitem');
    expect(remainingRows).toHaveLength(1);
    expect(rowTime(remainingRows[0])).toBe('14:00');
    expect(screen.getAllByRole('listitem').map(rowTime)).not.toContain('13:00');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the leading coverage warning until its exact covered start and clears it without a request', async () => {
    vi.useFakeTimers({
      toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    // 12:59:47 Warsaw, 13 seconds before the 13:00 coverage start. Keep the
    // source reading fresh past the boundary so no freshness deadline can
    // reconcile the warning on its behalf.
    const startMs = Date.UTC(2026, 0, 15, 11, 59, 47);
    vi.setSystemTime(startMs);
    const observedSeconds = Math.floor(Date.UTC(2026, 0, 15, 11, 50) / 1000);
    const hour14 = Math.floor(Date.UTC(2026, 0, 15, 13, 0) / 1000);
    const hour15 = hour14 + 3600;
    const { fetchMock } = stubFetch(async () =>
      createResponse(
        payloadWith([
          { at: hour14, temperature: 3, code: 3, probability: 10 },
          { at: hour15, temperature: 4, code: 2, probability: 0 },
        ], { time: observedSeconds }),
      ),
    );

    render(<App />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    const warning = screen.getByText('Brak prognozy godzinowej do 13:00.');
    // The outlook is a plain sentence after the warning, with no redundant
    // "W skrócie: najbliższe zmiany" heading or landmark.
    expect(
      screen.queryByRole('heading', { name: 'W skrócie: najbliższe zmiany' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'W skrócie: najbliższe zmiany' }),
    ).not.toBeInTheDocument();
    const outlook = document.querySelector('.outlook-text');
    expect(outlook).not.toBeNull();
    expect(
      warning.compareDocumentPosition(outlook as Node) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByText(/Brak prognozy godzinowej do 14:00/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(rowTime(screen.getAllByRole('listitem')[0])).toBe('14:00');
    expect(screen.getAllByRole('listitem')[0]).not.toHaveTextContent(/w trakcie/i);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(12_999);
    });

    expect(screen.getByText('Brak prognozy godzinowej do 13:00.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });

    expect(screen.queryByText(/Brak prognozy godzinowej/)).not.toBeInTheDocument();
    const remainingRows = screen.getAllByRole('listitem');
    expect(remainingRows).toHaveLength(2);
    expect(rowTime(remainingRows[0])).toBe('14:00');
    expect(rowRange(remainingRows[0])).toHaveTextContent('13:00–14:00');
    expect(remainingRows[0]).not.toHaveTextContent(/w trakcie/i);
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('names the uncovered start from the first usable interval when the earliest entry has no measurements', async () => {
    vi.setSystemTime(Date.UTC(2026, 0, 15, 11, 45));
    const { fetchMock } = stubFetch(async () =>
      createResponse(
        payloadWith([
          // The provider lists 13:00, but every measurement is absent: the row
          // carries no usable forecast and cannot cover 12:00–13:00.
          {
            at: HOUR_13_WARSAW,
            temperature: null,
            code: null,
            probability: null,
            isDay: 1,
          },
          {
            at: HOUR_14_WARSAW,
            temperature: 3,
            code: 3,
            probability: 5,
            apparentTemperature: 0,
            precipitation: 0,
            windSpeed: 8,
            windGusts: 12,
          },
        ]),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    // Coverage resumes with the 13:00–14:00 interval of the first usable
    // point, so the uncovered stretch ends at 13:00 and not at 14:00.
    expect(screen.getByText('Brak prognozy godzinowej do 13:00.')).toBeInTheDocument();
    expect(screen.queryByText(/Brak prognozy godzinowej do 14:00/)).not.toBeInTheDocument();

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(1);
    expect(rowTime(rows[0])).toBe('14:00');
    expect(rowRange(rows[0])).toHaveTextContent('13:00–14:00');
    expect(rows[0]).not.toHaveTextContent('Brak prognozy');
    expect(rows[0]).not.toHaveTextContent(/w trakcie/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps current-reading staleness scoped without claiming the forecast failed to refresh', async () => {
    const { fetchMock } = stubFetch(async () =>
      createResponse(
        payloadWith([
          {
            at: HOUR_15_WARSAW,
            temperature: -2,
            code: 71,
            probability: 40,
            apparentTemperature: -5,
            precipitation: 0.6,
            windSpeed: 14,
            windGusts: 30,
          },
          {
            at: HOUR_16_WARSAW,
            temperature: -3,
            code: 3,
            probability: 10,
            apparentTemperature: -6,
            precipitation: 0,
            windSpeed: 10,
            windGusts: 22,
          },
        ]),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const freshRows = await screen.findAllByRole('listitem');
    expect(freshRows).toHaveLength(2);
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(
      screen.queryByText(/Prognoza nie została odświeżona/),
    ).not.toBeInTheDocument();

    // Past the 30-minute freshness boundary, evaluated by the existing clock.
    vi.setSystemTime(NOW_MS + 31 * 60 * 1000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );
    expect(
      screen.queryByText(/Prognoza nie została odświeżona/),
    ).not.toBeInTheDocument();

    // The forecast keeps its own hours and values beside the stale status.
    const retainedRows = screen.getAllByRole('listitem');
    expect(retainedRows).toHaveLength(2);
    expect(rowTime(retainedRows[0])).toBe('15:00');
    fireEvent.click(
      retainedRows[0].querySelector('.forecast-summary') as HTMLElement,
    );
    expect(retainedRows[0].querySelector('details.forecast-row')).toHaveAttribute(
      'open',
    );
    expect(
      retainedRows[0].querySelector('.forecast-detail-condition'),
    ).toHaveTextContent('Słabe opady śniegu');
    expect(retainedRows[0]).toHaveTextContent(/Szansa opadów\s*40\s*%/);
    expect(rowRange(retainedRows[0])).toHaveTextContent('14:00–15:00');
    expect(rowTime(retainedRows[1])).toBe('16:00');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the recent 0 mm current sum distinct from the ongoing 19:00–20:00 70% snow chance at 19:35', async () => {
    // 19:35 Warsaw. The current reading at 19:30 reports 0 mm over the
    // preceding 15 minutes with a snow code for that past window; the
    // forecast point at 20:00 carries a 70% chance and a snow code for the
    // full ongoing 19:00–20:00 interval and an endpoint temperature.
    vi.setSystemTime(Date.UTC(2026, 0, 15, 18, 35));
    const observed1930 = Math.floor(Date.UTC(2026, 0, 15, 18, 30) / 1000);
    const endpoint2000 = Math.floor(Date.UTC(2026, 0, 15, 19, 0) / 1000);
    stubFetch(async () =>
      createResponse(
        payloadWith(
          [
            {
              at: endpoint2000,
              temperature: -0.5,
              code: 71,
              probability: 70,
              apparentTemperature: -3,
              precipitation: null,
              windSpeed: 9,
              windGusts: 18,
            },
          ],
          {
            time: observed1930,
            interval: 900,
            weather_code: 71,
            precipitation: 0,
            temperature_2m: -1.2,
          },
        ),
      ),
    );

    render(<App />);

    expect(await screen.findByText('-1,2')).toBeInTheDocument();
    expect(document.querySelector('.observed')).toHaveTextContent('Stan na');
    expect(document.querySelector('.observed time')).toHaveTextContent('19:30');

    // Current scope: the past window, its snow description and the 0 mm sum
    // stay together under the reading, with no present-tense snowfall claim
    // and no forecast probability leaked into the current panel.
    const shared = document.querySelector('.condition-block--precip');
    expect(shared).not.toBeNull();
    expect(shared).toHaveTextContent('Słabe opady śniegu');
    expect(shared).toHaveTextContent('19:15–19:30');
    expect(shared).toHaveTextContent(/Opady:\s*0\s*mm/);
    expect(shared).toHaveTextContent('przed odczytem');
    expect(shared).not.toHaveTextContent('70%');
    expect(document.querySelector('.current-panel')).not.toHaveTextContent(
      /Pada śnieg|Teraz pada|Nie pada/,
    );

    // Forecast scope: the outlook names the complete ongoing interval, and
    // the row keeps the snow icon with the interval chance while the
    // endpoint group carries only the 20:00 temperature.
    expect(screen.getByText('W trwającej godzinie 19:00–20:00 szansa opadów wynosi 70%.')).toBeInTheDocument();
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expectWeatherIconMeaning(
      document.querySelector('.current-column .weather-icon'),
      'snow',
      true,
    );
    expect(row.querySelector('.forecast-range-compact')).toHaveTextContent('19–20');
    expect(row.querySelector('.forecast-probability-value')).toHaveTextContent('70%');
    expect(rowTime(row)).toBe('20:00');
    expect(row.querySelector('.forecast-temperature')).toHaveTextContent('-0,5°');
    const intervalIcon = row.querySelector(
      '.forecast-condition-cell .weather-icon--compact',
    );
    expect(intervalIcon).not.toBeNull();
    expectWeatherIconMeaning(intervalIcon, 'snow', true);
    expect(row.querySelectorAll('.forecast-summary .weather-icon--compact')).toHaveLength(1);
    expect(row.querySelector('.forecast-condition-cell')).toHaveTextContent(
      'Słabe opady śniegu',
    );
    expect(row.querySelector('.forecast-note')).toBeNull();

    fireEvent.click(row.querySelector('.forecast-summary') as HTMLElement);
    expect(row.querySelector('details.forecast-row')).toHaveAttribute('open');
    const groups = row.querySelectorAll('.forecast-detail-group');
    expect(groups).toHaveLength(2);
    expect(groups[0]).toHaveTextContent('19:00–20:00');
    expect(groups[0]).not.toHaveTextContent('pełna godzina');
    expect(groups[0].querySelector('.forecast-detail-heading')).toHaveTextContent(
      '19:00–20:00',
    );
    expect(groups[0].querySelector('.forecast-detail-ongoing')).toHaveTextContent(
      'Szansa opadów, ich suma i porywy dotyczą całej godziny, także czasu, który już minął.',
    );
    expect(groups[1].querySelector('.forecast-detail-ongoing')).toBeNull();
    expect(groups[0]).toHaveTextContent('Słabe opady śniegu');
    expect(detailValue(row, 'Szansa opadów')).toBe('70%');
    expect(detailValue(row, 'Suma opadów')).toBe('Brak danych');
    expect(groups[1]).toHaveTextContent('O 20:00');
    expect(detailValue(row, 'Temperatura')).toBe('-0,5 °C');
    expect(detailValue(row, 'Odczuwalna')).toBe('-3 °C');
    expect(detailValue(row, 'Wiatr')).toBe('9 km/h');
    expect(groups[1].querySelector('.forecast-detail-condition')).toBeNull();
    expect(groups[1]).not.toHaveTextContent('Słabe opady śniegu');
  });
});
