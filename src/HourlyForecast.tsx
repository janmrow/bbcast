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
import {
  formatHourlyDayMarker,
  formatHourlyTime,
  formatHourlyTimeRange,
  formatHourlyTimeWithZoneQualifier,
  formatMeasurementValue,
  getHourlyRangeEndpoints,
  getHourlyTimeZoneQualifier,
  toIsoTimestamp,
  type HourlyRangeEndpoint,
} from './weather/format';
import type { HourlyForecast as HourlyForecastPoint } from './weather/types';

interface HourlyForecastProps {
  hourly: readonly HourlyForecastPoint[] | null;
  nowMs: number;
  outlook?: string | null;
}

function ForecastValue({ value, unit }: { value: number | null; unit: string }) {
  if (value === null) {
    return <span className="forecast-unavailable">Brak danych</span>;
  }
  return (
    <span className="forecast-number">
      <span className="forecast-value">{formatMeasurementValue(value)}</span>
      <span className="forecast-unit">{unit}</span>
    </span>
  );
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
      <span className="forecast-range-separator" aria-hidden="true">
        –
      </span>
      <time dateTime={toIsoTimestamp(endUnixSeconds)}>{end.time}</time>
      {end.qualifier !== null ? (
        <span className="forecast-zone"> ({end.qualifier})</span>
      ) : null}
    </>
  );
}

function formatGapEndpoint(endpoint: HourlyRangeEndpoint): string {
  return endpoint.qualifier === null
    ? endpoint.time
    : `${endpoint.time} (${endpoint.qualifier})`;
}

/**
 * Labels missing hourly forecast entries rather than a precipitation
 * accumulation interval. Short gaps name each missing entry; longer gaps stay
 * compact with the entry count and the existing range formatter, which keeps
 * midnight, DST and repeated-hour handling intact.
 */
function formatGapLabel(startUnixSeconds: number, endUnixSeconds: number): string {
  if (startUnixSeconds === endUnixSeconds) {
    return `Brak prognozy na ${formatHourlyTimeWithZoneQualifier(startUnixSeconds)}`;
  }

  const missingCount =
    (endUnixSeconds - startUnixSeconds) / HOURLY_INTERVAL_SECONDS + 1;
  if (missingCount === 2) {
    const { start, end } = getHourlyRangeEndpoints(startUnixSeconds, endUnixSeconds);
    return `Brak 2 wpisów godzinowych (${formatGapEndpoint(start)}, ${formatGapEndpoint(end)})`;
  }

  return `Brak ${missingCount} wpisów godzinowych (${formatHourlyTimeRange(startUnixSeconds, endUnixSeconds)})`;
}

function formatCoverageGapEnd(endUnixSeconds: number, nowMs: number): string {
  const time = formatHourlyTimeWithZoneQualifier(endUnixSeconds);
  const marker = formatHourlyDayMarker(endUnixSeconds, nowMs);
  if (marker === null) {
    return time;
  }
  return marker === 'Jutro' ? `jutra, ${time}` : `${marker}, ${time}`;
}

function PrecedingHourRange({
  atUnixSeconds,
  nowMs,
}: {
  atUnixSeconds: number;
  nowMs: number;
}) {
  const { startUnixSeconds, endUnixSeconds } = getPrecedingHourRange(atUnixSeconds);
  const partiallyElapsed = isPrecedingHourPartiallyElapsed(atUnixSeconds, nowMs);

  return (
    <p className="forecast-range">
      <span className="forecast-range-text">
        <span className="visually-hidden">Poprzednia godzina: </span>
        <RangeTimes
          startUnixSeconds={startUnixSeconds}
          endUnixSeconds={endUnixSeconds}
        />
      </span>
      {partiallyElapsed ? (
        <>
          <span className="forecast-ongoing" aria-hidden="true">
            <span className="forecast-partial">w trakcie</span>
            <span className="forecast-whole-hour">· cała godzina</span>
          </span>
          <span className="visually-hidden">
            Część tego okresu już minęła. Podane wartości dotyczą całej godziny.
          </span>
        </>
      ) : null}
    </p>
  );
}

