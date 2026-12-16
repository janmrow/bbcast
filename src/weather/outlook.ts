import { conditionDescribesPrecedingHour } from './conditions';
import {
  getPrecedingHourRange,
  HOURLY_INTERVAL_SECONDS,
  selectUpcomingHourlyForecast,
} from './forecast';
import {
  formatHourlyDayMarker,
  formatHourlyTime,
  formatHourlyTimeWithZoneQualifier,
  formatHourlyTimeZoneNote,
  formatMeasurementValue,
  getHourlyTimeZoneQualifier,
} from './format';
import type { HourlyForecast } from './types';

/**
 * Conservative, explainable thresholds for the short-term outlook. They are
 * intentionally few and fixed: the outlook is a glanceable decision aid, not a
 * configurable rules engine. A statement is emitted only when the available
 * validated data directly supports it; otherwise the summary is omitted.
 */
export const OUTLOOK_PRECIPITATION_PROBABILITY_PERCENT = 50;
export const OUTLOOK_PRECIPITATION_PROBABILITY_CHANGE_PERCENT = 20;
export const OUTLOOK_PRECIPITATION_AMOUNT_MM = 1;
export const OUTLOOK_DRY_PROBABILITY_PERCENT = 10;
export const OUTLOOK_GUST_KMH = 40;
export const OUTLOOK_WIND_KMH = 30;
export const OUTLOOK_TEMPERATURE_CHANGE_CELSIUS = 4;
export const OUTLOOK_STABLE_WIND_RANGE_KMH = 10;
export const OUTLOOK_STABLE_GUST_RANGE_KMH = 15;

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function dayPrefix(marker: string | null): string {
  if (marker === null) {
    return '';
  }
  return marker === 'Jutro' ? 'jutro ' : `${marker} `;
}

function isContiguous(earlier: HourlyForecast, later: HourlyForecast): boolean {
  return later.atUnixSeconds - earlier.atUnixSeconds === HOURLY_INTERVAL_SECONDS;
}

function formatInstantTime(atUnixSeconds: number, nowMs: number): string {
  const time = formatHourlyTimeWithZoneQualifier(atUnixSeconds);
  const marker = formatHourlyDayMarker(atUnixSeconds, nowMs);
  return marker === null
    ? `około ${time}`
    : `${marker === 'Jutro' ? 'jutro' : marker} około ${time}`;
}

function formatMomentEndpoints(
  startUnixSeconds: number,
  endUnixSeconds: number,
): { start: string; end: string } {
  const startZone = formatHourlyTimeZoneNote(startUnixSeconds);
  const endZone = formatHourlyTimeZoneNote(endUnixSeconds);
  const crossesZones = startZone !== '' && endZone !== '' && startZone !== endZone;
  const startQualifier = crossesZones
    ? startZone
    : getHourlyTimeZoneQualifier(startUnixSeconds);
  const endQualifier = crossesZones ? endZone : getHourlyTimeZoneQualifier(endUnixSeconds);
  const start = formatHourlyTime(startUnixSeconds);
  const end = formatHourlyTime(endUnixSeconds);
  return {
    start: startQualifier === null ? start : `${start} (${startQualifier})`,
    end: endQualifier === null ? end : `${end} (${endQualifier})`,
  };
}

function formatMomentRange(
  startUnixSeconds: number,
  endUnixSeconds: number,
  nowMs: number,
): string {
  const startMarker = formatHourlyDayMarker(startUnixSeconds, nowMs);
  const endMarker = formatHourlyDayMarker(endUnixSeconds, nowMs);
  const prefix = startMarker !== null && startMarker === endMarker ? dayPrefix(startMarker) : '';
  const { start, end } = formatMomentEndpoints(startUnixSeconds, endUnixSeconds);
  return `${prefix}między ${start} a ${end}`;
}

