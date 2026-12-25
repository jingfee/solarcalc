/**
 * What the owner enters for a finished month. Body of `POST /api/months`, and without `month` of
 * `PUT /api/months/:month`.
 */
export interface MonthInput {
  /** `YYYY-MM`. */
  month: string;
  /** kWh. */
  bought: number;
  produced: number;
  sold: number;
  /** kr/kWh, in winter months only; `null` in the others, which use the yearly summer price. */
  timeOfUseGridPrice: number | null;
  /** kr/kWh. */
  fifteenMinuteSupplyPrice: number;
  /** Kronor. The fee the 15-minute supply price was calculated with, to prefill the next month. */
  fixedFee: number | null;
  /** kr/kWh. */
  variableSupplyPrice: number;
  /** Kronor. */
  supplyEarnings: number;
}

export type MonthUpdate = Omit<MonthInput, 'month'>;

/** What a registered month was worth. Calculated on every request, never stored, not rounded. */
export interface MonthResult {
  /** kWh. */
  selfUsed: number;
  /** Kronor, like every amount below. */
  solarGain: {
    selfUsedGrid: number;
    selfUsedSupply: number;
    feedIn: number;
    supplyEarnings: number;
    taxReduction: number;
    total: number;
  };
  timeOfUseGain: number;
  fifteenMinuteGain: number;
  gain: number;
  costWithout: number;
  costWith: number;
  /** The ratios are `null` when their divisor is zero. */
  selfSufficiency: number | null;
  selfUseShare: number | null;
  valuePerUsedKwh: number | null;
  valuePerSoldKwh: number | null;
}

/** A registered month. `GET /api/months/:month`. */
export type Month = MonthInput & { result: MonthResult };

/** `GET /api/months`. */
export interface MonthsResponse {
  /** The last month that can be registered, `YYYY-MM`, in the owner's time zone. */
  latestFinishedMonth: string;
  /** The registered months, newest first. */
  months: Month[];
}
