import { useEffect, useState } from 'react';
import './styles.css';
import { AppearanceControl } from './AppearanceControl';
import { useAppearance } from './appearance';
import { WeatherIcon } from './WeatherIcon';
import { getWeatherCondition } from './weather/conditions';
import {
  formatMeasurementValue,
  formatObservedAt,
  formatReportingInterval,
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
  const { preference, setPreference } = useAppearance();
  const { reading, failure, isBusy, refresh } = useWeather();
  const retryAt = failure?.kind === 'http' ? failure.retryAtMs : null;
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

  const hasUnavailableSupplementary =
    reading !== null &&
    (reading.apparentTemperatureCelsius === null ||
      reading.precipitation === null ||
      reading.windSpeedKmh === null ||
      reading.weatherCode === null);

  let statusText: string;
  let statusTone: 'error' | 'loading' | 'fresh' | 'partial' | 'stale';

  if (reading === null) {
    statusText = isBusy ? 'Pobieram aktualną pogodę…' : 'Brak aktualnego odczytu.';
    statusTone = isBusy ? 'loading' : 'error';
  } else if (stale) {
    statusText = isBusy
      ? 'Dane nieaktualne: odczyt starszy niż 30 minut. Aktualizuję dane…'
      : 'Dane nieaktualne: odczyt starszy niż 30 minut.';
    statusTone = 'stale';
  } else if (isBusy) {
    statusText = hasUnavailableSupplementary
      ? 'Dane częściowo dostępne. Aktualizuję dane…'
      : 'Dane aktualne. Aktualizuję dane…';
    statusTone = 'loading';
  } else if (hasUnavailableSupplementary) {
    statusText = 'Dane częściowo dostępne.';
    statusTone = 'partial';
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

  const condition = reading === null ? null : getWeatherCondition(reading.weatherCode);
  const isUnavailableState = reading === null && failure !== null;

  return (
    <div className="page">
      <header className="masthead">
        <div className="masthead-identity">
          <h1 className="brand">BBcast</h1>
          <p className="location">Bielsko-Biała</p>
        </div>
        <AppearanceControl preference={preference} onChange={setPreference} />
      </header>

      <main>
        <section
          className={`reading${isUnavailableState ? ' reading--unavailable' : ''}`}
          aria-labelledby="current-weather-heading"
        >
          <h2 className="visually-hidden" id="current-weather-heading">
            Aktualna pogoda
          </h2>

          <div className="reading-top">
            <div className="reading-primary">
              {reading === null ? (
                failure === null ? (
                  <div className="reading-placeholder" aria-hidden="true">
                    <p className="temperature temperature--empty" aria-hidden="true">
                      <span className="temperature-placeholder" />
                    </p>
                    <span className="apparent-placeholder" />
                  </div>
                ) : (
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
                )
              ) : (
                <>
                  <p className="temperature">
                    <span className="temperature-value">
                      {formatTemperatureValue(reading.temperatureCelsius)}
                    </span>
                    <span className="temperature-unit">°C</span>
                  </p>

                  <dl className="apparent">
                    <div className="apparent-row">
                      <dt className="apparent-label">Odczuwalna</dt>
                      <dd className="apparent-value">
                        {reading.apparentTemperatureCelsius === null ? (
                          <span className="measurement-unavailable">Brak danych</span>
                        ) : (
                          <>
                            <span>
                              {formatMeasurementValue(reading.apparentTemperatureCelsius)}
                            </span>{' '}
                            <span className="apparent-unit">°C</span>
                          </>
                        )}
                      </dd>
                    </div>
                  </dl>
                </>
              )}
            </div>

            <div className="reading-condition">
              {reading === null ? (
                failure === null ? (
                  <span className="condition-placeholder" aria-hidden="true" />
                ) : null
              ) : condition === null ? (
                <p className="condition condition--unavailable">Brak danych o warunkach</p>
              ) : (
                <p className="condition">
                  <WeatherIcon family={condition.family} isDay={reading.isDay} />
                  <span>{condition.label}</span>
                </p>
              )}
            </div>
          </div>

          {reading !== null ? (
            <dl className="measurements" aria-label="Szczegóły aktualnej pogody">
              <div className="measurement">
                <dt>Opad</dt>
                <dd>
                  {reading.precipitation === null ? (
                    <span className="measurement-unavailable">Brak danych</span>
                  ) : (
                    <>
                      <span className="measurement-value">
                        {formatMeasurementValue(reading.precipitation.millimetres)}
                      </span>{' '}
                      <span className="measurement-unit">mm</span>
                      <span className="measurement-note">
                        w ciągu {formatReportingInterval(reading.precipitation.intervalSeconds)}
                      </span>
                    </>
                  )}
                </dd>
              </div>

              <div className="measurement">
                <dt>Wiatr</dt>
                <dd>
                  {reading.windSpeedKmh === null ? (
                    <span className="measurement-unavailable">Brak danych</span>
                  ) : (
                    <>
                      <span className="measurement-value">
                        {formatMeasurementValue(reading.windSpeedKmh)}
                      </span>{' '}
                      <span className="measurement-unit">km/h</span>
                    </>
                  )}
                </dd>
              </div>
            </dl>
          ) : failure === null ? (
            <div className="measurements-placeholder" aria-hidden="true">
              <span className="measurement-placeholder" />
              <span className="measurement-placeholder" />
            </div>
          ) : null}

          <div className="provenance">
            <div className="provenance-info">
              <p className="status" data-tone={statusTone} role="status" aria-live="polite">
                {statusText}
              </p>

              {reading !== null ? (
                <p className="observed">
                  <span>Dane modelu na</span>{' '}
                  <time dateTime={toIsoTimestamp(reading.observedAtUnixSeconds)}>
                    {formatObservedAt(reading.observedAtUnixSeconds)}
                  </time>
                </p>
              ) : null}
            </div>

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

        <details className="about">
          <summary>O danych</summary>
          <div className="about-body">
            <p>
              To modelowe warunki dla stałego punktu w centrum Bielska-Białej (49,82, 19,04), nie
              pomiar z lokalnej stacji ani ocena bezpieczeństwa w górach. Open-Meteo może użyć
              najbliższego punktu siatki modelu.
            </p>
            <p>
              Temperatura, odczuwalna i wiatr dotyczą chwili podanej przez Open-Meteo. Opis
              warunków pochodzi z kodu WMO: dla opadów obejmuje zjawisko z poprzedniego okresu,
              a nie tylko samą chwilę. Opad to suma z podanego przedziału, liczona wstecz od tej
              chwili; nie jest prognozą ani natężeniem.
            </p>
            <p>
              Odczyty starsze niż 30 minut oznaczamy jako nieaktualne. Dane odświeżasz ręcznie, a
              po nieudanej próbie pozostaje ostatni poprawny odczyt.
            </p>
          </div>
        </details>
      </main>

      <footer className="footer">
        <p>
          Dane:{' '}
          <a href="https://open-meteo.com/" rel="noopener">
            Open-Meteo
          </a>
          . Licencja:{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">
            CC BY 4.0
          </a>
          .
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
