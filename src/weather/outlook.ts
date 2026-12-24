import { conditionDescribesPrecedingPeriod } from './conditions';
import {
  getPrecedingHourRange,
  HOURLY_INTERVAL_SECONDS,
  isPrecedingHourPartiallyElapsed,
  selectUpcomingHourlyForecast,
} from './forecast';
import {
  formatForecastRangeLabels,
  formatHourlyDayMarker,
  formatHourlyTimeRange,
  formatHourlyTimeWithZoneQualifier,
  formatMeasurementValue,
  getWarsawDayNumber,
} from './format';
import type { HourlyForecast } from './types';

/**
 * Conservative, explainable thresholds for the short-term outlook. They are
 * intentionally few and fixed: the outlook is a glanceable decision aid, not a
 * configurable rules engine. A statement is emitted only when the available
 * validated data directly supports it; otherwise the summary is omitted.
 */
export const OUTLOOK_PRECIPITATION_PROBABILITY_PERCENT = 50;
const OUTLOOK_PRECIPITATION_PROBABILITY_CHANGE_PERCENT = 20;
export const OUTLOOK_PRECIPITATION_AMOUNT_MM = 1;
export const OUTLOOK_DRY_PROBABILITY_PERCENT = 10;
export const OUTLOOK_GUST_KMH = 40;
const OUTLOOK_WIND_KMH = 30;
const OUTLOOK_TEMPERATURE_CHANGE_CELSIUS = 4;
const OUTLOOK_STABLE_WIND_RANGE_KMH = 10;
const OUTLOOK_STABLE_GUST_RANGE_KMH = 15;
const OUTLOOK_LATER_GUST_DIFFERENCE_KMH = 10;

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

function isContiguous(earlier: HourlyForecast, later: HourlyForecast): boolean {
  return later.atUnixSeconds - earlier.atUnixSeconds === HOURLY_INTERVAL_SECONDS;
}

function formatIntervalMarker(
  startUnixSeconds: number,
  endUnixSeconds: number,
  nowMs: number,
): string {
  const labels = formatForecastRangeLabels(startUnixSeconds, endUnixSeconds);
  const crossesDay =
    getWarsawDayNumber(startUnixSeconds * 1000) !==
    getWarsawDayNumber(endUnixSeconds * 1000);
  const core = crossesDay ? labels.full : labels.compact;
  const startMarker = formatHourlyDayMarker(startUnixSeconds, nowMs);
  return startMarker === null ? core : `${startMarker.toLowerCase()} ${core}`;
}

/**
 * Adverbial interval reference used at the start of a sentence or after a
 * conjunction: "w godzinie 13–14", "jutro w godzinie 01–02", or the complete
 * ongoing hour including its elapsed portion.
 */
function formatIntervalAdverbial(
  startUnixSeconds: number,
  endUnixSeconds: number,
  nowMs: number,
  ongoing: boolean,
): string {
  if (ongoing) {
    return `w trwającej godzinie ${formatHourlyTimeRange(startUnixSeconds, endUnixSeconds)}`;
  }
  const labels = formatForecastRangeLabels(startUnixSeconds, endUnixSeconds);
  const crossesDay =
    getWarsawDayNumber(startUnixSeconds * 1000) !==
    getWarsawDayNumber(endUnixSeconds * 1000);
  const core = crossesDay ? labels.full : labels.compact;
  const startMarker = formatHourlyDayMarker(startUnixSeconds, nowMs);
  return startMarker === null
    ? `w godzinie ${core}`
    : `${startMarker.toLowerCase()} w godzinie ${core}`;
}

function formatPointIntervalAdverbial(
  point: HourlyForecast,
  nowMs: number,
): string {
  const { startUnixSeconds, endUnixSeconds } = getPrecedingHourRange(
    point.atUnixSeconds,
  );
  return formatIntervalAdverbial(
    startUnixSeconds,
    endUnixSeconds,
    nowMs,
    isPrecedingHourPartiallyElapsed(point.atUnixSeconds, nowMs),
  );
}

