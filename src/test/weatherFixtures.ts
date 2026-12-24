/**
 * Framework-independent weather test contract and minimal coherent defaults.
 * Imported by both Vitest and Playwright suites so the provider shape does not
 * drift between layers. Overrides are applied literally: callers can express
 * absent keys, explicit null, undefined, zero, invalid types or malformed
 * nested values without silent fallback sanitising.
 */
export const FIXED_NOW_MS = Date.UTC(2026, 0, 15, 11, 35);
export const OBSERVED_UNIX_SECONDS = Math.floor(Date.UTC(2026, 0, 15, 11, 30) / 1000);
export const NEARBY_GRID_POINT = { latitude: 49.81663, longitude: 19.039642 } as const;

/**
 * Open-Meteo encodes local daily boundaries with the response's fixed
 * `utc_offset_seconds`, including across DST transitions.
 */
export function openMeteoDailyTimestamp(
  date: string,
  utcOffsetSeconds: number,
): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / 1000 - utcOffsetSeconds;
}

export function civilDayNumber(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

/**
 * Independent provider contract example: the complete documented Open-Meteo
 * WMO weather interpretation code set.
 */
export const DOCUMENTED_WMO_CODES: readonly number[] = [
  0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86,
  95, 96, 97, 99,
];

const DEFAULT_CURRENT = {
  temperature_2m: 2.4,
  apparent_temperature: -1.2,
  weather_code: 61,
  precipitation: 0.2,
  wind_speed_10m: 12.6,
  is_day: 1,
  time: OBSERVED_UNIX_SECONDS,
  interval: 900,
};

const DEFAULT_CURRENT_UNITS = {
  time: 'unixtime',
  interval: 'seconds',
  temperature_2m: '°C',
  apparent_temperature: '°C',
  weather_code: 'wmo code',
  precipitation: 'mm',
  wind_speed_10m: 'km/h',
  is_day: '',
};

const DEFAULT_HOURLY_UNITS = {
  time: 'unixtime',
  temperature_2m: '°C',
  apparent_temperature: '°C',
  weather_code: 'wmo code',
  precipitation_probability: '%',
  precipitation: 'mm',
  wind_speed_10m: 'km/h',
  wind_gusts_10m: 'km/h',
  is_day: '',
};

const DEFAULT_DAILY_UNITS = {
  time: 'unixtime',
  temperature_2m_max: '°C',
  temperature_2m_min: '°C',
  weather_code: 'wmo code',
};

export interface DailyPoint {
  at: number;
  min: number | null;
  max: number | null;
  code: number | null;
}

export function dailyForecast(
  points: readonly DailyPoint[],
): Record<string, unknown> {
  return {
    time: points.map((point) => point.at),
    temperature_2m_max: points.map((point) => point.max),
    temperature_2m_min: points.map((point) => point.min),
    weather_code: points.map((point) => point.code),
  };
}

export interface WeatherPayloadOptions {
  latitude?: unknown;
  longitude?: unknown;
  timezone?: unknown;
  utcOffsetSeconds?: unknown;
  current?: unknown;
  currentUnits?: unknown;
  hourly?: unknown;
  hourlyUnits?: unknown;
  daily?: unknown;
  dailyUnits?: unknown;
  omit?: {
    top?: readonly string[];
    current?: readonly string[];
    currentUnits?: readonly string[];
    hourly?: readonly string[];
    hourlyUnits?: readonly string[];
    daily?: readonly string[];
    dailyUnits?: readonly string[];
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function applySectionOverrides(
  defaults: Record<string, unknown>,
  override: unknown,
): unknown {
  return isPlainRecord(override) ? { ...defaults, ...override } : override;
}

export function weatherPayload(
  options: WeatherPayloadOptions = {},
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    latitude: NEARBY_GRID_POINT.latitude,
    longitude: NEARBY_GRID_POINT.longitude,
    timezone: 'Europe/Warsaw',
    utc_offset_seconds: 3600,
    current_units: { ...DEFAULT_CURRENT_UNITS },
    current: { ...DEFAULT_CURRENT },
  };

  for (const key of ['latitude', 'longitude', 'timezone'] as const) {
    if (Object.hasOwn(options, key)) {
      payload[key] = options[key];
    }
  }
  if (Object.hasOwn(options, 'utcOffsetSeconds')) {
    payload.utc_offset_seconds = options.utcOffsetSeconds;
  }

  if (Object.hasOwn(options, 'current')) {
    payload.current = applySectionOverrides(DEFAULT_CURRENT, options.current);
  }

  if (Object.hasOwn(options, 'currentUnits')) {
    payload.current_units = applySectionOverrides(
      DEFAULT_CURRENT_UNITS,
      options.currentUnits,
    );
  }

  if (Object.hasOwn(options, 'hourly')) {
    payload.hourly = options.hourly;
    payload.hourly_units = Object.hasOwn(options, 'hourlyUnits')
      ? applySectionOverrides(DEFAULT_HOURLY_UNITS, options.hourlyUnits)
      : { ...DEFAULT_HOURLY_UNITS };
  } else if (Object.hasOwn(options, 'hourlyUnits')) {
    payload.hourly_units = applySectionOverrides(
      DEFAULT_HOURLY_UNITS,
      options.hourlyUnits,
    );
  }

  if (Object.hasOwn(options, 'daily')) {
    payload.daily = options.daily;
    payload.daily_units = Object.hasOwn(options, 'dailyUnits')
      ? applySectionOverrides(DEFAULT_DAILY_UNITS, options.dailyUnits)
      : { ...DEFAULT_DAILY_UNITS };
  } else if (Object.hasOwn(options, 'dailyUnits')) {
    payload.daily_units = applySectionOverrides(
      DEFAULT_DAILY_UNITS,
      options.dailyUnits,
    );
  }

  for (const key of options.omit?.top ?? []) {
    delete payload[key];
  }

  if (isPlainRecord(payload.current)) {
    for (const key of options.omit?.current ?? []) {
      delete payload.current[key];
    }
  }

  if (isPlainRecord(payload.current_units)) {
    for (const key of options.omit?.currentUnits ?? []) {
      delete payload.current_units[key];
    }
  }

  if (isPlainRecord(payload.hourly)) {
    for (const key of options.omit?.hourly ?? []) {
      delete payload.hourly[key];
    }
  }

  if (isPlainRecord(payload.hourly_units)) {
    for (const key of options.omit?.hourlyUnits ?? []) {
      delete payload.hourly_units[key];
    }
  }

  if (isPlainRecord(payload.daily)) {
    for (const key of options.omit?.daily ?? []) {
      delete payload.daily[key];
    }
  }

  if (isPlainRecord(payload.daily_units)) {
    for (const key of options.omit?.dailyUnits ?? []) {
      delete payload.daily_units[key];
    }
  }

  return payload;
}
