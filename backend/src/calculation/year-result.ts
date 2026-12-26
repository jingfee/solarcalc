// The calculations over a year. Pure, like the month's.
import type { Figures, Month } from '@solarcalc/shared';
import { keyFigures, type RatioBasis, soldEarningsOf, usedValueOf } from './month-result';

export function figuresOf(month: Month): Figures {
  const { bought, produced, sold, result } = month;
  return {
    bought,
    produced,
    sold,
    selfUsed: result.selfUsed,
    solarGain: result.solarGain.total,
    timeOfUseGain: result.timeOfUseGain,
    fifteenMinuteGain: result.fifteenMinuteGain,
    gain: result.gain,
  };
}

/** A month's gain minus that of the same month the year before, if that is registered. */
export function changeFromYearBefore(month: Month, before: Month | undefined): number | null {
  return before ? month.result.gain - before.result.gain : null;
}

const sum = <T>(items: T[], of: (item: T) => number) =>
  items.reduce((total, item) => total + of(item), 0);

/** A year's registered months added up, with the adjustments dated in it. */
export function calculateYear(months: Month[], adjustmentAmounts: number[]) {
  const figures = months.map(figuresOf);
  const total = (name: keyof Figures) => sum(figures, (month) => month[name]);
  const totals: Figures = {
    bought: total('bought'),
    produced: total('produced'),
    sold: total('sold'),
    selfUsed: total('selfUsed'),
    solarGain: total('solarGain'),
    timeOfUseGain: total('timeOfUseGain'),
    fifteenMinuteGain: total('fifteenMinuteGain'),
    gain: total('gain'),
  };
  // Summed before dividing, so that a large month weighs more than a small one.
  const basis: RatioBasis = {
    ...totals,
    usedValue: sum(months, ({ result }) => usedValueOf(result.solarGain)),
    soldEarnings: sum(months, ({ result }) => soldEarningsOf(result.solarGain)),
  };
  const adjustments = sum(adjustmentAmounts, (amount) => amount);
  return {
    totals,
    adjustments,
    gain: totals.gain + adjustments,
    costWithout: sum(months, ({ result }) => result.costWithout),
    costWith: sum(months, ({ result }) => result.costWith),
    ...keyFigures(basis),
  };
}
