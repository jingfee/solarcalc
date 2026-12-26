// The calculations. Pure: no database, no HTTP, and nothing is rounded.
import type { MonthInput, MonthResult, YearlyPrices } from '@solarcalc/shared';

/** November to March, when the time-of-use grid price differs from month to month. */
export function isWinterMonth(month: string): boolean {
  const number = Number(month.slice(5));
  return number >= 11 || number <= 3;
}

const ratio = (part: number, whole: number) => (whole === 0 ? null : part / whole);

/** The kWh and kronor of a period that its key figures are ratios of. */
export interface RatioBasis {
  bought: number;
  produced: number;
  sold: number;
  selfUsed: number;
  /** What the self-used electricity was worth. */
  usedValue: number;
  /** Everything the sold electricity earned. */
  soldEarnings: number;
}

type SolarParts = Omit<MonthResult['solarGain'], 'total'>;

/** What the self-used electricity was worth. */
export const usedValueOf = (parts: SolarParts) => parts.selfUsedGrid + parts.selfUsedSupply;

/** Everything the sold electricity earned. */
export const soldEarningsOf = (parts: SolarParts) =>
  parts.feedIn + parts.supplyEarnings + parts.taxReduction;

/** The ratios of a month, or of the sums of several months. */
export function keyFigures(basis: RatioBasis) {
  const { bought, produced, sold, selfUsed, usedValue, soldEarnings } = basis;
  return {
    selfSufficiency: ratio(selfUsed, bought + selfUsed),
    selfUseShare: ratio(selfUsed, produced),
    valuePerUsedKwh: ratio(usedValue, selfUsed),
    valuePerSoldKwh: ratio(soldEarnings, sold),
  };
}

/** What a month was worth, given the prices of its year. */
export function calculateMonth(month: MonthInput, prices: YearlyPrices): MonthResult {
  const { bought, produced, sold, variableSupplyPrice, supplyEarnings } = month;
  const { flatGridPrice, feedInPrice, taxReduction } = prices;
  // Only winter months have their own time-of-use price.
  const timeOfUseGridPrice = month.timeOfUseGridPrice ?? prices.summerTimeOfUseGridPrice;

  const selfUsed = produced - sold;
  const parts = {
    selfUsedGrid: selfUsed * flatGridPrice,
    selfUsedSupply: selfUsed * variableSupplyPrice,
    feedIn: sold * feedInPrice,
    supplyEarnings,
    taxReduction: sold * taxReduction,
  };
  const soldEarnings = soldEarningsOf(parts);
  const usedValue = usedValueOf(parts);
  const solarGain = { ...parts, total: usedValue + soldEarnings };

  const timeOfUseGain = bought * (flatGridPrice - timeOfUseGridPrice);
  const fifteenMinuteGain = bought * (variableSupplyPrice - month.fifteenMinuteSupplyPrice);

  return {
    selfUsed,
    solarGain,
    timeOfUseGain,
    fifteenMinuteGain,
    gain: solarGain.total + timeOfUseGain + fifteenMinuteGain,
    costWithout: (bought + selfUsed) * (flatGridPrice + variableSupplyPrice),
    costWith: bought * (timeOfUseGridPrice + month.fifteenMinuteSupplyPrice) - soldEarnings,
    ...keyFigures({ bought, produced, sold, selfUsed, usedValue, soldEarnings }),
  };
}
