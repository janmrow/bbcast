import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import {
  GIO_STATION_URL,
  IMGW_RADAR_URL,
  IMGW_WARNINGS_URL,
} from './links';
import { airQualityPayload } from './test/airQualityFixtures';
import { createResponse, stubFetch } from './test/http';
import {
  FIXED_NOW_MS as NOW_MS,
  dailyForecast,
  openMeteoDailyTimestamp,
  weatherPayload,
} from './test/weatherFixtures';
import { warningItem, warningsPayload } from './test/warningsFixtures';

const TODAY_AT = Date.UTC(2026, 0, 14, 23, 0) / 1000;
const TOMORROW_AT = Date.UTC(2026, 0, 15, 23, 0) / 1000;
const DAY_AFTER_AT = Date.UTC(2026, 0, 16, 23, 0) / 1000;
const DAILY = dailyForecast([
  { at: TODAY_AT, min: 1, max: 4, code: 3 },
  { at: TOMORROW_AT, min: -1.2, max: 5.1, code: 53 },
  { at: DAY_AFTER_AT, min: 10, max: 12, code: 0 },
]);

const ACTIVE_WARNING = warningItem({
  id: 'active-2',
  stopien: '2',
  tresc:
    'Prognozowany silny wiatr powyżej 700 m n.p.m., w porywach do 80 km/h.',
});
const UPCOMING_WARNING = warningItem({
  id: 'upcoming',
  nazwa_zdarzenia: 'Silny mróz',
  obowiazuje_od: '2026-01-15 16:00:00',
  obowiazuje_do: '2026-01-15 20:00:00',
  tresc: 'Prognozowany silny mróz.',
});

function warningsSection(): HTMLElement {
  return screen.getByRole('region', { name: 'Ostrzeżenia IMGW' });
}

function airSection(): HTMLElement {
  return screen.getByRole('region', { name: 'Jakość powietrza' });
}

function tomorrowSection(): HTMLElement {
  return screen.getByRole('region', { name: 'Jutro' });
}

async function flushPromises(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

function pendingResponse(init: RequestInit | undefined): Promise<Response> {
  return new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => {
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW_MS);
});

