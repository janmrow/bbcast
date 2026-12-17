import { conditionDescribesPrecedingPeriod } from './conditions';
import {
  getPrecedingHourRange,
  HOURLY_INTERVAL_SECONDS,
  isPrecedingHourPartiallyElapsed,
  selectUpcomingHourlyForecast,
} from './forecast';
import {
  formatHourlyDayMarker,
  formatHourlyTimeRange,
  formatHourlyTimeWithZoneQualifier,
  formatMeasurementValue,
  getHourlyRangeEndpoints,
  type HourlyRangeEndpoint,
} from './format';
import type { HourlyForecast } from './types';

/**
 * Conservative, explainable thresholds for the short-term outlook. They are
 * intentionally few and fixed: the outlook is a glanceable decision aid, not a
 * configurable rules engine. A statement is emitted only when the available
 * validated data directly supports it; otherwise the summary is omitted.
 */
const OUTLOOK_PRECIPITATION_PROBABILITY_PERCENT = 50;
const OUTLOOK_PRECIPITATION_PROBABILITY_CHANGE_PERCENT = 20;
const OUTLOOK_PRECIPITATION_AMOUNT_MM = 1;
const OUTLOOK_DRY_PROBABILITY_PERCENT = 10;
const OUTLOOK_GUST_KMH = 40;
const OUTLOOK_WIND_KMH = 30;
const OUTLOOK_TEMPERATURE_CHANGE_CELSIUS = 4;
const OUTLOOK_STABLE_WIND_RANGE_KMH = 10;
const OUTLOOK_STABLE_GUST_RANGE_KMH = 15;

/**
 * Provider values are decimal numbers stored as binary floating point, so an
 * exact decimal difference can land a few units in the last place below or
 * above a threshold (8.2 - 4.2 === 3.999999999999999). A tiny fixed tolerance
 * absorbs representation noise without rounding the source values or hiding
 * meaningful decimal distinctions.
 */
const NUMERIC_TOLERANCE = 1e-9;

function isAtLeast(value: number, threshold: number): boolean {
  return value >= threshold - NUMERIC_TOLERANCE;
}

function isAtMost(value: number, limit: number): boolean {
  return value <= limit + NUMERIC_TOLERANCE;
}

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

function isMajorityElapsed(atUnixSeconds: number, nowMs: number): boolean {
  const { startUnixSeconds } = getPrecedingHourRange(atUnixSeconds);
  return (
    nowMs - startUnixSeconds * 1000 >= (HOURLY_INTERVAL_SECONDS / 2) * 1000
  );
}

/**
 * Chooses the strongest point for an interval signal. A qualifying upcoming
 * interval normally takes precedence over one whose hour is already mostly
 * elapsed, because the ongoing value may describe weather that has already
 * happened. If no fully future point qualifies, the ongoing interval is still
 * reported with its complete window.
 */
function selectIntervalPeak(
  candidates: readonly HourlyForecast[],
  value: (point: HourlyForecast) => number,
  nowMs: number,
): HourlyForecast | null {
  if (candidates.length === 0) {
    return null;
  }

  const ongoing = candidates.find((point) =>
    isPrecedingHourPartiallyElapsed(point.atUnixSeconds, nowMs),
  );
  const preferFuture =
    ongoing !== undefined && isMajorityElapsed(ongoing.atUnixSeconds, nowMs);
  const futureCandidates = preferFuture
    ? candidates.filter(
        (point) => !isPrecedingHourPartiallyElapsed(point.atUnixSeconds, nowMs),
      )
    : [];
  const pool =
    preferFuture && futureCandidates.length > 0 ? futureCandidates : candidates;

  let peak = pool[0];
  for (const candidate of pool) {
    if (value(candidate) > value(peak)) {
      peak = candidate;
    }
  }
  return peak;
}

