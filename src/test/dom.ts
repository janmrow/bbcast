import { screen, within } from '@testing-library/react';
import { expect } from 'vitest';
import type { WeatherIconFamily } from '../weather/conditions';

/**
 * Verifies the shared current-condition label for precipitation conditions:
 * the backward-looking period, condition and amount stay together in order and
 * remain distinct, rather than merely appearing somewhere in the same block.
 */
export function expectSharedCondition(
  period: string,
  condition: string,
  amount: string | RegExp,
): void {
  const block = document.querySelector('.condition-block--precip');
  expect(block).not.toBeNull();
  expect(block?.querySelectorAll('.condition-label')).toHaveLength(1);
  expect(block?.querySelectorAll('.condition-period')).toHaveLength(1);
  expect(block?.querySelectorAll('.condition-amount')).toHaveLength(1);

  const conditionLabel = block?.querySelector('.condition-label');
  const periodLabel = block?.querySelector('.condition-period');
  const amountLabel = block?.querySelector('.condition-amount');
  expect(conditionLabel).not.toBeNull();
  expect(periodLabel).not.toBeNull();
  expect(amountLabel).not.toBeNull();

  expect(conditionLabel?.textContent).toBe(condition);
  expect(periodLabel?.textContent).toBe(period);
  expect(
    (conditionLabel?.compareDocumentPosition(periodLabel as Node) ?? 0) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    (periodLabel?.compareDocumentPosition(amountLabel as Node) ?? 0) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();

  const amountText = amountLabel?.textContent ?? '';
  expect(amountText).toMatch(/^Opady:\s/);
  const amountOnly = amountText.replace(/^Opady:\s*/, '');
  if (typeof amount === 'string') {
    expect(amountOnly).toBe(amount);
  } else {
    const flags = amount.flags.replace(/[gy]/g, '');
    expect(amountOnly).toMatch(new RegExp(`^(?:${amount.source})$`, flags));
  }
}

interface WeatherIconSignature {
  celestial: { body: 'none' | 'disc' | 'crescent'; rays: number };
  cloud: boolean;
  fogLines: number;
  shortDrops: number;
  longDrops: number;
  freezingDrops: number;
  snowflakes: number;
  bolt: boolean;
  unclassifiedPaths: number;
}

function directChildren(element: Element, tagName: string): Element[] {
  return [...element.children].filter(
    (child) => child.tagName.toLowerCase() === tagName,
  );
}

/**
 * Classifies the rendered SVG by its visible weather glyph primitives rather
 * than trusting a family attribute or merely checking that a child exists.
 * The patterns describe the artwork's semantic marks: celestial disc/rays or
 * crescent, cloud, fog lines, drizzle/rain drop lengths, freezing mixture,
 * snowflakes and thunderstorm bolt.
 */
function weatherIconSignature(icon: Element): WeatherIconSignature {
  const celestialGroup = directChildren(icon, 'g')[0] ?? null;
  let body: WeatherIconSignature['celestial']['body'] = 'none';
  let rays = 0;

  if (celestialGroup !== null) {
    const circles = directChildren(celestialGroup, 'circle');
    const paths = directChildren(celestialGroup, 'path');
    if (circles.length === 1) {
      body = 'disc';
      const rayPath = paths.find((path) => (path.getAttribute('d') ?? '').includes('L'));
      rays = ((rayPath?.getAttribute('d') ?? '').match(/L/g) ?? []).length;
    } else if (paths.length === 1) {
      body = 'crescent';
    }
  }

  const directPaths = directChildren(icon, 'path');
  const cloud = directPaths.some((path) => path.classList.contains('icon-fill'));
  const bolt = directPaths.some((path) => path.classList.contains('icon-solid'));
  let fogLines = 0;
  let shortDrops = 0;
  let longDrops = 0;
  let freezingDrops = 0;
  let snowflakes = 0;
  let unclassifiedPaths = 0;

  for (const path of directPaths) {
    if (path.classList.contains('icon-fill') || path.classList.contains('icon-solid')) {
      continue;
    }
    const d = path.getAttribute('d') ?? '';
    if (/^M\d+ \d+h\d+(?:M\d+ \d+h\d+)+$/.test(d)) {
      fogLines += (d.match(/h/g) ?? []).length;
    } else if (/^M\d+ 50l-2 4\.5$/.test(d)) {
      shortDrops += 1;
    } else if (/^M\d+ 50l-2 7\.5$/.test(d)) {
      longDrops += 1;
    } else if (/^(?:M\d+ 50l-1\.5 6)+$/.test(d)) {
      freezingDrops += (d.match(/M\d+ 50l-1\.5 6/g) ?? []).length;
    } else if (d.includes('v8')) {
      snowflakes += 1;
    } else {
      unclassifiedPaths += 1;
    }
  }

  return {
    celestial: { body, rays },
    cloud,
    fogLines,
    shortDrops,
    longDrops,
    freezingDrops,
    snowflakes,
    bolt,
    unclassifiedPaths,
  };
}

type WeatherIconDetails = Omit<WeatherIconSignature, 'celestial'>;

const NO_WEATHER_DETAILS: WeatherIconDetails = {
  cloud: false,
  fogLines: 0,
  shortDrops: 0,
  longDrops: 0,
  freezingDrops: 0,
  snowflakes: 0,
  bolt: false,
  unclassifiedPaths: 0,
};

const EXPECTED_WEATHER_DETAILS: Record<WeatherIconFamily, WeatherIconDetails> = {
  clear: NO_WEATHER_DETAILS,
  'partly-cloudy': { ...NO_WEATHER_DETAILS, cloud: true },
  cloudy: { ...NO_WEATHER_DETAILS, cloud: true },
  fog: { ...NO_WEATHER_DETAILS, cloud: true, fogLines: 3 },
  drizzle: { ...NO_WEATHER_DETAILS, cloud: true, shortDrops: 3 },
  rain: { ...NO_WEATHER_DETAILS, cloud: true, longDrops: 3 },
  freezing: { ...NO_WEATHER_DETAILS, cloud: true, freezingDrops: 2, snowflakes: 1 },
  snow: { ...NO_WEATHER_DETAILS, cloud: true, snowflakes: 3 },
  thunderstorm: { ...NO_WEATHER_DETAILS, cloud: true, bolt: true },
};

/**
 * Verifies that a decorative weather icon contains the visible glyph marks for
 * its weather family and day/night state, so swapping sun and moon or replacing
 * a weather family with another cannot pass merely because an SVG exists.
 */
export function expectWeatherIconMeaning(
  icon: Element | null | undefined,
  family: WeatherIconFamily,
  isDay: boolean | null,
): void {
  expect(icon).not.toBeNull();
  const svg = icon as Element;
  expect(svg.tagName.toLowerCase()).toBe('svg');
  expect(svg).toHaveAttribute('aria-hidden', 'true');
  expect(svg).toHaveAttribute('focusable', 'false');

  const usesCelestial = family === 'clear' || family === 'partly-cloudy';
  const expectedCelestial = !usesCelestial
    ? { body: 'none' as const, rays: 0 }
    : isDay === true
      ? { body: 'disc' as const, rays: 8 }
      : isDay === false
        ? { body: 'crescent' as const, rays: 0 }
        : { body: 'disc' as const, rays: 0 };

  expect(weatherIconSignature(svg)).toEqual({
    celestial: expectedCelestial,
    ...EXPECTED_WEATHER_DETAILS[family],
  });
}

/**
 * Verifies a current-panel definition-list measurement by its visible label,
 * keeping the label, value and unit association explicit without relying on
 * CSS classes.
 */
export function expectMeasurement(label: string, expected: string | RegExp): void {
  const panel = document.querySelector('.current-panel');
  expect(panel).not.toBeNull();
  const labelElement = within(panel as HTMLElement).getByText(label);
  const term = labelElement.closest('dt');
  expect(term).not.toBeNull();
  const definition = term?.parentElement?.querySelector('dd');
  expect(definition).not.toBeNull();
  expect(definition).toHaveTextContent(expected);
}

// Re-exported for callers that already use screen queries in shared helpers.
export { screen };
