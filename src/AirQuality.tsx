import type { SourceFailure } from './data/request';
import { getEuropeanAqiCategory } from './air/category';
import { isAirQualityStale } from './air/freshness';
import { describeAirQualityFailure } from './air/presentation';
import type { AirQualitySnapshot } from './air/types';
import {
  GIO_STATION_URL,
  OPEN_METEO_AIR_QUALITY_DOCS_URL,
} from './links';
import {
  formatMeasurementValue,
  formatObservedAtWithZoneQualifier,
  formatObservedTimestamp,
  isSameWarsawDay,
  toIsoTimestamp,
} from './weather/format';

interface AirQualityProps {
  snapshot: AirQualitySnapshot | null;
  failure: SourceFailure | null;
  isBusy: boolean;
  now: number;
  retryNote: string | null;
}

function ConcentrationValue({ value }: { value: number | null }) {
  if (value === null) {
    return <span className="measurement-unavailable">Brak danych</span>;
  }
  return (
    <>
      <span className="measurement-value">{formatMeasurementValue(value)}</span>{' '}
      <span className="measurement-unit">μg/m³</span>
    </>
  );
}

function RetryNote({ note }: { note: string | null }) {
  if (note === null) {
    return null;
  }
  return (
    <p className="retry-note" id="retry-note-air">
      {note}
    </p>
  );
}

export function AirQuality({
  snapshot,
  failure,
  isBusy,
  now,
  retryNote,
}: AirQualityProps) {
  const stale = snapshot !== null && isAirQualityStale(snapshot, now);
  const hasUnavailableValues =
    snapshot !== null &&
    (snapshot.europeanAqi === null ||
      snapshot.pm25MicrogramsPerCubicMetre === null ||
      snapshot.pm10MicrogramsPerCubicMetre === null);
  const allValuesUnavailable =
    snapshot !== null &&
    snapshot.europeanAqi === null &&
    snapshot.pm25MicrogramsPerCubicMetre === null &&
    snapshot.pm10MicrogramsPerCubicMetre === null;
  const category =
    snapshot === null ? null : getEuropeanAqiCategory(snapshot.europeanAqi);

  return (
    <section
      className="air-quality"
      aria-labelledby="air-quality-heading"
      aria-busy={snapshot === null && isBusy ? true : undefined}
    >
      <div className="section-heading-row">
        <h2 className="section-heading" id="air-quality-heading">
          Jakość powietrza
        </h2>
        <span className="section-tag">Model CAMS</span>
      </div>

      {snapshot === null ? (
        failure === null ? (
          <p className="section-message" aria-live="polite">
            Pobieranie danych o jakości powietrza…
          </p>
        ) : (
          <div className="section-error">
            <p className="section-message section-message--strong">
              Nie udało się pobrać danych o jakości powietrza.
            </p>
            <p className="section-detail" role="alert">
              {describeAirQualityFailure(failure)}
            </p>
            <RetryNote note={retryNote} />
          </div>
        )
      ) : (
        <>
          <p className="model-disclaimer">
            <span>Dane modelu na</span>{' '}
            <time dateTime={toIsoTimestamp(snapshot.observedAtUnixSeconds)}>
              {formatObservedTimestamp(snapshot.observedAtUnixSeconds, now)}
            </time>
            {!isSameWarsawDay(snapshot.observedAtUnixSeconds, now) ? null : (
              <span className="visually-hidden">
                {` (${formatObservedAtWithZoneQualifier(snapshot.observedAtUnixSeconds)})`}
              </span>
            )}
            {' '}· Prognoza dla okolicy, nie pomiar ze stacji.
          </p>

          {failure !== null ? (
            <div className="notice notice--compact" role="alert">
              <p>
                <strong>Nie udało się odświeżyć jakości powietrza.</strong>{' '}
                Widzisz ostatnie dostępne dane.{' '}
                <span className="notice-detail">
                  {describeAirQualityFailure(failure)}
                </span>
              </p>
              <RetryNote note={retryNote} />
            </div>
          ) : null}

          <div className="air-quality-index-row">
            <div className="air-quality-index">
              <span className="air-quality-label">
                Europejski indeks AQI (EAQI)
              </span>
              {snapshot.europeanAqi === null || category === null ? (
                <span className="measurement-unavailable">
                  Indeks niedostępny
                </span>
              ) : (
                <>
                  <span className="air-quality-value">
                    {formatMeasurementValue(snapshot.europeanAqi)}
                  </span>
                  <span
                    className="air-quality-category"
                    data-tone={category.tone}
                  >
                    {category.label}
                  </span>
                </>
              )}
            </div>

            <dl
              className="air-quality-facts"
              aria-label="Stężenia pyłów w powietrzu"
            >
              <div className="air-quality-fact">
                <dt>PM2.5</dt>
                <dd>
                  <ConcentrationValue
                    value={snapshot.pm25MicrogramsPerCubicMetre}
                  />
                </dd>
              </div>
              <div className="air-quality-fact">
                <dt>PM10</dt>
                <dd>
                  <ConcentrationValue value={snapshot.pm10MicrogramsPerCubicMetre} />
                </dd>
              </div>
            </dl>
          </div>

          {stale ? (
            <p className="source-status" data-tone="stale">
              Dane sprzed ponad 2 godz.
            </p>
          ) : allValuesUnavailable ? (
            <p className="source-status" data-tone="partial">
              Brak dostępnych danych
            </p>
          ) : hasUnavailableValues ? (
            <p className="source-status" data-tone="partial">
              Część danych jest niedostępna
            </p>
          ) : null}

          <p className="source-links">
            <span>Dane: </span>
            <a
              href={OPEN_METEO_AIR_QUALITY_DOCS_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              CAMS ENSEMBLE przez Open-Meteo
              <span className="visually-hidden"> (otwiera się w nowej karcie)</span>
            </a>
            <span>. </span>
            <a
              href={GIO_STATION_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Oficjalne pomiary: GIOŚ Bielsko-Biała, ul. Partyzantów
              <span className="visually-hidden"> (otwiera się w nowej karcie)</span>
            </a>
            <span>.</span>
          </p>
        </>
      )}
    </section>
  );
}
