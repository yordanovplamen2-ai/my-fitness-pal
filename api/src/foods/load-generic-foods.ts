import { readFile } from 'node:fs/promises';
import { and, eq, getTableColumns, isNull, notInArray, or, type SQL, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import type { GenericFood } from '../../foods/generic-food';
import type { Database } from '../db/database';
import { foods } from '../db/schema';

/** What a food keeps when it is loaded again. */
const KEPT = [
  'id',
  'ownerId',
  'isShared',
  'copyOf',
  'barcode',
  'revision',
  'usdaId',
  'localId',
  'isFromUsda',
  'isFromOpenFoodFacts',
] satisfies (keyof typeof foods.$inferSelect)[];

const LIST = new URL('../../foods/generic-foods.json', import.meta.url);

/**
 * Reads our list of generic foods.
 *
 * @returns The foods in the list.
 */
export async function readGenericFoods(): Promise<GenericFood[]> {
  return JSON.parse(await readFile(LIST, 'utf8')) as GenericFood[];
}

/**
 * Makes the generic foods in the database the same as the list.
 *
 * Foods are matched by USDA ID or local ID, and keep their own ID. One that is no longer in the list
 * stays in the database, because diaries can refer to it, but it is not found anymore.
 *
 * @param db - The database, with all migrations applied.
 * @param list - The generic foods, at least one. By default those in `generic-foods.json`.
 */
export async function loadGenericFoods(db: Database, list?: readonly GenericFood[]): Promise<void> {
  const rows = (list ?? (await readGenericFoods())).map((food) => ({ ...food, isGeneric: true }));
  const fromList = Object.fromEntries(
    Object.entries(getTableColumns(foods))
      .filter(([key]) => !(KEPT as string[]).includes(key))
      .map(([key, column]) => [key, sql`excluded.${sql.identifier(column.name)}`]),
  );
  await db.transaction(async (transaction) => {
    await transaction
      .update(foods)
      .set({ isGeneric: false })
      .where(
        and(
          eq(foods.isGeneric, true),
          isNotIn(
            foods.usdaId,
            rows.map((row) => row.usdaId),
          ),
          isNotIn(
            foods.localId,
            rows.map((row) => row.localId),
          ),
        ),
      );
    for (const key of ['usdaId', 'localId'] as const) {
      const known = rows.filter((row) => row[key] !== null);
      if (known.length > 0) {
        await transaction
          .insert(foods)
          .values(known)
          .onConflictDoUpdate({ target: foods[key], set: fromList });
      }
    }
  });
}

/** Also true for a food without such an ID. */
function isNotIn(column: PgColumn, ids: readonly unknown[]): SQL {
  const known = ids.filter((id) => id !== null);
  return known.length === 0 ? sql`true` : (or(isNull(column), notInArray(column, known)) as SQL);
}
