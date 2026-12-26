/** A month's energy and gain, or those of several months added up. kWh and kronor, not rounded. */
export interface Figures {
  bought: number;
  produced: number;
  sold: number;
  selfUsed: number;
  solarGain: number;
  timeOfUseGain: number;
  fifteenMinuteGain: number;
  gain: number;
}

export type YearMonth = { /** `YYYY-MM`. */ month: string } & (
  | {
      status: 'registered';
      figures: Figures;
      /** This month's gain minus that of the same month the year before, if that is registered. */
      changeFromYearBefore: number | null;
    }
  /** `unregistered` months are finished; `unfinished` ones are ongoing or in the future. */
  | { status: 'unregistered' | 'unfinished' }
);

/** `GET /api/years/:year`, and `GET /api/years/current` for the ongoing one. */
export interface YearResponse {
  year: number;
  /** The range of years worth showing. */
  firstYear: number;
  lastYear: number;
  /** All twelve, January first. */
  months: YearMonth[];
  /** The registered months added up, without adjustments. */
  totals: Figures;
  /** Kronor. The adjustments dated in the year. */
  adjustments: number;
  /** Kronor. `totals.gain` and `adjustments` together. */
  gain: number;
  /** Kronor. Neither includes adjustments. */
  costWithout: number;
  costWith: number;
  /** The ratios are `null` when their divisor is zero. */
  selfSufficiency: number | null;
  selfUseShare: number | null;
  valuePerUsedKwh: number | null;
  valuePerSoldKwh: number | null;
}
