export interface AirQualitySnapshot {
  /** Provider timestamp for the displayed hourly model values. */
  observedAtUnixSeconds: number;
  pm25MicrogramsPerCubicMetre: number | null;
  pm10MicrogramsPerCubicMetre: number | null;
  europeanAqi: number | null;
}
