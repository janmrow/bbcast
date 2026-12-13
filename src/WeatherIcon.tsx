import type { WeatherIconFamily } from './weather/conditions';

interface WeatherIconProps {
  family: WeatherIconFamily;
  isDay: boolean | null;
}

interface CelestialProps {
  isDay: boolean | null;
  cx: number;
  cy: number;
  radius: number;
}

const CLOUD_PATH = 'M44 26h-3A19 19 0 1 0 23 49h21a12 12 0 0 0 0-23Z';

function Celestial({ isDay, cx, cy, radius }: CelestialProps) {
  const scale = radius / 10;

  return (
    <g transform={`translate(${cx} ${cy})`}>
      {isDay === false ? (
        <path d="M4 -11a12 12 0 1 0 10 21A10 10 0 0 1 4 -11Z" transform={`scale(${scale})`} />
      ) : (
        <>
          <circle r={radius} />
          {isDay === true ? (
            <path
              d="M0 -16v-5M0 16v5M-16 0h-5M16 0h5M-11 -11l-4 -4M11 11l4 4M11 -11l4 -4M-11 11l-4 4"
              transform={`scale(${scale})`}
            />
          ) : null}
        </>
      )}
    </g>
  );
}

function Cloud({ transform, strokeWidth = 2.5 }: { transform?: string; strokeWidth?: number }) {
  return <path d={CLOUD_PATH} transform={transform} strokeWidth={strokeWidth} />;
}

function RainDrops({ long = false }: { long?: boolean }) {
  const length = long ? 7 : 4;

  return (
    <>
      {[24, 32, 40].map((x) => (
        <path key={x} d={`M${x} 49l-2 ${length}`} />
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
          d={`M${x} 48v8M${x - 3.5} 50l7 4M${x + 3.5} 50l-7 4`}
        />
      ))}
    </>
  );
}

export function WeatherIcon({ family, isDay }: WeatherIconProps) {
  return (
    <svg
      className="weather-icon"
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {family === 'clear' ? <Celestial isDay={isDay} cx={32} cy={30} radius={10} /> : null}

      {family === 'partly-cloudy' ? (
        <>
          <Celestial isDay={isDay} cx={18} cy={20} radius={7} />
          <Cloud transform="translate(-4 8) scale(0.82)" strokeWidth={3} />
        </>
      ) : null}

      {family === 'cloudy' ? <Cloud transform="translate(0 -4)" /> : null}

      {family === 'fog' ? (
        <>
          <Cloud transform="translate(0 -7) scale(0.9)" strokeWidth={2.7} />
          <path d="M16 48h32M20 53h24M16 58h32" />
        </>
      ) : null}

      {family === 'drizzle' ? (
        <>
          <Cloud transform="translate(0 -5) scale(0.9)" strokeWidth={2.7} />
          <RainDrops />
        </>
      ) : null}

      {family === 'rain' ? (
        <>
          <Cloud transform="translate(0 -5) scale(0.9)" strokeWidth={2.7} />
          <RainDrops long />
        </>
      ) : null}

      {family === 'freezing' ? (
        <>
          <Cloud transform="translate(0 -5) scale(0.9)" strokeWidth={2.7} />
          <path d="M24 49l-2 7M32 49l-2 7" />
          <path d="M40 48v8M36.5 50l7 4M43.5 50l-7 4" />
        </>
      ) : null}

      {family === 'snow' ? (
        <>
          <Cloud transform="translate(0 -5) scale(0.9)" strokeWidth={2.7} />
          <Snowflakes />
        </>
      ) : null}

      {family === 'thunderstorm' ? (
        <>
          <Cloud transform="translate(0 -5) scale(0.9)" strokeWidth={2.7} />
          <path d="M34 46l-7 11h6l-3 7 10-12h-6l4-6Z" fill="currentColor" />
        </>
      ) : null}
    </svg>
  );
}
