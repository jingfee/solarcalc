// The calculations over all time. Pure, like the month's.
import type { DatedAmount, GainParts, Month, OverviewResponse } from '@solarcalc/shared';
import { sum, yearOf } from './helpers';

/** A month as a number that counts up by one a month. */
const monthNumber = (month: string) =>
  Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;

const monthAt = (index: number) =>
  `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;

function gainParts(months: Month[], adjustments: DatedAmount[]): GainParts {
  const parts = {
    solarGain: sum(months, ({ result }) => result.solarGain.total),
    timeOfUseGain: sum(months, ({ result }) => result.timeOfUseGain),
    fifteenMinuteGain: sum(months, ({ result }) => result.fifteenMinuteGain),
    adjustments: sum(adjustments, ({ amount }) => amount),
  };
  return { ...parts, total: sum(Object.values(parts), (part) => part) };
}

/** Every year from the first with a registered month or an adjustment to the last. */
function yearsOf(months: Month[], adjustments: DatedAmount[]): OverviewResponse['years'] {
  const years = [
    ...months.map(({ month }) => yearOf(month)),
    ...adjustments.map(({ date }) => yearOf(date)),
  ];
  if (years.length === 0) return [];
  const first = Math.min(...years);
  return Array.from({ length: Math.max(...years) - first + 1 }, (_, index) => {
    const year = first + index;
    return {
      year,
      ...gainParts(
        months.filter(({ month }) => yearOf(month) === year),
        adjustments.filter(({ date }) => yearOf(date) === year),
      ),
    };
  });
}

function accumulatedOf(
  months: Month[],
  investments: DatedAmount[],
  adjustments: DatedAmount[],
): OverviewResponse['accumulated'] {
  const gains = [
    ...months.map(({ month, result }) => ({ at: monthNumber(month), amount: result.gain })),
    ...adjustments.map(({ date, amount }) => ({ at: monthNumber(date), amount })),
  ];
  const invested = investments.map(({ date, amount }) => ({ at: monthNumber(date), amount }));
  const all = [...gains, ...invested].map(({ at }) => at);
  if (all.length === 0) return [];
  const first = Math.min(...all);
  let gain = 0;
  let investment = 0;
  return Array.from({ length: Math.max(...all) - first + 1 }, (_, offset) => {
    const at = first + offset;
    const inMonth = (item: { at: number }) => item.at === at;
    gain += sum(gains.filter(inMonth), ({ amount }) => amount);
    investment += sum(invested.filter(inMonth), ({ amount }) => amount);
    return { month: monthAt(at), gain, investment };
  });
}

/** Less than half an öre short is paid. */
const covers = (gain: number, investment: number) => gain > investment - 0.005;

/**
 * The first month of the latest unbroken stretch in which the gain covered all investments, so
 * a gain that fell back below them for a while does not count as paid back before that.
 */
function paidBackMonthOf(accumulated: OverviewResponse['accumulated'], investment: number) {
  const short = accumulated.findLastIndex(({ gain }) => !covers(gain, investment));
  return accumulated[short + 1]?.month ?? null;
}

export function calculateOverview(
  months: Month[],
  investments: DatedAmount[],
  adjustments: DatedAmount[],
): OverviewResponse {
  const newestFirst = [...months].sort((a, b) => b.month.localeCompare(a.month));
  const lastTwelve = newestFirst.slice(0, 12);
  const investment = sum(investments, ({ amount }) => amount);
  const gain = gainParts(months, adjustments);
  const accumulated = accumulatedOf(months, investments, adjustments);

  // The pace needs a full year of months, or the seasons would skew it.
  let pace: number | null = null;
  if (lastTwelve.length === 12) {
    const inThem = new Set(lastTwelve.map(({ month }) => month));
    pace =
      sum(lastTwelve, ({ result }) => result.gain) +
      sum(
        adjustments.filter(({ date }) => inThem.has(date.slice(0, 7))),
        ({ amount }) => amount,
      );
    if (pace <= 0) pace = null;
  }

  const paidBackMonth = investment > 0 ? paidBackMonthOf(accumulated, investment) : null;
  let estimatedPaybackMonth: string | null = null;
  if (investment > 0 && pace !== null && paidBackMonth === null) {
    // The slack keeps a whole number of months from being rounded up past itself.
    const monthsLeft = Math.ceil(((investment - gain.total) / pace) * 12 - 1e-6);
    const paidBackAt = monthNumber(lastTwelve[0]!.month) + monthsLeft;
    // A barely positive pace can point further off than a `YYYY-MM` month can say.
    if (paidBackAt < 10_000 * 12) estimatedPaybackMonth = monthAt(paidBackAt);
  }

  return {
    investment,
    registeredMonths: months.length,
    gain,
    paidBack: investment > 0 ? gain.total / investment : null,
    yearlyReturn: investment > 0 && pace !== null ? pace / investment : null,
    paidBackMonth,
    estimatedPaybackMonth,
    lastTwelve: {
      months: lastTwelve.length,
      costWithout: sum(lastTwelve, ({ result }) => result.costWithout),
      costWith: sum(lastTwelve, ({ result }) => result.costWith),
    },
    years: yearsOf(months, adjustments),
    accumulated,
  };
}
