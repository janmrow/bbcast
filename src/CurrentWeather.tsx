import { Hillside } from './Ridge';
import { WeatherIcon } from './WeatherIcon';
import {
  conditionDescribesPrecedingPeriod,
  getWeatherCondition,
} from './weather/conditions';
import {
  formatMeasurementValue,
  formatObservedAtWithZoneQualifier,
  formatObservedTimestamp,
  formatPrecipitationPeriod,
  isSameWarsawDay,
  toIsoTimestamp,
} from './weather/format';
import type { WeatherPresentation } from './weather/presentation';
import type { WeatherFailure, WeatherReading } from './weather/types';

interface CurrentWeatherProps {
  reading: WeatherReading | null;
  failure: WeatherFailure | null;
  refreshBusy: boolean;
  refreshDisabled: boolean;
  refreshDescribedBy: string | undefined;
  now: number;
  presentation: WeatherPresentation;
  refreshFeedback: string | null;
  onRefresh: () => void;
}

function WindIcon() {
  return (
    <svg
      className="fact-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 8h10a2.5 2.5 0 1 0-2.5-2.5" />
      <path d="M3 12h16a2 2 0 1 0-2-2" />
      <path d="M5 16h8a2.5 2.5 0 1 1-2.5 2.5" />
    </svg>
  );
}

function DropIcon() {
  return (
    <svg
      className="fact-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3c-2.2 3.6-6 7.5-6 11a6 6 0 0 0 12 0c0-3.5-3.8-7.4-6-11Z" />
    </svg>
  );
}

function RefreshIcon() {
  return (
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
  );
}

function PrecipitationAmount({ millimetres }: { millimetres: number | null }) {
  if (millimetres === null) {
    return <span className="measurement-unavailable">Brak danych</span>;
  }
  return (
    <>
      <span className="measurement-value">{formatMeasurementValue(millimetres)}</span>{' '}
      <span className="measurement-unit">mm</span>
    </>
  );
}

function ApparentTemperature({ value }: { value: number | null }) {
  if (value === null) {
    return <span className="measurement-unavailable">Brak danych</span>;
  }
  const formatted = formatMeasurementValue(value);
  return (
    <>
      <span className="apparent-value">{formatted}°</span>
      <span className="visually-hidden"> Celsjusza</span>
    </>
  );
}

function MissingPeriodNote() {
  return <span className="measurement-note">Długość okresu nieznana</span>;
}

