import { WeatherIcon } from './WeatherIcon';
import { getWeatherCondition } from './weather/conditions';
import { selectUpcomingHourlyForecast } from './weather/forecast';
import {
  formatHourlyDayMarker,
  formatHourlyTime,
  formatHourlyTimeZoneNote,
  formatMeasurementValue,
  formatTemperatureValue,
  toIsoTimestamp,
} from './weather/format';
import type { HourlyForecast as HourlyForecastPoint } from './weather/types';

interface HourlyForecastProps {
  hourly: readonly HourlyForecastPoint[] | null;
  nowMs: number;
  isStale: boolean;
  refreshFailed: boolean;
}

export function HourlyForecast({
  hourly,
  nowMs,
  isStale,
  refreshFailed,
}: HourlyForecastProps) {
  const upcoming = selectUpcomingHourlyForecast(hourly, nowMs);
  const timeLabels = upcoming.map((point) => formatHourlyTime(point.atUnixSeconds));
  const duplicateTimes = new Set(
    timeLabels.filter((label, index) => timeLabels.indexOf(label) !== index),
  );
  let previousDayMarker: string | null = null;

  return (
    <section className="forecast" aria-labelledby="forecast-heading">
      <h2 className="forecast-heading" id="forecast-heading">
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
          {isStale || refreshFailed ? (
            <p className="forecast-note">
              Prognoza nie została odświeżona. Widzisz godziny z ostatniego pobrania.
            </p>
          ) : null}

          <div className="forecast-head" aria-hidden="true">
            <span>Godzina</span>
            <span>Temperatura</span>
            <span>Pogoda</span>
            <span>Szansa opadów</span>
          </div>

          <ol className="forecast-list" role="list">
            {upcoming.map((point, index) => {
              const timeLabel = timeLabels[index];
              const dayMarker = formatHourlyDayMarker(point.atUnixSeconds, nowMs);
              const showDayMarker = dayMarker !== null && dayMarker !== previousDayMarker;
              if (dayMarker !== null) {
                previousDayMarker = dayMarker;
              }
              const condition = getWeatherCondition(point.weatherCode);
              const timeZoneNote = duplicateTimes.has(timeLabel)
                ? formatHourlyTimeZoneNote(point.atUnixSeconds)
                : '';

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

                  <p className="forecast-temp">
                    <span className="visually-hidden">Temperatura: </span>
                    {point.temperatureCelsius === null ? (
                      <span className="forecast-unavailable">Brak danych</span>
                    ) : (
                      <>
                        <span>{formatTemperatureValue(point.temperatureCelsius)}</span>
                        <span className="forecast-unit">°C</span>
                      </>
                    )}
                  </p>

                  <p className="forecast-condition">
                    <span className="visually-hidden">Pogoda: </span>
                    {condition === null ? null : (
                      <WeatherIcon family={condition.family} isDay={point.isDay} compact />
                    )}
                    <span className="forecast-condition-text">
                      {condition === null ? (
                        <span className="forecast-unavailable">Brak danych</span>
                      ) : (
                        condition.label
                      )}
                    </span>
                  </p>

                  <p className="forecast-probability">
                    <span className="forecast-prob-label" aria-hidden="true">
                      Opady
                    </span>
                    <span className="visually-hidden">Szansa opadów: </span>
                    {point.precipitationProbabilityPercent === null ? (
                      <span className="forecast-unavailable">Brak danych</span>
                    ) : (
                      <>
                        <span>
                          {formatMeasurementValue(point.precipitationProbabilityPercent)}
                        </span>
                        <span className="forecast-unit">%</span>
                      </>
                    )}
                  </p>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
