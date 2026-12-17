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
  // Normalize IEEE-754 negative zero at the presentation boundary without
  // changing nonzero source values or their precision.
  return numberFormatter.format(value === 0 ? 0 : value);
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

export function getWarsawDayNumber(epochMs: number): number {
  const parts = warsawDatePartsFormatter.formatToParts(new Date(epochMs));
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  const day = Number(parts.find((part) => part.type === 'day')?.value);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

/** Compares a source timestamp against a clock instant on the Warsaw calendar. */
export function isSameWarsawDay(
  sourceUnixSeconds: number,
  referenceMs: number,
): boolean {
  return (
    getWarsawDayNumber(sourceUnixSeconds * 1000) ===
    getWarsawDayNumber(referenceMs)
  );
}

/**
 * Short visible source time for the current reading. Readings from another
 * Warsaw calendar day keep an explicit date so old data cannot look fresh;
 * the full timestamp stays available separately.
 */
/** Full Warsaw date and time, keeping a DST fold qualifier when the hour repeats. */
export function formatObservedAtWithZoneQualifier(
  observedAtUnixSeconds: number,
): string {
  const full = formatObservedAt(observedAtUnixSeconds);
  const qualifier = getHourlyTimeZoneQualifier(observedAtUnixSeconds);
  return qualifier === null ? full : `${full} (${qualifier})`;
}

export function formatObservedTimestamp(
  observedAtUnixSeconds: number,
  nowMs: number,
): string {
  if (!isSameWarsawDay(observedAtUnixSeconds, nowMs)) {
    return formatObservedAtWithZoneQualifier(observedAtUnixSeconds);
  }
  const qualifier = getHourlyTimeZoneQualifier(observedAtUnixSeconds);
  if (qualifier !== null) {
    return formatObservedAtWithZoneQualifier(observedAtUnixSeconds);
  }
  return formatHourlyTime(observedAtUnixSeconds);
}

/**
 * Labels the backward-looking current precipitation window. Ordinary
 * same-day ranges are compact; full-day intervals and ranges crossing
 * midnight keep explicit context. A missing interval is named without
 * inventing a duration.
 */
export function formatPrecipitationPeriod(
  observedAtUnixSeconds: number,
  reportingIntervalSeconds: number | null,
): string {
  if (reportingIntervalSeconds === null) {
    return 'w poprzednim okresie';
  }
  if (reportingIntervalSeconds === 24 * 60 * 60) {
    return `${formatReportingInterval(reportingIntervalSeconds)} przed odczytem`;
  }

  const startUnixSeconds = observedAtUnixSeconds - reportingIntervalSeconds;
  const range = formatHourlyTimeRange(startUnixSeconds, observedAtUnixSeconds);
  return isSameWarsawDay(startUnixSeconds, observedAtUnixSeconds * 1000)
    ? range
    : `${range} przed odczytem`;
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
 * Returns the zone name for a local wall-clock hour that occurs twice during
 * the autumn daylight-saving fold, or null for an unambiguous hour. Checked
 * by comparing the local label against the neighbouring absolute hours rather
 * than relying on which rows happen to be displayed.
 */
export function getHourlyTimeZoneQualifier(atUnixSeconds: number): string | null {
  const label = formatHourlyTime(atUnixSeconds);
  const repeats =
    formatHourlyTime(atUnixSeconds - 3600) === label ||
    formatHourlyTime(atUnixSeconds + 3600) === label;
  if (!repeats) {
    return null;
  }
  const zone = formatHourlyTimeZoneNote(atUnixSeconds);
  return zone === '' ? null : zone;
}

export function formatHourlyTimeWithZoneQualifier(atUnixSeconds: number): string {
  const time = formatHourlyTime(atUnixSeconds);
  const qualifier = getHourlyTimeZoneQualifier(atUnixSeconds);
  return qualifier === null ? time : `${time} (${qualifier})`;
}

export interface HourlyRangeEndpoint {
  time: string;
  qualifier: string | null;
}

export interface HourlyRangeEndpoints {
  start: HourlyRangeEndpoint;
  end: HourlyRangeEndpoint;
}

/**
 * Resolves the display pieces for an hourly window in Europe/Warsaw. Across a
 * daylight-saving transition both zone names are shown, and an endpoint in
 * the repeated autumn hour is qualified even when the other endpoint is in
 * the same zone. Callers render the pieces as plain text or as semantic
 * <time> elements without reimplementing the qualifier rules.
 */
export function getHourlyRangeEndpoints(
  startUnixSeconds: number,
  endUnixSeconds: number,
): HourlyRangeEndpoints {
  const startZone = formatHourlyTimeZoneNote(startUnixSeconds);
  const endZone = formatHourlyTimeZoneNote(endUnixSeconds);
  const crossesZones = startZone !== '' && endZone !== '' && startZone !== endZone;

  return {
    start: {
      time: formatHourlyTime(startUnixSeconds),
      qualifier: crossesZones ? startZone : getHourlyTimeZoneQualifier(startUnixSeconds),
    },
    end: {
      time: formatHourlyTime(endUnixSeconds),
      qualifier: crossesZones ? endZone : getHourlyTimeZoneQualifier(endUnixSeconds),
    },
  };
}

export function formatHourlyTimeRange(
  startUnixSeconds: number,
  endUnixSeconds: number,
): string {
  const { start, end } = getHourlyRangeEndpoints(startUnixSeconds, endUnixSeconds);
  const startText = start.qualifier === null ? start.time : `${start.time} (${start.qualifier})`;
  const endText = end.qualifier === null ? end.time : `${end.time} (${end.qualifier})`;

  return `${startText}–${endText}`;
}

export interface ForecastRangeLabels {
  /** Unabbreviated clock range with any DST qualifiers for assistive text. */
  full: string;
  /** Short whole-hour range when it cannot be confused with another span. */
  compact: string;
}

/**
 * Builds the compact visual range and its unambiguous accessible equivalent.
 * Whole-hour ranges abbreviate to "19–20" (or "23–00" across midnight) when
 * no DST qualifier applies; non-aligned times and DST transitions keep full
 * clock labels and qualifiers.
 */
export function formatForecastRangeLabels(
  startUnixSeconds: number,
  endUnixSeconds: number,
): ForecastRangeLabels {
  const { start, end } = getHourlyRangeEndpoints(startUnixSeconds, endUnixSeconds);
  const full = formatHourlyTimeRange(startUnixSeconds, endUnixSeconds);
  const wholeHours = start.time.endsWith(':00') && end.time.endsWith(':00');
  const noQualifier = start.qualifier === null && end.qualifier === null;

  return {
    full,
    compact:
      wholeHours && noQualifier
        ? `${start.time.slice(0, 2)}–${end.time.slice(0, 2)}`
        : full,
  };
}

export function formatWarsawTime(epochMs: number): string {
  return retryTimeFormatter.format(new Date(epochMs));
}

export function toIsoTimestamp(observedAtUnixSeconds: number): string {
  return new Date(observedAtUnixSeconds * 1000).toISOString();
}
