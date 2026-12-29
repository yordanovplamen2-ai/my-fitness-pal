import { and, eq, isNull, or, type SQL, sql } from 'drizzle-orm';
import { foods } from '../db/schema';

/** The foods that everyone can find. `foods_for_everyone_index` has the same condition. */
export const isForEveryone = or(
  foods.isGeneric,
  foods.isFromUsda,
  foods.isShared,
  // A user's own can have values from there, too.
  and(foods.isFromOpenFoodFacts, isNull(foods.ownerId)),
) as SQL;

/**
 * Limits foods to those that a user can see and log: everyone's and their own.
 *
 * @param userId - The user.
 * @returns The condition.
 */
export function isVisibleTo(userId: string): SQL {
  return or(isForEveryone, eq(foods.ownerId, userId)) as SQL;
}

/**
 * Finds the foods that a user has a corrected copy of. The copy replaces them in the user's search.
 *
 * @param userId - The user.
 * @returns The condition.
 */
export function isCorrectedBy(userId: string): SQL<boolean> {
  return sql<boolean>`${foods.id} IN (
    SELECT copy.copy_of FROM ${foods} AS copy
    WHERE copy.owner_id = ${userId} AND copy.copy_of IS NOT NULL
  )`;
}

/**
 * Finds the foods whose names nobody checked: those that another user shared, also when that user is
 * gone, and those from Open Food Facts. A search shows them after our own.
 *
 * @param userId - The user who looks.
 * @returns The condition, which is never null.
 */
export function isFromOthers(userId: string): SQL<boolean> {
  return sql<boolean>`((${foods.isShared} OR ${foods.isFromOpenFoodFacts}) AND ${foods.ownerId} IS DISTINCT FROM ${userId})`;
}
