import type { Nutrients } from '@calorie-tracker/shared';
import { type SQL, sql } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import {
  copies,
  entries,
  foods,
  foodWords,
  goals,
  profiles,
  removedEntries,
  savedMeals,
  sessions,
  users,
  weights,
} from '../db/schema';

/** What the file has of a row, by the names that it uses. */
export interface ExportedFields {
  readonly [name: string]: PgColumn | SQL | ExportedFields;
}

/** A table with user data. Each column is in a field or left out, which a test checks. */
export interface ExportedTable {
  readonly table: PgTable;
  /** Whose row it is. Missing when the table is left out. */
  readonly owner?: PgColumn;
  readonly fields: ExportedFields;
  /** Why columns are not in the file, by their names in the schema. */
  readonly leftOut: Readonly<Record<string, string>>;
  /** How the rows are listed. Without it, a user has at most one. */
  readonly list?: ExportedList;
}

interface ExportedList {
  /** Never the same for two rows of a user. */
  readonly order: SQL;
  /** How many rows a part of the export has, so that it fits into the 10 ms of a Worker. */
  readonly rows: number;
  /** The foods inside a row, which count like rows. */
  readonly foods?: PgColumn;
}

const SAME_USER = 'The same as the ID of the account in every row';
const ONLY_OURS = 'Only foods without an owner have it';
const FROM_NAMES =
  'The words are made from the names of the food, and of the food that a corrected copy corrects';
const REVISION = 'A random value that only detects changes from another device';

const NUTRIENTS = {
  caloriesKcal: 'calories',
  proteinG: 'protein',
  carbsG: 'carbs',
  fatG: 'fat',
  fibreG: 'fibre',
  sugarG: 'sugar',
  saturatedFatG: 'saturatedFat',
  saltG: 'salt',
} as const satisfies Record<string, keyof Nutrients>;

/**
 * Lists everything that is stored about users, by the names in the file. A new column with user data
 * belongs here. The fields of `users` are at the top of the file.
 *
 * Numbers are as stored, with their unit in the name.
 */
export const USER_DATA = {
  users: exportTable(
    users,
    users.id,
    {
      account: {
        id: users.id,
        googleAccountId: users.googleId,
        email: users.email,
        consentedAt: users.consentedAt,
      },
      settings: {
        language: users.language,
        preselectMeal: users.preselectMeal,
        targetWeightKg: users.targetWeight,
      },
      lookups: {
        usda: { count: users.usdaLookups, since: users.usdaLookupsSince },
        openFoodFacts: { count: users.productLookups, since: users.productLookupsSince },
      },
    },
    {},
  ),
  profile: exportTable(
    profiles,
    profiles.userId,
    {
      answeredOn: profiles.answeredOn,
      sex: profiles.sex,
      ageYears: profiles.age,
      heightCm: profiles.height,
      activity: profiles.activity,
      aim: profiles.aim,
      pacePercent: profiles.pace,
    },
    { userId: SAME_USER },
  ),
  goals: exportTable(
    goals,
    goals.userId,
    {
      startsOn: goals.startsOn,
      caloriesKcal: goals.calories,
      proteinG: goals.protein,
      carbsG: goals.carbs,
      fatG: goals.fat,
      calculationWeightKg: goals.calculationWeight,
      dismissedOfferWeightKg: goals.dismissedOfferWeight,
    },
    { userId: SAME_USER },
    { order: sql`${goals.startsOn}`, rows: 500 },
  ),
  weights: exportTable(
    weights,
    weights.userId,
    { day: weights.day, weightKg: weights.kilograms },
    { userId: SAME_USER },
    { order: sql`${weights.day}`, rows: 500 },
  ),
  foods: exportTable(
    foods,
    foods.ownerId,
    {
      id: foods.id,
      name: foods.name,
      nameBg: foods.nameBg,
      otherNames: foods.otherNames,
      barcode: foods.barcode,
      isShared: foods.isShared,
      // Without the ID, because the corrected food is someone else's.
      isCorrectedCopy: sql`${foods.copyOf} IS NOT NULL`,
      isFromOpenFoodFacts: foods.isFromOpenFoodFacts,
      per100G: nutrientsOf(foods),
      servings: foods.servings,
    },
    {
      ownerId: SAME_USER,
      revision: REVISION,
      usdaId: ONLY_OURS,
      localId: ONLY_OURS,
      isGeneric: ONLY_OURS,
      isFromUsda: ONLY_OURS,
    },
    { order: sql`${foods.name}, ${foods.id}`, rows: 100 },
  ),
  savedMeals: exportTable(
    savedMeals,
    savedMeals.userId,
    {
      id: savedMeals.id,
      name: savedMeals.name,
      portions: savedMeals.portions,
      cookedWeightG: savedMeals.cookedGrams,
      foodsInOnePortion: mealFoods(savedMeals.foods),
    },
    { userId: SAME_USER, revision: REVISION },
    { order: sql`${savedMeals.name}, ${savedMeals.id}`, rows: 500, foods: savedMeals.foods },
  ),
  diary: exportTable(entries, entries.userId, entryFields(entries), entryLeftOut(), {
    order: sql`${entries.day}, ${entries.position}`,
    rows: 500,
    foods: entries.savedMealFoods,
  }),
  lastRemovedEntry: exportTable(
    removedEntries,
    removedEntries.userId,
    entryFields(removedEntries),
    entryLeftOut(),
  ),
  copies: exportTable(
    copies,
    copies.userId,
    {
      id: copies.id,
      fromDay: copies.fromDay,
      fromMeal: copies.fromMeal,
      toDay: copies.toDay,
      toMeal: copies.toMeal,
      isUndone: copies.undone,
    },
    { userId: SAME_USER },
    { order: sql`${copies.toDay}, ${copies.id}`, rows: 200 },
  ),
  signIns: exportTable(
    sessions,
    sessions.userId,
    { expiresAt: sessions.expiresAt },
    { tokenHash: 'Secret', userId: SAME_USER },
    { order: sql`${sessions.expiresAt}, ${sessions.tokenHash}`, rows: 200 },
  ),
  foodWords: exportTable(
    foodWords,
    undefined,
    {},
    {
      foodId: FROM_NAMES,
      nameLength: FROM_NAMES,
      inName: FROM_NAMES,
      isMain: FROM_NAMES,
      word: FROM_NAMES,
    },
  ),
} satisfies Record<string, ExportedTable>;

