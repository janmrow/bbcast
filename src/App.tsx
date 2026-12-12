import { useEffect, useState } from 'react';
import './styles.css';
import {
  formatObservedAt,
  formatTemperatureValue,
  formatWarsawTime,
  toIsoTimestamp,
} from './weather/format';
import { isWeatherStale, STALE_AFTER_MS } from './weather/freshness';
import type { WeatherFailure, WeatherReading } from './weather/types';
import { useWeather } from './weather/useWeather';

const CLOCK_TICK_MS = 30_000;
const MAX_BROWSER_TIMEOUT_MS = 2_147_483_647;

function useNow(reading: WeatherReading | null, retryAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    const handleVisibilityChange = () => setNow(Date.now());
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (reading === null) {
      return;
    }

    setNow(Date.now());

    const staleAtMs = reading.observedAtUnixSeconds * 1000 + STALE_AFTER_MS + 1;
    const delayMs = staleAtMs - Date.now();
    if (delayMs <= 0) {
      return;
    }

    const timeoutId = window.setTimeout(() => setNow(Date.now()), delayMs);
    return () => window.clearTimeout(timeoutId);
  }, [reading]);

  useEffect(() => {
    if (retryAt === null) {
      return;
    }

    setNow(Date.now());

    let timeoutId: number | undefined;
    const scheduleDeadlineUpdate = () => {
      const remainingMs = retryAt - Date.now();
      if (remainingMs <= 0) {
        setNow(Date.now());
        return;
      }

      timeoutId = window.setTimeout(
        () => {
          if (Date.now() < retryAt) {
            scheduleDeadlineUpdate();
            return;
          }
          setNow(Date.now());
        },
        Math.min(remainingMs, MAX_BROWSER_TIMEOUT_MS),
      );
    };

    scheduleDeadlineUpdate();
    return () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [retryAt]);

  return now;
}

function getRetryAt(failure: WeatherFailure | null, failureAt: number | null): number | null {
  if (
    failure?.kind !== 'http' ||
    failure.retryAfterSeconds === null ||
    failure.retryAfterSeconds <= 0 ||
    failureAt === null
  ) {
    return null;
  }

  return failureAt + failure.retryAfterSeconds * 1000;
}

function describeFailure(failure: WeatherFailure): string {
  switch (failure.kind) {
    case 'network':
      return 'Nie udało się połączyć z Open-Meteo. Sprawdź połączenie z internetem i spróbuj ponownie.';
    case 'timeout':
      return 'Serwer Open-Meteo nie odpowiedział w ciągu 10 sekund. Spróbuj ponownie.';
    case 'invalid-data':
      return 'Odpowiedź Open-Meteo nie zawierała poprawnych danych pogodowych. Nie wyświetlamy niepewnych danych.';
    case 'http':
      if (failure.status === 429) {
        return 'Serwer Open-Meteo ograniczył liczbę zapytań. Odczekaj przed kolejną próbą.';
      }
      return `Serwer Open-Meteo zwrócił błąd HTTP ${failure.status}. Spróbuj ponownie później.`;
  }
}

