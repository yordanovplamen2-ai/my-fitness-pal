import {
  multiplyFoods,
  nutrientsPer100g,
  sameAmountAgain,
  type SavedMealFood,
  servingsOfAmount,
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
 * @returns Finds what one of these foods is now.
 */
export async function updateFoods(
  db: Pick<Database, 'select'>,
  userId: string,
  stored: readonly SavedMealFood[],
): Promise<(food: SavedMealFood) => SavedMealFood> {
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
  return (food) => {
    const now =
      food.foodId === null ? undefined : (copies.get(food.foodId) ?? byId.get(food.foodId));
    return now
      ? { foodId: now.id, ...now.food, ...sameAmountAgain(food, now.food.servings) }
      : { ...food, foodId: null };
  };
}

/**
 * Lists the foods in an entry as they were when logged.
 *
 * @param entry - The entry.
 * @returns The food, or those of a saved meal in the portions that were logged.
 */
export function listFoods(entry: typeof entries.$inferSelect): readonly SavedMealFood[] {
  if (entry.savedMealFoods) {
    return multiplyFoods(entry.savedMealFoods, entry.amount);
  }
  const { foodId, name, amount, serving, grams } = entry;
  const servings = servingsOfAmount(entry, entry.servings);
  return [{ foodId, name, servings, amount, serving, grams, ...nutrientsPer100g(entry, grams) }];
}