function exportTable<T extends PgTable>(
  table: T,
  owner: PgColumn | undefined,
  fields: ExportedFields,
  leftOut: { readonly [column in keyof T['_']['columns']]?: string },
  list?: ExportedList,
): ExportedTable {
  return { table, owner, fields, leftOut: leftOut as Record<string, string>, list };
}

function entryFields(table: typeof entries | typeof removedEntries): ExportedFields {
  return {
    day: table.day,
    meal: table.meal,
    name: table.name,
    nameBg: table.nameBg,
    amount: table.amount,
    serving: table.serving,
    weightG: table.grams,
    nutrients: nutrientsOf(table),
    servings: table.servings,
    myFoodId: sql`CASE WHEN ${table.foodId} IN (SELECT id FROM my_foods) THEN ${table.foodId} END`,
    savedMeal: sql`CASE WHEN ${table.savedMealFoods} IS NOT NULL THEN json_build_object(
      'id', ${table.savedMealId},
      'portions', trim_scale(${table.savedMealPortions}),
      'cookedWeightG', trim_scale(${table.savedMealCookedGrams}),
      'foodsInOnePortion', ${mealFoods(table.savedMealFoods)}
    ) END`,
    copyId: table.copyId,
  };
}

function entryLeftOut() {
  return {
    id: 'A random value that nothing else in the file refers to',
    userId: SAME_USER,
    position: 'Counts the entries of all users. The diary is in this order',
  };
}

function nutrientsOf(table: Record<keyof Nutrients, PgColumn>): ExportedFields {
  return Object.fromEntries(Object.entries(NUTRIENTS).map(([name, key]) => [name, table[key]]));
}

/** Lists the foods in a saved meal. The ID of a food that is not the user's own is left out. */
function mealFoods(column: PgColumn): SQL {
  const nutrients = Object.entries(NUTRIENTS).map(([name, key]) =>
    sql.raw(`'${name}', food -> '${key}'`),
  );
  return sql`(
    SELECT json_agg(json_build_object(
      'name', food -> 'name',
      'nameBg', food -> 'nameBg',
      'amount', food -> 'amount',
      'serving', food -> 'serving',
      'weightG', food -> 'grams',
      'per100G', json_build_object(${sql.join(nutrients, sql`, `)}),
      'servings', food -> 'servings',
      'myFoodId', CASE WHEN food ->> 'foodId' IN (SELECT id::text FROM my_foods)
        THEN food ->> 'foodId' END
    ) ORDER BY place)
    FROM jsonb_array_elements(${column}) WITH ORDINALITY AS listed(food, place)
  )`;
}
