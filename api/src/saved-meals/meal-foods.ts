import {
  addUpFoods,
  type Amount,
  amountFromGrams,
  multiplyFoods,
  nutrientsPer100g,
  PORTION,
  sameAmountAgain,
  type SavedMealFood,
  servingsOfAmount,
  servingsOfSavedMeal,
  shareOf,
  type WeighedAmount,
  type WholeSavedMeal,
} from '@calorie-tracker/shared';
import { and, desc, eq, or, sql } from 'drizzle-orm';
import type { Database } from '../db/database';
import { type entries, foods } from '../db/schema';
import { shownColumns } from '../foods/food-columns';
import { isVisibleTo } from '../foods/visible-foods';

/**
 * Reads the foods of saved meals again, because they can have changed since.
 *
 * - A food has the name, the servings and the nutrients that it has now. Its amount is the same number
 *   of servings, or the grams from then when it has no such serving anymore.
 * - A corrected copy takes the place of its original, as in the user's search.
 * - A food that the user can't log anymore stays as it was stored, without its ID.
 *
 * @param db - The database.
 * @param userId - The user whose saved meals they are.
 * @param stored - All foods that will be asked for.
 * @returns Finds what some of these foods are now, with their amounts in a number of portions.
 */
export async function updateFoods(
  db: Pick<Database, 'select'>,
  userId: string,
  stored: readonly SavedMealFood[],
): Promise<(some: readonly SavedMealFood[], portions?: number) => readonly SavedMealFood[]> {
  const ids = [...new Set(stored.flatMap(({ foodId }) => foodId ?? []))];
  const isWanted = sql`ANY(${sql.param(ids)}::uuid[])`;
  const found =
    ids.length === 0
      ? []
      : await db
          .select({ id: foods.id, copyOf: foods.copyOf, food: shownColumns })
          .from(foods)
          .where(
            or(
              and(sql`${foods.id} = ${isWanted}`, isVisibleTo(userId)),
              and(eq(foods.ownerId, userId), sql`${foods.copyOf} = ${isWanted}`),
            ),
          )
          // The last one stays in the map, and the frequent foods have the first copy, too.
          .orderBy(desc(foods.id));
  const byId = new Map(found.map((row) => [row.id, row]));
  const copies = new Map(found.map((row) => [row.copyOf, row]));
  const findNow = ({ foodId }: SavedMealFood) =>
    foodId === null ? undefined : (copies.get(foodId) ?? byId.get(foodId));
  return (some, portions) =>
    some.map((food) => {
      const now = findNow(food);
      return now
        ? { foodId: now.id, ...now.food, ...sameAmountAgain(food, now.food.servings, portions) }
        : { ...food, foodId: null };
    });
}

/**
 * Lists the foods of a saved meal in all portions together.
 *
 * @param stored - The foods in one portion, as they are stored.
 * @param portions - How many portions it makes.
 * @returns The foods as they were entered.
 */
export function readWholeFoods(
  stored: readonly SavedMealFood[],
  portions: number,
): readonly SavedMealFood[] {
  return multiplyFoods(stored, portions, portions);
}

/** What an entry stores of a saved meal, as it was when logged. */
export interface LoggedSavedMeal {
  /** The foods in all portions together. */
  readonly foods: readonly SavedMealFood[];
  readonly whole: WholeSavedMeal;
  readonly amount: Amount;
  /** Which part of the whole was logged, as in `SavedMealAmount`. */
  readonly share: number;
}

/**
 * Reads the saved meal in an entry.
 *
 * @param entry - The entry.
 * @returns The saved meal, or `null` for a food.
 */
export function readLoggedSavedMeal(entry: typeof entries.$inferSelect): LoggedSavedMeal | null {
  if (!entry.savedMealFoods) {
    return null;
  }
  const portions = entry.savedMealPortions ?? 1;
  const cookedGrams = entry.savedMealCookedGrams;
  const foods = readWholeFoods(entry.savedMealFoods, portions);
  const whole = addUpFoods(foods, { portions, cookedGrams });
  const amount = readAmount(entry, whole);
  return { foods, whole, amount, share: shareOf(whole, amount) };
}

/** Reads the amount. The version of the API before saved meals can have changed it to grams. */
function readAmount({ amount, serving, grams }: WeighedAmount, whole: WholeSavedMeal): Amount {
  return serving === null && whole.cookedGrams === null
    ? {
        amount: Math.max(amountFromGrams(grams, PORTION, servingsOfSavedMeal(whole)), 0.01),
        serving: PORTION,
      }
    : { amount, serving };
}

/**
 * Lists the foods in an entry as they were when logged.
 *
 * @param entry - The entry.
 * @returns The food, or those of a saved meal in the amount that was logged.
 */
export function listFoods(entry: typeof entries.$inferSelect): readonly SavedMealFood[] {
  const logged = readLoggedSavedMeal(entry);
  if (logged) {
    return multiplyFoods(logged.foods, logged.share);
  }
  const { foodId, name, nameBg, amount, serving, grams } = entry;
  const servings = servingsOfAmount(entry, entry.servings);
  const nutrients = nutrientsPer100g(entry, grams);
  return [{ foodId, name, nameBg, servings, amount, serving, grams, ...nutrients }];
}
