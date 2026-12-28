import type { Serving } from '@calorie-tracker/shared';
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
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

/** Foods, with their nutrients per 100 g. The unknown ones are null. */
export const foods = pgTable('foods', {
  /** Stays the same when the food is loaded again. */
  id: uuid().primaryKey().defaultRandom(),
  /** The food's ID in USDA FoodData Central. */
  usdaId: integer('usda_id').unique(),
  /** Whether it is in our list of generic foods. The ones removed from the list stay here. */
  isGeneric: boolean('is_generic').notNull().default(false),
  name: text().notNull(),
  /** More words to find it by, which are not shown. */
  otherNames: text('other_names').notNull().default(''),
  calories: per100Grams().notNull(),
  protein: per100Grams().notNull(),
  carbs: per100Grams().notNull(),
  fat: per100Grams().notNull(),
  fibre: per100Grams(),
  sugar: per100Grams(),
  saturatedFat: per100Grams('saturated_fat'),
  salt: per100Grams(),
  servings: jsonb().$type<readonly Serving[]>().notNull(),
});

function per100Grams(name = '') {
  return numeric(name, { precision: 7, scale: 3, mode: 'number' });
}

function grams() {
  return numeric({ precision: 5, scale: 1, mode: 'number' });
}
