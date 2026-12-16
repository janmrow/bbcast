import { WeatherIcon } from './WeatherIcon';
import {
  conditionDescribesPrecedingHour,
  getWeatherCondition,
} from './weather/conditions';
import {
  getPrecedingHourRange,
  selectUpcomingHourlyForecast,
} from './weather/forecast';
import {
  formatHourlyDayMarker,
  formatHourlyTime,
  formatHourlyTimeZoneNote,
  formatMeasurementValue,
  getHourlyTimeZoneQualifier,
  toIsoTimestamp,
} from './weather/format';
import type { HourlyForecast as HourlyForecastPoint } from './weather/types';

interface HourlyForecastProps {
  hourly: readonly HourlyForecastPoint[] | null;
  nowMs: number;
}

function ForecastValue({ value, unit }: { value: number | null; unit: string }) {
  if (value === null) {
    return <span className="forecast-unavailable">Brak danych</span>;
  }
  return (
    <>
      <span className="forecast-value">{formatMeasurementValue(value)}</span>
      <span className="forecast-unit">{unit}</span>
    </>
  );
}

function PrecedingHourLabel({
  atUnixSeconds,
  nowMs,
}: {
  atUnixSeconds: number;
  nowMs: number;
}) {
  const { startUnixSeconds, endUnixSeconds } = getPrecedingHourRange(atUnixSeconds);
  const startLabel = formatHourlyTime(startUnixSeconds);
  const endLabel = formatHourlyTime(endUnixSeconds);
  const startZone = formatHourlyTimeZoneNote(startUnixSeconds);
  const endZone = formatHourlyTimeZoneNote(endUnixSeconds);
  const crossesZones = startZone !== '' && endZone !== '' && startZone !== endZone;
  const startQualifier = crossesZones
    ? startZone
    : getHourlyTimeZoneQualifier(startUnixSeconds);
  const endQualifier = crossesZones ? endZone : getHourlyTimeZoneQualifier(endUnixSeconds);
  const partiallyElapsed = startUnixSeconds * 1000 < nowMs;

  return (
    <p className="forecast-range">
      <span className="visually-hidden">Poprzednia godzina: </span>
      <time dateTime={toIsoTimestamp(startUnixSeconds)}>{startLabel}</time>
      {startQualifier !== null ? (
        <span className="forecast-zone"> ({startQualifier})</span>
      ) : null}
      <span className="forecast-range-separator" aria-hidden="true">
        –
      </span>
      <time dateTime={toIsoTimestamp(endUnixSeconds)}>{endLabel}</time>
      {endQualifier !== null ? (
        <span className="forecast-zone"> ({endQualifier})</span>
      ) : null}
      {partiallyElapsed ? (
        <span className="forecast-partial">część już minęła</span>
      ) : null}
    </p>
  );
}

