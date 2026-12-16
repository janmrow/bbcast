export interface WeatherReading {
  temperatureCelsius: number;
  observedAtUnixSeconds: number;
  apparentTemperatureCelsius: number | null;
  /** Backward-looking precipitation sum; independent of the reporting window. */
  precipitationMillimetres: number | null;
  /** Provider reporting window in seconds for backward-looking accumulations. */
  reportingIntervalSeconds: number | null;
  windSpeedKmh: number | null;
  weatherCode: number | null;
  isDay: boolean | null;
}

export interface HourlyForecast {
  atUnixSeconds: number;
  /**
   * Instantaneous values at `atUnixSeconds`: temperature, apparent
   * temperature and wind speed describe that moment.
   */
  temperatureCelsius: number | null;
  apparentTemperatureCelsius: number | null;
  windSpeedKmh: number | null;
  /**
   * Preceding-hour values: precipitation probability, precipitation sum and
   * maximum gusts describe the hour ending at `atUnixSeconds`.
   */
  precipitationProbabilityPercent: number | null;
  precipitationMillimetres: number | null;
  windGustsKmh: number | null;
  /** Mixed provider semantics: instant for clouds/fog, preceding hour for precipitation. */
  weatherCode: number | null;
  isDay: boolean | null;
}

export interface WeatherSnapshot {
  current: WeatherReading;
  hourly: readonly HourlyForecast[] | null;
}

export type WeatherFailure =
  | { kind: 'network' }
  | { kind: 'timeout' }
  | { kind: 'invalid-data' }
  | { kind: 'http'; status: number; retryAtMs: number | null };
