export type WeatherIconFamily =
  | 'clear'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'freezing'
  | 'rain'
  | 'snow'
  | 'thunderstorm';

export interface WeatherCondition {
  label: string;
  family: WeatherIconFamily;
}

/**
 * The complete WMO weather interpretation code set documented by Open-Meteo,
 * translated to concise Polish descriptions. Codes are grouped into a small
 * number of reusable icon families; unknown or malformed codes stay
 * unavailable instead of being interpreted as clear weather.
 */
const WEATHER_CONDITIONS: Readonly<Record<number, WeatherCondition>> = {
  0: { label: 'Bezchmurnie', family: 'clear' },
  1: { label: 'Prawie bezchmurnie', family: 'clear' },
  2: { label: 'Częściowe zachmurzenie', family: 'partly-cloudy' },
  3: { label: 'Pochmurno', family: 'cloudy' },
  45: { label: 'Mgła', family: 'fog' },
  48: { label: 'Mgła osadzająca szadź', family: 'fog' },
  51: { label: 'Słaba mżawka', family: 'drizzle' },
  53: { label: 'Umiarkowana mżawka', family: 'drizzle' },
  55: { label: 'Gęsta mżawka', family: 'drizzle' },
  56: { label: 'Słaba marznąca mżawka', family: 'freezing' },
  57: { label: 'Gęsta marznąca mżawka', family: 'freezing' },
  61: { label: 'Słaby deszcz', family: 'rain' },
  63: { label: 'Umiarkowany deszcz', family: 'rain' },
  65: { label: 'Silny deszcz', family: 'rain' },
  66: { label: 'Słaby marznący deszcz', family: 'freezing' },
  67: { label: 'Silny marznący deszcz', family: 'freezing' },
  71: { label: 'Słabe opady śniegu', family: 'snow' },
  73: { label: 'Umiarkowane opady śniegu', family: 'snow' },
  75: { label: 'Intensywne opady śniegu', family: 'snow' },
  77: { label: 'Ziarna śniegu', family: 'snow' },
  80: { label: 'Słabe przelotne opady deszczu', family: 'rain' },
  81: { label: 'Umiarkowane przelotne opady deszczu', family: 'rain' },
  82: { label: 'Silne przelotne opady deszczu', family: 'rain' },
  85: { label: 'Słabe przelotne opady śniegu', family: 'snow' },
  86: { label: 'Silne przelotne opady śniegu', family: 'snow' },
  95: { label: 'Burza', family: 'thunderstorm' },
  96: { label: 'Burza z gradem', family: 'thunderstorm' },
  97: { label: 'Silna burza', family: 'thunderstorm' },
  99: { label: 'Burza z silnym gradem', family: 'thunderstorm' },
};

export function isSupportedWeatherCode(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    Object.hasOwn(WEATHER_CONDITIONS, value)
  );
}

export function getWeatherCondition(code: number | null): WeatherCondition | null {
  return code !== null && isSupportedWeatherCode(code) ? WEATHER_CONDITIONS[code] : null;
}
