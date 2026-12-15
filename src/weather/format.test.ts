// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  formatMeasurementValue,
  formatObservedAt,
  formatReportingInterval,
  formatTemperature,
  formatTemperatureValue,
  formatWarsawTime,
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
    [0.2, '0,2'],
    [12.6, '12,6'],
    [-1.2, '-1,2'],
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
