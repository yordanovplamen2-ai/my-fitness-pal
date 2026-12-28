import { eq, or, type SQL } from 'drizzle-orm';
import { foods } from '../db/schema';

/** The foods that everyone can find. */
export const isForEveryone = or(foods.isGeneric, foods.isFromUsda) as SQL;

/**
 * Limits foods to those that a user can find and log: everyone's and their own private ones.
 *
 * @param userId - The user.
 * @returns The condition.
 */
export function isVisibleTo(userId: string): SQL {
  return or(isForEveryone, eq(foods.ownerId, userId)) as SQL;
}
