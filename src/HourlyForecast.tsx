import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { IMGW_RADAR_URL } from './links';
import { WeatherIcon } from './WeatherIcon';
import {
  conditionDescribesPrecedingPeriod,
  getWeatherCondition,
} from './weather/conditions';
import {
  buildUpcomingForecastTimeline,
  getLeadingForecastGapEndUnixSeconds,
  getPrecedingHourRange,
  HOURLY_INTERVAL_SECONDS,
  isPrecedingHourPartiallyElapsed,
  selectUpcomingHourlyForecast,
} from './weather/forecast';
import { getForecastRowNotes } from './weather/forecastRow';
import {
  formatForecastRangeLabels,
  formatHourlyDayMarker,
  formatHourlyTime,
  formatHourlyTimeRange,
  formatHourlyTimeWithZoneQualifier,
  formatMeasurementValue,
  getHourlyRangeEndpoints,
  getHourlyTimeZoneQualifier,
  toIsoTimestamp,
} from './weather/format';
import type { HourlyForecast as HourlyForecastPoint } from './weather/types';

interface HourlyForecastProps {
  hourly: readonly HourlyForecastPoint[] | null;
  nowMs: number;
  outlook?: string | null;
}

function RangeTimes({
  startUnixSeconds,
  endUnixSeconds,
}: {
  startUnixSeconds: number;
  endUnixSeconds: number;
}) {
  const { start, end } = getHourlyRangeEndpoints(startUnixSeconds, endUnixSeconds);

  return (
    <>
      <time dateTime={toIsoTimestamp(startUnixSeconds)}>{start.time}</time>
      {start.qualifier !== null ? (
        <span className="forecast-zone"> ({start.qualifier})</span>
      ) : null}
      <span className="forecast-range-separator">–</span>
      <time dateTime={toIsoTimestamp(endUnixSeconds)}>{end.time}</time>
      {end.qualifier !== null ? (
        <span className="forecast-zone"> ({end.qualifier})</span>
      ) : null}
    </>
  );
}

function DetailValue({
  value,
  unit,
}: {
  value: number | null;
  unit: string;
}) {
  if (value === null) {
    return <span className="measurement-unavailable">Brak danych</span>;
  }
  return (
    <>
      {formatMeasurementValue(value)}
      {unit === '%' ? '' : ' '}
      {unit}
    </>
  );
}

/**
 * Labels missing internal hourly forecast entries by both the uncovered
 * preceding-hour interval and the missing endpoint values. The interval start
 * is derived from the first missing endpoint minus one absolute hour and the
 * end from the last missing endpoint, so midnight and daylight-saving
 * transitions keep their absolute-time qualifiers.
 */
function formatGapLabel(startUnixSeconds: number, endUnixSeconds: number): string {
  const intervalStartUnixSeconds = startUnixSeconds - HOURLY_INTERVAL_SECONDS;
  const missingInterval = formatHourlyTimeRange(
    intervalStartUnixSeconds,
    endUnixSeconds,
  );
  const missingPoints =
    startUnixSeconds === endUnixSeconds
      ? formatHourlyTimeWithZoneQualifier(startUnixSeconds)
      : formatHourlyTimeRange(startUnixSeconds, endUnixSeconds);

  return `Brak danych za ${missingInterval} i na godz. ${missingPoints}`;
}

function formatCoverageGapEnd(endUnixSeconds: number, nowMs: number): string {
  const time = formatHourlyTimeWithZoneQualifier(endUnixSeconds);
  const marker = formatHourlyDayMarker(endUnixSeconds, nowMs);
  if (marker === null) {
    return time;
  }
  return marker === 'Jutro' ? `jutra, ${time}` : `${marker}, ${time}`;
}

