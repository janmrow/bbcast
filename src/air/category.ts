export type EuropeanAqiTone =
  | 'good'
  | 'fair'
  | 'moderate'
  | 'poor'
  | 'very-poor'
  | 'extremely-poor';

export interface EuropeanAqiCategory {
  label: string;
  tone: EuropeanAqiTone;
}

/**
 * Six European Air Quality Index categories documented by Open-Meteo/EEA.
 * These are EAQI bands, not the Polish GIOŚ index or its category names.
 */
export function getEuropeanAqiCategory(
  europeanAqi: number | null,
): EuropeanAqiCategory | null {
  if (europeanAqi === null || !Number.isFinite(europeanAqi) || europeanAqi < 0) {
    return null;
  }
  if (europeanAqi <= 20) {
    return { label: 'Dobra', tone: 'good' };
  }
  if (europeanAqi <= 40) {
    return { label: 'Zadowalająca', tone: 'fair' };
  }
  if (europeanAqi <= 60) {
    return { label: 'Umiarkowana', tone: 'moderate' };
  }
  if (europeanAqi <= 80) {
    return { label: 'Zła', tone: 'poor' };
  }
  if (europeanAqi <= 100) {
    return { label: 'Bardzo zła', tone: 'very-poor' };
  }
  return { label: 'Skrajnie zła', tone: 'extremely-poor' };
}
