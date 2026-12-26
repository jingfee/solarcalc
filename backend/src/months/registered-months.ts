import { desc } from 'drizzle-orm';
import type { Month, MonthInput, YearlyPrices } from '@solarcalc/shared';
import { calculateMonth } from '../calculation/month-result';
import type { AppDatabase } from '../db/database';
import { months, yearlyPrices } from '../db/schema';

export const yearOf = (month: string) => Number(month.slice(0, 4));

export const withResult = (month: MonthInput, prices: YearlyPrices): Month => ({
  ...month,
  result: calculateMonth(month, prices),
});

/** Every registered month with what it was worth, newest first. */
export function registeredMonths(db: AppDatabase): Month[] {
  const prices = new Map(
    db
      .select()
      .from(yearlyPrices)
      .all()
      .map((row) => [row.year, row]),
  );
  return (
    db
      .select()
      .from(months)
      .orderBy(desc(months.month))
      .all()
      // Prices cannot be deleted while their year has months.
      .map((row) => withResult(row, prices.get(yearOf(row.month))!))
  );
}