interface ForecastRowProps {
  point: HourlyForecastPoint;
  nowMs: number;
  open: boolean;
  onToggle: (endpoint: number, open: boolean) => void;
  onSummaryFocus: (endpoint: number) => void;
  onSummaryBlur: (endpoint: number, element: HTMLElement) => void;
  registerSummary: (endpoint: number, element: HTMLElement | null) => void;
}

function ForecastRow({
  point,
  nowMs,
  open,
  onToggle,
  onSummaryFocus,
  onSummaryBlur,
  registerSummary,
}: ForecastRowProps) {
  const { startUnixSeconds, endUnixSeconds } = getPrecedingHourRange(
    point.atUnixSeconds,
  );
  const rangeLabels = formatForecastRangeLabels(
    startUnixSeconds,
    endUnixSeconds,
  );
  const timeLabel = formatHourlyTime(point.atUnixSeconds);
  const dayMarker = formatHourlyDayMarker(point.atUnixSeconds, nowMs);
  const timeZoneQualifier = getHourlyTimeZoneQualifier(point.atUnixSeconds);
  const condition = getWeatherCondition(point.weatherCode);
  const conditionPrecedingHour = conditionDescribesPrecedingPeriod(point.weatherCode);
  const instantCondition =
    condition !== null && !conditionPrecedingHour ? condition : null;
  const ongoing = isPrecedingHourPartiallyElapsed(point.atUnixSeconds, nowMs);
  const notes = getForecastRowNotes(point);
  const conditionInNotes = notes.some(
    (note) => note.kind === 'condition' || note.kind === 'missing-condition',
  );
  const instantFogLabel =
    instantCondition !== null && instantCondition.family === 'fog'
      ? instantCondition.label
      : null;
  const hasEndpointContext = dayMarker !== null || instantFogLabel !== null;
  const instantConditionVisible = conditionInNotes || instantFogLabel !== null;

  const probabilityValue =
    point.precipitationProbabilityPercent === null
      ? null
      : `${formatMeasurementValue(point.precipitationProbabilityPercent)}%`;
  const probabilityAccessible = probabilityValue ?? 'Brak danych';
  const temperatureValue =
    point.temperatureCelsius === null
      ? null
      : `${formatMeasurementValue(point.temperatureCelsius)}°`;
  const temperatureAccessible =
    point.temperatureCelsius === null
      ? 'Brak danych'
      : `${formatMeasurementValue(point.temperatureCelsius)} stopni Celsjusza`;
  const hiddenInstantCondition =
    instantCondition !== null && !instantConditionVisible
      ? `, ${instantCondition.label}`
      : '';

  return (
    <li className="forecast-item">
      <details
        className="forecast-row"
        data-endpoint={point.atUnixSeconds}
        open={open}
      >
        <summary
          className="forecast-summary"
          ref={(element) => registerSummary(point.atUnixSeconds, element)}
          onFocus={() => onSummaryFocus(point.atUnixSeconds)}
          onBlur={(event) => onSummaryBlur(point.atUnixSeconds, event.currentTarget)}
          onClick={(event) => {
            event.preventDefault();
            onToggle(point.atUnixSeconds, !open);
          }}
        >
          <span className="forecast-range-cell">
            <span className="forecast-range-compact" aria-hidden="true">
              {rangeLabels.compact}
            </span>
            <span className="visually-hidden">
              Godzina {rangeLabels.full}
            </span>
          </span>

          <span className="forecast-probability-cell">
            <span className="forecast-probability-cluster" aria-hidden="true">
              {conditionPrecedingHour && condition !== null ? (
                <span className="forecast-interval-icon">
                  <WeatherIcon
                    family={condition.family}
                    isDay={point.isDay}
                    compact
                  />
                </span>
              ) : null}
              <span
                className={`forecast-probability-value${probabilityValue === null ? ' forecast-probability-value--unavailable' : ''}`}
              >
                {probabilityValue ?? 'Brak danych'}
              </span>
            </span>
            <span className="visually-hidden">
              Szansa opadów {probabilityAccessible}
            </span>
          </span>

          <span className="forecast-endpoint-cell">
            <span className="forecast-endpoint-cluster" aria-hidden="true">
              <span className="forecast-at">o {timeLabel}</span>
              <span className="forecast-endpoint-icon">
                {instantCondition !== null ? (
                  <WeatherIcon
                    family={instantCondition.family}
                    isDay={point.isDay}
                    compact
                  />
                ) : null}
              </span>
              <span
                className={`forecast-temperature${temperatureValue === null ? ' forecast-temperature--unavailable' : ''}`}
              >
                {temperatureValue ?? 'Brak danych'}
              </span>
            </span>
            <span className="visually-hidden">O godzinie {timeLabel}</span>
            <span className="visually-hidden">
              , temperatura {temperatureAccessible}
              {hiddenInstantCondition}
            </span>
            {hasEndpointContext ? (
              <span className="forecast-endpoint-context">
                {dayMarker !== null ? <span>{dayMarker}</span> : null}
                {dayMarker !== null && instantFogLabel !== null ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="visually-hidden">, </span>
                  </>
                ) : null}
                {instantFogLabel !== null ? <span>{instantFogLabel}</span> : null}
              </span>
            ) : null}
          </span>

          <span className="forecast-chevron" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              focusable="false"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>

          {notes.length > 0 ? (
            <span className="forecast-note">
              {notes.map((note, index) => (
                <span
                  className={`forecast-note-item forecast-note-item--${note.kind}`}
                  key={`${note.kind}-${index}`}
                >
                  {index > 0 ? (
                    <>
                      <span className="forecast-note-separator" aria-hidden="true">
                        ·
                      </span>
                      <span className="visually-hidden">, </span>
                    </>
                  ) : null}
                  {note.text}
                </span>
              ))}
            </span>
          ) : null}
        </summary>

        <div className="forecast-details">
          <div className="forecast-detail-group">
            <p className="forecast-detail-heading">
              <RangeTimes
                startUnixSeconds={startUnixSeconds}
                endUnixSeconds={endUnixSeconds}
              />
            </p>
            {ongoing ? (
              <p className="forecast-detail-ongoing">
                Szansa opadów, ich suma i porywy dotyczą całej godziny, także czasu,
                który już minął.
              </p>
            ) : null}

            {conditionPrecedingHour ? (
              condition === null ? (
                <p className="forecast-detail-condition forecast-detail-condition--unavailable">
                  <span className="visually-hidden">
                    Pogoda w poprzedniej godzinie:{' '}
                  </span>
                  <span className="measurement-unavailable">Brak danych</span>
                </p>
              ) : (
                <p className="forecast-detail-condition">
                  <span className="visually-hidden">
                    Pogoda w poprzedniej godzinie:{' '}
                  </span>
                  <WeatherIcon
                    family={condition.family}
                    isDay={point.isDay}
                    compact
                  />
                  <span>{condition.label}</span>
                </p>
              )
            ) : null}

            <dl className="forecast-detail-facts">
              <div className="forecast-detail-fact">
                <dt>Szansa opadów</dt>
                <dd>
                  <DetailValue
                    value={point.precipitationProbabilityPercent}
                    unit="%"
                  />
                </dd>
              </div>
              <div className="forecast-detail-fact">
                <dt>Suma opadów</dt>
                <dd>
                  <DetailValue
                    value={point.precipitationMillimetres}
                    unit="mm"
                  />
                </dd>
              </div>
              <div className="forecast-detail-fact">
                <dt>Porywy do</dt>
                <dd>
                  <DetailValue value={point.windGustsKmh} unit="km/h" />
                </dd>
              </div>
            </dl>
          </div>

          <div className="forecast-detail-group">
            <p className="forecast-detail-heading">
              {dayMarker !== null ? (
                <>
                  <span>{dayMarker}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="visually-hidden">, </span>
                </>
              ) : null}
              <span>O </span>
              <time dateTime={toIsoTimestamp(point.atUnixSeconds)}>
                {timeLabel}
              </time>
              {timeZoneQualifier !== null ? (
                <span className="forecast-zone"> ({timeZoneQualifier})</span>
              ) : null}
            </p>

            {instantCondition !== null ? (
              <p className="forecast-detail-condition">
                <span className="visually-hidden">
                  Pogoda o wskazanej godzinie:{' '}
                </span>
                <WeatherIcon
                  family={instantCondition.family}
                  isDay={point.isDay}
                  compact
                />
                <span>{instantCondition.label}</span>
              </p>
            ) : condition === null ? (
              <p className="forecast-detail-condition forecast-detail-condition--unavailable">
                <span className="visually-hidden">
                  Pogoda o wskazanej godzinie:{' '}
                </span>
                <span className="measurement-unavailable">Brak danych</span>
              </p>
            ) : null}

            <dl className="forecast-detail-facts">
              <div className="forecast-detail-fact">
                <dt>Temperatura</dt>
                <dd>
                  <DetailValue
                    value={point.temperatureCelsius}
                    unit="°C"
                  />
                </dd>
              </div>
              <div className="forecast-detail-fact">
                <dt>Odczuwalna</dt>
                <dd>
                  <DetailValue
                    value={point.apparentTemperatureCelsius}
                    unit="°C"
                  />
                </dd>
              </div>
              <div className="forecast-detail-fact">
                <dt>Wiatr</dt>
                <dd>
                  <DetailValue value={point.windSpeedKmh} unit="km/h" />
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </details>
    </li>
  );
}