function formatEndpoint(endpoint: HourlyRangeEndpoint): string {
  return endpoint.qualifier === null
    ? endpoint.time
    : `${endpoint.time} (${endpoint.qualifier})`;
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
  const endpoints = getHourlyRangeEndpoints(startUnixSeconds, endUnixSeconds);
  return {
    start: formatEndpoint(endpoints.start),
    end: formatEndpoint(endpoints.end),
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

  // A partially elapsed first window still describes the complete hour. Naming
  // the whole ongoing interval avoids presenting a full-hour probability, sum
  // or maximum as a forecast for only the remaining minutes.
  if (isPrecedingHourPartiallyElapsed(atUnixSeconds, nowMs)) {
    return `w trwającej godzinie ${formatHourlyTimeRange(startUnixSeconds, endUnixSeconds)}`;
  }

  return formatMomentRange(startUnixSeconds, endUnixSeconds, nowMs);
}

function formatTemperatureChange(fromCelsius: number, toCelsius: number): string {
  return `${formatMeasurementValue(fromCelsius)} do ${formatMeasurementValue(toCelsius)}°C`;
}

interface PrecipitationHighlight {
  point: HourlyForecast;
  kind: 'probability' | 'amount';
  value: number;
  rises: boolean;
  fallsAfter: boolean;
  laterProbability: number | null;
}

interface SignificantGust {
  point: HourlyForecast;
  value: number;
}

function selectPrecipitationHighlight(
  upcoming: readonly HourlyForecast[],
  nowMs: number,
): PrecipitationHighlight | null {
  const probabilityCandidates = upcoming.filter(
    (point) =>
      point.precipitationProbabilityPercent !== null &&
      isAtLeast(
        point.precipitationProbabilityPercent,
        OUTLOOK_PRECIPITATION_PROBABILITY_PERCENT,
      ),
  );

  if (probabilityCandidates.length > 0) {
    const peak = selectIntervalPeak(
      probabilityCandidates,
      (point) => point.precipitationProbabilityPercent!,
      nowMs,
    )!;
    const peakIndex = upcoming.indexOf(peak);
    const peakProbability = peak.precipitationProbabilityPercent!;
    const previous = peakIndex > 0 ? upcoming[peakIndex - 1] : null;
    const rises =
      previous !== null &&
      isContiguous(previous, peak) &&
      previous.precipitationProbabilityPercent !== null &&
      isAtLeast(
        peakProbability - previous.precipitationProbabilityPercent,
        OUTLOOK_PRECIPITATION_PROBABILITY_CHANGE_PERCENT,
      );

    const next = upcoming[peakIndex + 1];
    const laterProbability = next?.precipitationProbabilityPercent ?? null;
    const fallsAfter =
      next !== undefined &&
      isContiguous(peak, next) &&
      laterProbability !== null &&
      !isAtLeast(laterProbability, OUTLOOK_PRECIPITATION_PROBABILITY_PERCENT) &&
      isAtLeast(
        peakProbability - laterProbability,
        OUTLOOK_PRECIPITATION_PROBABILITY_CHANGE_PERCENT,
      );

    return {
      point: peak,
      kind: 'probability',
      value: peakProbability,
      rises,
      fallsAfter,
      laterProbability,
    };
  }

  // Without a notable probability signal, a substantial forecast sum can
  // still be worth mentioning. A contradictory low probability is not shown
  // as a certainty or dryness claim.
  const amountCandidates = upcoming.filter((point) => {
    const amount = point.precipitationMillimetres;
    const probability = point.precipitationProbabilityPercent;
    if (amount === null || !isAtLeast(amount, OUTLOOK_PRECIPITATION_AMOUNT_MM)) {
      return false;
    }
    return !(
      probability !== null &&
      isAtMost(probability, OUTLOOK_DRY_PROBABILITY_PERCENT)
    );
  });

  const peak = selectIntervalPeak(
    amountCandidates,
    (point) => point.precipitationMillimetres!,
    nowMs,
  );
  if (peak === null) {
    return null;
  }

  return {
    point: peak,
    kind: 'amount',
    value: peak.precipitationMillimetres!,
    rises: false,
    fallsAfter: false,
    laterProbability: null,
  };
}

function formatCompactIntervalPhrase(
  atUnixSeconds: number,
  nowMs: number,
): string {
  if (isPrecedingHourPartiallyElapsed(atUnixSeconds, nowMs)) {
    return formatPrecedingHourPhrase(atUnixSeconds, nowMs);
  }

  const { startUnixSeconds, endUnixSeconds } = getPrecedingHourRange(atUnixSeconds);
  const startMarker = formatHourlyDayMarker(startUnixSeconds, nowMs);
  const endMarker = formatHourlyDayMarker(endUnixSeconds, nowMs);
  const prefix =
    startMarker !== null && startMarker === endMarker ? dayPrefix(startMarker) : '';
  return `${prefix}${formatHourlyTimeRange(startUnixSeconds, endUnixSeconds)}`;
}

function selectNearGust(
  upcoming: readonly HourlyForecast[],
  precipitationPoint: HourlyForecast,
  nowMs: number,
): SignificantGust | null {
  const nowHourStartUnixSeconds =
    Math.floor(nowMs / (HOURLY_INTERVAL_SECONDS * 1000)) * HOURLY_INTERVAL_SECONDS;
  const followingHourStartUnixSeconds =
    nowHourStartUnixSeconds + HOURLY_INTERVAL_SECONDS;
  const precipitationRange = getPrecedingHourRange(precipitationPoint.atUnixSeconds);

  const nearCandidates = upcoming.filter((point) => {
    if (
      point.windGustsKmh === null ||
      !isAtLeast(point.windGustsKmh, OUTLOOK_GUST_KMH)
    ) {
      return false;
    }
    const range = getPrecedingHourRange(point.atUnixSeconds);
    const inNearWindow =
      range.startUnixSeconds === nowHourStartUnixSeconds ||
      range.startUnixSeconds === followingHourStartUnixSeconds;
    return (
      inNearWindow && range.endUnixSeconds <= precipitationRange.startUnixSeconds
    );
  });

  const peak = selectIntervalPeak(
    nearCandidates,
    (point) => point.windGustsKmh!,
    nowMs,
  );
  if (peak === null) {
    return null;
  }
  return { point: peak, value: peak.windGustsKmh! };
}

function formatOrdinaryPrecipitationStatement(
  highlight: PrecipitationHighlight,
  nowMs: number,
): string {
  const phrase = formatPrecedingHourPhrase(highlight.point.atUnixSeconds, nowMs);
  if (highlight.kind === 'amount') {
    return capitalize(
      `${phrase} prognozowana suma opadów ${formatMeasurementValue(highlight.value)} mm.`,
    );
  }

  const fallPhrase = isPrecedingHourPartiallyElapsed(
    highlight.point.atUnixSeconds,
    nowMs,
  )
    ? 'a w następnej godzinie spada do'
    : 'potem spada do';
  const changeClause =
    highlight.fallsAfter && highlight.laterProbability !== null
      ? `, ${fallPhrase} ${formatMeasurementValue(highlight.laterProbability)}%`
      : '';

  return capitalize(
    `${phrase} szansa opadów ${highlight.rises ? 'wzrasta do' : 'wynosi'} ${formatMeasurementValue(highlight.value)}%${changeClause}.`,
  );
}

function formatPrecipitationConflict(
  highlight: PrecipitationHighlight,
  gust: SignificantGust,
  nowMs: number,
): string {
  const gustPhrase = capitalize(
    formatCompactIntervalPhrase(gust.point.atUnixSeconds, nowMs),
  );
  const precipitationPhrase = capitalize(
    formatCompactIntervalPhrase(highlight.point.atUnixSeconds, nowMs),
  );
  const precipitationFact =
    highlight.kind === 'probability'
      ? `${formatMeasurementValue(highlight.value)}% szansy opadów`
      : `prognozowana suma opadów ${formatMeasurementValue(highlight.value)} mm`;

  return `${gustPhrase} • porywy do ${formatMeasurementValue(gust.value)} km/h. ${precipitationPhrase} • ${precipitationFact}.`;
}

function buildPrecipitationStatement(
  upcoming: readonly HourlyForecast[],
  nowMs: number,
): string | null {
  const highlight = selectPrecipitationHighlight(upcoming, nowMs);
  if (highlight === null) {
    return null;
  }

  const nearGust = selectNearGust(upcoming, highlight.point, nowMs);
  if (nearGust !== null) {
    return formatPrecipitationConflict(highlight, nearGust, nowMs);
  }

  return formatOrdinaryPrecipitationStatement(highlight, nowMs);
}

function buildWindStatement(
  upcoming: readonly HourlyForecast[],
  nowMs: number,
): string | null {
  const gustCandidates = upcoming.filter(
    (point) =>
      point.windGustsKmh !== null &&
      isAtLeast(point.windGustsKmh, OUTLOOK_GUST_KMH),
  );
  const gustPeak = selectIntervalPeak(
    gustCandidates,
    (point) => point.windGustsKmh!,
    nowMs,
  );
  if (gustPeak !== null) {
    return capitalize(
      `${formatPrecedingHourPhrase(gustPeak.atUnixSeconds, nowMs)} porywy do ${formatMeasurementValue(gustPeak.windGustsKmh!)} km/h.`,
    );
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
  if (isAtLeast(windPeak.windSpeedKmh!, OUTLOOK_WIND_KMH)) {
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
    if (
      !isAtLeast(amplitude, OUTLOOK_TEMPERATURE_CHANGE_CELSIUS) ||
      maxIndex === minIndex
    ) {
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

function buildStableStatement(
  upcoming: readonly HourlyForecast[],
  nowMs: number,
): string | null {
  if (upcoming.length < 2) {
    return null;
  }
  for (let index = 1; index < upcoming.length; index += 1) {
    if (!isContiguous(upcoming[index - 1], upcoming[index])) {
      return null;
    }
  }

  // The named span runs between the first and last point instants. Dry
  // evidence for that span comes from the preceding-hour intervals of the
  // later contiguous points, which tile it exactly; the first point's earlier
  // interval lies outside the claim and is never silently bridged. It is still
  // the nearest available forecast interval, so a dry or low-chance clause is
  // only shown when that contextual interval and every covered interval meet
  // the same dry-evidence standard, regardless of when the first interval
  // starts. Missing or conflicting evidence suppresses the reassuring clause.
  const supportsDryEvidence = (point: HourlyForecast): boolean =>
    point.precipitationProbabilityPercent !== null &&
    point.precipitationMillimetres !== null &&
    point.precipitationMillimetres === 0 &&
    isAtMost(point.precipitationProbabilityPercent, OUTLOOK_DRY_PROBABILITY_PERCENT) &&
    !conditionDescribesPrecedingPeriod(point.weatherCode);

  const intervalPoints = upcoming.slice(1);
  const precipitationSupported = upcoming.every(supportsDryEvidence);
  const definitelyDry =
    precipitationSupported &&
    intervalPoints.every(
      (point) => point.precipitationProbabilityPercent === 0,
    );
  const lowChance = precipitationSupported && !definitelyDry;

  const temperatures = upcoming.map((point) => point.temperatureCelsius);
  const tempStable =
    valuesComplete(temperatures) &&
    !isAtLeast(
      Math.max(...temperatures) - Math.min(...temperatures),
      OUTLOOK_TEMPERATURE_CHANGE_CELSIUS,
    );

  const windSpeeds = upcoming.map((point) => point.windSpeedKmh);
  const windGusts = upcoming.map((point) => point.windGustsKmh);
  const windStable =
    valuesComplete(windSpeeds) &&
    valuesComplete(windGusts) &&
    !isAtLeast(Math.max(...windSpeeds), OUTLOOK_WIND_KMH) &&
    !isAtLeast(Math.max(...windGusts), OUTLOOK_GUST_KMH) &&
    isAtMost(
      Math.max(...windSpeeds) - Math.min(...windSpeeds),
      OUTLOOK_STABLE_WIND_RANGE_KMH,
    ) &&
    isAtMost(
      Math.max(...windGusts) - Math.min(...windGusts),
      OUTLOOK_STABLE_GUST_RANGE_KMH,
    );

  const stabilityClause =
    tempStable && windStable
      ? 'temperatura i wiatr bez większych zmian'
      : tempStable
        ? 'temperatura bez większych zmian'
        : windStable
          ? 'wiatr bez większych zmian'
          : null;

  const range = capitalize(
    formatMomentRange(
      upcoming[0].atUnixSeconds,
      upcoming[upcoming.length - 1].atUnixSeconds,
      nowMs,
    ),
  );

  if (stabilityClause !== null) {
    if (definitelyDry) {
      return `${range} ${stabilityClause} i bez opadów.`;
    }
    if (lowChance) {
      return `${range} ${stabilityClause}. Mała szansa opadów.`;
    }
    return `${range} ${stabilityClause}.`;
  }
  if (definitelyDry) {
    return `${range} bez opadów.`;
  }
  if (lowChance) {
    return `${range} mała szansa opadów.`;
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
    buildStableStatement(upcoming, nowMs)
  );
}
