import { MAX_DATE_MS } from '../data/request';
import { isSupportedWeatherCode } from './conditions';
import { isUsefulHourlyForecast } from './forecast';
import { isPlausibleWeatherLocation } from './location';
import type { DailyForecast, HourlyForecast, WeatherSnapshot } from './types';

const MAX_FUTURE_TOLERANCE_MS = 10 * 60 * 1000;
const MAX_PRECIPITATION_INTERVAL_SECONDS = 24 * 60 * 60;
/**
 * `forecast_hours=7` starts at the provider's current hour, so the last point
 * is at most about six hours ahead of the request time. The two-hour margin
 * covers hour rounding, request-boundary and clock-skew differences without
 * broadening the short-term horizon meaningfully. Only future timestamps are
 * bounded: old or already-started points are handled by the display layer.
 * Unix seconds are absolute, so Warsaw DST transitions need no special case.
 */
const MAX_HOURLY_FUTURE_OFFSET_MS = 8 * 60 * 60 * 1000;
const MAX_DAILY_PAST_OFFSET_MS = 2 * 24 * 60 * 60 * 1000;
const MAX_DAILY_FUTURE_OFFSET_MS = 4 * 24 * 60 * 60 * 1000;
const MAX_UTC_OFFSET_SECONDS = 24 * 60 * 60;
const DAY_SECONDS = 24 * 60 * 60;
export { MAX_DATE_MS };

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

function parsePrecipitationMillimetres(
  current: Record<string, unknown>,
  units: Record<string, unknown>,
): number | null {
  const amount = current.precipitation;
  return hasUnit(units, 'precipitation', 'mm') && isNonNegativeNumber(amount)
    ? amount
    : null;
}

function parseReportingIntervalSeconds(
  current: Record<string, unknown>,
  units: Record<string, unknown>,
): number | null {
  const interval = current.interval;
  if (
    !hasUnit(units, 'interval', 'seconds') ||
    typeof interval !== 'number' ||
    !Number.isSafeInteger(interval) ||
    interval <= 0 ||
    interval > MAX_PRECIPITATION_INTERVAL_SECONDS
  ) {
    return null;
  }

  return interval;
}

function readHourlyVariable<T>(
  hourly: Record<string, unknown>,
  units: Record<string, unknown>,
  variable: string,
  expectedUnit: string,
  length: number,
  parseValue: (value: unknown) => T | null,
): Array<T | null> | null {
  if (!hasUnit(units, variable, expectedUnit)) {
    return null;
  }

  const values = hourly[variable];
  if (!Array.isArray(values) || values.length !== length) {
    return null;
  }

  return Array.from(values, (value) => parseValue(value));
}

/**
 * Validates hourly arrays against the provider contract. `temperature_2m`,
 * `apparent_temperature` and `wind_speed_10m` are instantaneous at their
 * timestamp; `precipitation_probability`, `precipitation` (sum) and
 * `wind_gusts_10m` (maximum) describe the preceding hour; `weather_code` is
 * instant for clouds/fog and preceding-hour for precipitation. Every variable
 * is associated strictly with `time` by index and degrades independently.
 */
function parseHourlyForecast(
  payload: Record<string, unknown>,
  nowMs: number,
): readonly HourlyForecast[] | null {
  const hourly = payload.hourly;
  const units = payload.hourly_units;

  if (!isRecord(hourly) || !isRecord(units) || !hasUnit(units, 'time', 'unixtime')) {
    return null;
  }

  const times = hourly.time;
  if (!Array.isArray(times) || times.length === 0) {
    return null;
  }

  const timestamps: number[] = [];
  let previous: number | null = null;
  for (const value of times) {
    if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
      return null;
    }

    const timestampMs = value * 1000;
    if (timestampMs > MAX_DATE_MS || timestampMs < -MAX_DATE_MS) {
      return null;
    }

    if (timestampMs > nowMs + MAX_HOURLY_FUTURE_OFFSET_MS) {
      return null;
    }

    if (previous !== null && value <= previous) {
      return null;
    }

    timestamps.push(value);
    previous = value;
  }

  const length = timestamps.length;
  const temperatures = readHourlyVariable(
    hourly,
    units,
    'temperature_2m',
    '°C',
    length,
    (value) => (isFiniteNumber(value) ? value : null),
  );
  const apparentTemperatures = readHourlyVariable(
    hourly,
    units,
    'apparent_temperature',
    '°C',
    length,
    (value) => (isFiniteNumber(value) ? value : null),
  );
  const weatherCodes = readHourlyVariable(
    hourly,
    units,
    'weather_code',
    'wmo code',
    length,
    (value) => (isSupportedWeatherCode(value) ? value : null),
  );
  const probabilities = readHourlyVariable(
    hourly,
    units,
    'precipitation_probability',
    '%',
    length,
    (value) => (isFiniteNumber(value) && value >= 0 && value <= 100 ? value : null),
  );
  const precipitationAmounts = readHourlyVariable(
    hourly,
    units,
    'precipitation',
    'mm',
    length,
    (value) => (isNonNegativeNumber(value) ? value : null),
  );
  const windSpeeds = readHourlyVariable(
    hourly,
    units,
    'wind_speed_10m',
    'km/h',
    length,
    (value) => (isNonNegativeNumber(value) ? value : null),
  );
  const windGusts = readHourlyVariable(
    hourly,
    units,
    'wind_gusts_10m',
    'km/h',
    length,
    (value) => (isNonNegativeNumber(value) ? value : null),
  );
  const dayFlags = readHourlyVariable(
    hourly,
    units,
    'is_day',
    '',
    length,
    (value) => (value === 0 ? false : value === 1 ? true : null),
  );

  const points = timestamps.map((atUnixSeconds, index) => ({
    atUnixSeconds,
    temperatureCelsius: temperatures?.[index] ?? null,
    apparentTemperatureCelsius: apparentTemperatures?.[index] ?? null,
    windSpeedKmh: windSpeeds?.[index] ?? null,
    precipitationProbabilityPercent: probabilities?.[index] ?? null,
    precipitationMillimetres: precipitationAmounts?.[index] ?? null,
    windGustsKmh: windGusts?.[index] ?? null,
    weatherCode: weatherCodes?.[index] ?? null,
    isDay: dayFlags?.[index] ?? null,
  }));

  const usefulPoints = points.filter(isUsefulHourlyForecast);
  return usefulPoints.length > 0 ? usefulPoints : null;
}

