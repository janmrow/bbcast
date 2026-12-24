import { getHourlyTimeZoneQualifier } from '../weather/format';

const warningMomentFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatWarningMoment(epochMs: number): string {
  const formatted = warningMomentFormatter.format(new Date(epochMs));
  const qualifier = getHourlyTimeZoneQualifier(Math.floor(epochMs / 1000));
  return qualifier === null ? formatted : `${formatted} (${qualifier})`;
}