export function CurrentWeather({
  reading,
  failure,
  refreshBusy,
  refreshDisabled,
  refreshDescribedBy,
  now,
  presentation,
  refreshFeedback,
  onRefresh,
}: CurrentWeatherProps) {
  const condition = reading === null ? null : getWeatherCondition(reading.weatherCode);
  const conditionPrecedingPeriod =
    reading !== null && conditionDescribesPrecedingPeriod(reading.weatherCode);
  const precipitationPeriod =
    reading === null
      ? null
      : formatPrecipitationPeriod(
          reading.observedAtUnixSeconds,
          reading.reportingIntervalSeconds,
        );
  const busyAnnouncement = refreshBusy
    ? reading !== null
      ? 'Odświeżanie danych…'
      : failure !== null
        ? 'Pobieranie danych…'
        : ''
    : '';
  const sameWarsawDay =
    reading !== null && isSameWarsawDay(reading.observedAtUnixSeconds, now);
  const showPastPeriodNote =
    conditionPrecedingPeriod &&
    precipitationPeriod !== null &&
    !precipitationPeriod.includes('przed odczytem') &&
    precipitationPeriod !== 'w poprzednim okresie';

  return (
    <section
      className={`current-column${presentation.isUnavailableState ? ' current-column--unavailable' : ''}`}
      aria-labelledby="current-weather-heading"
    >
      <h2 className="visually-hidden" id="current-weather-heading">
        Aktualna pogoda
      </h2>

      {reading === null ? (
        failure === null ? (
          <div className="current-panel current-panel--loading" aria-busy="true">
            <div className="hero">
              <div className="hero-primary" aria-hidden="true">
                <p className="temperature temperature--empty">
                  <span className="temperature-placeholder" />
                </p>
                <span className="apparent-placeholder" />
              </div>
              <span className="condition-placeholder" aria-hidden="true" />
            </div>
            <Hillside />
            <div className="facts-placeholder" aria-hidden="true">
              <span />
              <span />
            </div>
          </div>
        ) : (
          <div className="current-panel current-panel--unavailable">
            <div className="unavailable">
              <p className="unavailable-title">Nie udało się pobrać danych</p>
              <p className="unavailable-detail" role="alert">
                {presentation.failureMessage}
              </p>
              {presentation.retryNote !== null ? (
                <p className="retry-note" id="retry-note">
                  {presentation.retryNote}
                </p>
              ) : null}
            </div>
            <Hillside />
          </div>
        )
      ) : (
        <div className="current-panel">
          <div className="hero">
            <div className="hero-primary">
              <p className="temperature">
                <span className="temperature-value">
                  {formatMeasurementValue(reading.temperatureCelsius)}
                </span>
                <span className="temperature-unit">°C</span>
              </p>
              <dl className="apparent" aria-label="Temperatura odczuwalna">
                <dt>Odczuwalna</dt>
                <dd>
                  <ApparentTemperature value={reading.apparentTemperatureCelsius} />
                </dd>
              </dl>
            </div>

            <div className="hero-condition">
              {condition === null ? (
                <p className="condition-label condition-label--unavailable">
                  Brak opisu pogody
                </p>
              ) : conditionPrecedingPeriod ? (
                <div className="condition-block condition-block--precip">
                  <WeatherIcon family={condition.family} isDay={reading.isDay} />
                  <p className="condition-label">{condition.label}</p>
                  <p className="condition-precip">
                    <span className="condition-period">{precipitationPeriod}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="visually-hidden">, </span>
                    <span className="condition-amount">
                      <span className="visually-hidden">Opady: </span>
                      <PrecipitationAmount
                        millimetres={reading.precipitationMillimetres}
                      />
                    </span>
                  </p>
                  {showPastPeriodNote ? (
                    <p className="condition-period-note">przed odczytem</p>
                  ) : null}
                  {reading.reportingIntervalSeconds === null ? (
                    <MissingPeriodNote />
                  ) : null}
                </div>
              ) : (
                <div className="condition-block">
                  <WeatherIcon family={condition.family} isDay={reading.isDay} />
                  <p className="condition-label">{condition.label}</p>
                </div>
              )}
            </div>
          </div>

          <Hillside />

          <dl
            className="current-facts"
            aria-label="Szczegóły aktualnej pogody"
          >
            <div className="fact">
              <dt>
                <WindIcon />
                <span>Wiatr</span>
              </dt>
              <dd>
                {reading.windSpeedKmh === null ? (
                  <span className="measurement-unavailable">Brak danych</span>
                ) : (
                  <>
                    <span className="fact-value">
                      {formatMeasurementValue(reading.windSpeedKmh)}
                    </span>{' '}
                    <span className="measurement-unit">km/h</span>
                  </>
                )}
              </dd>
            </div>

            {conditionPrecedingPeriod ? null : (
              <div className="fact fact--precip">
                <dt>
                  <DropIcon />
                  <span>Opady</span>
                </dt>
                <dd>
                  <span className="fact-value">
                    <PrecipitationAmount
                      millimetres={reading.precipitationMillimetres}
                    />
                  </span>
                  <span className="precip-period">
                    <span className="visually-hidden">, okres </span>
                    {precipitationPeriod}
                  </span>{' '}
                  {reading.reportingIntervalSeconds === null ? (
                    <MissingPeriodNote />
                  ) : null}
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}

      <div className="status-row">
        <div className="status-info">
          <div className="status-line">
            <p
              className="status"
              data-tone={presentation.statusTone}
              role="status"
              aria-live="polite"
            >
              {presentation.statusText ?? ''}
            </p>
            {reading !== null ? (
              <p className="observed">
                <span>Stan na</span>{' '}
                <time dateTime={toIsoTimestamp(reading.observedAtUnixSeconds)}>
                  {formatObservedTimestamp(reading.observedAtUnixSeconds, now)}
                </time>
                {sameWarsawDay ? (
                  <span className="visually-hidden">
                    {`, pełny czas odczytu: ${formatObservedAtWithZoneQualifier(reading.observedAtUnixSeconds)}`}
                  </span>
                ) : null}
              </p>
            ) : null}
          </div>
          <p
            className="refresh-feedback"
            aria-live="polite"
            aria-atomic="true"
          >
            {refreshFeedback ?? ''}
          </p>
        </div>

        <button
          className={`refresh${presentation.isUnavailableState ? ' refresh--labelled' : ''}`}
          type="button"
          onClick={onRefresh}
          aria-disabled={refreshDisabled}
          aria-busy={refreshBusy}
          aria-describedby={
            ['refresh-scope', refreshDescribedBy]
              .filter((value): value is string => Boolean(value))
              .join(' ') || undefined
          }
          title="Odświeża pogodę, jakość powietrza i ostrzeżenia IMGW"
          data-busy={refreshBusy ? 'true' : 'false'}
        >
          <RefreshIcon />
          <span className="refresh-label">Odśwież</span>
        </button>
        <span className="visually-hidden" id="refresh-scope">
          Odświeża pogodę, jakość powietrza i ostrzeżenia IMGW.
        </span>
      </div>

      <span className="visually-hidden" aria-live="polite" aria-atomic="true">
        {busyAnnouncement}
      </span>

      {failure !== null && reading !== null ? (
        <p className="notice" role="alert">
          <strong>Nie udało się odświeżyć.</strong> Widzisz ostatnie dostępne dane.{' '}
          <span className="notice-detail">{presentation.failureMessage}</span>
          {presentation.retryNote !== null ? (
            <span className="retry-note" id="retry-note">
              {presentation.retryNote}
            </span>
          ) : null}
        </p>
      ) : null}
    </section>
  );
}
