// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  conditionDescribesPrecedingPeriod,
  getWeatherCondition,
  isSupportedWeatherCode,
  type WeatherIconFamily,
} from './conditions';
import { DOCUMENTED_WMO_CODES } from '../test/weatherFixtures';

const EXPECTED_CONDITIONS: ReadonlyArray<[number, string, WeatherIconFamily]> = [
  [0, 'Bezchmurnie', 'clear'],
  [1, 'Prawie bezchmurnie', 'clear'],
  [2, 'Częściowe zachmurzenie', 'partly-cloudy'],
  [3, 'Pochmurno', 'cloudy'],
  [45, 'Mgła', 'fog'],
  [48, 'Mgła osadzająca szadź', 'fog'],
  [51, 'Słaba mżawka', 'drizzle'],
  [53, 'Umiarkowana mżawka', 'drizzle'],
  [55, 'Silna mżawka', 'drizzle'],
  [56, 'Słaba marznąca mżawka', 'freezing'],
  [57, 'Silna marznąca mżawka', 'freezing'],
  [61, 'Słaby deszcz', 'rain'],
  [63, 'Umiarkowany deszcz', 'rain'],
  [65, 'Silny deszcz', 'rain'],
  [66, 'Słaby marznący deszcz', 'freezing'],
  [67, 'Silny marznący deszcz', 'freezing'],
  [71, 'Słabe opady śniegu', 'snow'],
  [73, 'Umiarkowane opady śniegu', 'snow'],
  [75, 'Intensywne opady śniegu', 'snow'],
  [77, 'Śnieg ziarnisty', 'snow'],
  [80, 'Słaby przelotny deszcz', 'rain'],
  [81, 'Umiarkowany przelotny deszcz', 'rain'],
  [82, 'Silny przelotny deszcz', 'rain'],
  [85, 'Słaby przelotny śnieg', 'snow'],
  [86, 'Silny przelotny śnieg', 'snow'],
  [95, 'Burza', 'thunderstorm'],
  [96, 'Burza z gradem', 'thunderstorm'],
  [97, 'Silna burza', 'thunderstorm'],
  [99, 'Burza z silnym gradem', 'thunderstorm'],
];

describe('weather conditions', () => {
  it('supports exactly the documented WMO code set', () => {
    const supportedCodes = Array.from({ length: 101 }, (_, code) => code).filter(
      isSupportedWeatherCode,
    );

    expect(supportedCodes).toEqual([...DOCUMENTED_WMO_CODES]);
  });

  it.each(EXPECTED_CONDITIONS)(
    'maps code %s to %s and the %s icon family',
    (code, label, family) => {
      expect(getWeatherCondition(code)).toEqual({ label, family });
    },
  );

  it.each([
    ['an undefined gap code', 4],
    ['a gap code between drizzle and rain', 52],
    ['a gap code before thunderstorms', 98],
    ['an out-of-range code', 100],
    ['a negative code', -1],
    ['a fractional code', 51.5],
    ['a numeric string', '51'],
    ['NaN', Number.NaN],
    ['infinity', Number.POSITIVE_INFINITY],
    ['null', null],
  ])('treats %s as unavailable rather than clear weather', (_label, code) => {
    expect(isSupportedWeatherCode(code)).toBe(false);
    expect(getWeatherCondition(code as number | null)).toBeNull();
  });
});

describe('weather condition time scope', () => {
  // Provider contract: precipitation codes describe the preceding reporting
  // period, while clear, cloud and fog codes describe the indicated instant.
  const PRECEDING_PERIOD_CODES = [
    51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 97, 99,
  ];
  const INSTANT_CODES = [0, 1, 2, 3, 45, 48];

  it('scopes exactly the precipitation codes to the preceding period and all other codes to the instant', () => {
    expect([...PRECEDING_PERIOD_CODES, ...INSTANT_CODES].sort((a, b) => a - b)).toEqual([
      ...DOCUMENTED_WMO_CODES,
    ]);

    const evaluated = DOCUMENTED_WMO_CODES.filter((code) =>
      conditionDescribesPrecedingPeriod(code),
    );
    expect(evaluated).toEqual(PRECEDING_PERIOD_CODES);
    expect(conditionDescribesPrecedingPeriod(null)).toBe(false);
    expect(conditionDescribesPrecedingPeriod(52)).toBe(false);
  });
});