function formatIntervalMarkerForPoint(point: HourlyForecast, nowMs: number): string {
  const { startUnixSeconds, endUnixSeconds } = getPrecedingHourRange(
    point.atUnixSeconds,
  );
  return ` (${formatIntervalMarker(startUnixSeconds, endUnixSeconds, nowMs)})`;
}

function formatInstantLabel(atUnixSeconds: number, nowMs: number): string {
  const time = formatHourlyTimeWithZoneQualifier(atUnixSeconds);
  const marker = formatHourlyDayMarker(atUnixSeconds, nowMs);
  return marker === null ? time : `${marker.toLowerCase()} ${time}`;
}

function formatInstantTime(atUnixSeconds: number, nowMs: number): string {
  const time = formatHourlyTimeWithZoneQualifier(atUnixSeconds);
  const marker = formatHourlyDayMarker(atUnixSeconds, nowMs);
  if (marker === null) {
    return `Około ${time}`;
  }
  return `${marker} około ${time}`;
}

function formatSpanLead(
  startUnixSeconds: number,
  endUnixSeconds: number,
  nowMs: number,
): string {
  const startTime = formatHourlyTimeWithZoneQualifier(startUnixSeconds);
  const endTime = formatHourlyTimeWithZoneQualifier(endUnixSeconds);
  const startMarker = formatHourlyDayMarker(startUnixSeconds, nowMs);
  const endMarker = formatHourlyDayMarker(endUnixSeconds, nowMs);
  if (startMarker !== null && startMarker === endMarker) {
    return `${startMarker} między ${startTime} a ${endTime}`;
  }
  if (startMarker !== null) {
    return `Między ${startMarker.toLowerCase()} ${startTime} a ${endTime}`;
  }
  if (endMarker !== null) {
    return `Między ${startTime} a ${endMarker.toLowerCase()} ${endTime}`;
  }
  return `Między ${startTime} a ${endTime}`;
}

