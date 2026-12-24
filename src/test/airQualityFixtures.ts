import { FIXED_NOW_MS } from './weatherFixtures';

const DEFAULT_AIR_QUALITY_TIME = Math.floor(
  Date.UTC(2026, 0, 15, 11, 0) / 1000,
);

/**
 * Minimal coherent Open-Meteo air-quality contract fixture, independent from
 * the production parser's thresholds. Overrides are applied literally so
 * tests can express zero, null, malformed or missing fields.
 */
export interface AirQualityPayloadOptions {
  latitude?: unknown;
  longitude?: unknown;
  current?: unknown;
  currentUnits?: unknown;
  omit?: {
    top?: readonly string[];
    current?: readonly string[];
    currentUnits?: readonly string[];
  };
}

const DEFAULT_CURRENT_UNITS = {
  time: 'unixtime',
  interval: 'seconds',
  pm10: 'μg/m³',
  pm2_5: 'μg/m³',
  european_aqi: 'EAQI',
};

const DEFAULT_CURRENT = {
  time: DEFAULT_AIR_QUALITY_TIME,
  interval: 3600,
  pm10: 13.7,
  pm2_5: 6.4,
  european_aqi: 34,
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function applyOverrides(defaults: Record<string, unknown>, override: unknown): unknown {
  return isPlainRecord(override) ? { ...defaults, ...override } : override;
}

export function airQualityPayload(
  options: AirQualityPayloadOptions = {},
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    latitude: 49.800003,
    longitude: 19.0,
    timezone: 'Europe/Warsaw',
    current_units: { ...DEFAULT_CURRENT_UNITS },
    current: { ...DEFAULT_CURRENT },
  };

  for (const key of ['latitude', 'longitude'] as const) {
    if (Object.hasOwn(options, key)) {
      payload[key] = options[key];
    }
  }
  if (Object.hasOwn(options, 'current')) {
    payload.current = applyOverrides(DEFAULT_CURRENT, options.current);
  }
  if (Object.hasOwn(options, 'currentUnits')) {
    payload.current_units = applyOverrides(
      DEFAULT_CURRENT_UNITS,
      options.currentUnits,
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

  return payload;
}

export { FIXED_NOW_MS };
