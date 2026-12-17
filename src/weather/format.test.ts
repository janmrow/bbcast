// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  formatForecastRangeLabels,
  formatHourlyDayMarker,
  formatHourlyTime,
  formatHourlyTimeRange,
  formatHourlyTimeWithZoneQualifier,
  formatHourlyTimeZoneNote,
  formatMeasurementValue,
  formatObservedAt,
  formatObservedTimestamp,
  formatPrecipitationPeriod,
  formatReportingInterval,
  formatTemperature,
  formatTemperatureValue,
  formatWarsawTime,
  getHourlyRangeEndpoints,
  getHourlyTimeZoneQualifier,
  isSameWarsawDay,
  toIsoTimestamp,
} from './format';

const WINTER_NOON_SOURCE = Date.UTC(2026, 0, 15, 11, 30) / 1000;
const SUMMER_NOON_SOURCE = Date.UTC(2026, 6, 15, 10, 30) / 1000;
const SPRING_TRANSITION_BEFORE = Date.UTC(2026, 2, 29, 0, 30) / 1000;
const SPRING_TRANSITION_AFTER = Date.UTC(2026, 2, 29, 1, 30) / 1000;
const AUTUMN_TRANSITION_CEST = Date.UTC(2026, 9, 25, 0, 30) / 1000;
const AUTUMN_TRANSITION_CET = Date.UTC(2026, 9, 25, 1, 30) / 1000;

describe('formatTemperature', () => {
  it.each([
    [21.4, '21,4°C'],
    [-5.2, '-5,2°C'],
    [0, '0°C'],
    [-0, '0°C'],
    [-0.0000000001, '-0,0000000001°C'],
    [0.5, '0,5°C'],
    [12.345, '12,345°C'],
  ])('formats %s as %s without rounding away source precision', (source, expected) => {
    expect(formatTemperature(source)).toBe(expected);
  });

  it('exposes the value and unit separately for the interface', () => {
    expect(formatTemperatureValue(21.4)).toBe('21,4');
  });
});

describe('formatMeasurementValue', () => {
  it.each([
    [0, '0'],
    [-0, '0'],
    [0.2, '0,2'],
    [12.6, '12,6'],
    [-1.2, '-1,2'],
    [-0.0000000001, '-0,0000000001'],
    [12.345, '12,345'],
  ])('formats %s as %s without rounding away source precision', (source, expected) => {
    expect(formatMeasurementValue(source)).toBe(expected);
  });
});

describe('formatReportingInterval', () => {
  it.each([
    [900, '15 min'],
    [1800, '30 min'],
    [3600, '1 godz.'],
    [7200, '2 godz.'],
    [45, '45 s'],
    [90, '90 s'],
    [86_400, '24 godz.'],
  ])('formats a %s-second window as %s', (seconds, expected) => {
    expect(formatReportingInterval(seconds)).toBe(expected);
  });
});

describe('formatObservedAt', () => {
  it('formats a winter timestamp in Europe/Warsaw', () => {
    expect(formatObservedAt(WINTER_NOON_SOURCE)).toBe('15 stycznia 2026, 12:30');
  });

  it('applies the summer daylight-saving offset', () => {
    expect(formatObservedAt(SUMMER_NOON_SOURCE)).toBe('15 lipca 2026, 12:30');
  });

  it('handles the spring daylight-saving transition', () => {
    expect(formatObservedAt(SPRING_TRANSITION_BEFORE)).toBe('29 marca 2026, 01:30');
    expect(formatObservedAt(SPRING_TRANSITION_AFTER)).toBe('29 marca 2026, 03:30');
  });

  it('handles the repeated local hour in the autumn transition', () => {
    expect(formatObservedAt(AUTUMN_TRANSITION_CEST)).toBe('25 października 2026, 02:30');
    expect(formatObservedAt(AUTUMN_TRANSITION_CET)).toBe('25 października 2026, 02:30');
  });
});

describe('formatWarsawTime', () => {
  it('formats an absolute instant in Europe/Warsaw including seconds', () => {
    expect(formatWarsawTime(Date.UTC(2026, 0, 15, 12, 45, 30))).toBe('13:45:30');
  });
});

describe('toIsoTimestamp', () => {
  it('represents the source instant as ISO 8601', () => {
    expect(toIsoTimestamp(WINTER_NOON_SOURCE)).toBe('2026-01-15T11:30:00.000Z');
  });
});

