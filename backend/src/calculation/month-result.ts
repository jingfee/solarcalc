// The calculations. Pure: no database, no HTTP, and nothing is rounded.
import type { MonthInput, MonthResult, YearlyPrices } from '@solarcalc/shared';

/** November to March, when the time-of-use grid price differs from month to month. */
export function isWinterMonth(month: string): boolean {
  const number = Number(month.slice(5));
  return number >= 11 || number <= 3;
}

const ratio = (part: number, whole: number) => (whole === 0 ? null : part / whole);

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
  const soldEarnings = parts.feedIn + parts.supplyEarnings + parts.taxReduction;
  const usedValue = parts.selfUsedGrid + parts.selfUsedSupply;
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
    selfSufficiency: ratio(selfUsed, bought + selfUsed),
    selfUseShare: ratio(selfUsed, produced),
    valuePerUsedKwh: ratio(usedValue, selfUsed),
    valuePerSoldKwh: ratio(soldEarnings, sold),
  };
}
