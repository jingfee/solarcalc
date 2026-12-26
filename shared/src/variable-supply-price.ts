/**
 * `GET /api/variable-supply-price/:month`, GodEl's price for the latest finished month while it is
 * not registered. In kr/kWh.
 */
export type VariableSupplyPriceResponse =
  /** `checkIt` when the previous month is not registered, to compare against. */
  | { price: number; checkIt: boolean }
  /** `notUpdated` when GodEl still shows the previous month's price. */
  | { price: null; reason: 'notUpdated' | 'failed' };