function formatPrecedingHourPhrase(atUnixSeconds: number, nowMs: number): string {
  const { startUnixSeconds, endUnixSeconds } = getPrecedingHourRange(atUnixSeconds);

  // The first upcoming point can have a preceding-hour window that is already
  // partly in the past. Reference only its future end instead of implying the
  // whole interval is still ahead, while keeping a repeated-hour or DST
  // transition qualifier on that end.
  if (startUnixSeconds * 1000 < nowMs) {
    const startZone = formatHourlyTimeZoneNote(startUnixSeconds);
    const endZone = formatHourlyTimeZoneNote(endUnixSeconds);
    const endText =
      startZone !== '' && endZone !== '' && startZone !== endZone
        ? `${formatHourlyTime(endUnixSeconds)} (${endZone})`
        : formatHourlyTimeWithZoneQualifier(endUnixSeconds);
    return `do ${endText}`;
  }

  return formatMomentRange(startUnixSeconds, endUnixSeconds, nowMs);
}

function formatTemperatureChange(fromCelsius: number, toCelsius: number): string {
  return `${formatMeasurementValue(fromCelsius)} do ${formatMeasurementValue(toCelsius)}°C`;
}

function buildPrecipitationStatement(
  upcoming: readonly HourlyForecast[],
  nowMs: number,
): string | null {
  const probabilityCandidates = upcoming
    .map((point, index) => ({ point, index }))
    .filter(
      ({ point }) =>
        point.precipitationProbabilityPercent !== null &&
        point.precipitationProbabilityPercent >= OUTLOOK_PRECIPITATION_PROBABILITY_PERCENT,
    );

  if (probabilityCandidates.length > 0) {
    let peak = probabilityCandidates[0];
    for (const candidate of probabilityCandidates) {
      if (
        candidate.point.precipitationProbabilityPercent! >
        peak.point.precipitationProbabilityPercent!
      ) {
        peak = candidate;
      }
    }

    const peakProbability = peak.point.precipitationProbabilityPercent!;
    const previous = peak.index > 0 ? upcoming[peak.index - 1] : null;
    const rises =
      previous !== null &&
      isContiguous(previous, peak.point) &&
      previous.precipitationProbabilityPercent !== null &&
      peakProbability - previous.precipitationProbabilityPercent >=
        OUTLOOK_PRECIPITATION_PROBABILITY_CHANGE_PERCENT;

    const next = upcoming[peak.index + 1];
    const laterProbability = next?.precipitationProbabilityPercent ?? null;
    const fallsAfter =
      next !== undefined &&
      isContiguous(peak.point, next) &&
      laterProbability !== null &&
      laterProbability < OUTLOOK_PRECIPITATION_PROBABILITY_PERCENT &&
      peakProbability - laterProbability >=
        OUTLOOK_PRECIPITATION_PROBABILITY_CHANGE_PERCENT;

    const phrase = formatPrecedingHourPhrase(peak.point.atUnixSeconds, nowMs);
    const changeClause = fallsAfter
      ? `, potem spada do ${formatMeasurementValue(laterProbability!)}%`
      : '';

    return capitalize(
      `${phrase} szansa opadów ${rises ? 'wzrasta do' : 'wynosi'} ${formatMeasurementValue(peakProbability)}%${changeClause}.`,
    );
  }

  // Without a notable probability signal, a substantial forecast sum can
  // still be worth mentioning. A contradictory low probability is not shown
  // as a certainty or dryness claim.
  const amountCandidates = upcoming
    .map((point) => point)
    .filter((point) => {
      const amount = point.precipitationMillimetres;
      const probability = point.precipitationProbabilityPercent;
      if (amount === null || amount < OUTLOOK_PRECIPITATION_AMOUNT_MM) {
        return false;
      }
      return !(
        probability !== null && probability <= OUTLOOK_DRY_PROBABILITY_PERCENT
      );
    });

  if (amountCandidates.length === 0) {
    return null;
  }

  let peak = amountCandidates[0];
  for (const candidate of amountCandidates) {
    if (
      candidate.precipitationMillimetres! > peak.precipitationMillimetres!
    ) {
      peak = candidate;
    }
  }

  return capitalize(
    `${formatPrecedingHourPhrase(peak.atUnixSeconds, nowMs)} prognozowana suma opadów ${formatMeasurementValue(peak.precipitationMillimetres!)} mm.`,
  );
}