interface PrecipitationHighlight {
  index: number;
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

interface LaterPrecipitationPeak {
  point: HourlyForecast;
  kind: 'probability' | 'amount';
  value: number;
}

interface SecondaryStatement {
  startUnixSeconds: number;
  text: string;
}

/**
 * Selects the nearest qualifying precipitation interval in source order,
 * rather than the highest distant peak. Probability is preferred over an
 * amount fallback at the same interval; a qualifying amount in an earlier
 * interval is still relevant when its probability is unavailable. Contradictory
 * low-probability amounts are not promoted.
 */
function selectPrecipitationHighlight(
  upcoming: readonly HourlyForecast[],
): PrecipitationHighlight | null {
  for (let index = 0; index < upcoming.length; index += 1) {
    const point = upcoming[index];
    const probability = point.precipitationProbabilityPercent;
    if (
      probability !== null &&
      isAtLeast(probability, OUTLOOK_PRECIPITATION_PROBABILITY_PERCENT)
    ) {
      const previous = index > 0 ? upcoming[index - 1] : null;
      const rises =
        previous !== null &&
        isContiguous(previous, point) &&
        previous.precipitationProbabilityPercent !== null &&
        isAtLeast(
          probability - previous.precipitationProbabilityPercent,
          OUTLOOK_PRECIPITATION_PROBABILITY_CHANGE_PERCENT,
        );

      const next = upcoming[index + 1];
      const laterProbability = next?.precipitationProbabilityPercent ?? null;
      const fallsAfter =
        next !== undefined &&
        isContiguous(point, next) &&
        laterProbability !== null &&
        !isAtLeast(laterProbability, OUTLOOK_PRECIPITATION_PROBABILITY_PERCENT) &&
        isAtLeast(
          probability - laterProbability,
          OUTLOOK_PRECIPITATION_PROBABILITY_CHANGE_PERCENT,
        );

      return {
        index,
        point,
        kind: 'probability',
        value: probability,
        rises,
        fallsAfter,
        laterProbability,
      };
    }

    const amount = point.precipitationMillimetres;
    if (
      amount !== null &&
      isAtLeast(amount, OUTLOOK_PRECIPITATION_AMOUNT_MM) &&
      !(
        probability !== null &&
        isAtMost(probability, OUTLOOK_DRY_PROBABILITY_PERCENT)
      )
    ) {
      return {
        index,
        point,
        kind: 'amount',
        value: amount,
        rises: false,
        fallsAfter: false,
        laterProbability: null,
      };
    }
  }

  return null;
}

function selectLaterPrecipitationPeak(
  upcoming: readonly HourlyForecast[],
  primary: PrecipitationHighlight,
): LaterPrecipitationPeak | null {
  if (primary.kind === 'probability') {
    let peak: HourlyForecast | null = null;
    let peakValue = -Infinity;
    for (let index = primary.index + 1; index < upcoming.length; index += 1) {
      const value = upcoming[index].precipitationProbabilityPercent;
      if (value !== null && value > peakValue) {
        peak = upcoming[index];
        peakValue = value;
      }
    }
    return peak !== null &&
      isAtLeast(peakValue - primary.value, OUTLOOK_PRECIPITATION_PROBABILITY_CHANGE_PERCENT)
      ? { point: peak, kind: 'probability', value: peakValue }
      : null;
  }

  let amountPeak: HourlyForecast | null = null;
  let amountPeakValue = -Infinity;
  let probabilityPeak: HourlyForecast | null = null;
  let probabilityPeakValue = -Infinity;
  for (let index = primary.index + 1; index < upcoming.length; index += 1) {
    const point = upcoming[index];
    const value = point.precipitationMillimetres;
    const probability = point.precipitationProbabilityPercent;
    if (
      value !== null &&
      !(
        probability !== null &&
        isAtMost(probability, OUTLOOK_DRY_PROBABILITY_PERCENT)
      ) &&
      value > amountPeakValue
    ) {
      amountPeak = point;
      amountPeakValue = value;
    }
    if (probability !== null && probability > probabilityPeakValue) {
      probabilityPeak = point;
      probabilityPeakValue = probability;
    }
  }

  if (
    amountPeak !== null &&
    isAtLeast(amountPeakValue - primary.value, OUTLOOK_PRECIPITATION_AMOUNT_MM)
  ) {
    return { point: amountPeak, kind: 'amount', value: amountPeakValue };
  }

  return probabilityPeak !== null &&
    isAtLeast(probabilityPeakValue, OUTLOOK_PRECIPITATION_PROBABILITY_PERCENT)
    ? { point: probabilityPeak, kind: 'probability', value: probabilityPeakValue }
    : null;
}

function selectLaterSignificantGust(
  upcoming: readonly HourlyForecast[],
  afterIndex: number,
): SignificantGust | null {
  for (let index = afterIndex + 1; index < upcoming.length; index += 1) {
    const point = upcoming[index];
    if (
      point.windGustsKmh !== null &&
      isAtLeast(point.windGustsKmh, OUTLOOK_GUST_KMH)
    ) {
      return { point, value: point.windGustsKmh };
    }
  }
  return null;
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
    const beforePrecipitation = range.endUnixSeconds <= precipitationRange.startUnixSeconds;
    const samePrecipitationInterval =
      range.startUnixSeconds === precipitationRange.startUnixSeconds &&
      range.endUnixSeconds === precipitationRange.endUnixSeconds;
    return (
      inNearWindow && (beforePrecipitation || samePrecipitationInterval)
    );
  });

  let peak: SignificantGust | null = null;
  for (const point of nearCandidates) {
    if (peak === null || point.windGustsKmh! > peak.value) {
      peak = { point, value: point.windGustsKmh! };
    }
  }
  return peak;
}

function formatLaterPrecipitationSecondary(
  primary: PrecipitationHighlight,
  peak: LaterPrecipitationPeak,
  nowMs: number,
): string {
  const marker = formatIntervalMarkerForPoint(peak.point, nowMs);
  if (peak.kind === 'amount') {
    return `Później, ${formatPointIntervalAdverbial(peak.point, nowMs)}, prognozowana suma opadów wynosi ${formatMeasurementValue(peak.value)} mm.`;
  }
  if (primary.kind === 'probability') {
    return `Później szansa opadów wzrasta do ${formatMeasurementValue(peak.value)}%${marker}.`;
  }
  return `Później, ${formatPointIntervalAdverbial(peak.point, nowMs)}, szansa opadów wynosi ${formatMeasurementValue(peak.value)}%.`;
}

