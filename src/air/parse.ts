import { MAX_DATE_MS } from '../data/request';
import { isPlausibleWeatherLocation } from '../weather/location';
import type { AirQualitySnapshot } from './types';

const MAX_FUTURE_TOLERANCE_MS = 10 * 60 * 1000;

export class InvalidAirQualityDataError extends Error {
  constructor() {
    super('The air-quality response does not match the expected contract.');
    this.name = 'InvalidAirQualityDataError';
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

function readNonNegativeMeasurement(
  current: Record<string, unknown>,
  units: Record<string, unknown>,
  variable: string,
  expectedUnit: string,
): number | null {
  if (units[variable] !== expectedUnit) {
    return null;
  }
  const value = current[variable];
  return isNonNegativeNumber(value) ? value : null;
}

/**
 * Validates the untrusted Open-Meteo air-quality response. Coordinates use
 * the same Bielsko-Biała plausibility box as weather; the source timestamp
 * identifies the hourly model data. EAQI and pollutant concentrations are
 * independent fields and missing values stay null rather than being inferred.
 */
export function parseAirQualityResponse(
  payload: unknown,
  nowMs: number = Date.now(),
): AirQualitySnapshot {
  if (!isRecord(payload) || !isRecord(payload.current) || !isRecord(payload.current_units)) {
    throw new InvalidAirQualityDataError();
  }

  if (!isPlausibleWeatherLocation(payload.latitude, payload.longitude)) {
    throw new InvalidAirQualityDataError();
  }

  const current = payload.current;
  const units = payload.current_units;
  const unitsTime = units.time;
  const timestamp = current.time;

  if (unitsTime !== 'unixtime') {
    throw new InvalidAirQualityDataError();
  }
  if (typeof timestamp !== 'number' || !Number.isSafeInteger(timestamp)) {
    throw new InvalidAirQualityDataError();
  }

  const timestampMs = timestamp * 1000;
  if (timestampMs > MAX_DATE_MS || timestampMs < -MAX_DATE_MS) {
    throw new InvalidAirQualityDataError();
  }
  if (timestampMs > nowMs + MAX_FUTURE_TOLERANCE_MS) {
    throw new InvalidAirQualityDataError();
  }

  return {
    observedAtUnixSeconds: timestamp,
    pm25MicrogramsPerCubicMetre: readNonNegativeMeasurement(
      current,
      units,
      'pm2_5',
      'μg/m³',
    ),
    pm10MicrogramsPerCubicMetre: readNonNegativeMeasurement(
      current,
      units,
      'pm10',
      'μg/m³',
    ),
    europeanAqi: readNonNegativeMeasurement(
      current,
      units,
      'european_aqi',
      'EAQI',
    ),
  };
}