function hasPlausibleGust(point: HourlyForecast): boolean {
  return (
    point.windGustsKmh !== null &&
    (point.windSpeedKmh === null || point.windGustsKmh >= point.windSpeedKmh)
  );
}

function buildWindStatement(
  upcoming: readonly HourlyForecast[],
  nowMs: number,
): string | null {
  const gustPoints = upcoming.filter(hasPlausibleGust);
  if (gustPoints.length > 0) {
    let gustPeak = gustPoints[0];
    for (const point of gustPoints) {
      if (point.windGustsKmh! > gustPeak.windGustsKmh!) {
        gustPeak = point;
      }
    }
    if (gustPeak.windGustsKmh! >= OUTLOOK_GUST_KMH) {
      return capitalize(
        `${formatPrecedingHourPhrase(gustPeak.atUnixSeconds, nowMs)} porywy do ${formatMeasurementValue(gustPeak.windGustsKmh!)} km/h.`,
      );
    }
  }

  const windCandidates = upcoming.filter((point) => point.windSpeedKmh !== null);
  if (windCandidates.length === 0) {
    return null;
  }

  let windPeak = windCandidates[0];
  for (const point of windCandidates) {
    if (point.windSpeedKmh! > windPeak.windSpeedKmh!) {
      windPeak = point;
    }
  }
  if (windPeak.windSpeedKmh! >= OUTLOOK_WIND_KMH) {
    return capitalize(
      `${formatInstantTime(windPeak.atUnixSeconds, nowMs)} wiatr osiągnie ${formatMeasurementValue(windPeak.windSpeedKmh!)} km/h.`,
    );
  }
  return null;
}

interface TemperatureRun {
  points: HourlyForecast[];
}

function getTemperatureRuns(upcoming: readonly HourlyForecast[]): TemperatureRun[] {
  const runs: TemperatureRun[] = [];
  let current: HourlyForecast[] = [];

  for (const point of upcoming) {
    if (point.temperatureCelsius === null) {
      if (current.length > 0) {
        runs.push({ points: current });
        current = [];
      }
      continue;
    }

    const previous = current.length > 0 ? current[current.length - 1] : null;
    if (previous !== null && !isContiguous(previous, point)) {
      runs.push({ points: current });
      current = [];
    }
    current.push(point);
  }
  if (current.length > 0) {
    runs.push({ points: current });
  }
  return runs.filter((run) => run.points.length >= 2);
}

function buildTemperatureStatement(
  upcoming: readonly HourlyForecast[],
  nowMs: number,
): string | null {
  let winner: {
    points: readonly HourlyForecast[];
    startIndex: number;
    endIndex: number;
    from: number;
    to: number;
    amplitude: number;
  } | null = null;

  for (const run of getTemperatureRuns(upcoming)) {
    let maxIndex = 0;
    let minIndex = 0;
    for (let index = 1; index < run.points.length; index += 1) {
      if (run.points[index].temperatureCelsius! > run.points[maxIndex].temperatureCelsius!) {
        maxIndex = index;
      }
      if (run.points[index].temperatureCelsius! < run.points[minIndex].temperatureCelsius!) {
        minIndex = index;
      }
    }

    const max = run.points[maxIndex].temperatureCelsius!;
    const min = run.points[minIndex].temperatureCelsius!;
    const amplitude = max - min;
    if (amplitude < OUTLOOK_TEMPERATURE_CHANGE_CELSIUS || maxIndex === minIndex) {
      continue;
    }

    const cooling = maxIndex < minIndex;
    const candidate = {
      points: run.points,
      startIndex: cooling ? maxIndex : minIndex,
      endIndex: cooling ? minIndex : maxIndex,
      from: cooling ? max : min,
      to: cooling ? min : max,
      amplitude,
    };

    if (winner === null || candidate.amplitude > winner.amplitude) {
      winner = candidate;
    }
  }

  if (winner === null) {
    return null;
  }

  const start = winner.points[winner.startIndex];
  const end = winner.points[winner.endIndex];
  const direction = winner.to < winner.from ? 'spadnie' : 'wzrośnie';
  return capitalize(
    `${formatMomentRange(start.atUnixSeconds, end.atUnixSeconds, nowMs)} temperatura ${direction} z ${formatTemperatureChange(winner.from, winner.to)}.`,
  );
}

