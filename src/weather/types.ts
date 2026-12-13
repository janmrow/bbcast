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

export type WeatherFailure =
  | { kind: 'network' }
  | { kind: 'timeout' }
  | { kind: 'invalid-data' }
  | { kind: 'http'; status: number; retryAtMs: number | null };
