import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WeatherIcon } from './WeatherIcon';
import type { WeatherIconFamily } from './weather/conditions';

const FAMILIES: WeatherIconFamily[] = [
  'clear',
  'partly-cloudy',
  'cloudy',
  'fog',
  'drizzle',
  'rain',
  'freezing',
  'snow',
  'thunderstorm',
];

describe('WeatherIcon', () => {
  it.each(FAMILIES)('renders a decorative SVG for the %s family', (family) => {
    const { container } = render(<WeatherIcon family={family} isDay={true} />);
    const icon = container.querySelector('svg');

    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveAttribute('focusable', 'false');
    expect(icon?.childElementCount).toBeGreaterThan(0);
  });

  it.each([true, false, null] as const)(
    'renders clear sky when day/night information is %s',
    (isDay) => {
      const { container } = render(<WeatherIcon family="clear" isDay={isDay} />);

      expect(container.querySelector('svg')?.childElementCount).toBeGreaterThan(0);
    },
  );

  it('uses distinct celestial marks for day, night and unknown day/night', () => {
    const day = render(<WeatherIcon family="clear" isDay={true} />).container.innerHTML;
    const night = render(<WeatherIcon family="clear" isDay={false} />).container.innerHTML;
    const neutral = render(<WeatherIcon family="clear" isDay={null} />).container.innerHTML;

    expect(new Set([day, night, neutral]).size).toBe(3);
  });
});
