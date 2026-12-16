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

const warsawDatePartsFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const dayMonthFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw',
  day: 'numeric',
  month: 'long',
});

const timeZoneNameFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw',
  timeZoneName: 'short',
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

export function formatHourlyTime(atUnixSeconds: number): string {
  return timeFormatter.format(new Date(atUnixSeconds * 1000));
}

function getWarsawDayNumber(epochMs: number): number {
  const parts = warsawDatePartsFormatter.formatToParts(new Date(epochMs));
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  const day = Number(parts.find((part) => part.type === 'day')?.value);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

/**
 * Labels a forecast point that falls on a later Warsaw calendar day than now.
 * Adjacent days read "Jutro"; a farther day uses its actual Polish date.
 */
export function formatHourlyDayMarker(atUnixSeconds: number, nowMs: number): string | null {
  const dayDifference =
    getWarsawDayNumber(atUnixSeconds * 1000) - getWarsawDayNumber(nowMs);
  if (dayDifference === 1) {
    return 'Jutro';
  }
  if (dayDifference > 1) {
    return dayMonthFormatter.format(new Date(atUnixSeconds * 1000));
  }
  return null;
}

export function formatHourlyTimeZoneNote(atUnixSeconds: number): string {
  const zone = timeZoneNameFormatter
    .formatToParts(new Date(atUnixSeconds * 1000))
    .find((part) => part.type === 'timeZoneName')?.value;
  if (zone === 'CEST') {
    return 'czas letni';
  }
  if (zone === 'CET') {
    return 'czas zimowy';
  }
  return zone ?? '';
}

/**
 * Formats a preceding-hour window in Europe/Warsaw. Across a daylight-saving
 * transition the local clock time is qualified with both zone names so repeated
 * autumn hours and the skipped spring hour remain unambiguous.
 */
export function formatHourlyTimeRange(
  startUnixSeconds: number,
  endUnixSeconds: number,
): string {
  const start = formatHourlyTime(startUnixSeconds);
  const end = formatHourlyTime(endUnixSeconds);
  const startZone = formatHourlyTimeZoneNote(startUnixSeconds);
  const endZone = formatHourlyTimeZoneNote(endUnixSeconds);

  if (startZone !== '' && endZone !== '' && startZone !== endZone) {
    return `${start} (${startZone})–${end} (${endZone})`;
  }

  return `${start}–${end}`;
}

export function formatWarsawTime(epochMs: number): string {
  return retryTimeFormatter.format(new Date(epochMs));
}

export function toIsoTimestamp(observedAtUnixSeconds: number): string {
  return new Date(observedAtUnixSeconds * 1000).toISOString();
}
