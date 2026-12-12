import { isPlausibleWeatherLocation } from './location';
import type { WeatherReading } from './types';

const MAX_FUTURE_TOLERANCE_MS = 10 * 60 * 1000;
export const MAX_DATE_MS = 8_640_000_000_000_000;

export class InvalidWeatherDataError extends Error {
  constructor() {
    super('The weather response does not match the expected contract.');
    this.name = 'InvalidWeatherDataError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates the untrusted Open-Meteo payload before it reaches the UI.
 * A response is accepted only when it carries a finite Celsius temperature,
 * a plausible Unix-seconds timestamp and coordinates close to the fixed
 * Bielsko-Biała reference point.
 */
export function parseWeatherResponse(
  payload: unknown,
  nowMs: number = Date.now(),
): WeatherReading {
  if (!isRecord(payload) || !isRecord(payload.current) || !isRecord(payload.current_units)) {
    throw new InvalidWeatherDataError();
  }

  const latitude = payload.latitude;
  const longitude = payload.longitude;
  const temperature = payload.current.temperature_2m;
  const unit = payload.current_units.temperature_2m;
  const timestamp = payload.current.time;

  if (!isPlausibleWeatherLocation(latitude, longitude)) {
    throw new InvalidWeatherDataError();
  }

  if (typeof temperature !== 'number' || !Number.isFinite(temperature)) {
    throw new InvalidWeatherDataError();
  }

  if (unit !== '°C') {
    throw new InvalidWeatherDataError();
  }

  if (typeof timestamp !== 'number' || !Number.isSafeInteger(timestamp)) {
    throw new InvalidWeatherDataError();
  }

  const timestampMs = timestamp * 1000;
  if (timestampMs > MAX_DATE_MS || timestampMs < -MAX_DATE_MS) {
    throw new InvalidWeatherDataError();
  }

  if (timestampMs > nowMs + MAX_FUTURE_TOLERANCE_MS) {
    throw new InvalidWeatherDataError();
  }

  return {
    temperatureCelsius: temperature,
    observedAtUnixSeconds: timestamp,
  };
}