function parseUtcOffsetSeconds(payload: Record<string, unknown>): number | null {
  const value = payload.utc_offset_seconds;
  return typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    Math.abs(value) <= MAX_UTC_OFFSET_SECONDS
    ? value
    : null;
}

/**
 * Validates optional Open-Meteo daily data independently from current and
 * hourly sections. Each variable degrades independently, and daily timestamps
 * must be ordered, representable and within the short requested horizon.
 * Open-Meteo encodes daily local midnights with the fixed `utc_offset_seconds`
 * returned for the response, including across daylight-saving transitions, so
 * the civil day is recovered with that offset rather than the browser or
 * actual Europe/Warsaw offset at the timestamp.
 */
function parseDailyForecast(
  payload: Record<string, unknown>,
  nowMs: number,
): readonly DailyForecast[] | null {
  const daily = payload.daily;
  const units = payload.daily_units;

  if (!isRecord(daily) || !isRecord(units) || !hasUnit(units, 'time', 'unixtime')) {
    return null;
  }

  const utcOffsetSeconds = parseUtcOffsetSeconds(payload);
  if (utcOffsetSeconds === null) {
    return null;
  }

  const times = daily.time;
  if (!Array.isArray(times) || times.length === 0) {
    return null;
  }

  const utcOffsetMs = utcOffsetSeconds * 1000;
  const dayMs = DAY_SECONDS * 1000;
  const days: Array<{ dateUnixSeconds: number; dayNumber: number }> = [];
  let previous: number | null = null;
  for (const value of times) {
    if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
      return null;
    }

    const timestampMs = value * 1000;
    if (timestampMs > MAX_DATE_MS || timestampMs < -MAX_DATE_MS) {
      return null;
    }
    if (
      timestampMs > nowMs + MAX_DAILY_FUTURE_OFFSET_MS ||
      timestampMs < nowMs - MAX_DAILY_PAST_OFFSET_MS
    ) {
      return null;
    }
    if (previous !== null && value <= previous) {
      return null;
    }

    const localMidnightMs = timestampMs + utcOffsetMs;
    if (localMidnightMs % dayMs !== 0) {
      return null;
    }

    days.push({
      dateUnixSeconds: value,
      dayNumber: localMidnightMs / dayMs,
    });
    previous = value;
  }

  const length = days.length;
  const maximumTemperatures = readHourlyVariable(
    daily,
    units,
    'temperature_2m_max',
    '°C',
    length,
    (value) => (isFiniteNumber(value) ? value : null),
  );
  const minimumTemperatures = readHourlyVariable(
    daily,
    units,
    'temperature_2m_min',
    '°C',
    length,
    (value) => (isFiniteNumber(value) ? value : null),
  );
  const weatherCodes = readHourlyVariable(
    daily,
    units,
    'weather_code',
    'wmo code',
    length,
    (value) => (isSupportedWeatherCode(value) ? value : null),
  );

  return days.map(({ dateUnixSeconds, dayNumber }, index) => ({
    dateUnixSeconds,
    dayNumber,
    temperatureMaxCelsius: maximumTemperatures?.[index] ?? null,
    temperatureMinCelsius: minimumTemperatures?.[index] ?? null,
    weatherCode: weatherCodes?.[index] ?? null,
  }));
}

/**
 * Validates the untrusted Open-Meteo payload before it reaches the UI.
 * The core current reading (temperature, location and source timestamp) is
 * required. Current, hourly and daily supplementary values are validated
 * independently: a missing, malformed or unsupported value becomes unavailable
 * without hiding a valid core reading.
 */
export function parseWeatherResponse(
  payload: unknown,
  nowMs: number = Date.now(),
): WeatherSnapshot {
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
    current: {
      temperatureCelsius: temperature,
      observedAtUnixSeconds: timestamp,
      apparentTemperatureCelsius,
      precipitationMillimetres: parsePrecipitationMillimetres(current, units),
      reportingIntervalSeconds: parseReportingIntervalSeconds(current, units),
      windSpeedKmh,
      weatherCode,
      isDay,
    },
    hourly: parseHourlyForecast(payload, nowMs),
    daily: parseDailyForecast(payload, nowMs),
  };
}
