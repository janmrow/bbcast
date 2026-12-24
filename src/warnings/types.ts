export type WarningSeverity = 1 | 2 | 3;

export interface OfficialWarning {
  id: string;
  event: string;
  severity: WarningSeverity;
  probabilityPercent: number | null;
  text: string;
  comment: string | null;
  office: string | null;
  teryt: readonly string[];
  startsAtMs: number;
  endsAtMs: number;
  publishedAtMs: number | null;
}

export interface WarningsSnapshot {
  /** Relevant warnings for Bielsko-Biała (TERYT 2461), including expired ones. */
  warnings: readonly OfficialWarning[];
  /** Local time at which this response was successfully validated. */
  checkedAtMs: number;
}