describe('hourly forecast formatting in Europe/Warsaw', () => {
  it('formats winter and summer hours using the Warsaw offset', () => {
    expect(formatHourlyTime(WINTER_NOON_SOURCE)).toBe('12:30');
    expect(formatHourlyTime(SUMMER_NOON_SOURCE)).toBe('12:30');
    expect(formatHourlyTime(Date.UTC(2026, 0, 15, 12, 0) / 1000)).toBe('13:00');
  });

  it('keeps the displayed local hour unchanged across the spring transition', () => {
    expect(formatHourlyTime(SPRING_TRANSITION_BEFORE)).toBe('01:30');
    expect(formatHourlyTime(SPRING_TRANSITION_AFTER)).toBe('03:30');
  });

  it('keeps repeated autumn local hours distinct with their offset name', () => {
    const first = formatHourlyTime(AUTUMN_TRANSITION_CEST);
    const second = formatHourlyTime(AUTUMN_TRANSITION_CET);

    expect(first).toBe('02:30');
    expect(second).toBe('02:30');
    expect(formatHourlyTimeZoneNote(AUTUMN_TRANSITION_CEST)).toBe('czas letni');
    expect(formatHourlyTimeZoneNote(AUTUMN_TRANSITION_CET)).toBe('czas zimowy');
  });

  it('marks the following Warsaw calendar day as Jutro', () => {
    const lateEvening = Date.UTC(2026, 0, 15, 22, 30) / 1000;
    const nextMidnight = Date.UTC(2026, 0, 15, 23, 0) / 1000;
    const sameEvening = Date.UTC(2026, 0, 15, 22, 0) / 1000;

    expect(formatHourlyDayMarker(nextMidnight, lateEvening * 1000)).toBe('Jutro');
    expect(formatHourlyDayMarker(sameEvening, lateEvening * 1000)).toBeNull();
  });

  it('handles midnight, month, year and daylight-saving transitions for the day marker', () => {
    const yearEnd = Date.UTC(2026, 11, 31, 22, 30) / 1000;
    const newYearMidnight = Date.UTC(2026, 11, 31, 23, 0) / 1000;
    const autumnEvening = Date.UTC(2026, 9, 24, 21, 30) / 1000;
    const autumnNextMidnight = Date.UTC(2026, 9, 24, 22, 0) / 1000;

    expect(formatHourlyDayMarker(newYearMidnight, yearEnd * 1000)).toBe('Jutro');
    expect(formatHourlyDayMarker(autumnNextMidnight, autumnEvening * 1000)).toBe('Jutro');
  });

  it('formats preceding-hour windows with midnight and daylight-saving offsets', () => {
    const hour14 = Date.UTC(2026, 0, 15, 13, 0) / 1000;
    const midnight = Date.UTC(2026, 0, 15, 23, 0) / 1000;
    const firstRepeated = Date.UTC(2026, 9, 25, 0, 30) / 1000;
    const secondRepeated = Date.UTC(2026, 9, 25, 1, 30) / 1000;
    const springHour = Date.UTC(2026, 2, 29, 1, 0) / 1000;

    expect(formatHourlyTimeRange(hour14 - 3600, hour14)).toBe('13:00–14:00');
    expect(formatHourlyTimeRange(midnight - 3600, midnight)).toBe('23:00–00:00');
    expect(formatHourlyTimeRange(firstRepeated, secondRepeated)).toBe(
      '02:30 (czas letni)–02:30 (czas zimowy)',
    );
    expect(formatHourlyTimeRange(springHour - 3600, springHour)).toBe(
      '01:00 (czas zimowy)–03:00 (czas letni)',
    );
  });

  it('qualifies a single repeated autumn instant even without its twin', () => {
    const firstRepeatedHour = Date.UTC(2026, 9, 25, 0, 0) / 1000;
    const secondRepeatedHour = Date.UTC(2026, 9, 25, 1, 0) / 1000;
    const normalHour = Date.UTC(2026, 0, 15, 12, 0) / 1000;

    expect(getHourlyTimeZoneQualifier(firstRepeatedHour)).toBe('czas letni');
    expect(getHourlyTimeZoneQualifier(secondRepeatedHour)).toBe('czas zimowy');
    expect(getHourlyTimeZoneQualifier(normalHour)).toBeNull();
    expect(formatHourlyTimeWithZoneQualifier(secondRepeatedHour)).toBe(
      '02:00 (czas zimowy)',
    );
    expect(formatHourlyTimeWithZoneQualifier(normalHour)).toBe('13:00');
    expect(formatHourlyTimeRange(firstRepeatedHour - 3600, firstRepeatedHour)).toBe(
      '01:00–02:00 (czas letni)',
    );
    expect(formatHourlyTimeRange(firstRepeatedHour, firstRepeatedHour + 3600)).toBe(
      '02:00 (czas letni)–02:00 (czas zimowy)',
    );
  });

  it('exposes qualified hourly range endpoints for consumers that render separate elements', () => {
    const firstRepeated = Date.UTC(2026, 9, 25, 0, 0) / 1000;
    const secondRepeated = Date.UTC(2026, 9, 25, 1, 0) / 1000;

    expect(getHourlyRangeEndpoints(firstRepeated, secondRepeated)).toEqual({
      start: { time: '02:00', qualifier: 'czas letni' },
      end: { time: '02:00', qualifier: 'czas zimowy' },
    });
    expect(
      getHourlyRangeEndpoints(Date.UTC(2026, 0, 15, 13, 0) / 1000 - 3600, Date.UTC(2026, 0, 15, 13, 0) / 1000),
    ).toEqual({
      start: { time: '13:00', qualifier: null },
      end: { time: '14:00', qualifier: null },
    });
  });

  it('uses an actual Polish date when a point is farther than tomorrow', () => {
    const now = Date.UTC(2026, 0, 15, 12, 0) / 1000;
    const later = Date.UTC(2026, 0, 17, 12, 0) / 1000;

    expect(formatHourlyDayMarker(later, now * 1000)).toBe('17 stycznia');
  });
});

