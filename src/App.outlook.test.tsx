import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { createResponse, stubFetch } from './test/http';
import {
  FIXED_NOW_MS as NOW_MS,
  OBSERVED_UNIX_SECONDS,
  weatherPayload,
} from './test/weatherFixtures';

const HOUR_13_WARSAW = Math.floor(Date.UTC(2026, 0, 15, 12, 0) / 1000);
const HOUR_14_WARSAW = HOUR_13_WARSAW + 3600;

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

function hourlyForecastData(points: readonly ForecastPoint[]): Record<string, unknown> {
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

function outlookElement(): HTMLElement | null {
  return document.querySelector('.outlook-text');
}

function rowTime(row: HTMLElement): string {
  const time =
    row.querySelector(
      '.forecast-detail-group:last-child .forecast-detail-heading time',
    )?.textContent ?? '';
  return /^\d{2}:\d{2}/.exec(time)?.[0] ?? '';
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW_MS);
});

describe('short-term outlook in the running app', () => {
  it('shows an outlook derived from the same forecast and clock as the visible rows', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          hourly: hourlyForecastData([
            {
              at: HOUR_13_WARSAW,
              temperature: 2.8,
              code: 3,
              probability: 30,
              apparentTemperature: 0,
              precipitation: 0,
              windSpeed: 10,
              windGusts: 18,
            },
            {
              at: HOUR_14_WARSAW,
              temperature: 1.9,
              code: 61,
              probability: 70,
              apparentTemperature: -1.5,
              precipitation: 1.2,
              windSpeed: 16,
              windGusts: 32,
            },
          ]),
        }),
      ),
    );

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    // The outlook is a plain sentence above the rows: no redundant
    // "W skrócie: najbliższe zmiany" subheading or extra landmark.
    expect(
      screen.queryByRole('heading', { name: 'W skrócie: najbliższe zmiany' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'W skrócie: najbliższe zmiany' }),
    ).not.toBeInTheDocument();
    expect(document.querySelector('.forecast-heading')?.parentElement).toContainElement(
      outlookElement(),
    );
    expect(outlookElement()?.textContent).toBe(
      'Szansa opadów wzrasta z 30% (12–13) do 70% (13–14).',
    );

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[1].querySelector('.forecast-range-compact')).toHaveTextContent('13–14');
    expect(rows[1]).toHaveTextContent('Godzina 13:00–14:00');
    expect(rows[1]).toHaveTextContent(/suma opadów.*1,2\s*mm/i);
    expect(rows[1]).toHaveTextContent(/szansa opadów.*70\s*%/i);
  });

  it('keeps nearer precipitation amounts and same-interval immediate gusts consistent with visible rows', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          hourly: hourlyForecastData([
            {
              at: HOUR_13_WARSAW,
              temperature: 2.8,
              code: 3,
              probability: null,
              apparentTemperature: 0,
              precipitation: 4,
              windSpeed: 10,
              windGusts: 18,
            },
            {
              at: HOUR_14_WARSAW,
              temperature: 1.9,
              code: 61,
              probability: 80,
              apparentTemperature: -1.5,
              precipitation: 1.2,
              windSpeed: 16,
              windGusts: 32,
            },
          ]),
        }),
      ),
    );

    const first = render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(outlookElement()?.textContent).toBe(
      'W trwającej godzinie 12:00–13:00 prognozowana suma opadów wynosi 4 mm. Później, w godzinie 13–14, szansa opadów wynosi 80%.',
    );
    const amountRows = screen.getAllByRole('listitem');
    expect(amountRows).toHaveLength(2);
    expect(amountRows[0].querySelector('.forecast-probability-value')).toHaveTextContent(
      'Brak danych',
    );
    expect(amountRows[0].querySelector('.forecast-note')).toHaveTextContent(
      'Suma opadów 4 mm',
    );
    expect(amountRows[1].querySelector('.forecast-probability-value')).toHaveTextContent(
      '80%',
    );
    first.unmount();

    stubFetch(async () =>
      createResponse(
        weatherPayload({
          hourly: hourlyForecastData([
            {
              at: HOUR_13_WARSAW,
              temperature: 2.8,
              code: 61,
              probability: 61,
              apparentTemperature: 0,
              precipitation: 1.2,
              windSpeed: 20,
              windGusts: 85,
            },
            {
              at: HOUR_14_WARSAW,
              temperature: 1.9,
              code: 63,
              probability: 100,
              apparentTemperature: -1.5,
              precipitation: 1.5,
              windSpeed: 15,
              windGusts: 25,
            },
          ]),
        }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(outlookElement()?.textContent).toBe(
      'W trwającej godzinie 12:00–13:00 porywy do 85 km/h i szansa opadów wynosi 61%. Później szansa opadów wzrasta do 100% (13–14).',
    );
    const gustRows = screen.getAllByRole('listitem');
    expect(gustRows).toHaveLength(2);
    expect(gustRows[0]).toHaveTextContent('61%');
    expect(gustRows[0].querySelector('.forecast-note')).toHaveTextContent(
      'Porywy do 85 km/h',
    );
    expect(gustRows[1]).toHaveTextContent('100%');
  });

  it('recomputes and drops expired evidence at the exact forecast boundary without polling', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const startMs = NOW_MS + 7_000;
    vi.setSystemTime(startMs);
    const { fetchMock } = stubFetch(async () =>
      createResponse(
        weatherPayload({
          hourly: hourlyForecastData([
            {
              at: HOUR_13_WARSAW,
              temperature: 5,
              code: 61,
              probability: 80,
              precipitation: 1,
              windSpeed: 10,
              windGusts: 20,
            },
            {
              at: HOUR_14_WARSAW,
              temperature: 5,
              code: 2,
              probability: 20,
              precipitation: 0,
              windSpeed: 10,
              windGusts: 20,
            },
          ]),
        }),
      ),
    );

    render(<App />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(outlookElement()).toHaveTextContent(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 80%, a w godzinie 13–14 spada do 20%.',
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(HOUR_13_WARSAW * 1000 - startMs - 1);
    });
    expect(outlookElement()).toHaveTextContent(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 80%, a w godzinie 13–14 spada do 20%.',
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });

    // The only remaining point supports no outlook (a stable claim needs a
    // contiguous span), so the sentence disappears with its evidence.
    expect(outlookElement()).toBeNull();
    const remainingRows = screen.getAllByRole('listitem');
    expect(remainingRows).toHaveLength(1);
    expect(rowTime(remainingRows[0])).toBe('14:00');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('updates the outlook when a refreshed snapshot changes the forecast', async () => {
    stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
          ? weatherPayload({
              hourly: hourlyForecastData([
                {
                  at: HOUR_13_WARSAW,
                  temperature: 5,
                  code: 3,
                  probability: 10,
                  precipitation: 0,
                  windSpeed: 10,
                  windGusts: 20,
                },
                {
                  at: HOUR_14_WARSAW,
                  temperature: 5,
                  code: 3,
                  probability: 10,
                  precipitation: 0,
                  windSpeed: 10,
                  windGusts: 20,
                },
              ]),
            })
          : weatherPayload({
              hourly: hourlyForecastData([
                {
                  at: HOUR_13_WARSAW,
                  temperature: 5,
                  code: 3,
                  probability: 10,
                  precipitation: 0,
                  windSpeed: 10,
                  windGusts: 20,
                },
                {
                  at: HOUR_14_WARSAW,
                  temperature: 5,
                  code: 61,
                  probability: 75,
                  precipitation: 2,
                  windSpeed: 10,
                  windGusts: 20,
                },
              ]),
            }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(outlookElement()).toHaveTextContent(
      'Między 13:00 a 14:00 opady są mało prawdopodobne, a temperatura i wiatr bez większych zmian.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(
      await screen.findByText('Szansa opadów wzrasta z 10% (12–13) do 75% (13–14).'),
    ).toBeInTheDocument();
    expect(
      document.querySelector('.refresh-feedback')?.textContent,
    ).toBe('Sprawdzono dane.');
  });

  it('retains the outlook and stale warning after a failed refresh', async () => {
    const staleObservedSeconds = OBSERVED_UNIX_SECONDS - 31 * 60;
    stubFetch(async (_input, _init, callCount) => {
      if (callCount === 1) {
        return createResponse(
          weatherPayload({
            current: { time: staleObservedSeconds },
            hourly: hourlyForecastData([
              {
                at: HOUR_13_WARSAW,
                temperature: 5,
                code: 61,
                probability: 70,
                precipitation: 1.2,
                windSpeed: 10,
                windGusts: 20,
              },
            ]),
          }),
        );
      }
      throw new TypeError('Failed to fetch');
    });

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(outlookElement()).toHaveTextContent(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 70%.',
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć.',
    );
    expect(outlookElement()).toHaveTextContent(
      'W trwającej godzinie 12:00–13:00 szansa opadów wynosi 70%.',
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane sprzed ponad 30 min',
    );
    expect(document.querySelector('.refresh-feedback')?.textContent).toBe(
      'Odświeżono część danych.',
    );
    expect(screen.queryByText(/Zaktualizowano|Pobrano|Sprawdzono dane/)).not.toBeInTheDocument();
  });

  it('omits the outlook when the validated forecast has no supported summary', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          hourly: hourlyForecastData([
            {
              at: HOUR_13_WARSAW,
              temperature: 5,
              code: 3,
              probability: null,
              precipitation: null,
              windSpeed: null,
              windGusts: null,
            },
          ]),
        }),
      ),
    );

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(outlookElement()).toBeNull();
    expect(document.querySelector('.forecast')).not.toHaveTextContent(
      /nie przewiduje opadów/i,
    );
  });
});
