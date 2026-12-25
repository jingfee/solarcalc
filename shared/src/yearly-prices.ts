/** The prices known in advance for a calendar year, in kr/kWh. Body of `POST /api/yearly-prices`. */
export interface YearlyPrices {
  year: number;
  flatGridPrice: number;
  summerTimeOfUseGridPrice: number;
  feedInPrice: number;
  taxReduction: number;
}

/** Body of `PUT /api/yearly-prices/:year`. */
export type YearlyPricesUpdate = Omit<YearlyPrices, 'year'>;
