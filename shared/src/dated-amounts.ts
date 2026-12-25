/** An investment or an adjustment, in kronor. `GET /api/investments` and `/api/adjustments`. */
export interface DatedAmount {
  id: number;
  /** ISO date, `YYYY-MM-DD`. */
  date: string;
  description: string;
  amount: number;
}

/** Body of `POST` to either list, and of `PUT` to one of its rows. */
export type DatedAmountInput = Omit<DatedAmount, 'id'>;