describe('compact current and forecast presentation', () => {
  it('compares calendar days in Europe/Warsaw rather than UTC', () => {
    const lateWarsaw = Date.UTC(2026, 0, 15, 23, 30) / 1000; // 16 Jan 00:30 Warsaw
    const earlierSameWarsawDay = Date.UTC(2026, 0, 15, 0, 30) / 1000; // 15 Jan 01:30 Warsaw

    expect(isSameWarsawDay(lateWarsaw, Date.UTC(2026, 0, 16, 0, 15))).toBe(true);
    expect(isSameWarsawDay(lateWarsaw, earlierSameWarsawDay * 1000)).toBe(false);
  });

  it('shows only the clock time for a same-day reading and a full date otherwise', () => {
    const observed = Date.UTC(2026, 0, 15, 11, 30) / 1000;
    const sameDayNow = Date.UTC(2026, 0, 15, 11, 35);
    const nextDayNow = Date.UTC(2026, 0, 16, 0, 5);

    expect(formatObservedTimestamp(observed, sameDayNow)).toBe('12:30');
    expect(formatObservedTimestamp(observed, nextDayNow)).toBe(
      '15 stycznia 2026, 12:30',
    );
    expect(
      formatObservedTimestamp(
        AUTUMN_TRANSITION_CET,
        Date.UTC(2026, 9, 25, 1, 30, 30),
      ),
    ).toBe('25 października 2026, 02:30 (czas zimowy)');
    // The fold qualifier also survives on an older-day reading viewed later.
    expect(
      formatObservedTimestamp(
        AUTUMN_TRANSITION_CEST,
        Date.UTC(2026, 9, 26, 10, 0),
      ),
    ).toBe('25 października 2026, 02:30 (czas letni)');
    expect(
      formatObservedTimestamp(
        AUTUMN_TRANSITION_CET,
        Date.UTC(2026, 9, 26, 10, 0),
      ),
    ).toBe('25 października 2026, 02:30 (czas zimowy)');
  });

  it('formats current precipitation windows with context only when needed', () => {
    const noon = Date.UTC(2026, 0, 15, 11, 30) / 1000;
    const justAfterMidnight = Date.UTC(2026, 0, 15, 23, 5) / 1000; // 16 Jan 00:05 Warsaw

    expect(formatPrecipitationPeriod(noon, 900)).toBe('12:15–12:30');
    expect(formatPrecipitationPeriod(noon, 86_400)).toBe(
      '24 godz. przed odczytem',
    );
    expect(formatPrecipitationPeriod(noon, null)).toBe('w poprzednim okresie');
    expect(formatPrecipitationPeriod(justAfterMidnight, 900)).toBe(
      '23:50–00:05 przed odczytem',
    );
    // A window crossing a DST transition keeps both zone qualifiers, and a
    // window spanning the repeated autumn hour is not collapsed to one
    // ambiguous clock range.
    const springAfter = Date.UTC(2026, 2, 29, 1, 30) / 1000; // 03:30 CEST
    expect(formatPrecipitationPeriod(springAfter, 3600)).toBe(
      '01:30 (czas zimowy)–03:30 (czas letni)',
    );
    const autumnSecond = Date.UTC(2026, 9, 25, 1, 15) / 1000; // 02:15 CET, second occurrence
    expect(formatPrecipitationPeriod(autumnSecond, 3600)).toBe(
      '02:15 (czas letni)–02:15 (czas zimowy)',
    );
  });

  it('abbreviates whole-hour forecast ranges but keeps ambiguous ranges full', () => {
    const hour13 = Date.UTC(2026, 0, 15, 12, 0) / 1000;
    const hour14 = hour13 + 3600;
    const midnight = Date.UTC(2026, 0, 15, 23, 0) / 1000;
    const halfPast = Date.UTC(2026, 0, 15, 12, 30) / 1000;
    const firstRepeated = Date.UTC(2026, 9, 25, 0, 0) / 1000;
    const secondRepeated = Date.UTC(2026, 9, 25, 1, 0) / 1000;

    expect(formatForecastRangeLabels(hour13, hour14)).toEqual({
      full: '13:00–14:00',
      compact: '13–14',
    });
    expect(formatForecastRangeLabels(midnight - 3600, midnight)).toEqual({
      full: '23:00–00:00',
      compact: '23–00',
    });
    expect(formatForecastRangeLabels(halfPast - 3600, halfPast)).toEqual({
      full: '12:30–13:30',
      compact: '12:30–13:30',
    });
    expect(formatForecastRangeLabels(firstRepeated, secondRepeated)).toEqual({
      full: '02:00 (czas letni)–02:00 (czas zimowy)',
      compact: '02:00 (czas letni)–02:00 (czas zimowy)',
    });
  });
});
