/**
 * Fixed reference point in central Bielsko-Biała, used for both the request
 * and the plausibility check of the coordinates returned by Open-Meteo.
 */
export const WEATHER_REFERENCE_LOCATION = {
  latitude: 49.82,
  longitude: 19.04,
} as const;

/**
 * Open-Meteo may answer with the nearest weather-model grid point. A 0.25°
 * box is roughly 28 km north-south and 18 km east-west here. It allows for
 * model-grid selection and other nearby locations, but rejects clearly
 * unrelated coordinates such as Warsaw. This is a plausibility check, not
 * proof of the data's exact origin or accuracy.
 */
export const MAX_LOCATION_OFFSET_DEGREES = 0.25;

export function isPlausibleWeatherLocation(latitude: unknown, longitude: unknown): boolean {
  if (
    typeof latitude !== 'number' ||
    !Number.isFinite(latitude) ||
    typeof longitude !== 'number' ||
    !Number.isFinite(longitude)
  ) {
    return false;
  }

  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return false;
  }

  return (
    Math.abs(latitude - WEATHER_REFERENCE_LOCATION.latitude) <= MAX_LOCATION_OFFSET_DEGREES &&
    Math.abs(longitude - WEATHER_REFERENCE_LOCATION.longitude) <= MAX_LOCATION_OFFSET_DEGREES
  );
}