export function HourlyForecast({ hourly, nowMs, outlook = null }: HourlyForecastProps) {
  const upcoming = selectUpcomingHourlyForecast(hourly, nowMs);
  const timeline = buildUpcomingForecastTimeline(upcoming);
  const leadingGapEndUnixSeconds = getLeadingForecastGapEndUnixSeconds(hourly, nowMs);
  let previousDayMarker: string | null = null;

  return (
    <section className="forecast" aria-labelledby="forecast-heading">
      <h2 className="forecast-heading" id="forecast-heading">
        Godzina po godzinie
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
                W najbliższych godzinach
              </h3>
              <p className="outlook-text">{outlook}</p>
            </section>
          ) : null}

          <p className="forecast-caption" aria-hidden="true">
            Szansa opadów, suma i porywy: cały podany przedział.
          </p>

          <div className="forecast-head forecast-head--groups" aria-hidden="true">
            <span className="forecast-head-group forecast-head-group--interval">
              W podanym przedziale
            </span>
            <span className="forecast-head-group forecast-head-group--instant">
              O wskazanej godzinie
            </span>
          </div>

          <div className="forecast-head forecast-head--columns" aria-hidden="true">
            <span>Okres</span>
            <span>Szansa opadów</span>
            <span>Porywy do</span>
            <span>Suma opadów</span>
            <span>O godzinie</span>
            <span>Temperatura</span>
            <span>Odczuwalna</span>
            <span>Wiatr</span>
          </div>

          <p className="visually-hidden" id="forecast-scopes">
            Wartości o godzinie podanej po „O” dotyczą tej chwili. Szansa opadów, suma
            opadów i porywy dotyczą pełnej podanej godziny, także gdy już się rozpoczęła.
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
              const timeLabel = formatHourlyTime(point.atUnixSeconds);
              const dayMarker = formatHourlyDayMarker(point.atUnixSeconds, nowMs);
              const showDayMarker = dayMarker !== null && dayMarker !== previousDayMarker;
              if (dayMarker !== null) {
                previousDayMarker = dayMarker;
              }
              const condition = getWeatherCondition(point.weatherCode);
              const timeZoneNote =
                getHourlyTimeZoneQualifier(point.atUnixSeconds) ?? '';
              const conditionPrecedingHour = conditionDescribesPrecedingPeriod(
                point.weatherCode,
              );

              return (
                <li className="forecast-row" key={point.atUnixSeconds}>
                  <div className="forecast-interval-group">
                    <div className="forecast-interval-header">
                      <PrecedingHourRange
                        atUnixSeconds={point.atUnixSeconds}
                        nowMs={nowMs}
                      />
                      {conditionPrecedingHour && condition !== null ? (
                        <p className="forecast-condition forecast-condition--interval">
                          <span className="visually-hidden">
                            Pogoda w poprzedniej godzinie:{' '}
                          </span>
                          <WeatherIcon
                            family={condition.family}
                            isDay={point.isDay}
                            compact
                          />
                          <span className="forecast-condition-text">
                            {condition.label}
                          </span>
                        </p>
                      ) : null}
                    </div>

                    <div className="forecast-interval-values">
                      <p className="forecast-probability">
                        <span className="forecast-mobile-label" aria-hidden="true">
                          Szansa opadów
                        </span>
                        <span className="visually-hidden">Szansa opadów: </span>
                        <ForecastValue
                          value={point.precipitationProbabilityPercent}
                          unit="%"
                        />
                      </p>

                      <p className="forecast-gusts">
                        <span className="forecast-mobile-label" aria-hidden="true">
                          Porywy do
                        </span>
                        <span className="visually-hidden">Porywy do: </span>
                        <ForecastValue value={point.windGustsKmh} unit="km/h" />
                      </p>

                      <p className="forecast-precipitation">
                        <span className="forecast-mobile-label" aria-hidden="true">
                          Suma opadów
                        </span>
                        <span className="visually-hidden">Suma opadów: </span>
                        <ForecastValue
                          value={point.precipitationMillimetres}
                          unit="mm"
                        />
                      </p>
                    </div>
                  </div>

                  <div className="forecast-instant-group">
                    <div className="forecast-instant-header">
                      <p className="forecast-time">
                        <span className="forecast-time-prefix" aria-hidden="true">
                          O{' '}
                        </span>
                        <span className="visually-hidden">O godzinie </span>
                        <time dateTime={toIsoTimestamp(point.atUnixSeconds)}>
                          {timeLabel}
                        </time>
                        {dayMarker !== null ? (
                          <span
                            className={showDayMarker ? 'forecast-day' : 'visually-hidden'}
                          >
                            {dayMarker}
                          </span>
                        ) : null}
                        {timeZoneNote !== '' ? (
                          <span className="forecast-zone">{timeZoneNote}</span>
                        ) : null}
                      </p>

                      {condition === null ? (
                        <p className="forecast-condition forecast-condition--instant forecast-condition--unavailable">
                          <span className="visually-hidden">Pogoda: </span>
                          <span className="forecast-unavailable">Brak danych</span>
                        </p>
                      ) : !conditionPrecedingHour ? (
                        <p className="forecast-condition forecast-condition--instant">
                          <span className="visually-hidden">
                            Pogoda o wskazanej godzinie:{' '}
                          </span>
                          <WeatherIcon
                            family={condition.family}
                            isDay={point.isDay}
                            compact
                          />
                          <span className="forecast-condition-text">
                            {condition.label}
                          </span>
                        </p>
                      ) : null}
                    </div>

                    <div className="forecast-instant-values">
                      <p className="forecast-temp">
                        <span className="forecast-mobile-label" aria-hidden="true">
                          Temperatura
                        </span>
                        <span className="visually-hidden">Temperatura: </span>
                        <ForecastValue value={point.temperatureCelsius} unit="°C" />
                      </p>

                      <p className="forecast-apparent">
                        <span className="forecast-mobile-label" aria-hidden="true">
                          Odczuwalna
                        </span>
                        <span className="visually-hidden">Odczuwalna: </span>
                        <ForecastValue
                          value={point.apparentTemperatureCelsius}
                          unit="°C"
                        />
                      </p>

                      <p className="forecast-wind">
                        <span className="forecast-mobile-label" aria-hidden="true">
                          Wiatr
                        </span>
                        <span className="visually-hidden">Wiatr: </span>
                        <ForecastValue value={point.windSpeedKmh} unit="km/h" />
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
