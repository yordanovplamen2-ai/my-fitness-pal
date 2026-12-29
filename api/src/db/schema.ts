import {
  type Activity,
  type Aim,
  LANGUAGES,
  MEALS,
  type SavedMealFood,
  type Serving,
  type Sex,
} from '@calorie-tracker/shared';
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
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
  /** Whether "+" selects the meal that fits the time of day. */
  preselectMeal: boolean('preselect_meal').notNull().default(true),
  /** Null until the user chooses one. The app uses the language of each device then. */
  language: text({ enum: LANGUAGES }),
  /** In kg, or null when the user has none. */
  targetWeight: kilograms('target_weight'),
  /** How many searches and foods the user looked up at USDA since `usdaLookupsSince`. */
  usdaLookups: integer('usda_lookups').notNull().default(0),
  usdaLookupsSince: timestamp('usda_lookups_since', { withTimezone: true }),
  /** How many barcodes the user looked up at Open Food Facts since `productLookupsSince`. */
  productLookups: integer('product_lookups').notNull().default(0),
  productLookupsSince: timestamp('product_lookups_since', { withTimezone: true }),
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
    /**
     * The weight that the goal wizard calculated them with, also when the user changed the result.
     * Null for goals by hand.
     */
    calculationWeight: kilograms('calculation_weight'),
    /**
     * The weight trend in the offer of new goals that the user dismissed last. Null without one. It
     * is here so that new goals end the dismissal.
     */
    dismissedOfferWeight: kilograms('dismissed_offer_weight'),
  },
  (table) => [primaryKey({ columns: [table.userId, table.startsOn] })],
);

/**
 * What users answered in the goal wizard when they last saved its goals. The weight is with the
 * goals.
 */
export const profiles = pgTable('profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** A date in the user's time zone. */
  answeredOn: date('answered_on').notNull(),
  sex: text().$type<Sex>().notNull(),
  /** In years, on that day. */
  age: smallint().notNull(),
  /** In cm. */
  height: numeric({ precision: 4, scale: 1, mode: 'number' }).notNull(),
  activity: text().$type<Activity>().notNull(),
  aim: text().$type<Aim>().notNull(),
  /** In percent below or above maintenance. Null for maintaining. */
  pace: smallint(),
});

/** What users weighed, at most once a day. */
export const weights = pgTable(
  'weights',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** A date in the user's time zone. */
    day: date().notNull(),
    /** As the user entered it. */
    kilograms: kilograms().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.day] })],
);

