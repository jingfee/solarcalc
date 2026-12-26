/** A gain split by where it came from. Kronor, not rounded. */
export interface GainParts {
  solarGain: number;
  timeOfUseGain: number;
  fifteenMinuteGain: number;
  adjustments: number;
  /** The four together. */
  total: number;
}

/** `GET /api/overview`: how much of the setup has paid for itself. */
export interface OverviewResponse {
  /** Kronor. All investments together. */
  investment: number;
  /** How many months are registered. */
  registeredMonths: number;
  /** All gain so far. */
  gain: GainParts;
  /** `gain.total` as a share of `investment`; `null` without investments. */
  paidBack: number | null;
  /**
   * The gain of the last 12 registered months as a share of `investment`. `null` without
   * investments, with fewer than 12 registered months, or when that gain is zero or negative.
   */
  yearlyReturn: number | null;
  /** `YYYY-MM`: when everything was paid back; `null` while it is not. */
  paidBackMonth: string | null;
  /** `YYYY-MM`; `null` when everything is paid back, and whenever `yearlyReturn` is `null`. */
  estimatedPaybackMonth: string | null;
  /** The last 12 registered months, or all of them when there are fewer. Without adjustments. */
  lastTwelve: { months: number; costWithout: number; costWith: number };
  /** Every year from the first with a gain to the last, oldest first. */
  years: ({ year: number } & GainParts)[];
  /**
   * Every calendar month from the first with anything in it to the last, oldest first: all gain
   * and all investments up to and including that month.
   */
  accumulated: { /** `YYYY-MM`. */ month: string; gain: number; investment: number }[];
}
