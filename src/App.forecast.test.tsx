import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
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
}

function hourlyData(points: readonly ForecastPoint[]): Record<string, unknown> {
  return {
    time: points.map((point) => point.at),
    temperature_2m: points.map((point) => point.temperature),
    weather_code: points.map((point) => point.code),
    precipitation_probability: points.map((point) => point.probability),
    is_day: points.map((point) => (point.isDay === undefined ? 1 : point.isDay)),
  };
}

function payloadWith(points: readonly ForecastPoint[], current: Record<string, unknown> = {}) {
  return weatherPayload({
    current,
    hourly: hourlyData(points),
  });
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
          { at: HOUR_12_WARSAW, temperature: 99, code: 0, probability: 100 },
          { at: HOUR_13_WARSAW, temperature: -2, code: 71, probability: 40 },
          { at: HOUR_14_WARSAW, temperature: 0, code: 3, probability: 0 },
        ]),
      ),
    );

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('Słaby deszcz')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
    expect(screen.getByRole('heading', { name: 'Najbliższe godziny' })).toBeInTheDocument();

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText('13:00')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Słabe opady śniegu')).toBeInTheDocument();
    expect(rows[0]).toHaveTextContent(/Temperatura: -2\s*°C/);
    expect(rows[0]).toHaveTextContent(/Szansa opadów: 40\s*%/);
    expect(within(rows[1]).getByText('14:00')).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent(/Temperatura: 0\s*°C/);
    expect(rows[1]).toHaveTextContent(/Szansa opadów: 0\s*%/);
    expect(screen.queryByText('99')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps a valid current reading when the forecast is unavailable', async () => {
    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('Prognoza jest chwilowo niedostępna.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('replaces current and forecast together on a successful refresh', async () => {
    const { fetchMock } = stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
          ? payloadWith([
              { at: HOUR_13_WARSAW, temperature: -2, code: 71, probability: 40 },
            ])
          : payloadWith(
              [
                { at: HOUR_14_WARSAW, temperature: 4.5, code: 3, probability: 10 },
                { at: HOUR_14_WARSAW + 3600, temperature: 4, code: 2, probability: 0 },
              ],
              { temperature_2m: 3.1, time: OBSERVED_UNIX_SECONDS + 180 },
            ),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByText('Słabe opady śniegu')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByText('3,1')).toBeInTheDocument();
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText('14:00')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Pochmurno')).toBeInTheDocument();
    expect(rows[0]).toHaveTextContent(/Temperatura: 4,5\s*°C/);
    expect(rows[0]).toHaveTextContent(/Szansa opadów: 10\s*%/);
    expect(screen.queryByText('Słabe opady śniegu')).not.toBeInTheDocument();
    expect(screen.queryByText('13:00')).not.toBeInTheDocument();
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
    expect(screen.getByText('Słabe opady śniegu')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByText('3,1')).toBeInTheDocument();
    expect(screen.getByText('Prognoza jest chwilowo niedostępna.')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.queryByText('Słabe opady śniegu')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retains the previous forecast after a failed refresh and marks it as not refreshed', async () => {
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

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć danych.',
    );
    expect(screen.getByText('Słabe opady śniegu')).toBeInTheDocument();
    expect(
      screen.queryByText(/Prognoza nie została odświeżona/),
    ).not.toBeInTheDocument();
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

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(await screen.findByText('3,1')).toBeInTheDocument();
    expect(await screen.findByText('15:00')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut.',
    );
    expect(screen.queryByText(/Prognoza nie została odświeżona/)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('removes elapsed forecast points through the existing clock without polling', async () => {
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
    expect(within(remainingRows[0]).getByText('14:00')).toBeInTheDocument();
    expect(screen.queryByText('13:00')).not.toBeInTheDocument();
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
      await vi.advanceTimersByTimeAsync(HOUR_13_WARSAW * 1000 - startMs);
    });

    const remainingRows = screen.getAllByRole('listitem');
    expect(remainingRows).toHaveLength(1);
    expect(within(remainingRows[0]).getByText('14:00')).toBeInTheDocument();
    expect(screen.queryByText('13:00')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps current-reading staleness scoped without claiming the forecast failed to refresh', async () => {
    const { fetchMock } = stubFetch(async () =>
      createResponse(
        payloadWith([
          { at: HOUR_15_WARSAW, temperature: -2, code: 71, probability: 40 },
          { at: HOUR_16_WARSAW, temperature: -3, code: 3, probability: 10 },
        ]),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const freshRows = await screen.findAllByRole('listitem');
    expect(freshRows).toHaveLength(2);
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
    expect(
      screen.queryByText(/Prognoza nie została odświeżona/),
    ).not.toBeInTheDocument();

    // Past the 30-minute freshness boundary, evaluated by the existing clock.
    vi.setSystemTime(NOW_MS + 31 * 60 * 1000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut.',
    );
    expect(
      screen.queryByText(/Prognoza nie została odświeżona/),
    ).not.toBeInTheDocument();

    // The forecast keeps its own hours and values beside the stale status.
    const retainedRows = screen.getAllByRole('listitem');
    expect(retainedRows).toHaveLength(2);
    expect(within(retainedRows[0]).getByText('15:00')).toBeInTheDocument();
    expect(within(retainedRows[0]).getByText('Słabe opady śniegu')).toBeInTheDocument();
    expect(retainedRows[0]).toHaveTextContent(/Szansa opadów: 40\s*%/);
    expect(within(retainedRows[1]).getByText('16:00')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