/** Foods, with their nutrients per 100 g. The unknown ones are null. */
export const foods = pgTable(
  'foods',
  {
    /** Stays the same when the food is loaded again. */
    id: uuid().primaryKey().defaultRandom(),
    /**
     * The user who added this food and alone can change it. It is null for our own foods, and for
     * shared foods whose owner deleted their account.
     */
    ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'cascade' }),
    /** Whether a user shared it with everyone. Without it, only the owner can see it. */
    isShared: boolean('is_shared').notNull().default(false),
    /**
     * The food that this private one corrects, and replaces in its owner's search. It is null for
     * other foods, and after the corrected food was deleted.
     */
    copyOf: uuid('copy_of').references((): AnyPgColumn => foods.id, { onDelete: 'set null' }),
    /** The barcode of a product, as `parseBarcode` returns it. */
    barcode: text(),
    /** Chosen by the app with each save of a user's food, to notice changes from another device. */
    revision: text().notNull().default(''),
    /** The food's ID in USDA FoodData Central. */
    usdaId: integer('usda_id').unique(),
    /** Our own ID of a calculated food. */
    localId: text('local_id').unique(),
    /** Whether it is in our list of generic foods. The ones removed from the list stay here. */
    isGeneric: boolean('is_generic').notNull().default(false),
    /** Whether a user logged it from USDA. It stays true when the food is added to our list. */
    isFromUsda: boolean('is_from_usda').notNull().default(false),
    /**
     * Whether it has values from Open Food Facts, whose licence applies then (ADR-0008). Without an
     * owner and not shared, we saved it. Otherwise a user completed or corrected it.
     */
    isFromOpenFoodFacts: boolean('is_from_open_food_facts').notNull().default(false),
    /** In English for our own foods, or the only name. */
    name: text().notNull(),
    /** The name in Bulgarian. Null for a food with one name, whatever its language. */
    nameBg: text('name_bg'),
    /** More words to find it by in any language, which are not shown. */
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
  },
  (table) => [
    index().on(table.ownerId),
    index().on(table.copyOf),
    index().on(table.barcode),
    // One product per barcode for everyone, whoever added it. Users can have private ones besides.
    uniqueIndex('foods_barcode_for_everyone_index')
      .on(table.barcode)
      .where(sql`${table.isShared} OR ${table.ownerId} IS NULL`),
    // Lets a search skip the foods of other users.
    index('foods_for_everyone_index')
      .on(table.id)
      .where(
        sql`${table.isGeneric} OR ${table.isFromUsda} OR ${table.isShared} OR (${table.isFromOpenFoodFacts} AND ${table.ownerId} IS NULL)`,
      ),
    // Otherwise everyone could find it, or the next deploy could replace it.
    check(
      'foods_owned_only_by_user',
      sql`${table.ownerId} IS NULL OR (${table.usdaId} IS NULL AND NOT ${table.isGeneric} AND NOT ${table.isFromUsda})`,
    ),
    // Also after its owner is gone. A corrected copy is only for its owner.
    check(
      'foods_shared_only_from_user',
      sql`NOT ${table.isShared} OR (${table.copyOf} IS NULL AND ${table.usdaId} IS NULL AND NOT ${table.isGeneric} AND NOT ${table.isFromUsda})`,
    ),
    // Keeps their data apart from USDA's and our own.
    check(
      'foods_open_food_facts_is_product',
      sql`NOT ${table.isFromOpenFoodFacts} OR (${table.barcode} IS NOT NULL AND ${table.usdaId} IS NULL AND NOT ${table.isGeneric} AND NOT ${table.isFromUsda})`,
    ),
    check('foods_barcode_digits', sql`${table.barcode} ~ '^([0-9]{8}|[0-9]{13})$'`),
    check('foods_copy_has_owner', sql`${table.copyOf} IS NULL OR ${table.ownerId} IS NOT NULL`),
  ],
);

/**
 * The words that a food is found by, so that a search does not have to read every food. A trigger on
 * `foods` writes them, so nothing else may.
 *
 * They are in lower case. Two neighbouring words of a name are also here as one, so that "icecream"
 * finds "ice cream". A corrected copy also has the words of its original when that has two names,
 * because the copy only has one.
 */
export const foodWords = pgTable(
  'food_words',
  {
    foodId: uuid('food_id')
      .notNull()
      .references(() => foods.id, { onDelete: 'cascade' }),
    /**
     * Smaller for shorter names. The part before the first comma counts most. With two names, it is
     * that of the word's language.
     */
    nameLength: smallint('name_length').notNull(),
    /** Whether the word is in the name, and not only in the other names. */
    inName: boolean('in_name').notNull(),
    /** Whether it says what the food is, such as "rice" in "White rice, cooked" or "сок" in "Сок от лайм". */
    isMain: boolean('is_main').notNull(),
    word: byteOrderedText().notNull(),
  },
  (table) => [primaryKey({ columns: [table.foodId, table.word] }), index().on(table.word)],
);

/**
 * The barcodes that were looked up at Open Food Facts within the last hour, to stay within its limit
 * and not to ask again for one that it does not have. It does not say who looked.
 */
export const productLookups = pgTable(
  'product_lookups',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    barcode: text().notNull(),
    lookedUpAt: timestamp('looked_up_at', { withTimezone: true }).notNull(),
    /** Whether Open Food Facts answered that it does not have the product. */
    isUnknown: boolean('is_unknown').notNull().default(false),
  },
  (table) => [index().on(table.lookedUpAt)],
);

/** Lists of foods that users log together. Only their owner can see them. */
export const savedMeals = pgTable(
  'saved_meals',
  {
    /** Chosen by the app, so that a repeated request does not add a second one. */
    id: uuid().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Chosen by the app with each save, to notice changes from another device. */
    revision: text().notNull(),
    name: text().notNull(),
    /**
     * The foods in one portion, as `divideFoods` returns them. Each is read again by its `foodId`
     * when it is needed, and what is stored here only counts when the user can't log it anymore.
     */
    foods: jsonb().$type<readonly SavedMealFood[]>().notNull(),
    /** How many portions it makes. */
    portions: smallint().notNull().default(1),
    /** What all portions weigh together once they are cooked. Null when the user did not enter it. */
    cookedGrams: numeric('cooked_grams', { precision: 7, scale: 1, mode: 'number' }),
  },
  (table) => [index().on(table.userId)],
);

