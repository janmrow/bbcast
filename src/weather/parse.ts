import { isSupportedWeatherCode } from './conditions';
import { isPlausibleWeatherLocation } from './location';
import type { PrecipitationReading, WeatherReading } from './types';

const MAX_FUTURE_TOLERANCE_MS = 10 * 60 * 1000;
const MAX_PRECIPITATION_INTERVAL_SECONDS = 24 * 60 * 60;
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

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function hasUnit(units: Record<string, unknown>, variable: string, unit: string): boolean {
  return units[variable] === unit;
}

function parsePrecipitation(
  current: Record<string, unknown>,
  units: Record<string, unknown>,
): PrecipitationReading | null {
  const amount = current.precipitation;
  const interval = current.interval;

  if (
    !hasUnit(units, 'precipitation', 'mm') ||
    !hasUnit(units, 'interval', 'seconds') ||
    !isNonNegativeNumber(amount) ||
    typeof interval !== 'number' ||
    !Number.isSafeInteger(interval) ||
    interval <= 0 ||
    interval > MAX_PRECIPITATION_INTERVAL_SECONDS
  ) {
    return null;
  }

  return { millimetres: amount, intervalSeconds: interval };
}

/**
 * Validates the untrusted Open-Meteo payload before it reaches the UI.
 * The core reading (temperature, location and source timestamp) is required.
 * Supplementary values are validated independently: a missing, malformed or
 * unsupported value becomes unavailable without hiding a valid core reading.
 */
export function parseWeatherResponse(
  payload: unknown,
  nowMs: number = Date.now(),
): WeatherReading {
  if (!isRecord(payload) || !isRecord(payload.current) || !isRecord(payload.current_units)) {
    throw new InvalidWeatherDataError();
  }

  const current = payload.current;
  const units = payload.current_units;
  const latitude = payload.latitude;
  const longitude = payload.longitude;
  const temperature = current.temperature_2m;
  const timestamp = current.time;

  if (!isPlausibleWeatherLocation(latitude, longitude)) {
    throw new InvalidWeatherDataError();
  }

  if (!isFiniteNumber(temperature)) {
    throw new InvalidWeatherDataError();
  }

  if (!hasUnit(units, 'temperature_2m', '°C')) {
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

  const apparentTemperatureCelsius =
    hasUnit(units, 'apparent_temperature', '°C') && isFiniteNumber(current.apparent_temperature)
      ? current.apparent_temperature
      : null;

  const windSpeedKmh =
    hasUnit(units, 'wind_speed_10m', 'km/h') && isNonNegativeNumber(current.wind_speed_10m)
      ? current.wind_speed_10m
      : null;

  const weatherCode =
    hasUnit(units, 'weather_code', 'wmo code') && isSupportedWeatherCode(current.weather_code)
      ? current.weather_code
      : null;

  const isDay = current.is_day === 0 ? false : current.is_day === 1 ? true : null;

  return {
    temperatureCelsius: temperature,
    observedAtUnixSeconds: timestamp,
    apparentTemperatureCelsius,
    precipitation: parsePrecipitation(current, units),
    windSpeedKmh,
    weatherCode,
    isDay,
  };
}
