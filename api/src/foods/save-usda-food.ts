import { and, eq, not, or, type SQL, sql } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import type { Database } from '../db/database';
import { foods, users } from '../db/schema';
import { fetchUsdaFood, type Usda } from './usda';
import type { UsdaFoodDetails } from './read-usda-food';

/** All users share USDA's limit of 1,000 requests per hour, and a search needs two of them. */
export const MAX_LOOKUPS_PER_HOUR = 30;
const HOUR_MS = 60 * 60 * 1000;

/** The foods that everyone can find. */
export const isSearchable = or(foods.isGeneric, foods.isFromUsda) as SQL;

/**
 * Counts that a user looks something up at USDA.
 *
 * @param db - The database.
 * @param usda - USDA, or `undefined` without a key.
 * @param userId - The user.
 * @returns USDA.
 * @throws HTTPException without a key, or when the user has looked up too much within an hour.
 */
export async function countLookup(
  db: Database,
  usda: Usda | undefined,
  userId: string,
): Promise<Usda> {
  if (!usda) {
    throw new HTTPException(503, { message: 'USDA is not available' });
  }
  const now = new Date();
  const hourAgo = new Date(now.getTime() - HOUR_MS).toISOString();
  const isSameHour = sql`coalesce(${users.usdaLookupsSince} > ${hourAgo}, false)`;
  // One statement, so that requests at the same time can't pass the limit together.
  const { rowCount } = await db
    .update(users)
    .set({
      usdaLookups: sql`CASE WHEN ${isSameHour} THEN ${users.usdaLookups} + 1 ELSE 1 END`,
      usdaLookupsSince: sql`CASE WHEN ${isSameHour} THEN ${users.usdaLookupsSince} ELSE ${now.toISOString()} END`,
    })
    .where(
      and(
        eq(users.id, userId),
        sql`(NOT ${isSameHour} OR ${users.usdaLookups} < ${MAX_LOOKUPS_PER_HOUR})`,
      ),
    );
  if (rowCount === 0) {
    throw new HTTPException(429, { message: 'Too many foods were looked up at USDA' });
  }
  return usda;
}

/**
 * Reads a food from USDA, unless our database has it.
 *
 * @param db - The database.
 * @param usda - USDA, or `undefined` without a key.
 * @param userId - The user who logs it.
 * @param usdaId - The food's ID in FoodData Central.
 * @returns The food to save, or `undefined` when there is nothing to save.
 * @throws HTTPException when it can't be looked up, as {@link countLookup}.
 * @throws UsdaError when USDA does not answer as it should.
 */
export async function fetchMissingFood(
  db: Database,
  usda: Usda | undefined,
  userId: string,
  usdaId: number,
): Promise<UsdaFoodDetails | undefined> {
  const [known] = await db
    .select({ id: foods.id })
    .from(foods)
    .where(and(eq(foods.usdaId, usdaId), isSearchable));
  return known ? undefined : fetchUsdaFood(await countLookup(db, usda, userId), usdaId);
}

/**
 * Saves a food from USDA, so that everyone finds it.
 *
 * One that another request saved meanwhile stays as it is. One that was taken out of our list of
 * generic foods is found again, with the same ID and what the user saw.
 *
 * @param db - The database.
 * @param food - The food.
 */
export async function saveUsdaFood(
  db: Pick<Database, 'insert'>,
  food: UsdaFoodDetails,
): Promise<void> {
  const values = { ...food, isFromUsda: true };
  await db
    .insert(foods)
    .values(values)
    .onConflictDoUpdate({ target: foods.usdaId, set: values, setWhere: not(isSearchable) });
}