/** What users copied in their diary. It stays after undo, so that a late request adds nothing. */
export const copies = pgTable(
  'copies',
  {
    /** Chosen by the app, so that a repeated request does not copy twice. */
    id: uuid().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    fromDay: date('from_day').notNull(),
    /** Null for the whole day, like `toMeal`. */
    fromMeal: text('from_meal', { enum: MEALS }),
    toDay: date('to_day').notNull(),
    toMeal: text('to_meal', { enum: MEALS }),
    undone: boolean().notNull().default(false),
  },
  (table) => [index().on(table.userId)],
);

/**
 * What users logged, with a copy of the food's name, servings and nutrients from then (ADR-0004).
 * The unknown nutrients are null. No time is stored.
 */
export const entries = pgTable(
  'entries',
  {
    /** Chosen by the app, so that a repeated request does not add a second entry. */
    id: uuid().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Only for the order in which entries were added. */
    position: bigint({ mode: 'number' }).notNull().generatedAlwaysAsIdentity(),
    ...entryColumns(),
  },
  (table) => [
    index().on(table.userId, table.day),
    index().on(table.foodId),
    index().on(table.savedMealId),
    index().on(table.copyId),
  ],
);

/** The entry that each user removed last, for undo. */
export const removedEntries = pgTable(
  'removed_entries',
  {
    id: uuid().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    position: bigint({ mode: 'number' }).notNull(),
    ...entryColumns(),
  },
  (table) => [index().on(table.foodId), index().on(table.savedMealId), index().on(table.copyId)],
);

/** The columns that a removed entry has, too. */
function entryColumns() {
  return {
    /** A date in the user's time zone. */
    day: date().notNull(),
    meal: text({ enum: MEALS }).notNull(),
    /** Empty after the food was deleted. */
    foodId: uuid('food_id').references(() => foods.id, { onDelete: 'set null' }),
    /** Empty for a food, and after the saved meal was deleted. */
    savedMealId: uuid('saved_meal_id').references(() => savedMeals.id, { onDelete: 'set null' }),
    /**
     * The foods in one portion of the saved meal when it was logged, as `divideFoods` returns them,
     * or as the user changed them for this entry. Null for a food.
     */
    savedMealFoods: jsonb('saved_meal_foods').$type<readonly SavedMealFood[]>(),
    /**
     * How many portions the saved meal made, or how many were eaten once the user changed the foods
     * for this entry. Null for a food, and for 1 in entries that an earlier version of the API stored.
     */
    savedMealPortions: numeric('saved_meal_portions', { mode: 'number' }),
    /** The cooked weight of these portions. Null when it was not known then. */
    savedMealCookedGrams: numeric('saved_meal_cooked_grams', {
      precision: 7,
      scale: 1,
      mode: 'number',
    }),
    /** The copy that added it. */
    copyId: uuid('copy_id').references(() => copies.id, { onDelete: 'set null' }),
    name: text().notNull(),
    /** Null for a saved meal, a food with one name, and entries from before there were two. */
    nameBg: text('name_bg'),
    /** How many servings, or grams without a serving. */
    amount: numeric({ precision: 6, scale: 2, mode: 'number' }).notNull(),
    serving: text(),
    grams: grams().notNull(),
    /** Null in entries that an earlier version of the API stored. */
    servings: jsonb().$type<readonly Serving[]>(),
    calories: inEntry().notNull(),
    protein: inEntry().notNull(),
    carbs: inEntry().notNull(),
    fat: inEntry().notNull(),
    fibre: inEntry(),
    sugar: inEntry(),
    saturatedFat: inEntry('saturated_fat'),
    salt: inEntry(),
  };
}

/** Has all decimals of `per100Grams` times `grams`. */
function inEntry(name = '') {
  return numeric(name, { precision: 12, scale: 6, mode: 'number' });
}

function per100Grams(name = '') {
  return numeric(name, { precision: 7, scale: 3, mode: 'number' });
}

function grams() {
  return numeric({ precision: 5, scale: 1, mode: 'number' });
}

function kilograms(name = '') {
  return numeric(name, { precision: 4, scale: 1, mode: 'number' });
}

/** Text that is sorted by its bytes, so that an index can find the start of a word. */
function byteOrderedText() {
  return customType<{ data: string }>({ dataType: () => 'text COLLATE "C"' })();
}
