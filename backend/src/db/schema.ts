// The Drizzle tables. After changing them, run `pnpm exec drizzle-kit generate` in backend/ to
// write the migration, which the app applies on startup.
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/** Logins. Only a hash of each session id is kept, so a leaked database cannot be used to sign in. */
export const sessions = sqliteTable('sessions', {
  idHash: text('id_hash').primaryKey(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
});
