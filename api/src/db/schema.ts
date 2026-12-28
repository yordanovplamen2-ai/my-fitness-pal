import {
  date,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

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

/** One row per change. A day uses the latest goals that started on or before it. */
export const goals = pgTable(
  'goals',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** A date in the user's time zone. */
    startsOn: date('starts_on').notNull(),
    calories: integer().notNull(),
    protein: grams().notNull(),
    carbs: grams().notNull(),
    fat: grams().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.startsOn] })],
);

function grams() {
  return numeric({ precision: 5, scale: 1, mode: 'number' });
}