function formatLaterGustStatement(gust: SignificantGust, nowMs: number): string {
  return `Później, ${formatPointIntervalAdverbial(gust.point, nowMs)}, porywy do ${formatMeasurementValue(gust.value)} km/h.`;
}

function selectPrecipitationSecondary(
  upcoming: readonly HourlyForecast[],
  highlight: PrecipitationHighlight,
  nowMs: number,
): SecondaryStatement | null {
  const laterPeak = selectLaterPrecipitationPeak(upcoming, highlight);
  const laterGust = selectLaterSignificantGust(upcoming, highlight.index);
  const candidates: SecondaryStatement[] = [];

  if (laterPeak !== null) {
    candidates.push({
      startUnixSeconds: getPrecedingHourRange(laterPeak.point.atUnixSeconds)
        .startUnixSeconds,
      text: formatLaterPrecipitationSecondary(highlight, laterPeak, nowMs),
    });
  }
  if (laterGust !== null) {
    candidates.push({
      startUnixSeconds: getPrecedingHourRange(laterGust.point.atUnixSeconds)
        .startUnixSeconds,
      text: formatLaterGustStatement(laterGust, nowMs),
    });
  }

  candidates.sort((a, b) => a.startUnixSeconds - b.startUnixSeconds);
  return candidates[0] ?? null;
}

function formatProbabilityFact(value: number): string {
  return `${formatMeasurementValue(value)}%`;
}

function formatPrecipitationFact(
  upcoming: readonly HourlyForecast[],
  highlight: PrecipitationHighlight,
  nowMs: number,
  includeFall: boolean,
): string {
  if (highlight.kind === 'amount') {
    return `${capitalize(formatPointIntervalAdverbial(highlight.point, nowMs))} prognozowana suma opadów wynosi ${formatMeasurementValue(highlight.value)} mm.`;
  }

  const ongoing = isPrecedingHourPartiallyElapsed(
    highlight.point.atUnixSeconds,
    nowMs,
  );
  const previous =
    highlight.index > 0 ? upcoming[highlight.index - 1] : undefined;
  let sentence: string;

  if (
    highlight.rises &&
    !ongoing &&
    previous !== undefined &&
    isContiguous(previous, highlight.point) &&
    previous.precipitationProbabilityPercent !== null
  ) {
    sentence = `Szansa opadów wzrasta z ${formatProbabilityFact(previous.precipitationProbabilityPercent)}${formatIntervalMarkerForPoint(previous, nowMs)} do ${formatProbabilityFact(highlight.value)}${formatIntervalMarkerForPoint(highlight.point, nowMs)}`;
  } else {
    sentence = `${capitalize(formatPointIntervalAdverbial(highlight.point, nowMs))} szansa opadów wynosi ${formatProbabilityFact(highlight.value)}`;
  }

  if (
    includeFall &&
    highlight.fallsAfter &&
    highlight.laterProbability !== null
  ) {
    const next = upcoming[highlight.index + 1];
    if (next !== undefined && isContiguous(highlight.point, next)) {
      sentence += `, a ${formatPointIntervalAdverbial(next, nowMs)} spada do ${formatProbabilityFact(highlight.laterProbability)}`;
    }
  }

  return `${sentence}.`;
}

function formatOrdinaryPrecipitationStatement(
  upcoming: readonly HourlyForecast[],
  highlight: PrecipitationHighlight,
  nowMs: number,
  hasSecondary: boolean,
): string {
  return formatPrecipitationFact(upcoming, highlight, nowMs, !hasSecondary);
}

