const temperatureFormatter = new Intl.NumberFormat('pl-PL', {
  maximumFractionDigits: 20,
  useGrouping: false,
});

const dateFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const timeFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const retryTimeFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function formatTemperatureValue(temperatureCelsius: number): string {
  return temperatureFormatter.format(temperatureCelsius);
}

export function formatTemperature(temperatureCelsius: number): string {
  return `${formatTemperatureValue(temperatureCelsius)}°C`;
}

export function formatObservedAt(observedAtUnixSeconds: number): string {
  const date = new Date(observedAtUnixSeconds * 1000);
  return `${dateFormatter.format(date)}, ${timeFormatter.format(date)}`;
}

export function formatWarsawTime(epochMs: number): string {
  return retryTimeFormatter.format(new Date(epochMs));
}

export function toIsoTimestamp(observedAtUnixSeconds: number): string {
  return new Date(observedAtUnixSeconds * 1000).toISOString();
}