describe('official IMGW warnings', () => {
  it('shows active, multiple and future warnings near the top with source links, filtering unrelated and expired areas', async () => {
    const activeLower = warningItem({
      id: 'active-1',
      nazwa_zdarzenia: 'Intensywne opady śniegu',
      stopien: '1',
      tresc: 'Prognozowane są opady śniegu.',
    });
    const unrelated = warningItem({
      id: 'county-only',
      teryt: ['2402'],
      nazwa_zdarzenia: 'Nieistotne ostrzeżenie',
    });
    const expired = warningItem({
      id: 'expired',
      nazwa_zdarzenia: 'Minione ostrzeżenie',
      obowiazuje_od: '2026-01-15 08:00:00',
      obowiazuje_do: '2026-01-15 11:00:00',
    });

    stubFetch(async () => createResponse(weatherPayload()), {
      warnings: async () =>
        createResponse(
          warningsPayload([
            UPCOMING_WARNING,
            activeLower,
            unrelated,
            ACTIVE_WARNING,
            expired,
          ]),
        ),
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const section = warningsSection();
    expect(section).not.toHaveTextContent('Nieistotne ostrzeżenie');
    expect(section).not.toHaveTextContent('Minione ostrzeżenie');

    const cards = within(section).getAllByRole('listitem');
    expect(cards).toHaveLength(3);
    expect(cards[0]).toHaveTextContent('Silny wiatr');
    expect(cards[0]).toHaveTextContent('Stopień 2');
    // Active status is stated in words ("Obowiązuje do …"), not colour alone,
    // and is distinct from the upcoming card's "Nadchodzące".
    expect(cards[0]).toHaveTextContent('Obowiązuje do 18:00');
    expect(cards[0]).not.toHaveTextContent('Nadchodzące');
    expect(cards[0]).toHaveTextContent('Obszar: Bielsko-Biała');
    // The default lead puts the gust effect first, then the material
    // elevation qualifier; the exact official wording and probability
    // remain in the card's details.
    expect(cards[0].querySelector('.warning-lead')?.textContent).toBe(
      'W porywach do 80 km/h, powyżej 700 m n.p.m.',
    );
    expect(
      cards[0].querySelector('.warning-lead .warning-altitude-restriction')?.textContent,
    ).toBe('powyżej 700 m n.p.m.');
    expect(cards[0].querySelector('.warning-text')?.textContent).toBe(
      'Prognozowany silny wiatr powyżej 700 m n.p.m., w porywach do 80 km/h.',
    );
    expect(
      cards[0].querySelector('.warning-details summary'),
    ).toHaveTextContent('Pełna treść ostrzeżenia IMGW');
    expect(cards[0]).toHaveTextContent('Prawdopodobieństwo: 80%');
    expect(cards[0]).toHaveTextContent('Obowiązuje od 15.01.2026, 10:00 do 15.01.2026, 18:00');
    expect(cards[1]).toHaveTextContent('Intensywne opady śniegu');
    expect(cards[1]).toHaveTextContent('Stopień 1');
    expect(cards[2]).toHaveTextContent('Silny mróz');
    expect(cards[2]).toHaveTextContent('Nadchodzące');
    expect(cards[2]).toHaveTextContent('od 16:00 do 20:00');
    expect(cards[2]).not.toHaveTextContent('Obowiązuje do');

    const officialLink = within(section).getByRole('link', {
      name: /Oficjalne ostrzeżenia IMGW/,
    });
    expect(officialLink).toHaveAttribute(
      'href',
      'https://meteo.imgw.pl/dyn/index.html?osmet=true',
    );
    expect(officialLink).toHaveAttribute('target', '_blank');
    expect(officialLink).toHaveAttribute('rel', 'noopener noreferrer');
    // Each card retains its IMGW-PIB provenance link in its details.
    const provenanceLinks = within(section).getAllByRole('link', {
      name: /IMGW-PIB \(dane przetworzone\)/,
    });
    expect(provenanceLinks).toHaveLength(cards.length);
    for (const provenanceLink of provenanceLinks) {
      expect(provenanceLink).toHaveAttribute(
        'href',
        'https://danepubliczne.imgw.pl/apiinfo',
      );
    }

    const weatherSection = screen.getByRole('region', { name: 'Aktualna pogoda' });
    expect(
      section.compareDocumentPosition(weatherSection) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('distinguishes the central forecast scope from administrative warnings and emphasizes explicit altitude restrictions', async () => {
    const altitudeText =
      'Prognozowany silny wiatr, w porywach do 85 km/h, na obszarach położonych powyżej 700 m n.p.m.';
    const plainText = 'Prognozowany silny mróz, lokalnie do -18°C.';
    stubFetch(
      async () =>
        createResponse(
          weatherPayload({
            current: {
              temperature_2m: 12,
              apparent_temperature: 10,
              weather_code: 0,
              wind_speed_10m: 5,
            },
          }),
        ),
      {
        warnings: async () =>
          createResponse(
            warningsPayload([
              warningItem({ id: 'altitude', tresc: altitudeText }),
              warningItem({
                id: 'plain',
                nazwa_zdarzenia: 'Silny mróz',
                stopien: '1',
                tresc: plainText,
              }),
            ]),
          ),
      },
    );

    render(<App />);
    expect(await screen.findByText('Bezchmurnie')).toBeInTheDocument();
    expect(screen.getByText('prognoza: centrum')).toBeVisible();
    expect(
      within(warningsSection()).getByText('obszar administracyjny'),
    ).toBeVisible();

    const altitudeCard = within(warningsSection())
      .getByText('Silny wiatr')
      .closest('li');
    expect(altitudeCard).not.toBeNull();
    expect(altitudeCard).toHaveTextContent('Obszar: Bielsko-Biała');
    expect(
      altitudeCard?.querySelector('.warning-altitude-restriction'),
    ).toHaveTextContent('na obszarach położonych powyżej 700 m n.p.m.');
    // A concise lead here lifts the source gust and altitude phrases; the
    // complete official wording is preserved verbatim in the details.
    expect(altitudeCard?.querySelector('.warning-lead')?.textContent).toBe(
      'W porywach do 85 km/h, na obszarach położonych powyżej 700 m n.p.m.',
    );
    expect(
      altitudeCard?.querySelector('.warning-details summary'),
    ).toHaveTextContent('Pełna treść ostrzeżenia IMGW');
    expect(
      altitudeCard?.querySelector('.warning-text')?.textContent,
    ).toBe(altitudeText);

    const plainCard = within(warningsSection())
      .getByText('Silny mróz')
      .closest('li');
    expect(plainCard).not.toBeNull();
    expect(plainCard?.querySelector('.warning-altitude-restriction')).toBeNull();
    // Unknown/free-text warnings fall back to the original wording prominently
    // as the lead, with no duplicated full-text block in the details.
    expect(plainCard?.querySelector('.warning-lead')?.textContent).toBe(plainText);
    expect(plainCard?.querySelector('.warning-text')).toBeNull();
    expect(
      plainCard?.querySelector('.warning-details summary'),
    ).toHaveTextContent('Terminy i źródło');
    expect(plainCard).toHaveTextContent('Obowiązuje od 15.01.2026, 10:00 do 15.01.2026, 18:00');
    // The city-centre forecast and the administrative warning remain visible
    // together without hiding or rewriting either source.
    expect(screen.getByText('Bezchmurnie')).toBeVisible();
    expect(altitudeCard).toBeVisible();
  });

  it('shows a concise snow-accumulation lead and keeps the complete official text in the details', async () => {
    const officialText =
      'Prognozowane są opady śniegu, okresami o natężeniu umiarkowanym, powodujące na obszarach położonych powyżej 700 m n.p.m. przyrost pokrywy śnieżnej o 20 cm do 30 cm.';
    stubFetch(async () => createResponse(weatherPayload()), {
      warnings: async () =>
        createResponse(
          warningsPayload([
            warningItem({
              id: 'real-world-snow',
              nazwa_zdarzenia: 'Intensywne opady śniegu',
              tresc: officialText,
            }),
          ]),
        ),
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const card = within(warningsSection())
      .getByText('Intensywne opady śniegu')
      .closest('li');
    expect(card).not.toBeNull();
    const leadText = card?.querySelector('.warning-lead')?.textContent ?? '';
    // A summary must add information over showing the whole official text:
    // the lead carries the accumulation range and altitude restriction, and
    // the complete official wording stays one disclosure away in the details.
    expect(leadText).not.toBe(officialText);
    expect(leadText.toLocaleLowerCase('pl-PL')).toContain(
      'przyrost pokrywy śnieżnej',
    );
    expect(leadText).toContain('20');
    expect(leadText).toContain('30');
    expect(leadText).toContain('cm');
    expect(
      card?.querySelector(
        '.warning-lead .warning-altitude-restriction',
      )?.textContent ?? '',
    ).toContain('na obszarach położonych powyżej 700 m n.p.m.');
    expect(
      card?.querySelector('.warning-details summary'),
    ).toHaveTextContent('Pełna treść ostrzeżenia IMGW');
    expect(card?.querySelector('.warning-text')?.textContent).toBe(
      officialText,
    );
  });

  it('shows a meaningful comment and zero probability, suppressing a Brak. comment', async () => {
    const commented = warningItem({
      id: 'commented',
      komentarz: 'Na szczytach porywy mogą przekraczać 100 km/h.',
      prawdopodobienstwo: '0',
    });
    const plain = warningItem({
      id: 'plain',
      nazwa_zdarzenia: 'Intensywne opady śniegu',
      stopien: '1',
      komentarz: 'Brak.',
      prawdopodobienstwo: '75',
    });
    stubFetch(async () => createResponse(weatherPayload()), {
      warnings: async () =>
        createResponse(warningsPayload([commented, plain])),
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const section = warningsSection();
    expect(section).toHaveTextContent(
      'Na szczytach porywy mogą przekraczać 100 km/h.',
    );
    expect(section).toHaveTextContent('Prawdopodobieństwo: 0%');
    const plainCard = screen
      .getByText('Intensywne opady śniegu')
      .closest('li');
    expect(plainCard).not.toBeNull();
    expect(plainCard).not.toHaveTextContent('Brak.');
    expect(plainCard).toHaveTextContent('Prawdopodobieństwo: 75%');
  });

  it('shows verified no-warning state and stops claiming it when the check is stale', async () => {
    stubFetch(async () => createResponse(weatherPayload()), {
      warnings: async () => createResponse([]),
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(warningsSection()).toHaveTextContent(
      /brak ostrzeżeń dla Bielska-Białej/i,
    );
    expect(warningsSection()).toHaveTextContent('sprawdzono 12:35');

    vi.setSystemTime(NOW_MS + 2 * 60 * 60 * 1000 + 1);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(warningsSection()).not.toHaveTextContent('Brak ostrzeżeń');
    expect(warningsSection()).toHaveTextContent(
      'Nie można potwierdzić aktualnego stanu ostrzeżeń IMGW.',
    );
  });

  it('reports warning failures without claiming there are no warnings and keeps other sources visible', async () => {
    stubFetch(async () => createResponse(weatherPayload()), {
      airQuality: async () =>
        createResponse(airQualityPayload({ current: { european_aqi: 15 } })),
      warnings: async () => {
        throw new TypeError('Failed to fetch');
      },
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(warningsSection()).toHaveTextContent(
      'Nie udało się sprawdzić ostrzeżeń IMGW.',
    );
    expect(within(warningsSection()).getByRole('alert')).toHaveTextContent(
      'Nie udało się połączyć z IMGW',
    );
    expect(warningsSection()).not.toHaveTextContent('Brak ostrzeżeń');
    expect(airSection()).toHaveTextContent('15');
    expect(airSection()).toHaveTextContent('Dobra');
  });

  it('treats malformed responses as unavailable, including on first load', async () => {
    stubFetch(async () => createResponse(weatherPayload()), {
      warnings: async () => createResponse({ warnings: [] }),
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(
      await within(warningsSection()).findByRole('alert'),
    ).toHaveTextContent(
      'Nie udało się potwierdzić poprawności danych ostrzeżeń IMGW.',
    );
    expect(warningsSection()).not.toHaveTextContent('brak ostrzeżeń');
    expect(warningsSection()).not.toHaveTextContent('Brak ostrzeżeń');
  });

  it('moves an upcoming warning to active at its validity boundary without another request', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW_MS);
    const startInThirtySeconds = warningItem({
      id: 'starts-soon',
      nazwa_zdarzenia: 'Silny wiatr',
      stopien: '3',
      obowiazuje_od: '2026-01-15 12:35:30',
      obowiazuje_do: '2026-01-15 18:00:00',
    });
    const { fetchMock, warningsFetchMock } = stubFetch(
      async () => createResponse(weatherPayload()),
      {
        warnings: async () =>
          createResponse(warningsPayload([startInThirtySeconds])),
      },
    );

    render(<App />);
    await flushPromises();
    const section = warningsSection();
    expect(section).toHaveTextContent('Nadchodzące');
    expect(section).toHaveTextContent('do 18:00');
    expect(section).not.toHaveTextContent('Obowiązuje do');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(section).toHaveTextContent('Obowiązuje do 18:00');
    expect(section).not.toHaveTextContent('Nadchodzące');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(warningsFetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps showing a retained active warning while marking an old check as stale', async () => {
    stubFetch(async () => createResponse(weatherPayload()), {
      warnings: async () =>
        createResponse(warningsPayload([ACTIVE_WARNING])),
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(warningsSection()).toHaveTextContent('Silny wiatr');

    vi.setSystemTime(NOW_MS + 2 * 60 * 60 * 1000 + 1);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(warningsSection()).toHaveTextContent('Silny wiatr');
    expect(warningsSection()).toHaveTextContent(
      'Sprawdzenie starsze niż 2 godz. — dane mogą być nieaktualne.',
    );
  });

  it('retains an active warning with an explicit notice across a failed refresh', async () => {
    let count = 0;
    stubFetch(async () => createResponse(weatherPayload()), {
      warnings: async () => {
        count += 1;
        return count === 1
          ? createResponse(warningsPayload([ACTIVE_WARNING]))
          : createResponse({ invalid: true });
      },
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(warningsSection()).toHaveTextContent('Silny wiatr');

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    expect(
      await within(warningsSection()).findByRole('alert'),
    ).toHaveTextContent('Nie udało się odświeżyć ostrzeżeń IMGW.');
    expect(warningsSection()).toHaveTextContent('Silny wiatr');
    expect(warningsSection()).toHaveTextContent(
      'Nie udało się potwierdzić poprawności danych ostrzeżeń IMGW.',
    );
  });
});

describe('model-based air quality', () => {
  it('shows EAQI category, PM2.5/PM10 concentrations, units, model disclaimer and source links', async () => {
    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const section = airSection();
    // The human category leads together with the number and is conveyed in
    // text, not colour alone; the scale is named directly underneath.
    expect(section.querySelector('.air-quality-category')).toHaveTextContent(
      'Zadowalająca',
    );
    expect(section.querySelector('.air-quality-value')).toHaveTextContent(/^34$/);
    // The visible "34 · Zadowalająca" carries a visually-hidden comma for
    // assistive text between the number and the category.
    expect(section.querySelector('.air-quality-result')).toHaveTextContent(
      /34\s*·\s*,\s*Zadowalająca/,
    );
    expect(section.querySelector('.air-quality-scale')).toHaveTextContent(
      'Europejski indeks AQI',
    );
    // The model-vs-station distinction sits immediately under the result.
    expect(section.querySelector('.air-quality-model-note')).toHaveTextContent(
      'Prognoza modelowa CAMS, nie pomiar ze stacji.',
    );
    expect(section).toHaveTextContent(/PM2\.5\s*6,4\s*μg\/m³/);
    expect(section).toHaveTextContent(/PM10\s*13,7\s*μg\/m³/);
    // Freshness/time is in the heading row as a real timestamp.
    const airTime = section.querySelector('.air-quality-time time');
    expect(airTime).toHaveTextContent('12:00');
    expect(airTime).toHaveAttribute('datetime', '2026-01-15T11:00:00.000Z');
    // Technical/source explanations are secondary, behind a named disclosure.
    expect(
      section.querySelector('.air-quality-sources summary'),
    ).toHaveTextContent('Źródła i pomiary GIOŚ');
    expect(section).toHaveTextContent('Prognoza dla okolicy, nie pomiar ze stacji.');

    const camsLink = within(section).getByRole('link', {
      name: /CAMS ENSEMBLE przez Open-Meteo/,
    });
    expect(camsLink).toHaveAttribute(
      'href',
      'https://open-meteo.com/en/docs/air-quality-api',
    );
    const stationLink = within(section).getByRole('link', {
      name: /Oficjalne pomiary: GIOŚ Bielsko-Biała, ul. Partyzantów/,
    });
    expect(stationLink).toHaveAttribute(
      'href',
      'https://powietrze.gios.gov.pl/pjp/current/station_details/info/10158',
    );
    expect(stationLink).toHaveAttribute('target', '_blank');
    expect(stationLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('shows a missing overall index and missing pollutants independently, including a valid zero', async () => {
    stubFetch(async () => createResponse(weatherPayload()), {
      airQuality: async () =>
        createResponse(
          airQualityPayload({
            current: { european_aqi: null, pm2_5: 0, pm10: null },
          }),
        ),
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const section = airSection();
    expect(section).toHaveTextContent('Indeks niedostępny');
    expect(section).not.toHaveTextContent('Dobra');
    expect(section).not.toHaveTextContent('Zadowalająca');
    expect(section).toHaveTextContent(/PM2\.5\s*0\s*μg\/m³/);
    expect(section).toHaveTextContent(/PM10\s*Brak danych/);
    expect(section).toHaveTextContent('Część danych jest niedostępna');
  });

  it('shows all air values unavailable without inferring an index', async () => {
    stubFetch(async () => createResponse(weatherPayload()), {
      airQuality: async () =>
        createResponse(
          airQualityPayload({
            current: { european_aqi: null, pm2_5: null, pm10: null },
          }),
        ),
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const section = airSection();
    expect(section).toHaveTextContent('Indeks niedostępny');
    expect(section).toHaveTextContent(/PM2\.5\s*Brak danych/);
    expect(section).toHaveTextContent(/PM10\s*Brak danych/);
    expect(section).toHaveTextContent('Brak dostępnych danych');
    expect(section).not.toHaveTextContent('Część danych jest niedostępna');
    expect(section).not.toHaveTextContent('Dobra');
    const airTime = section.querySelector('.air-quality-time time');
    expect(airTime).toHaveTextContent('12:00');
    expect(section.querySelector('.air-quality-model-note')).toHaveTextContent(
      'Prognoza modelowa CAMS, nie pomiar ze stacji.',
    );
  });

  it('marks hourly model data stale after two hours', async () => {
    stubFetch(async () => createResponse(weatherPayload()));
    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();

    vi.setSystemTime(NOW_MS + 2 * 60 * 60 * 1000 + 1);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(airSection()).toHaveTextContent('Dane sprzed ponad 2 godz.');
    expect(airSection()).toHaveTextContent('6,4');
  });

  it('keeps weather and warnings visible on air failure', async () => {
    stubFetch(async () => createResponse(weatherPayload()), {
      airQuality: async () => {
        throw new TypeError('Failed to fetch');
      },
      warnings: async () => createResponse(warningsPayload([ACTIVE_WARNING])),
    });

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(airSection()).toHaveTextContent(
      'Nie udało się pobrać danych o jakości powietrza.',
    );
    expect(within(airSection()).getByRole('alert')).toHaveTextContent(
      'Nie udało się połączyć z Open-Meteo',
    );
    expect(airSection()).not.toHaveTextContent('Indeks niedostępny');
    expect(warningsSection()).toHaveTextContent('Silny wiatr');
  });

  it('keeps air quality and warnings visible when weather fails', async () => {
    stubFetch(async () => createResponse(null, { status: 503 }), {
      airQuality: async () =>
        createResponse(airQualityPayload({ current: { european_aqi: 15 } })),
      warnings: async () => createResponse(warningsPayload([ACTIVE_WARNING])),
    });

    render(<App />);
    expect(
      await screen.findByText('Nie udało się pobrać danych'),
    ).toBeInTheDocument();
    expect(airSection()).toHaveTextContent('15');
    expect(airSection()).toHaveTextContent('Dobra');
    expect(warningsSection()).toHaveTextContent('Silny wiatr');
  });
});

describe('external source links during provider failures', () => {
  it('keeps radar, GIOŚ and IMGW links available through initial failures, recovery and failed refresh', async () => {
    let phase: 'fail' | 'success' = 'fail';
    const { fetchMock, airQualityFetchMock, warningsFetchMock } = stubFetch(
      async () =>
        phase === 'fail'
          ? createResponse(null, { status: 503 })
          : createResponse(weatherPayload()),
      {
        airQuality: async () =>
          phase === 'fail'
            ? createResponse(null, { status: 503 })
            : createResponse(airQualityPayload()),
        warnings: async () =>
          phase === 'fail'
            ? createResponse(null, { status: 503 })
            : createResponse(warningsPayload([ACTIVE_WARNING])),
      },
    );

    render(<App />);
    expect(
      await screen.findByText('Nie udało się pobrać danych'),
    ).toBeInTheDocument();
    expect(
      await screen.findByText('Nie udało się pobrać danych o jakości powietrza.'),
    ).toBeInTheDocument();
    expect(warningsSection()).toHaveTextContent(
      'Nie udało się sprawdzić ostrzeżeń IMGW.',
    );
    expect(screen.getByText('Prognoza jest chwilowo niedostępna.')).toBeVisible();

    expect(
      screen.getByRole('link', { name: /Sprawdź radar opadów IMGW/ }),
    ).toHaveAttribute('href', IMGW_RADAR_URL);
    expect(
      within(airSection()).getByRole('link', {
        name: /Oficjalne pomiary: GIOŚ Bielsko-Biała, ul. Partyzantów/,
      }),
    ).toHaveAttribute('href', GIO_STATION_URL);
    expect(
      within(warningsSection()).getByRole('link', {
        name: /Oficjalne ostrzeżenia IMGW/,
      }),
    ).toHaveAttribute('href', IMGW_WARNINGS_URL);
    expect(airSection()).not.toHaveTextContent('Indeks niedostępny');
    expect(warningsSection()).not.toHaveTextContent(/brak ostrzeżeń/i);

    phase = 'success';
    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(airSection()).toHaveTextContent('34');
    expect(warningsSection()).toHaveTextContent('Silny wiatr');
    expect(
      screen.getByRole('link', { name: /Sprawdź radar opadów IMGW/ }),
    ).toHaveAttribute('href', IMGW_RADAR_URL);
    expect(
      within(airSection()).getByRole('link', {
        name: /Oficjalne pomiary: GIOŚ Bielsko-Biała, ul. Partyzantów/,
      }),
    ).toHaveAttribute('href', GIO_STATION_URL);
    expect(
      within(warningsSection()).getByRole('link', {
        name: /Oficjalne ostrzeżenia IMGW/,
      }),
    ).toHaveAttribute('href', IMGW_WARNINGS_URL);

    phase = 'fail';
    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    expect(await screen.findByText('Nie udało się odświeżyć.')).toBeInTheDocument();
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(airSection()).toHaveTextContent('34');
    expect(warningsSection()).toHaveTextContent('Silny wiatr');
    expect(within(airSection()).getByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć jakości powietrza.',
    );
    expect(within(warningsSection()).getByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć ostrzeżeń IMGW.',
    );
    expect(
      screen.getByRole('link', { name: /Sprawdź radar opadów IMGW/ }),
    ).toHaveAttribute('href', IMGW_RADAR_URL);
    expect(
      within(airSection()).getByRole('link', {
        name: /Oficjalne pomiary: GIOŚ Bielsko-Biała, ul. Partyzantów/,
      }),
    ).toHaveAttribute('href', GIO_STATION_URL);
    expect(
      within(warningsSection()).getByRole('link', {
        name: /Oficjalne ostrzeżenia IMGW/,
      }),
    ).toHaveAttribute('href', IMGW_WARNINGS_URL);

    phase = 'success';
    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    await waitFor(() => {
      expect(screen.queryByText('Nie udało się odświeżyć.')).not.toBeInTheDocument();
    });
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(airSection()).toHaveTextContent('34');
    expect(warningsSection()).toHaveTextContent('Silny wiatr');
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(airQualityFetchMock).toHaveBeenCalledTimes(4);
    expect(warningsFetchMock).toHaveBeenCalledTimes(4);
  });
});

describe('compact tomorrow forecast', () => {
  it('shows the Warsaw tomorrow min/max and day condition with the required context', async () => {
    stubFetch(async () =>
      createResponse(weatherPayload({ daily: DAILY })),
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const section = tomorrowSection();
    expect(section).toHaveTextContent('Jutro');
    expect(section).toHaveTextContent('16 stycznia');
    expect(section).toHaveTextContent('Umiarkowana mżawka');
    expect(section).toHaveTextContent(/Minimalna\s*-1,2\s*°C/);
    expect(section).toHaveTextContent(/Maksymalna\s*5,1\s*°C/);
    // The day condition is truthful about its scope in the section itself;
    // the fuller source explanation lives in the bottom "O danych" instead
    // of being repeated here.
    expect(section.querySelector('.tomorrow-condition-note')).toHaveTextContent(
      'Możliwa w ciągu dnia, nie przez całą dobę.',
    );
    expect(section).not.toHaveTextContent('Prognoza modelowa Open-Meteo.');
    expect(document.querySelector('.about-body')).toHaveTextContent(
      'Model szacuje pogodę dla centrum Bielska-Białej',
    );
    expect(section).not.toHaveTextContent('17 stycznia');
  });

  it('does not fabricate missing daily fields or missing daily data', async () => {
    stubFetch(async () =>
      createResponse(
        weatherPayload({
          daily: dailyForecast([
            { at: TODAY_AT, min: 1, max: 4, code: 3 },
            { at: TOMORROW_AT, min: null, max: 4.25, code: null },
            { at: DAY_AFTER_AT, min: 10, max: 12, code: 0 },
          ]),
        }),
      ),
    );
    const first = render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const section = tomorrowSection();
    expect(section).toHaveTextContent(/Minimalna\s*Brak danych/);
    expect(section).toHaveTextContent(/Maksymalna\s*4,25\s*°C/);
    expect(section).toHaveTextContent('Brak opisu pogody');
    first.unmount();

    stubFetch(async () => createResponse(weatherPayload()));
    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    expect(tomorrowSection()).toHaveTextContent('Brak prognozy na jutro.');
  });

  it('rolls over to the next Warsaw day at midnight without another request', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(Date.UTC(2026, 0, 15, 22, 59, 59));
    const { fetchMock } = stubFetch(async () =>
      createResponse(weatherPayload({ daily: DAILY })),
    );

    render(<App />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(tomorrowSection()).toHaveTextContent('16 stycznia');
    expect(tomorrowSection()).toHaveTextContent('-1,2');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(tomorrowSection()).toHaveTextContent('17 stycznia');
    expect(tomorrowSection()).toHaveTextContent('10°C');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows the intended provider day across the autumn DST transition and rolls over at Warsaw midnight', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(Date.UTC(2026, 9, 25, 11, 0)); // 12:00 CET on Oct 25
    const offsetSeconds = 7200;
    const { fetchMock } = stubFetch(async () =>
      createResponse(
        weatherPayload({
          current: {
            time: Math.floor(Date.UTC(2026, 9, 25, 10, 45) / 1000),
          },
          utcOffsetSeconds: offsetSeconds,
          daily: dailyForecast([
            {
              at: openMeteoDailyTimestamp('2026-10-25', offsetSeconds),
              min: 1,
              max: 3,
              code: 3,
            },
            {
              at: openMeteoDailyTimestamp('2026-10-26', offsetSeconds),
              min: -4.5,
              max: 2.5,
              code: 71,
            },
            {
              at: openMeteoDailyTimestamp('2026-10-27', offsetSeconds),
              min: 10,
              max: 12,
              code: 0,
            },
          ]),
        }),
      ),
    );

    render(<App />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(tomorrowSection()).toHaveTextContent('26 października');
    expect(tomorrowSection()).not.toHaveTextContent('25 października');
    expect(tomorrowSection()).not.toHaveTextContent('27 października');
    expect(tomorrowSection()).toHaveTextContent(/Minimalna\s*-4,5\s*°C/);
    expect(tomorrowSection()).toHaveTextContent(/Maksymalna\s*2,5\s*°C/);
    expect(tomorrowSection()).toHaveTextContent('Słabe opady śniegu');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(12 * 60 * 60 * 1000);
    });
    expect(tomorrowSection()).toHaveTextContent('27 października');
    expect(tomorrowSection()).not.toHaveTextContent('26 października');
    expect(tomorrowSection()).toHaveTextContent(/Minimalna\s*10\s*°C/);
    expect(tomorrowSection()).toHaveTextContent(/Maksymalna\s*12\s*°C/);
    expect(tomorrowSection()).toHaveTextContent('Bezchmurnie');
    expect(tomorrowSection()).not.toHaveTextContent('Słabe opady śniegu');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('multi-source refresh and radar link', () => {
  it('refreshes all sources independently and reports partial failure without hiding usable data', async () => {
    let weatherCount = 0;
    let airCount = 0;
    let warningsCount = 0;
    const { fetchMock, airQualityFetchMock, warningsFetchMock } = stubFetch(
      async () => {
        weatherCount += 1;
        return createResponse(
          weatherPayload(
            weatherCount === 1
              ? {}
              : { current: { time: NOW_MS / 1000, temperature_2m: 3.1 } },
          ),
        );
      },
      {
        airQuality: async () => {
          airCount += 1;
          return airCount === 1
            ? createResponse(airQualityPayload())
            : createResponse(null, { status: 503 });
        },
        warnings: async () => {
          warningsCount += 1;
          return warningsCount === 1
            ? createResponse([])
            : createResponse(warningsPayload([ACTIVE_WARNING]));
        },
      },
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    await flushPromises();
    expect(airSection()).toHaveTextContent('34');
    expect(warningsSection()).toHaveTextContent(/brak ostrzeżeń/i);

    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));
    expect(await screen.findByText('3,1')).toBeInTheDocument();
    expect(await within(airSection()).findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć jakości powietrza.',
    );
    expect(airSection()).toHaveTextContent('34');
    expect(airSection().querySelector('.air-quality-time time')).toHaveTextContent('12:00');
    expect(warningsSection()).toHaveTextContent('Silny wiatr');
    expect(
      await screen.findByText('Odświeżono część danych.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();

    expect(weatherCount).toBe(2);
    expect(airCount).toBe(2);
    expect(warningsCount).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(airQualityFetchMock).toHaveBeenCalledTimes(2);
    expect(warningsFetchMock).toHaveBeenCalledTimes(2);
  });

  it('skips a source in Retry-After cooldown while refreshing available sources and disables when all are cooling', async () => {
    const first = stubFetch(async () => createResponse(weatherPayload()), {
      airQuality: async () =>
        createResponse(null, {
          status: 429,
          headers: { 'retry-after': '60' },
        }),
    });
    const firstRender = render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    await flushPromises();
    expect(airSection()).toHaveTextContent('Open-Meteo ogranicza liczbę zapytań');
    expect(airSection()).toHaveTextContent(
      'Możesz spróbować ponownie po godz. 12:36:00.',
    );
    const button = screen.getByRole('button', { name: 'Odśwież dane' });
    expect(button).toHaveAttribute('aria-disabled', 'false');
    expect(button).toHaveAttribute(
      'aria-describedby',
      'refresh-scope retry-note-air',
    );

    fireEvent.click(button);
    expect(
      await screen.findByText('Sprawdzono dostępne dane.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();
    expect(first.airQualityFetchMock).toHaveBeenCalledTimes(1);
    expect(first.fetchMock).toHaveBeenCalledTimes(2);
    expect(first.warningsFetchMock).toHaveBeenCalledTimes(2);
    firstRender.unmount();

    vi.setSystemTime(NOW_MS);
    const allFailure = stubFetch(
      async () =>
        createResponse(null, { status: 429, headers: { 'retry-after': '60' } }),
      {
        airQuality: async () =>
          createResponse(null, {
            status: 429,
            headers: { 'retry-after': '60' },
          }),
        warnings: async () =>
          createResponse(null, {
            status: 429,
            headers: { 'retry-after': '60' },
          }),
      },
    );
    render(<App />);
    await flushPromises();
    const blockedButton = screen.getByRole('button', { name: 'Odśwież dane' });
    expect(blockedButton).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(blockedButton);
    expect(allFailure.fetchMock).toHaveBeenCalledTimes(1);
    expect(allFailure.airQualityFetchMock).toHaveBeenCalledTimes(1);
    expect(allFailure.warningsFetchMock).toHaveBeenCalledTimes(1);
  });

  it('updates air and warnings while retaining weather on a weather refresh failure', async () => {
    let weatherCount = 0;
    let airCount = 0;
    const { airQualityFetchMock, warningsFetchMock } = stubFetch(
      async () => {
        weatherCount += 1;
        return weatherCount === 1
          ? createResponse(weatherPayload())
          : createResponse(null, { status: 500 });
      },
      {
        airQuality: async () => {
          airCount += 1;
          return airCount === 1
            ? createResponse(airQualityPayload())
            : createResponse(
                airQualityPayload({ current: { european_aqi: 15 } }),
              );
        },
        warnings: async () =>
          createResponse(warningsPayload([ACTIVE_WARNING])),
      },
    );

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    await flushPromises();
    fireEvent.click(screen.getByRole('button', { name: 'Odśwież dane' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się odświeżyć.',
    );
    expect(screen.getByText('2,4')).toBeInTheDocument();
    expect(airSection()).toHaveTextContent('15');
    expect(airSection()).toHaveTextContent('Dobra');
    expect(warningsSection()).toHaveTextContent('Silny wiatr');
    expect(
      await screen.findByText('Odświeżono część danych.', {
        selector: '.refresh-feedback',
      }),
    ).toBeInTheDocument();
    expect(airQualityFetchMock).toHaveBeenCalledTimes(2);
    expect(warningsFetchMock).toHaveBeenCalledTimes(2);
  });

  it('exposes an accessible radar link with the verified official destination and truthful note', async () => {
    stubFetch(async () => createResponse(weatherPayload()));

    render(<App />);
    expect(await screen.findByText('2,4')).toBeInTheDocument();
    const link = screen.getByRole('link', {
      name: /Sprawdź radar opadów IMGW.*otwiera się w nowej karcie/,
    });
    expect(link).toHaveAttribute('href', IMGW_RADAR_URL);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link.getAttribute('href')).toBe(
      'https://meteo.imgw.pl/dyn/index.html#group=radar&param=sri&loc=49.82,19.04,8',
    );
    expect(
      screen.getByText(
        'Radar pokazuje bieżące opady, nie czas ich początku ani końca.',
      ),
    ).toBeVisible();
    const refresh = screen.getByRole('button', { name: 'Odśwież dane' });
    // The scope is an accessible description, not a hover-only title.
    expect(refresh).not.toHaveAttribute('title');
    expect(refresh.getAttribute('aria-describedby')).toContain('refresh-scope');
    expect(refresh).toHaveAccessibleDescription(
      'Odświeża pogodę, jakość powietrza i ostrzeżenia IMGW.',
    );
  });

  it('shows independent loading states before each source resolves', () => {
    stubFetch(
      (_input, init) => pendingResponse(init),
      {
        airQuality: (_input, init) => pendingResponse(init),
        warnings: (_input, init) => pendingResponse(init),
      },
    );

    render(<App />);
    expect(screen.getByText('Pobieranie danych…')).toBeInTheDocument();
    expect(
      screen.getByText('Pobieranie danych o jakości powietrza…'),
    ).toBeInTheDocument();
    expect(screen.getByText('Sprawdzanie ostrzeżeń IMGW…')).toBeInTheDocument();
  });
});
