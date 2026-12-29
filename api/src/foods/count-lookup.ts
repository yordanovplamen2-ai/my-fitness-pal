import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../db/database';
import { users } from '../db/schema';

const HOUR_MS = 60 * 60 * 1000;

/**
 * Counts that a user looks something up outside our database.
 *
 * @param db - The database.
 * @param userId - The user.
 * @param counter - What is counted.
 * @param maxPerHour - How many the user can do within an hour.
 * @returns Whether the user can do it. When not, nothing is counted.
 */
export async function countLookup(
  db: Pick<Database, 'update'>,
  userId: string,
  counter: 'usdaLookups' | 'productLookups',
  maxPerHour: number,
): Promise<boolean> {
  const [count, since] = [users[counter], users[`${counter}Since`]];
  const now = new Date();
  const hourAgo = new Date(now.getTime() - HOUR_MS).toISOString();
  const isSameHour = sql`coalesce(${since} > ${hourAgo}, false)`;
  // One statement, so that requests at the same time can't pass the limit together.
  const { rowCount } = await db
    .update(users)
    .set({
      [counter]: sql`CASE WHEN ${isSameHour} THEN ${count} + 1 ELSE 1 END`,
      [`${counter}Since`]: sql`CASE WHEN ${isSameHour} THEN ${since} ELSE ${now.toISOString()} END`,
    })
    .where(and(eq(users.id, userId), sql`(NOT ${isSameHour} OR ${count} < ${maxPerHour})`));
  return rowCount !== 0;
}
