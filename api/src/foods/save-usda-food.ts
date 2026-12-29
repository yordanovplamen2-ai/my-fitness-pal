import { and, eq, not } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import type { Database } from '../db/database';
import { foods } from '../db/schema';
import { countLookup } from './count-lookup';
import { fetchUsdaFood, type Usda } from './usda';
import type { UsdaFoodDetails } from './read-usda-food';
import { isForEveryone } from './visible-foods';

/** All users share USDA's limit of 1,000 requests per hour, and a search needs two of them. */
export const MAX_USDA_LOOKUPS_PER_HOUR = 30;

/**
 * Counts that a user looks something up at USDA.
 *
 * @param db - The database.
 * @param usda - USDA, or `undefined` without a key.
 * @param userId - The user.
 * @returns USDA.
 * @throws HTTPException without a key, or when the user has looked up too much within an hour.
 */
export async function countUsdaLookup(
  db: Database,
  usda: Usda | undefined,
  userId: string,
): Promise<Usda> {
  if (!usda) {
    throw new HTTPException(503, { message: 'USDA is not available' });
  }
  if (!(await countLookup(db, userId, 'usdaLookups', MAX_USDA_LOOKUPS_PER_HOUR))) {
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
 * @throws HTTPException when it can't be looked up, as {@link countUsdaLookup}.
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
    .where(and(eq(foods.usdaId, usdaId), isForEveryone));
  return known ? undefined : fetchUsdaFood(await countUsdaLookup(db, usda, userId), usdaId);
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
    .onConflictDoUpdate({ target: foods.usdaId, set: values, setWhere: not(isForEveryone) });
}
