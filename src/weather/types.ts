export interface WeatherReading {
  temperatureCelsius: number;
  observedAtUnixSeconds: number;
}

export type WeatherFailure =
  | { kind: 'network' }
  | { kind: 'timeout' }
  | { kind: 'invalid-data' }
  | { kind: 'http'; status: number; retryAfterSeconds: number | null };