function formatSameIntervalPrecipitationConflict(
  upcoming: readonly HourlyForecast[],
  highlight: PrecipitationHighlight,
  gust: SignificantGust,
  nowMs: number,
  hasSecondary: boolean,
): string {
  const adverbial = capitalize(formatPointIntervalAdverbial(highlight.point, nowMs));
  const precipFact =
    highlight.kind === 'probability'
      ? `szansa opadów wynosi ${formatProbabilityFact(highlight.value)}`
      : `prognozowana suma opadów wynosi ${formatMeasurementValue(highlight.value)} mm`;
  let sentence = `${adverbial} porywy do ${formatMeasurementValue(gust.value)} km/h i ${precipFact}`;

  if (
    !hasSecondary &&
    highlight.kind === 'probability' &&
    highlight.fallsAfter &&
    highlight.laterProbability !== null
  ) {
    const next = upcoming[highlight.index + 1];
    if (next !== undefined && isContiguous(highlight.point, next)) {
      sentence += `, a ${formatPointIntervalAdverbial(next, nowMs)} spada do ${formatProbabilityFact(highlight.laterProbability)}`;
    }
  }

  return `${sentence}.`;
}

function formatPrecipitationConflict(
  highlight: PrecipitationHighlight,
  gust: SignificantGust,
  nowMs: number,
): string {
  const gustAdverbial = capitalize(formatPointIntervalAdverbial(gust.point, nowMs));
  const precipitationAdverbial = formatPointIntervalAdverbial(
    highlight.point,
    nowMs,
  );
  const precipitationFact =
    highlight.kind === 'probability'
      ? `szansa opadów wynosi ${formatProbabilityFact(highlight.value)}`
      : `prognozowana suma opadów wynosi ${formatMeasurementValue(highlight.value)} mm`;

  return `${gustAdverbial} porywy do ${formatMeasurementValue(gust.value)} km/h, a ${precipitationAdverbial} ${precipitationFact}.`;
}

function buildPrecipitationStatement(
  upcoming: readonly HourlyForecast[],
  nowMs: number,
): string | null {
  const highlight = selectPrecipitationHighlight(upcoming);
  if (highlight === null) {
    return null;
  }

  const nearGust = selectNearGust(upcoming, highlight.point, nowMs);
  if (nearGust !== null && nearGust.point !== highlight.point) {
    return formatPrecipitationConflict(highlight, nearGust, nowMs);
  }

  const secondary = selectPrecipitationSecondary(upcoming, highlight, nowMs);
  const laterPeak = selectLaterPrecipitationPeak(upcoming, highlight);
  const canMergeProbabilityPeak =
    nearGust === null &&
    secondary !== null &&
    laterPeak !== null &&
    laterPeak.kind === 'probability' &&
    highlight.kind === 'probability' &&
    secondary.text ===
      formatLaterPrecipitationSecondary(highlight, laterPeak, nowMs);

  if (canMergeProbabilityPeak && laterPeak !== null) {
    const ongoing = isPrecedingHourPartiallyElapsed(
      highlight.point.atUnixSeconds,
      nowMs,
    );
    const previous =
      highlight.index > 0 ? upcoming[highlight.index - 1] : undefined;
    const laterMarker = formatIntervalMarkerForPoint(laterPeak.point, nowMs);
    if (ongoing) {
      return `${formatPrecipitationFact(upcoming, highlight, nowMs, false).slice(0, -1)}, a później wzrasta do ${formatProbabilityFact(laterPeak.value)}${laterMarker}.`;
    }
    if (
      highlight.rises &&
      previous !== undefined &&
      isContiguous(previous, highlight.point) &&
      previous.precipitationProbabilityPercent !== null
    ) {
      return `Szansa opadów wzrasta z ${formatProbabilityFact(previous.precipitationProbabilityPercent)}${formatIntervalMarkerForPoint(previous, nowMs)} do ${formatProbabilityFact(highlight.value)}${formatIntervalMarkerForPoint(highlight.point, nowMs)}, a później do ${formatProbabilityFact(laterPeak.value)}${laterMarker}.`;
    }
    return `Szansa opadów wzrasta z ${formatProbabilityFact(highlight.value)}${formatIntervalMarkerForPoint(highlight.point, nowMs)} do ${formatProbabilityFact(laterPeak.value)}${laterMarker}.`;
  }

  const primary =
    nearGust !== null
      ? formatSameIntervalPrecipitationConflict(
          upcoming,
          highlight,
          nearGust,
          nowMs,
          secondary !== null,
        )
      : formatOrdinaryPrecipitationStatement(
          upcoming,
          highlight,
          nowMs,
          secondary !== null,
        );
  return secondary === null ? primary : `${primary} ${secondary.text}`;
}

