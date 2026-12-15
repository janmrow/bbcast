import type { WeatherIconFamily } from './weather/conditions';

interface WeatherIconProps {
  family: WeatherIconFamily;
  isDay: boolean | null;
  compact?: boolean;
}

interface CelestialProps {
  isDay: boolean | null;
  cx: number;
  cy: number;
  radius: number;
}

const CLOUD_PATH = 'M44 26h-3A19 19 0 1 0 23 49h21a12 12 0 0 0 0-23Z';

function Celestial({ isDay, cx, cy, radius }: CelestialProps) {
  const rayStart = radius * 1.52;
  const rayEnd = radius * 1.95;
  const rays = [0, 45, 90, 135, 180, 225, 270, 315].map((angle) => {
    const radians = (angle * Math.PI) / 180;
    const x1 = Math.cos(radians) * rayStart;
    const y1 = Math.sin(radians) * rayStart;
    const x2 = Math.cos(radians) * rayEnd;
    const y2 = Math.sin(radians) * rayEnd;
    return `M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}`;
  });

  return (
    <g transform={`translate(${cx} ${cy})`}>
      {isDay === false ? (
        <path
          className="icon-fill"
          d="M5 -12a13 13 0 1 0 11 22A11 11 0 0 1 5 -12Z"
          transform={`scale(${radius / 10})`}
        />
      ) : (
        <>
          <circle className="icon-fill" r={radius} />
          {isDay === true ? <path d={rays.join('')} /> : null}
        </>
      )}
    </g>
  );
}

function Cloud({
  transform,
  strokeWidth = 2.8,
}: {
  transform?: string;
  strokeWidth?: number;
}) {
  return (
    <path className="icon-fill" d={CLOUD_PATH} transform={transform} strokeWidth={strokeWidth} />
  );
}

function RainDrops({ long = false }: { long?: boolean }) {
  const length = long ? 7.5 : 4.5;

  return (
    <>
      {[24, 32, 40].map((x) => (
        <path key={x} d={`M${x} 50l-2 ${length}`} />
      ))}
    </>
  );
}

function Snowflakes() {
  return (
    <>
      {[24, 32, 40].map((x) => (
        <path
          key={x}
          d={`M${x} 48v8M${x - 3.4} 50l6.8 4M${x + 3.4} 50l-6.8 4`}
        />
      ))}
    </>
  );
}

export function WeatherIcon({ family, isDay, compact = false }: WeatherIconProps) {
  return (
    <svg
      className={compact ? 'weather-icon weather-icon--compact' : 'weather-icon'}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {family === 'clear' ? <Celestial isDay={isDay} cx={32} cy={32} radius={10} /> : null}

      {family === 'partly-cloudy' ? (
        <>
          <Celestial isDay={isDay} cx={19} cy={19} radius={7} />
          <Cloud transform="translate(-2 8) scale(0.82)" strokeWidth={3} />
        </>
      ) : null}

      {family === 'cloudy' ? <Cloud transform="translate(0 -2)" /> : null}

      {family === 'fog' ? (
        <>
          <Cloud transform="translate(0 -7) scale(0.9)" strokeWidth={2.8} />
          <path d="M16 49h32M20 54h24M16 59h32" />
        </>
      ) : null}

      {family === 'drizzle' ? (
        <>
          <Cloud transform="translate(0 -5) scale(0.9)" strokeWidth={2.8} />
          <RainDrops />
        </>
      ) : null}

      {family === 'rain' ? (
        <>
          <Cloud transform="translate(0 -5) scale(0.9)" strokeWidth={2.8} />
          <RainDrops long />
        </>
      ) : null}

      {family === 'freezing' ? (
        <>
          <Cloud transform="translate(0 -5) scale(0.9)" strokeWidth={2.8} />
          <path d="M25 50l-1.5 6M33 50l-1.5 6" />
          <path d="M42 49v8M38.5 51l7 4M45.5 51l-7 4" />
        </>
      ) : null}

      {family === 'snow' ? (
        <>
          <Cloud transform="translate(0 -5) scale(0.9)" strokeWidth={2.8} />
          <Snowflakes />
        </>
      ) : null}

      {family === 'thunderstorm' ? (
        <>
          <Cloud transform="translate(0 -5) scale(0.9)" strokeWidth={2.8} />
          <path className="icon-solid" d="M35 44l-6.5 11h5.5l-2 7 9-12h-5.5l3-6Z" />
        </>
      ) : null}
    </svg>
  );
}
