import {
  formatDailyDate,
  formatMeasurementValue,
} from './weather/format';
import { getWeatherCondition } from './weather/conditions';
import { selectTomorrowForecast } from './weather/tomorrow';
import type { DailyForecast } from './weather/types';
import { WeatherIcon } from './WeatherIcon';

interface TomorrowForecastProps {
  daily: readonly DailyForecast[] | null;
  nowMs: number;
}

function TemperatureValue({ value }: { value: number | null }) {
  if (value === null) {
    return <span className="measurement-unavailable">Brak danych</span>;
  }
  return (
    <>
      <span className="measurement-value">{formatMeasurementValue(value)}</span>
      <span className="measurement-unit">°C</span>
    </>
  );
}

export function TomorrowForecast({ daily, nowMs }: TomorrowForecastProps) {
  const tomorrow = selectTomorrowForecast(daily, nowMs);
  const condition =
    tomorrow === null ? null : getWeatherCondition(tomorrow.weatherCode);

  return (
    <section className="tomorrow" aria-labelledby="tomorrow-heading">
      <div className="section-heading-row">
        <h2 className="section-heading" id="tomorrow-heading">
          Jutro
        </h2>
        {tomorrow !== null ? (
          <span className="section-tag tomorrow-date">
            {formatDailyDate(tomorrow.dateUnixSeconds)}
          </span>
        ) : null}
      </div>

      {tomorrow === null ? (
        <p className="section-message">
          {daily === null ? 'Brak prognozy na jutro.' : 'Brak danych na jutro.'}
        </p>
      ) : (
        <>
            <div className="tomorrow-summary">
              <div className="tomorrow-condition">
                {condition === null ? (
                  <p className="condition-label condition-label--unavailable">
                    Brak opisu pogody
                  </p>
                ) : (
                  <>
                    <WeatherIcon family={condition.family} isDay={true} compact />
                    <p className="condition-label">{condition.label}</p>
                  </>
                )}
              </div>
              <p className="tomorrow-condition-note">
                Możliwa pogoda w ciągu dnia: najbardziej znaczący warunek, nie
                przez całą dobę.
              </p>
            </div>

          <dl
            className="tomorrow-temperatures"
            aria-label="Temperatura na jutro"
          >
            <div className="tomorrow-temperature">
              <dt>Minimalna</dt>
              <dd>
                <TemperatureValue value={tomorrow.temperatureMinCelsius} />
              </dd>
            </div>
            <div className="tomorrow-temperature">
              <dt>Maksymalna</dt>
              <dd>
                <TemperatureValue value={tomorrow.temperatureMaxCelsius} />
              </dd>
            </div>
          </dl>

          <p className="tomorrow-source">Prognoza modelowa Open-Meteo.</p>
        </>
      )}
    </section>
  );
}
