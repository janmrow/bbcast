import './styles.css';
import { AppearanceControl } from './AppearanceControl';
import { HourlyForecast } from './HourlyForecast';
import { useAppearance } from './appearance';
import { WeatherIcon } from './WeatherIcon';
import {
  conditionDescribesPrecedingPeriod,
  getWeatherCondition,
} from './weather/conditions';
import {
  formatHourlyTimeRange,
  formatMeasurementValue,
  formatObservedAt,
  formatReportingInterval,
  formatTemperatureValue,
  toIsoTimestamp,
} from './weather/format';
import { getOutlookSummary } from './weather/outlook';
import { getWeatherPresentation } from './weather/presentation';
import { describeRefreshOutcome } from './weather/refresh';
import { useWeather } from './weather/useWeather';
import { useWeatherClock } from './weather/useWeatherClock';

const SECONDS_PER_DAY = 24 * 60 * 60;

function App() {
  const { preference, setPreference } = useAppearance();
  const { snapshot, failure, isBusy, refresh, refreshOutcome } = useWeather();
  const reading = snapshot?.current ?? null;
  const retryAt = failure?.kind === 'http' ? failure.retryAtMs : null;
  const now = useWeatherClock(reading, retryAt, snapshot?.hourly ?? null);
  const presentation = getWeatherPresentation({ reading, failure, isBusy, now });
  const { isUnavailable, isUnavailableState } = presentation;
  const { retryNote } = presentation;
  const outlook = snapshot === null ? null : getOutlookSummary(snapshot.hourly, now);
  const refreshFeedback =
    refreshOutcome === null ? null : describeRefreshOutcome(refreshOutcome);
  const busyAnnouncement = isBusy
    ? reading !== null
      ? 'Odświeżanie danych…'
      : failure !== null
        ? 'Pobieranie danych…'
        : ''
    : '';

  const handleRefresh = () => {
    if (isUnavailable) {
      return;
    }
    refresh();
  };

  const condition = reading === null ? null : getWeatherCondition(reading.weatherCode);
  // Open-Meteo builds current conditions from 15-minutely model data; its
  // current.interval is the validated backward-looking window. By the same
  // provider contract as hourly data, precipitation weather codes describe
  // that preceding window while cloud and fog codes describe the instant.
  const conditionPrecedingPeriod =
    reading !== null && conditionDescribesPrecedingPeriod(reading.weatherCode);
  const reportingInterval = reading?.reportingIntervalSeconds ?? null;
  const precipPeriodText =
    reading === null || reportingInterval === null
      ? null
      : reportingInterval === SECONDS_PER_DAY
        ? `${formatReportingInterval(reportingInterval)} przed odczytem`
        : formatHourlyTimeRange(
            reading.observedAtUnixSeconds - reportingInterval,
            reading.observedAtUnixSeconds,
          );
  const precipPeriodAccessible =
    reading === null || reportingInterval === null
      ? null
      : reportingInterval === SECONDS_PER_DAY
        ? `${formatReportingInterval(reportingInterval)} przed odczytem`
        : `${formatHourlyTimeRange(
            reading.observedAtUnixSeconds - reportingInterval,
            reading.observedAtUnixSeconds,
          )} przed odczytem`;
  const conditionScopeAccessible =
    reading !== null && conditionPrecedingPeriod
      ? precipPeriodAccessible !== null
        ? `${
            reading.precipitationMillimetres !== null
              ? 'opis i suma opadów dotyczą'
              : 'opis dotyczy'
          } okresu ${precipPeriodAccessible}`
        : 'opis dotyczy okresu poprzedzającego odczyt'
      : null;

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
                      {presentation.failureMessage}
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

                  <dl className="reading-facts" aria-label="Szczegóły aktualnej pogody">
                    <div className="reading-fact">
                      <dt>Odczuwalna</dt>
                      <dd>
                        {reading.apparentTemperatureCelsius === null ? (
                          <span className="measurement-unavailable">Brak danych</span>
                        ) : (
                          <>
                            <span>
                              {formatMeasurementValue(reading.apparentTemperatureCelsius)}
                            </span>{' '}
                            <span className="reading-fact-unit">°C</span>
                          </>
                        )}
                      </dd>
                    </div>

                    <div className="reading-fact">
                      <dt>Wiatr</dt>
                      <dd>
                        {reading.windSpeedKmh === null ? (
                          <span className="measurement-unavailable">Brak danych</span>
                        ) : (
                          <>
                            <span>{formatMeasurementValue(reading.windSpeedKmh)}</span>{' '}
                            <span className="reading-fact-unit">km/h</span>
                          </>
                        )}
                      </dd>
                    </div>

                    {!conditionPrecedingPeriod ? (
                      <div className="reading-fact reading-fact--precip">
                        <dt>Opady</dt>
                        <dd>
                          {reading.precipitationMillimetres === null ? (
                            <span className="measurement-unavailable">Brak danych</span>
                          ) : (
                            <>
                              <span className="measurement-value">
                                {formatMeasurementValue(reading.precipitationMillimetres)}
                              </span>{' '}
                              <span className="reading-fact-unit">mm</span>
                            </>
                          )}
                          {precipPeriodText !== null ? (
                            <>
                              {' '}
                              <span className="measurement-note">{precipPeriodText}</span>
                            </>
                          ) : (
                            <>
                              {' '}
                              <span className="measurement-note">
                                Długość okresu nieznana
                              </span>
                            </>
                          )}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </>
              )}
            </div>

            <div className="reading-aside">
              <div className="reading-condition">
                {reading === null ? (
                  failure === null ? (
                    <span className="condition-placeholder" aria-hidden="true" />
                  ) : null
                ) : condition === null ? (
                  <p className="condition condition--unavailable">Brak opisu pogody</p>
                ) : (
                  <p
                    className={
                      conditionPrecedingPeriod
                        ? 'condition condition--preceding'
                        : 'condition'
                    }
                  >
                    <WeatherIcon family={condition.family} isDay={reading.isDay} />
                    <span className="condition-text">
                      {conditionPrecedingPeriod ? (
                        <span className="condition-line">
                          <span className="condition-scope" aria-hidden="true">
                            {precipPeriodText ?? 'w poprzednim okresie'}
                          </span>
                          <span className="condition-dot" aria-hidden="true">
                            ·
                          </span>
                          <span className="condition-label">{condition.label}</span>
                          <span className="condition-dot" aria-hidden="true">
                            ·
                          </span>
                          <span className="visually-hidden">Opady: </span>
                          {reading.precipitationMillimetres === null ? (
                            <span className="measurement-unavailable">Brak danych</span>
                          ) : (
                            <span className="condition-amount">
                              <span className="measurement-value">
                                {formatMeasurementValue(
                                  reading.precipitationMillimetres,
                                )}
                              </span>{' '}
                              <span className="measurement-unit">mm</span>
                            </span>
                          )}
                          {precipPeriodText === null ? (
                            <>
                              <span className="condition-dot" aria-hidden="true">
                                ·
                              </span>
                              <span className="condition-duration">
                                Długość okresu nieznana
                              </span>
                            </>
                          ) : null}
                        </span>
                      ) : (
                        <span className="condition-label">{condition.label}</span>
                      )}
                      {conditionScopeAccessible !== null ? (
                        <span className="visually-hidden">
                          {' '}
                          — {conditionScopeAccessible}
                        </span>
                      ) : null}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="provenance">
            <div className="provenance-info">
              <p
                className="status"
                data-tone={presentation.statusTone}
                role="status"
                aria-live="polite"
              >
                {presentation.statusText}
              </p>

              {reading !== null ? (
                <p className="observed">
                  <span>Stan na</span>{' '}
                  <time dateTime={toIsoTimestamp(reading.observedAtUnixSeconds)}>
                    {formatObservedAt(reading.observedAtUnixSeconds)}
                  </time>
                </p>
              ) : null}
              <p className="source-note">Dane modelowe Open-Meteo</p>
            </div>

            <button
              className="refresh"
              type="button"
              onClick={handleRefresh}
              aria-disabled={isUnavailable}
              aria-busy={isBusy}
              aria-describedby={retryNote !== null ? 'retry-note' : undefined}
              data-busy={isBusy ? 'true' : 'false'}
            >
              <svg
                className="refresh-icon"
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
              >
                <path
                  className="refresh-icon-arrow"
                  d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"
                />
                <path className="refresh-icon-arrow" d="M19.5 4.5v4.2h-4.2" />
                <circle className="refresh-icon-dot" cx="12" cy="12" r="1.75" />
              </svg>
              <span>Odśwież</span>
            </button>
            <p
              className="refresh-feedback"
              aria-live="polite"
              aria-atomic="true"
            >
              {refreshFeedback ?? ''}
            </p>
            <span className="visually-hidden" aria-live="polite" aria-atomic="true">
              {busyAnnouncement}
            </span>
          </div>
        </section>

        {failure !== null && reading !== null ? (
          <p className="notice" role="alert">
            <strong>Nie udało się odświeżyć danych.</strong> Nadal widzisz ostatnie dostępne dane.{' '}
            {presentation.failureMessage}
            {retryNote !== null ? (
              <span className="retry-note" id="retry-note">
                {retryNote}
              </span>
            ) : null}
          </p>
        ) : null}

        {snapshot !== null ? (
          <HourlyForecast
            hourly={snapshot.hourly}
            nowMs={now}
            outlook={outlook}
          />
        ) : null}

        <details className="about">
          <summary>O danych</summary>
          <div className="about-body">
            <section>
              <h3>Skąd pochodzą dane?</h3>
              <p>
                Pogodę dla centrum Bielska-Białej (49,82° N, 19,04° E) pobieramy z Open-Meteo.
                Są to dane z modeli meteorologicznych, a nie pomiar z lokalnej stacji. Open-Meteo
                może użyć najbliższego punktu siatki modelu, więc warunki w dzielnicach i w górach
                mogą się różnić. BBcast nie służy do oceny bezpieczeństwa w górach.
              </p>
            </section>
            <section>
              <h3>Jak czytać aktualną pogodę?</h3>
              <p>
                Temperatura, temperatura odczuwalna i prędkość wiatru dotyczą podanej chwili.
                Opady to suma za wskazany okres, liczona wstecz od czasu odczytu; deszcz lub
                śnieg mogły już ustać. Przy opisie opadów podajemy ten sam okres co przy sumie
                opadów. Opis warunków pochodzi z kodu WMO: przy opadach odnosi się do okresu
                poprzedzającego odczyt, a przy chmurach i mgle do chwili odczytu. Jeśli długość
                okresu jest nieznana, pokazujemy „Długość okresu nieznana”.
              </p>
            </section>
            <section>
              <h3>Jak czytać prognozę?</h3>
              <p>
                Temperatura, temperatura odczuwalna i prędkość wiatru dotyczą podanej godziny —
                w prognozie oznaczamy ją „O …”. Szansa opadów, suma opadów i porywy dotyczą
                podanego przedziału, czyli godziny poprzedzającej podaną godzinę, np. wpis 14:00
                opisuje okres od 13:00 do 14:00; pierwsza widoczna godzina może obejmować czas,
                który już częściowo minął, ale podane wartości nadal dotyczą całej tej godziny
                (oznaczamy to jako „w trakcie · cała godzina”). Porywy to maksimum z tej
                godziny, a suma opadów to prognozowana ilość w milimetrach. Szansa opadów
                określa prawdopodobieństwo, że w tej godzinie spadnie ponad 0,1 mm; nie jest
                intensywnością ani gwarancją. Opis warunków pochodzi z kodu WMO: dla chmur i
                mgły dotyczy podanej godziny, a dla opadów poprzedzającego przedziału. Gdy
                brakuje początku godzinowej prognozy, przed podsumowaniem pokazujemy, do której
                godziny jej nie ma. Krótkie podsumowanie najbliższych godzin powstaje z tych
                samych danych i wskazuje wybrane zmiany pogody. Szczegółowe informacje o
                opadach znajdziesz w prognozie godzinowej. Poszczególne godziny znikają z
                listy, gdy ich czas minie, a brakujące wpisy godzinowe wewnątrz listy są
                oznaczane jako brak prognozy.
              </p>
            </section>
            <section>
              <h3>Kiedy dane są aktualne?</h3>
              <p>
                Status aktualności dotyczy bieżącego odczytu. Odczyt starszy niż 30 minut
                oznaczamy jako nieaktualny; niedostępna prognoza godzinowa ma osobny komunikat
                i nie zmienia tego statusu. Dane możesz odświeżyć ręcznie. Jeśli pobieranie się
                nie powiedzie, nadal zobaczysz ostatnie poprawnie pobrane dane. Po udanym
                odświeżeniu krótko potwierdzamy sprawdzenie danych, a gdy źródło poda nowszy
                czas odczytu, informujemy o nowszym odczycie. Wszystkie godziny podajemy według
                czasu obowiązującego w Polsce.
              </p>
            </section>
          </div>
        </details>
      </main>

      <footer className="footer">
        <p>
          Dane modelowe:{' '}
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
