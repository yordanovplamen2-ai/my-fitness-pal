import { type IncompleteProduct, isShopBarcode } from '@calorie-tracker/shared';
import { and, eq, gt, lte, sql } from 'drizzle-orm';
import type { Database } from '../db/database';
import { foods, productLookups } from '../db/schema';
import { logError } from '../errors';
import { countLookup } from './count-lookup';
import { fetchProduct, type OpenFoodFacts, OpenFoodFactsError } from './open-food-facts';

/** Each one can add a product for everyone. */
export const MAX_PRODUCT_LOOKUPS_PER_HOUR = 30;
const MINUTE_MS = 60 * 1000;
/** Someone can add the product at Open Food Facts at any time. */
const REMEMBERED_MS = 60 * MINUTE_MS;

/** What came out of looking up a product. */
export type LookupResult =
  | { readonly state: 'saved' | 'unknown' | 'failed' }
  | { readonly state: 'incomplete'; readonly incomplete: IncompleteProduct };

/**
 * Looks up a product that we don't have at Open Food Facts, and saves it for everyone.
 *
 * It does not ask for shop barcodes: theirs can be the product of another shop, and what a shop
 * weighs has its weight or price in the barcode.
 *
 * @param db - The database.
 * @param openFoodFacts - Open Food Facts, or `undefined` when it is not available.
 * @param userId - The user who looks.
 * @param barcode - The barcode, as `parseBarcode` returns it.
 * @returns Whether everyone can find the product now, or what is known of it. It is `failed` when
 *   Open Food Facts can't be asked, does not answer well, or was asked too often.
 */
export async function lookUpProduct(
  db: Database,
  openFoodFacts: OpenFoodFacts | undefined,
  userId: string,
  barcode: string,
): Promise<LookupResult> {
  if (isShopBarcode(barcode)) {
    return { state: 'unknown' };
  }
  if (!openFoodFacts) {
    return { state: 'failed' };
  }
  const lookup = await startLookup(db, userId, barcode, openFoodFacts.maxPerMinute);
  if (typeof lookup !== 'number') {
    return { state: lookup };
  }
  // No transaction is open while waiting for the answer.
  const product = await fetchProduct(openFoodFacts, barcode).catch((error: unknown) => {
    if (error instanceof OpenFoodFactsError) {
      logError('Open Food Facts failed', error);
      return undefined;
    }
    throw error;
  });
  if (product === undefined) {
    return { state: 'failed' };
  }
  if (product === null) {
    await db.update(productLookups).set({ isUnknown: true }).where(eq(productLookups.id, lookup));
    return { state: 'unknown' };
  }
  if (!product.food) {
    return { state: 'incomplete', incomplete: product.incomplete };
  }
  // One that another user shared or looked up meanwhile stays.
  await db
    .insert(foods)
    .values({
      ...product.food,
      nameBg: product.nameBg,
      otherNames: product.otherNames,
      barcode,
      isFromOpenFoodFacts: true,
    })
    .onConflictDoNothing();
  return { state: 'saved' };
}

/**
 * Notes that a barcode is looked up, unless there were too many or it is known to be missing.
 *
 * @returns The ID of the note, or why there is nothing to look up.
 */
function startLookup(
  db: Database,
  userId: string,
  barcode: string,
  maxPerMinute: number,
): Promise<number | 'unknown' | 'failed'> {
  const now = Date.now();
  return db.transaction(async (transaction) => {
    // One at a time, so that several can't pass the limit together.
    await transaction.execute(sql`LOCK TABLE ${productLookups} IN SHARE ROW EXCLUSIVE MODE`);
    await transaction
      .delete(productLookups)
      .where(lte(productLookups.lookedUpAt, new Date(now - REMEMBERED_MS)));
    const isMissing = and(eq(productLookups.barcode, barcode), productLookups.isUnknown);
    if ((await transaction.$count(productLookups, isMissing)) > 0) {
      return 'unknown';
    }
    const lastMinute = gt(productLookups.lookedUpAt, new Date(now - MINUTE_MS));
    if (
      (await transaction.$count(productLookups, lastMinute)) >= maxPerMinute ||
      !(await countLookup(transaction, userId, 'productLookups', MAX_PRODUCT_LOOKUPS_PER_HOUR))
    ) {
      return 'failed';
    }
    const [{ id }] = await transaction
      .insert(productLookups)
      .values({ barcode, lookedUpAt: new Date(now) })
      .returning({ id: productLookups.id });
    return id;
  });
}
