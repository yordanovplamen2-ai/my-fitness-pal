import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const messages = pgTable('messages', {
  key: text().primaryKey(),
  text: text().notNull(),
});

/** Google's account ID identifies the user. The email can change and is only shown. */
export const users = pgTable('users', {
  id: uuid().primaryKey().defaultRandom(),
  googleId: text('google_id').notNull().unique(),
  email: text().notNull(),
  /** When the user agreed to their health data being stored and confirmed to be at least 14. */
  consentedAt: timestamp('consented_at', { withTimezone: true }),
});

/** Holds only a hash of each session's token, so the database can't be used to sign in. */
export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index().on(table.userId), index().on(table.expiresAt)],
);