export function HourlyForecast({ hourly, nowMs }: HourlyForecastProps) {
  const upcoming = selectUpcomingHourlyForecast(hourly, nowMs);
  const timeLabels = upcoming.map((point) => formatHourlyTime(point.atUnixSeconds));
  const duplicateTimes = new Set(
    timeLabels.filter((label, index) => timeLabels.indexOf(label) !== index),
  );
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
          <div className="forecast-head forecast-head--groups" aria-hidden="true">
            <span className="forecast-head-group forecast-head-group--instant">
              O wskazanej godzinie
            </span>
            <span className="forecast-head-group forecast-head-group--interval">
              W poprzedzającej godzinie
            </span>
          </div>

          <div className="forecast-head forecast-head--columns" aria-hidden="true">
            <span>Godzina</span>
            <span>Pogoda</span>
            <span>Temperatura</span>
            <span>Odczuwalna</span>
            <span>Wiatr</span>
            <span>Okres</span>
            <span>Szansa opadów</span>
            <span>Suma opadów</span>
            <span>Porywy</span>
          </div>

          <p className="visually-hidden" id="forecast-scopes">
            Wartości przy podanej godzinie dotyczą tej chwili. Szansa opadów,
            suma opadów i porywy dotyczą godziny poprzedzającej.
          </p>

          <ol
            className="forecast-list"
            role="list"
            aria-describedby="forecast-scopes"
          >
            {upcoming.map((point, index) => {
              const timeLabel = timeLabels[index];
              const dayMarker = formatHourlyDayMarker(point.atUnixSeconds, nowMs);
              const showDayMarker = dayMarker !== null && dayMarker !== previousDayMarker;
              if (dayMarker !== null) {
                previousDayMarker = dayMarker;
              }
              const condition = getWeatherCondition(point.weatherCode);
              const timeZoneNote =
                getHourlyTimeZoneQualifier(point.atUnixSeconds) ??
                (duplicateTimes.has(timeLabel)
                  ? formatHourlyTimeZoneNote(point.atUnixSeconds)
                  : '');
              const conditionPrecedingHour = conditionDescribesPrecedingHour(
                point.weatherCode,
              );

              return (
                <li className="forecast-row" key={point.atUnixSeconds}>
                  <div className="forecast-time">
                    <time dateTime={toIsoTimestamp(point.atUnixSeconds)}>{timeLabel}</time>
                    {dayMarker !== null ? (
                      <span className={showDayMarker ? 'forecast-day' : 'visually-hidden'}>
                        {dayMarker}
                      </span>
                    ) : null}
                    {timeZoneNote !== '' ? (
                      <span className="forecast-zone">{timeZoneNote}</span>
                    ) : null}
                  </div>

                  <p className="forecast-condition">
                    <span className="visually-hidden">Pogoda: </span>
                    {condition === null ? (
                      <span className="forecast-unavailable">Brak danych</span>
                    ) : (
                      <>
                        <WeatherIcon
                          family={condition.family}
                          isDay={point.isDay}
                          compact
                        />
                        <span className="forecast-condition-text">
                          {condition.label}
                        </span>
                        {conditionPrecedingHour ? (
                          <span className="visually-hidden">
                            {' '}
                            — opis dotyczy poprzedzającej godziny
                          </span>
                        ) : null}
                      </>
                    )}
                  </p>

                  <p className="forecast-temp">
                    <span className="visually-hidden">Temperatura: </span>
                    <ForecastValue value={point.temperatureCelsius} unit="°C" />
                  </p>

                  <div className="forecast-instant">
                    <p className="forecast-apparent">
                      <span className="forecast-mobile-label" aria-hidden="true">
                        odczuwalna
                      </span>
                      <span className="visually-hidden">Odczuwalna: </span>
                      <ForecastValue
                        value={point.apparentTemperatureCelsius}
                        unit="°C"
                      />
                    </p>

                    <p className="forecast-wind">
                      <span className="forecast-mobile-label" aria-hidden="true">
                        wiatr
                      </span>
                      <span className="visually-hidden">Wiatr: </span>
                      <ForecastValue value={point.windSpeedKmh} unit="km/h" />
                    </p>
                  </div>

                  <div className="forecast-interval">
                    <PrecedingHourLabel
                      atUnixSeconds={point.atUnixSeconds}
                      nowMs={nowMs}
                    />

                    <div className="forecast-interval-values">
                      <p className="forecast-probability">
                        <span className="forecast-mobile-label" aria-hidden="true">
                          szansa opadów
                        </span>
                        <span className="visually-hidden">Szansa opadów: </span>
                        <ForecastValue
                          value={point.precipitationProbabilityPercent}
                          unit="%"
                        />
                      </p>

                      <p className="forecast-precipitation">
                        <span className="forecast-mobile-label" aria-hidden="true">
                          suma opadów
                        </span>
                        <span className="visually-hidden">Suma opadów: </span>
                        <ForecastValue
                          value={point.precipitationMillimetres}
                          unit="mm"
                        />
                      </p>

                      <p className="forecast-gusts">
                        <span className="forecast-mobile-label" aria-hidden="true">
                          porywy do
                        </span>
                        <span className="visually-hidden">Porywy: </span>
                        <ForecastValue value={point.windGustsKmh} unit="km/h" />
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