function buildWindStatement(
  upcoming: readonly HourlyForecast[],
  nowMs: number,
): string | null {
  const gustIndex = upcoming.findIndex(
    (point) =>
      point.windGustsKmh !== null &&
      isAtLeast(point.windGustsKmh, OUTLOOK_GUST_KMH),
  );
  if (gustIndex >= 0) {
    const gustPoint = upcoming[gustIndex];
    const primary = `${capitalize(formatPointIntervalAdverbial(gustPoint, nowMs))} porywy do ${formatMeasurementValue(gustPoint.windGustsKmh!)} km/h.`;

    let laterPeak: HourlyForecast | null = null;
    let laterValue = -Infinity;
    for (let index = gustIndex + 1; index < upcoming.length; index += 1) {
      const value = upcoming[index].windGustsKmh;
      if (value !== null && value > laterValue) {
        laterPeak = upcoming[index];
        laterValue = value;
      }
    }
    if (
      laterPeak !== null &&
      isAtLeast(laterValue - gustPoint.windGustsKmh!, OUTLOOK_LATER_GUST_DIFFERENCE_KMH)
    ) {
      return `${primary} Później, ${formatPointIntervalAdverbial(laterPeak, nowMs)}, porywy do ${formatMeasurementValue(laterValue)} km/h.`;
    }
    return primary;
  }

  const windIndex = upcoming.findIndex(
    (point) =>
      point.windSpeedKmh !== null &&
      isAtLeast(point.windSpeedKmh, OUTLOOK_WIND_KMH),
  );
  if (windIndex < 0) {
    return null;
  }

  const windPoint = upcoming[windIndex];
  const windValue = windPoint.windSpeedKmh!;
  const primary = `${formatInstantTime(windPoint.atUnixSeconds, nowMs)} wiatr osiągnie ${formatMeasurementValue(windValue)} km/h.`;

  let laterPeak: HourlyForecast | null = null;
  let laterValue = -Infinity;
  for (let index = windIndex + 1; index < upcoming.length; index += 1) {
    const value = upcoming[index].windSpeedKmh;
    if (value !== null && value > laterValue) {
      laterPeak = upcoming[index];
      laterValue = value;
    }
  }
  if (
    laterPeak !== null &&
    isAtLeast(laterValue - windValue, OUTLOOK_LATER_GUST_DIFFERENCE_KMH)
  ) {
    return `${primary} Później wiatr osiągnie ${formatMeasurementValue(laterValue)} km/h (około ${formatInstantLabel(laterPeak.atUnixSeconds, nowMs)}).`;
  }
  return primary;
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
  return `Temperatura ${direction} z ${formatMeasurementValue(winner.from)}°C (${formatInstantLabel(start.atUnixSeconds, nowMs)}) do ${formatMeasurementValue(winner.to)}°C (${formatInstantLabel(end.atUnixSeconds, nowMs)}).`;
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
  const precipitationClause = definitelyDry
    ? 'prognoza nie przewiduje opadów'
    : lowChance
      ? 'opady są mało prawdopodobne'
      : null;

  if (precipitationClause === null && stabilityClause === null) {
    return null;
  }

  const rangeLead = formatSpanLead(
    upcoming[0].atUnixSeconds,
    upcoming[upcoming.length - 1].atUnixSeconds,
    nowMs,
  );
  if (precipitationClause !== null && stabilityClause !== null) {
    return `${rangeLead} ${precipitationClause}, a ${stabilityClause}.`;
  }
  return `${rangeLead} ${precipitationClause ?? stabilityClause}.`;
}

/**
 * Derives one short, factual statement about the nearest decision-relevant
 * upcoming change from the same upcoming hourly forecast selection and clock
 * used by the visible forecast, optionally followed by a later notable peak
 * or approaching hazard. Returns null when the available evidence does not
 * support a useful statement, rather than inventing calm or dry conditions.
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
