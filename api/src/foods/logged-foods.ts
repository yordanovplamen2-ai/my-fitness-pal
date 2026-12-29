import { type FrequentFood, sameAmountAgain, type WeighedAmount } from '@calorie-tracker/shared';
import { and, desc, eq, type SQL, sql } from 'drizzle-orm';
import type { Database } from '../db/database';
import { entries, foods } from '../db/schema';
import { foundColumns } from './food-columns';
import { isVisibleTo } from './visible-foods';

/**
 * How many of the latest entries count for the frequent foods, about a month. It is not a number of
 * days, so that the list stays the same during a break.
 */
const RECENT_ENTRIES = 300;
const MAX_FREQUENT_FOODS = 20;

/**
 * Finds the foods that a user logged before, and the user's corrected copies of them.
 *
 * @param userId - The user.
 * @returns The condition, which is never null.
 */
export function isLoggedBy(userId: string): SQL<boolean> {
  const logged = sql`(
    SELECT ${entries.foodId} FROM ${entries}
    WHERE ${entries.userId} = ${userId} AND ${entries.foodId} IS NOT NULL
  )`;
  // Only the user's own copies are found, so another user's can't get here.
  return sql<boolean>`(${foods.id} IN ${logged} OR coalesce(${foods.copyOf} IN ${logged}, false))`;
}

/**
 * Finds the foods that a user logs often, with the usual amount of each.
 *
 * - Only the user's latest {@link RECENT_ENTRIES} entries count, by when they were added. Copied
 *   entries count like others. Removed and undone ones are gone, so they don't.
 * - The foods logged on the most days come first, then the ones logged last.
 * - The usual amount is the one in most of these entries, or else the latest of them. "2 slices" and
 *   "60 g" are two amounts.
 * - A corrected copy takes the place of its original, with the entries of both.
 * - Foods that the user can't log anymore are left out.
 *
 * @param db - The database.
 * @param userId - The user.
 * @returns The most frequent foods first.
 */
export async function findFrequentFoods(db: Database, userId: string): Promise<FrequentFood[]> {
  const frequent = sql`(
    WITH copies AS (
      SELECT DISTINCT ON (copy_of) copy_of, id FROM ${foods}
      WHERE owner_id = ${userId} AND copy_of IS NOT NULL
      ORDER BY copy_of, id
    ),
    recent AS (
      SELECT * FROM ${entries}
      WHERE user_id = ${userId}
      ORDER BY position DESC
      LIMIT ${RECENT_ENTRIES}
    ),
    logged AS (
      SELECT coalesce(copies.id, food_id) AS food_id, day, position, amount, serving, grams
      FROM recent
      LEFT JOIN copies ON copies.copy_of = food_id
      WHERE food_id IS NOT NULL
    ),
    usual AS (
      SELECT DISTINCT ON (food_id)
        food_id, amount, serving, (array_agg(grams ORDER BY position DESC))[1] AS grams
      FROM logged
      GROUP BY food_id, amount, serving
      ORDER BY food_id, count(*) DESC, max(position) DESC
    )
    SELECT usual.*, days, latest
    FROM usual
    INNER JOIN (
      SELECT food_id, count(DISTINCT day) AS days, max(position) AS latest
      FROM logged
      GROUP BY food_id
    ) AS counted USING (food_id)
  ) AS frequent`;
  const found = await db
    .select({
      food: foundColumns(userId),
      amount: sql<number>`frequent.amount::float8`,
      serving: sql<string | null>`frequent.serving`,
      grams: sql<number>`frequent.grams::float8`,
    })
    .from(foods)
    .innerJoin(frequent, eq(foods.id, sql`frequent.food_id`))
    .where(isVisibleTo(userId))
    .orderBy(desc(sql`frequent.days`), desc(sql`frequent.latest`))
    .limit(MAX_FREQUENT_FOODS);
  return found.map(({ food, ...logged }) => ({
    ...food,
    usual: sameAmountAgain(logged, food.servings),
  }));
}

/**
 * Finds the amounts of foods that a user logged last, by when they were added. The entries of a food
 * also count for the user's corrected copy of it.
 *
 * @param db - The database.
 * @param userId - The user.
 * @param foodIds - The foods. Those that the user can't see are left out.
 * @returns The amount by the ID of the food, as one that it can be logged with now.
 */
export async function findLastAmounts(
  db: Database,
  userId: string,
  foodIds: readonly string[],
): Promise<ReadonlyMap<string, WeighedAmount>> {
  if (foodIds.length === 0) {
    return new Map();
  }
  const found = await db
    .selectDistinctOn([foods.id], {
      id: foods.id,
      servings: foods.servings,
      amount: entries.amount,
      serving: entries.serving,
      grams: entries.grams,
    })
    .from(foods)
    .innerJoin(entries, sql`${entries.foodId} IN (${foods.id}, ${foods.copyOf})`)
    .where(
      and(
        sql`${foods.id} = ANY(${sql.param(foodIds)}::uuid[])`,
        isVisibleTo(userId),
        eq(entries.userId, userId),
      ),
    )
    .orderBy(foods.id, desc(entries.position));
  return new Map(
    found.map(({ id, servings, ...logged }) => [id, sameAmountAgain(logged, servings)]),
  );
}
