export interface PrecipitationReading {
  millimetres: number;
  intervalSeconds: number;
}

export interface WeatherReading {
  temperatureCelsius: number;
  observedAtUnixSeconds: number;
  apparentTemperatureCelsius: number | null;
  precipitation: PrecipitationReading | null;
  windSpeedKmh: number | null;
  weatherCode: number | null;
  isDay: boolean | null;
}

export interface HourlyForecast {
  atUnixSeconds: number;
  temperatureCelsius: number | null;
  weatherCode: number | null;
  precipitationProbabilityPercent: number | null;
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
