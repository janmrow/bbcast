import { render } from '@testing-library/react';
import { describe, it } from 'vitest';
import { WeatherIcon } from './WeatherIcon';
import { expectWeatherIconMeaning } from './test/dom';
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
  it.each(FAMILIES)(
    'renders the correct decorative glyph for the %s family',
    (family) => {
      const { container } = render(<WeatherIcon family={family} isDay={true} />);

      expectWeatherIconMeaning(container.querySelector('svg'), family, true);
    },
  );

  it('maps day to a sun with rays, night to a crescent, and unknown day/night to a neutral disc', () => {
    for (const family of ['clear', 'partly-cloudy'] as const) {
      const day = render(<WeatherIcon family={family} isDay={true} />).container.querySelector('svg');
      const night = render(<WeatherIcon family={family} isDay={false} />).container.querySelector('svg');
      const neutral = render(<WeatherIcon family={family} isDay={null} />).container.querySelector('svg');

      expectWeatherIconMeaning(day, family, true);
      expectWeatherIconMeaning(night, family, false);
      expectWeatherIconMeaning(neutral, family, null);
    }
  });
});
