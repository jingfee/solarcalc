// The Drizzle tables. After changing them, run `pnpm exec drizzle-kit generate` in backend/ to
// write the migration, which the app applies on startup.
import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/** Logins. Only a hash of each session id is kept, so a leaked database cannot be used to sign in. */
export const sessions = sqliteTable('sessions', {
  idHash: text('id_hash').primaryKey(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
});

/** The prices known in advance, one set per calendar year, in kr/kWh. */
export const yearlyPrices = sqliteTable('yearly_prices', {
  year: integer('year').primaryKey(),
  flatGridPrice: real('flat_grid_price').notNull(),
  summerTimeOfUseGridPrice: real('summer_time_of_use_grid_price').notNull(),
  feedInPrice: real('feed_in_price').notNull(),
  taxReduction: real('tax_reduction').notNull(),
});

/** The registered months, as the owner entered them. What they were worth is never stored. */
export const months = sqliteTable('months', {
  /** `YYYY-MM`. */
  month: text('month').primaryKey(),
  bought: real('bought').notNull(),
  produced: real('produced').notNull(),
  sold: real('sold').notNull(),
  /** Winter months only. */
  timeOfUseGridPrice: real('time_of_use_grid_price'),
  fifteenMinuteSupplyPrice: real('fifteen_minute_supply_price').notNull(),
  fixedFee: real('fixed_fee'),
  variableSupplyPrice: real('variable_supply_price').notNull(),
  supplyEarnings: real('supply_earnings').notNull(),
});

const datedAmountColumns = () => ({
  id: integer('id').primaryKey({ autoIncrement: true }),
  /** ISO date, `YYYY-MM-DD`. */
  date: text('date').notNull(),
  description: text('description').notNull(),
  /** Kronor, with at most 2 decimals. */
  amount: real('amount').notNull(),
});

/** What the owner paid for the setup, after deductions. Amounts are positive. */
export const investments = sqliteTable('investments', datedAmountColumns());

/** Amounts that count towards the gain without coming from a month's electricity. */
export const adjustments = sqliteTable('adjustments', datedAmountColumns());
