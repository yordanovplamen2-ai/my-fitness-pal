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
}

const SAME_USER = 'The same as the ID of the account in every row';
const REVISION = 'A random value that only detects changes from another device';

/**
 * Lists everything that is stored about users. A new column with user data belongs here.
 *
 * Numbers are as stored, with their unit in the name.
 */
export const USER_DATA = {
  users: describe(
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
  sessions: describe(
    sessions,
    sessions.userId,
    { expiresAt: sessions.expiresAt },
    { tokenHash: 'Secret', userId: SAME_USER },
  ),
  profiles: describe(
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
  goals: describe(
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
  ),
  weights: describe(
    weights,
    weights.userId,
    { day: weights.day, weightKg: weights.kilograms },
    { userId: SAME_USER },
  ),
  foods: describe(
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
      usdaId: 'Only foods without an owner have it',
      localId: 'Only foods without an owner have it',
      isGeneric: 'Only foods without an owner have it',
      isFromUsda: 'Only foods without an owner have it',
    },
  ),
  foodWords: describe(
    foodWords,
    undefined,
    {},
    {
      foodId: 'The words are made from the names of the food',
      nameLength: 'The words are made from the names of the food',
      inName: 'The words are made from the names of the food',
      isMain: 'The words are made from the names of the food',
      word: 'The words are made from the names of the food, and can come from the food that it corrects',
    },
  ),
  savedMeals: describe(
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
  ),
  entries: describe(entries, entries.userId, entryFields(entries), entryLeftOut()),
  removedEntries: describe(
    removedEntries,
    removedEntries.userId,
    entryFields(removedEntries),
    entryLeftOut(),
  ),
  copies: describe(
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
  ),
} satisfies Record<string, ExportedTable>;

function describe<T extends PgTable>(
  table: T,
  owner: PgColumn | undefined,
  fields: ExportedFields,
  leftOut: { readonly [column in keyof T['_']['columns']]?: string },
): ExportedTable {
  return { table, owner, fields, leftOut: leftOut as Record<string, string> };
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
    position: 'Counts the entries of all users. The order of the list shows the same',
  };
}

type NutrientColumn =
  'calories' | 'protein' | 'carbs' | 'fat' | 'fibre' | 'sugar' | 'saturatedFat' | 'salt';

function nutrientsOf(table: Record<NutrientColumn, PgColumn>): ExportedFields {
  return {
    caloriesKcal: table.calories,
    proteinG: table.protein,
    carbsG: table.carbs,
    fatG: table.fat,
    fibreG: table.fibre,
    sugarG: table.sugar,
    saturatedFatG: table.saturatedFat,
    saltG: table.salt,
  };
}

/** Lists the foods in a saved meal. The ID of a food that is not the user's own is left out. */
function mealFoods(column: PgColumn): SQL {
  return sql`(
    SELECT json_agg(json_build_object(
      'name', food -> 'name',
      'nameBg', food -> 'nameBg',
      'amount', food -> 'amount',
      'serving', food -> 'serving',
      'weightG', food -> 'grams',
      'per100G', json_build_object(
        'caloriesKcal', food -> 'calories',
        'proteinG', food -> 'protein',
        'carbsG', food -> 'carbs',
        'fatG', food -> 'fat',
        'fibreG', food -> 'fibre',
        'sugarG', food -> 'sugar',
        'saturatedFatG', food -> 'saturatedFat',
        'saltG', food -> 'salt'
      ),
      'servings', food -> 'servings',
      'myFoodId', CASE WHEN food ->> 'foodId' IN (SELECT id::text FROM my_foods)
        THEN food ->> 'foodId' END
    ) ORDER BY place)
    FROM jsonb_array_elements(${column}) WITH ORDINALITY AS listed(food, place)
  )`;
}
