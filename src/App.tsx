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
      return 'Pobieranie danych trwało zbyt długo. Spróbuj ponownie.';
    case 'invalid-data':
      return 'Nie udało się potwierdzić poprawności danych z Open-Meteo.';
    case 'http':
      if (failure.status === 429) {
        return 'Open-Meteo ogranicza liczbę zapytań. Spróbuj ponownie później.';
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
      ? `Możesz spróbować ponownie po godz. ${formatWarsawTime(retryAt)}.`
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
  let statusTone: 'error' | 'loading' | 'fresh' | 'partial' | 'stale' | 'muted';

  if (reading === null) {
    statusText = isBusy ? 'Pobieranie danych…' : 'Brak aktualnych danych';
    statusTone = isBusy ? 'loading' : 'error';
  } else if (stale) {
    statusText = isBusy
      ? 'Dane są nieaktualne. Mają ponad 30 minut. Odświeżanie danych…'
      : 'Dane są nieaktualne. Mają ponad 30 minut.';
    statusTone = 'stale';
  } else if (isBusy) {
    statusText = hasUnavailableSupplementary
      ? 'Część danych jest niedostępna. Odświeżanie danych…'
      : 'Dane aktualne. Odświeżanie danych…';
    statusTone = 'loading';
  } else if (hasUnavailableSupplementary) {
    statusText = 'Część danych jest niedostępna';
    statusTone = 'partial';
  } else {
    statusText = 'Dane aktualne';
    statusTone = 'fresh';
  }

  if (failure !== null && reading !== null && statusTone === 'fresh') {
    statusTone = 'muted';
  }

  let buttonLabel = 'Odśwież';
  if (coolingDown) {
    buttonLabel = 'Poczekaj chwilę…';
  } else if (isBusy) {
    buttonLabel = reading === null ? 'Pobieranie…' : 'Odświeżanie…';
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
                    <p className="unavailable-title">Nie udało się pobrać danych</p>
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
                <p className="condition condition--unavailable">Brak opisu pogody</p>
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
                <dt>Opady</dt>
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
                        Suma z {formatReportingInterval(reading.precipitation.intervalSeconds)}{' '}
                        przed odczytem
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
                  <span>Dane z</span>{' '}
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
            <strong>Nie udało się odświeżyć danych.</strong> Nadal widzisz ostatnie dostępne dane.{' '}
            {describeFailure(failure)}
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
              Pogoda w BBcast pochodzi z modelu meteorologicznego Open-Meteo dla centrum
              Bielska-Białej (49,82° N, 19,04° E). Open-Meteo może użyć najbliższego punktu
              siatki modelu, więc warunki w poszczególnych dzielnicach i w górach mogą się
              różnić. To dane modelowe, a nie pomiar z lokalnej stacji, i nie służą do oceny
              bezpieczeństwa w górach.
            </p>
            <p>
              Temperatura, temperatura odczuwalna i prędkość wiatru dotyczą chwili podanej przez
              Open-Meteo. Opady to suma z okresu podanego przy wartości, liczona wstecz od tej
              chwili. Nie są prognozą ani natężeniem; deszcz lub śnieg mogły już ustać. Opis
              warunków pochodzi z kodu WMO i przy opadach obejmuje zjawisko z poprzedniego
              okresu. Godziny podajemy w czasie warszawskim.
            </p>
            <p>
              Dane starsze niż 30 minut oznaczamy jako nieaktualne. Możesz je odświeżyć ręcznie.
              Jeśli odświeżenie się nie powiedzie, nadal zobaczysz ostatnie poprawne dane.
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
          Bez kont, reklam i narzędzi analitycznych. Przeglądarka pobiera dane bezpośrednio z
          Open-Meteo, które otrzymuje Twój adres IP. Wybrany motyw zapisujemy tylko w Twojej
          przeglądarce.
        </p>
      </footer>
    </div>
  );
}

export default App;