function valuesComplete(values: readonly (number | null)[]): values is number[] {
  return values.every((value): value is number => value !== null);
}

function buildStableStatement(upcoming: readonly HourlyForecast[]): string | null {
  if (upcoming.length < 2) {
    return null;
  }
  for (let index = 1; index < upcoming.length; index += 1) {
    if (!isContiguous(upcoming[index - 1], upcoming[index])) {
      return null;
    }
  }

  const drySupported = upcoming.every(
    (point) =>
      point.precipitationProbabilityPercent !== null &&
      point.precipitationProbabilityPercent <= OUTLOOK_DRY_PROBABILITY_PERCENT &&
      point.precipitationMillimetres !== null &&
      point.precipitationMillimetres === 0 &&
      !conditionDescribesPrecedingHour(point.weatherCode),
  );

  const temperatures = upcoming.map((point) => point.temperatureCelsius);
  const tempStable =
    valuesComplete(temperatures) &&
    Math.max(...temperatures) - Math.min(...temperatures) <
      OUTLOOK_TEMPERATURE_CHANGE_CELSIUS;

  const windSpeeds = upcoming.map((point) => point.windSpeedKmh);
  const windGusts = upcoming.map((point) => point.windGustsKmh);
  const windStable =
    valuesComplete(windSpeeds) &&
    valuesComplete(windGusts) &&
    windSpeeds.every((speed, index) => windGusts[index] >= speed) &&
    Math.max(...windSpeeds) < OUTLOOK_WIND_KMH &&
    Math.max(...windGusts) < OUTLOOK_GUST_KMH &&
    Math.max(...windSpeeds) - Math.min(...windSpeeds) <= OUTLOOK_STABLE_WIND_RANGE_KMH &&
    Math.max(...windGusts) - Math.min(...windGusts) <= OUTLOOK_STABLE_GUST_RANGE_KMH;

  const endTime = formatHourlyTimeWithZoneQualifier(
    upcoming[upcoming.length - 1].atUnixSeconds,
  );
  const prefix = `Do ${endTime} `;

  if (drySupported && tempStable && windStable) {
    return `${prefix}bez większych zmian pogody i bez opadów.`;
  }
  if (drySupported && tempStable) {
    return `${prefix}bez opadów i większych zmian temperatury.`;
  }
  if (drySupported && windStable) {
    return `${prefix}bez opadów i większych zmian wiatru.`;
  }
  if (drySupported) {
    return `${prefix}prognoza nie przewiduje opadów.`;
  }
  if (tempStable && windStable) {
    return `${prefix}temperatura i wiatr bez większych zmian.`;
  }
  if (tempStable) {
    return `${prefix}temperatura bez większych zmian.`;
  }
  if (windStable) {
    return `${prefix}wiatr bez większych zmian.`;
  }
  return null;
}

/**
 * Derives one short, factual statement about the most decision-relevant
 * upcoming change from the same upcoming hourly forecast selection and clock
 * used by the visible forecast. Returns null when the available evidence does
 * not support a useful statement, rather than inventing calm or dry
 * conditions.
 */
export function getOutlookSummary(
  hourly: readonly HourlyForecast[] | null,
  nowMs: number,
): string | null {
  const upcoming = selectUpcomingHourlyForecast(hourly, nowMs);
  if (upcoming.length === 0) {
    return null;
  }

  return (
    buildPrecipitationStatement(upcoming, nowMs) ??
    buildWindStatement(upcoming, nowMs) ??
    buildTemperatureStatement(upcoming, nowMs) ??
    buildStableStatement(upcoming)
  );
}
