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

function hourly(probability: number, temperature = 2.8) {
  return {
    time: [HOUR_13_WARSAW, HOUR_14_WARSAW],
    temperature_2m: [temperature, temperature],
    apparent_temperature: [0, 0],
    weather_code: [3, 3],
    precipitation_probability: [probability, probability],
    precipitation: [0, 0],
    wind_speed_10m: [10, 10],
    wind_gusts_10m: [18, 18],
    is_day: [1, 1],
  };
}

function feedbackText(): string {
  return document.querySelector('.refresh-feedback')?.textContent ?? '';
}

function liveText(): string {
  return document.querySelector('.refresh-feedback[aria-live="polite"]')?.textContent ?? '';
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW_MS);
});

describe('manual refresh feedback', () => {
  it('does not show feedback on initial load', async () => {
    stubFetch(async () => createResponse(weatherPayload({ hourly: hourly(10) })));

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(feedbackText()).toBe('');
    expect(liveText()).toBe('');
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
  });

  it('confirms an identical refresh without claiming the timestamp or freshness changed', async () => {
    const { fetchMock } = stubFetch(async () =>
      createResponse(weatherPayload({ hourly: hourly(10) })),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const observedBefore = screen.getByText('15 stycznia 2026, 12:30');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(
      await screen.findByText('Sprawdzono. Brak nowszych danych.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();
    expect(feedbackText()).toBe('Sprawdzono. Brak nowszych danych.');
    expect(liveText()).toBe('Sprawdzono. Brak nowszych danych.');
    expect(observedBefore).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reports a newer source reading and updates the source timestamp', async () => {
    stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
          ? weatherPayload({ hourly: hourly(10) })
          : weatherPayload({
              current: {
                time: OBSERVED_UNIX_SECONDS + 180,
                temperature_2m: 3.1,
              },
              hourly: hourly(10, 3.4),
            }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(
      await screen.findByText('Dane odświeżone.', { selector: '.refresh-feedback' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('15 stycznia 2026, 12:33')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
    expect(liveText()).toBe('Dane odświeżone.');
  });

  it('reports a forecast-only change with an unchanged source timestamp', async () => {
    stubFetch(async (_input, _init, callCount) =>
      createResponse(
        weatherPayload({
          hourly: callCount === 1 ? hourly(10) : hourly(70, 6.2),
        }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(
      await screen.findByText('Zaktualizowano prognozę.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('15 stycznia 2026, 12:30')).toBeInTheDocument();
    expect(screen.getAllByText('6,2').length).toBeGreaterThan(0);
    expect(screen.queryByText('Sprawdzono. Brak nowszych danych.')).not.toBeInTheDocument();
    expect(screen.queryByText('Dane odświeżone.')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
  });

  it('reports current-value changes with an unchanged source timestamp', async () => {
    stubFetch(async (_input, _init, callCount) =>
      createResponse(
        callCount === 1
          ? weatherPayload({ hourly: hourly(10) })
          : weatherPayload({
              current: { apparent_temperature: -3.5 },
              hourly: hourly(10),
            }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(
      await screen.findByText('Zaktualizowano dane.', { selector: '.refresh-feedback' }),
    ).toBeInTheDocument();
    expect(screen.getByText('15 stycznia 2026, 12:30')).toBeInTheDocument();
    expect(screen.getByText('-3,5')).toBeInTheDocument();
  });

  it('reports current values and forecast changing together with an unchanged source timestamp', async () => {
    stubFetch(async (_input, _init, callCount) =>
      createResponse(
        weatherPayload({
          current: callCount === 1 ? {} : { apparent_temperature: -3.5 },
          hourly: callCount === 1 ? hourly(10) : hourly(70, 6.2),
        }),
      ),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(
      await screen.findByText('Zaktualizowano dane i prognozę.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();
    // The combined outcome covers changes without a newer source reading:
    // the timestamp stays put and no stronger claim is implied.
    expect(screen.getByText('15 stycznia 2026, 12:30')).toBeInTheDocument();
    expect(screen.getByText('-3,5')).toBeInTheDocument();
    expect(screen.getAllByText('6,2').length).toBeGreaterThan(0);
    expect(screen.queryByText('Sprawdzono. Brak nowszych danych.')).not.toBeInTheDocument();
    expect(screen.queryByText('Dane odświeżone.')).not.toBeInTheDocument();
    expect(screen.queryByText('Zaktualizowano dane.')).not.toBeInTheDocument();
    expect(screen.queryByText('Zaktualizowano prognozę.')).not.toBeInTheDocument();
    expect(liveText()).toBe('Zaktualizowano dane i prognozę.');
  });

  it('clears prior feedback while checking and after a failed refresh, then reports the retry outcome', async () => {
    let resolveRetry: ((response: Response) => void) | undefined;
    stubFetch((_input, _init, callCount) => {
      if (callCount === 1) {
        return Promise.resolve(createResponse(weatherPayload({ hourly: hourly(10) })));
      }
      if (callCount === 2) {
        return Promise.resolve(createResponse(weatherPayload({ hourly: hourly(10) })));
      }
      if (callCount === 3) {
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      return new Promise<Response>((resolve) => {
        resolveRetry = resolve;
      });
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));
    expect(
      await screen.findByText('Sprawdzono. Brak nowszych danych.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));
    expect(screen.getByRole('button', { name: 'Odśwież' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(feedbackText()).toBe('');
    expect(
      document.querySelector('.provenance span[aria-live="polite"]')?.textContent,
    ).toBe('Odświeżanie danych…');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć danych.',
    );
    expect(feedbackText()).toBe('');
    expect(
      document.querySelector('.provenance span[aria-live="polite"]')?.textContent,
    ).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));
    expect(screen.getByRole('button', { name: 'Odśwież' })).toHaveAttribute(
      'aria-busy',
      'true',
    );

    await act(async () => {
      resolveRetry?.(
        createResponse(weatherPayload({ hourly: hourly(10) })),
      );
    });

    expect(
      await screen.findByText('Sprawdzono. Brak nowszych danych.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Dane aktualne');
  });

  it('keeps freshness separate from a successful check that returned the same stale reading', async () => {
    const staleObservedSeconds = OBSERVED_UNIX_SECONDS - 31 * 60;
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          current: { time: staleObservedSeconds },
          hourly: hourly(10),
        }),
      ),
    );

    render(<App />);

    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut.',
    );
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));

    expect(
      await screen.findByText('Sprawdzono. Brak nowszych danych.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Dane są nieaktualne. Mają ponad 30 minut.',
    );
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'stale');
    expect(screen.getByText('15 stycznia 2026, 11:59')).toBeInTheDocument();
  });
});
