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