function App() {
  const { reading, phase, failure, failureAt, isBusy, refresh } = useWeather();
  const retryAt = getRetryAt(failure, failureAt);
  const now = useNow(reading, retryAt);
  const stale = reading !== null && isWeatherStale(reading, now);
  const coolingDown = retryAt !== null && now < retryAt;
  const isUnavailable = isBusy || coolingDown;
  const retryNote =
    retryAt !== null && now < retryAt
      ? `Kolejna próba będzie możliwa po ${formatWarsawTime(retryAt)}.`
      : null;

  const handleRefresh = () => {
    if (isUnavailable) {
      return;
    }
    refresh();
  };

  let statusText: string;
  let statusTone: 'error' | 'loading' | 'fresh' | 'stale';

  if (reading === null) {
    statusText = isBusy ? 'Pobieram aktualną temperaturę…' : 'Brak aktualnego odczytu.';
    statusTone = isBusy ? 'loading' : 'error';
  } else if (stale) {
    statusText = isBusy
      ? 'Dane nieaktualne — odczyt starszy niż 30 minut. Aktualizuję dane…'
      : 'Dane nieaktualne — odczyt starszy niż 30 minut.';
    statusTone = 'stale';
  } else if (isBusy) {
    statusText = 'Dane aktualne. Aktualizuję dane…';
    statusTone = 'loading';
  } else {
    statusText = 'Dane aktualne.';
    statusTone = 'fresh';
  }

  let buttonLabel = 'Odśwież dane';
  if (coolingDown) {
    buttonLabel = 'Odczekaj…';
  } else if (isBusy) {
    buttonLabel = reading === null ? 'Pobieram…' : 'Aktualizuję…';
  } else if (failure !== null) {
    buttonLabel = 'Spróbuj ponownie';
  }

  const emptyMark = phase === 'loading' ? '…' : '—';

  return (
    <div className="page">
      <header className="masthead">
        <h1 className="brand">BBcast</h1>
        <p className="location">Bielsko-Biała</p>
      </header>

      <main>
        <section className="hero" aria-labelledby="temperature-heading">
          <div className="hero-main">
            <h2 className="eyebrow" id="temperature-heading">
              Aktualna temperatura
            </h2>

            {reading === null ? (
              <>
                <p className="temperature temperature--empty" aria-hidden="true">
                  {emptyMark}
                </p>
                {failure !== null ? (
                  <div className="unavailable">
                    <p className="unavailable-title">Dane są chwilowo niedostępne</p>
                    <p className="unavailable-detail" role="alert">
                      {describeFailure(failure)}
                    </p>
                    {retryNote !== null ? (
                      <p className="retry-note" id="retry-note">
                        {retryNote}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : (
              <>
                <p className="temperature">
                  <span className="temperature-value">
                    {formatTemperatureValue(reading.temperatureCelsius)}
                  </span>
                  <span className="temperature-unit">°C</span>
                </p>
                <p className="observed">
                  <span>Dane modelu na</span>{' '}
                  <time dateTime={toIsoTimestamp(reading.observedAtUnixSeconds)}>
                    {formatObservedAt(reading.observedAtUnixSeconds)}
                  </time>
                </p>
              </>
            )}

            <p className="status" data-tone={statusTone} role="status" aria-live="polite">
              {statusText}
            </p>
          </div>

          <div className="hero-aside">
            <button
              className="refresh"
              type="button"
              onClick={handleRefresh}
              aria-disabled={isUnavailable}
              aria-describedby={retryNote !== null ? 'retry-note' : undefined}
            >
              {buttonLabel}
            </button>
          </div>
        </section>

        {failure !== null && reading !== null ? (
          <p className="notice" role="alert">
            <strong>Nie udało się odświeżyć danych.</strong> {describeFailure(failure)}
            {retryNote !== null ? (
              <span className="retry-note" id="retry-note">
                {retryNote}
              </span>
            ) : null}
          </p>
        ) : null}

        <section className="context" aria-labelledby="about-data">
          <h2 id="about-data">O danych</h2>
          <p>
            To modelowa temperatura powietrza dla Bielska-Białej, nie pomiar z lokalnej stacji
            ani ocena bezpieczeństwa w górach.
          </p>
          <p>
            Stały punkt odniesienia to centrum miasta (49,82, 19,04). Open-Meteo może użyć
            najbliższego punktu siatki modelu.
          </p>
          <p>Odczyty starsze niż 30 minut oznaczamy jako nieaktualne. Dane odświeżasz ręcznie.</p>
        </section>
      </main>

      <footer className="footer">
        <p>
          Dane:{' '}
          <a href="https://open-meteo.com/" rel="noopener">
            Open-Meteo
          </a>{' '}
          ·{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">
            CC BY 4.0
          </a>
        </p>
        <p>
          Bez kont, reklam i analityki. Zapytanie o pogodę trafia bezpośrednio do Open-Meteo,
          które widzi adres IP.
        </p>
      </footer>
    </div>
  );
}

export default App;
