import { describe, expect, it } from 'vitest';
import {
  getWeatherCondition,
  isSupportedWeatherCode,
  type WeatherIconFamily,
} from './conditions';

const DOCUMENTED_CODES = [
  0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86,
  95, 96, 97, 99,
] as const;

const EXPECTED_CONDITIONS: ReadonlyArray<[number, string, WeatherIconFamily]> = [
  [0, 'Bezchmurnie', 'clear'],
  [1, 'Prawie bezchmurnie', 'clear'],
  [2, 'Częściowe zachmurzenie', 'partly-cloudy'],
  [3, 'Pochmurno', 'cloudy'],
  [45, 'Mgła', 'fog'],
  [48, 'Mgła osadzająca szadź', 'fog'],
  [51, 'Słaba mżawka', 'drizzle'],
  [53, 'Umiarkowana mżawka', 'drizzle'],
  [55, 'Gęsta mżawka', 'drizzle'],
  [56, 'Słaba marznąca mżawka', 'freezing'],
  [57, 'Gęsta marznąca mżawka', 'freezing'],
  [61, 'Słaby deszcz', 'rain'],
  [63, 'Umiarkowany deszcz', 'rain'],
  [65, 'Silny deszcz', 'rain'],
  [66, 'Słaby marznący deszcz', 'freezing'],
  [67, 'Silny marznący deszcz', 'freezing'],
  [71, 'Słabe opady śniegu', 'snow'],
  [73, 'Umiarkowane opady śniegu', 'snow'],
  [75, 'Intensywne opady śniegu', 'snow'],
  [77, 'Ziarna śniegu', 'snow'],
  [80, 'Słabe przelotne opady deszczu', 'rain'],
  [81, 'Umiarkowane przelotne opady deszczu', 'rain'],
  [82, 'Silne przelotne opady deszczu', 'rain'],
  [85, 'Słabe przelotne opady śniegu', 'snow'],
  [86, 'Silne przelotne opady śniegu', 'snow'],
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

    expect(supportedCodes).toEqual([...DOCUMENTED_CODES]);
  });

  it.each(EXPECTED_CONDITIONS)(
    'maps code %s to %s and the %s icon family',
    (code, label, family) => {
      expect(getWeatherCondition(code)).toEqual({ label, family });
    },
  );

  it('uses a distinct Polish description for every supported code', () => {
    const labels = EXPECTED_CONDITIONS.map(([, label]) => label);

    expect(new Set(labels).size).toBe(EXPECTED_CONDITIONS.length);
  });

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

  it('keeps clear sky distinct from an unavailable code', () => {
    expect(getWeatherCondition(0)).toEqual({ label: 'Bezchmurnie', family: 'clear' });
    expect(getWeatherCondition(null)).toBeNull();
  });

  it.each([
    [48, 'fog'],
    [51, 'drizzle'],
    [57, 'freezing'],
    [61, 'rain'],
    [67, 'freezing'],
    [71, 'snow'],
    [77, 'snow'],
    [80, 'rain'],
    [86, 'snow'],
    [95, 'thunderstorm'],
    [96, 'thunderstorm'],
    [97, 'thunderstorm'],
    [99, 'thunderstorm'],
  ])('maps group boundary code %s to the %s family', (code, family) => {
    expect(getWeatherCondition(code)?.family).toBe(family);
  });
});
