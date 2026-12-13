const numberFormatter = new Intl.NumberFormat('pl-PL', {
  maximumFractionDigits: 20,
  useGrouping: false,
});

const dateFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const timeFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const retryTimeFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function formatMeasurementValue(value: number): string {
  return numberFormatter.format(value);
}

export function formatTemperatureValue(temperatureCelsius: number): string {
  return formatMeasurementValue(temperatureCelsius);
}

export function formatTemperature(temperatureCelsius: number): string {
  return `${formatTemperatureValue(temperatureCelsius)}°C`;
}

/**
 * Formats the backward-looking precipitation window supplied by Open-Meteo.
 * Whole hours and minutes read naturally; anything else stays in seconds so
 * the displayed window never invents a rounded duration.
 */
export function formatReportingInterval(intervalSeconds: number): string {
  if (intervalSeconds % 3600 === 0) {
    return `${intervalSeconds / 3600} godz.`;
  }

  if (intervalSeconds % 60 === 0) {
    return `${intervalSeconds / 60} min`;
  }

  return `${intervalSeconds} s`;
}

export function formatObservedAt(observedAtUnixSeconds: number): string {
  const date = new Date(observedAtUnixSeconds * 1000);
  return `${dateFormatter.format(date)}, ${timeFormatter.format(date)}`;
}

export function formatWarsawTime(epochMs: number): string {
  return retryTimeFormatter.format(new Date(epochMs));
}

export function toIsoTimestamp(observedAtUnixSeconds: number): string {
  return new Date(observedAtUnixSeconds * 1000).toISOString();
}