export function HourlyForecast({ hourly, nowMs, outlook = null }: HourlyForecastProps) {
  const upcoming = selectUpcomingHourlyForecast(hourly, nowMs);
  const timeline = buildUpcomingForecastTimeline(upcoming);
  const leadingGapEndUnixSeconds = getLeadingForecastGapEndUnixSeconds(hourly, nowMs);
  const [openEndpoints, setOpenEndpoints] = useState<ReadonlySet<number>>(
    () => new Set(),
  );
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const summaryRefs = useRef(new Map<number, HTMLElement>());
  const focusedEndpointRef = useRef<number | null>(null);

  const pointEndpoints = timeline
    .filter(
      (
        entry,
      ): entry is { kind: 'point'; point: HourlyForecastPoint } =>
        entry.kind === 'point',
    )
    .map((entry) => entry.point.atUnixSeconds);
  const pointEndpointsKey = pointEndpoints.join(',');

  const registerSummary = useCallback(
    (endpoint: number, element: HTMLElement | null) => {
      if (element === null) {
        summaryRefs.current.delete(endpoint);
      } else {
        summaryRefs.current.set(endpoint, element);
      }
    },
    [],
  );

  const handleToggle = useCallback((endpoint: number, open: boolean) => {
    setOpenEndpoints((previous) => {
      if (previous.has(endpoint) === open) {
        return previous;
      }
      const next = new Set(previous);
      if (open) {
        next.add(endpoint);
      } else {
        next.delete(endpoint);
      }
      return next;
    });
  }, []);

  const handleSummaryFocus = useCallback((endpoint: number) => {
    focusedEndpointRef.current = endpoint;
  }, []);

  const handleSummaryBlur = useCallback(
    (endpoint: number, element: HTMLElement) => {
      // Chromium also fires blur/focusout while a focused element is being
      // removed. A user-initiated leave happens while the summary stays
      // connected; removal detaches it before this microtask and lets the
      // layout effect below recover focus.
      queueMicrotask(() => {
        if (
          element.isConnected &&
          focusedEndpointRef.current === endpoint
        ) {
          focusedEndpointRef.current = null;
        }
      });
    },
    [],
  );

  useLayoutEffect(() => {
    const focusedEndpoint = focusedEndpointRef.current;
    if (focusedEndpoint === null) {
      return;
    }
    if (summaryRefs.current.has(focusedEndpoint)) {
      return;
    }

    focusedEndpointRef.current = null;
    const activeElement = document.activeElement;
    if (activeElement !== null && activeElement !== document.body) {
      return;
    }

    const endpoints = pointEndpointsKey === '' ? [] : pointEndpointsKey.split(',').map(Number);
    const nextEndpoint =
      endpoints.find((endpoint) => endpoint > focusedEndpoint) ??
      endpoints[endpoints.length - 1];
    if (nextEndpoint !== undefined) {
      summaryRefs.current.get(nextEndpoint)?.focus();
    } else {
      headingRef.current?.focus();
    }
  }, [pointEndpointsKey]);

  return (
    <section className="forecast" aria-labelledby="forecast-heading">
      <h2 className="forecast-heading" id="forecast-heading" ref={headingRef} tabIndex={-1}>
        Najbliższe godziny
      </h2>

      {hourly === null ? (
        <p className="forecast-message">Prognoza jest chwilowo niedostępna.</p>
      ) : upcoming.length === 0 ? (
        <p className="forecast-message">
          Czas podanych godzin już minął. Odśwież dane, aby zobaczyć prognozę na kolejne
          godziny.
        </p>
      ) : (
        <>
          {leadingGapEndUnixSeconds !== null ? (
            <p className="forecast-coverage-warning">
              Brak prognozy godzinowej do{' '}
              {formatCoverageGapEnd(leadingGapEndUnixSeconds, nowMs)}.
            </p>
          ) : null}

          {outlook !== null ? (
            <section className="outlook" aria-labelledby="outlook-heading">
              <h3 className="outlook-heading" id="outlook-heading">
                W skrócie: najbliższe zmiany
              </h3>
              <p className="outlook-text">{outlook}</p>
            </section>
          ) : null}

          <div className="forecast-column-head" aria-hidden="true">
            <span>Godzina</span>
            <span>Szansa opadów</span>
            <span>Temperatura</span>
            <span />
          </div>

          <p className="visually-hidden" id="forecast-scopes">
            Każdy wiersz podaje przedział, szansę opadów i temperaturę. Rozwiń wiersz,
            żeby zobaczyć szczegóły. Wartości przy „O” — temperatura, wiatr i opis mgły —
            dotyczą wskazanej godziny. Szansa opadów, ich suma, porywy i opis opadów
            dotyczą całego podanego przedziału, także gdy już się rozpoczął.
          </p>

          <ol
            className="forecast-list"
            role="list"
            aria-describedby="forecast-scopes"
          >
            {timeline.map((entry) => {
              if (entry.kind === 'gap') {
                return (
                  <li
                    className="forecast-gap"
                    key={`gap-${entry.startUnixSeconds}-${entry.endUnixSeconds}`}
                  >
                    {formatGapLabel(
                      entry.startUnixSeconds,
                      entry.endUnixSeconds,
                    )}
                  </li>
                );
              }

              const point = entry.point;
              return (
                <ForecastRow
                  key={point.atUnixSeconds}
                  point={point}
                  nowMs={nowMs}
                  open={openEndpoints.has(point.atUnixSeconds)}
                  onToggle={handleToggle}
                  onSummaryFocus={handleSummaryFocus}
                  onSummaryBlur={handleSummaryBlur}
                  registerSummary={registerSummary}
                />
              );
            })}
          </ol>
        </>
      )}

      <div className="radar-link-block">
        <a
          className="radar-link"
          href={IMGW_RADAR_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          Sprawdź radar opadów IMGW
          <span aria-hidden="true"> ↗</span>
          <span className="visually-hidden"> (otwiera się w nowej karcie)</span>
        </a>
        <p className="radar-note">
          Radar pokazuje bieżące opady, a nie dokładny czas ich początku ani końca.
        </p>
      </div>
    </section>
  );
}
