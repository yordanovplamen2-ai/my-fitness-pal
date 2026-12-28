import {
  canBeLogged,
  type CopyRequest,
  type DiaryPart,
  isDay,
  MAX_COPIED_ENTRIES,
} from '@calorie-tracker/shared';
import { and, eq, getTableColumns, type SQL, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { requireSameUser, type UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { copies, entries } from '../db/schema';
import { readId, readMeal } from '../read-request';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/**
 * Builds the endpoints to copy meals and days of the user's diary. They need a session and consent.
 *
 * @param db - The database.
 * @returns The endpoints, relative to `/api`.
 */
export function createCopiesRoutes(db: Database) {
  const app = new Hono<UserEnv>();

  app.put('/copies/:id', async (c) => {
    const id = readId(c.req.param('id'));
    const body = await c.req.json<Partial<CopyRequest> | null>().catch(() => null);
    const from = readPart(body?.from);
    const to = readPart(body?.to);
    if (!canBeLogged(to.day, new Date())) {
      throw new HTTPException(400, { message: 'The day must be within a year of today' });
    }
    if ((from.meal === null) !== (to.meal === null)) {
      throw new HTTPException(400, { message: 'A meal is copied to a meal, and a day to a day' });
    }
    requireSameUser(c, body?.userId);
    const userId = c.var.user.id;
    const wanted = { fromDay: from.day, fromMeal: from.meal, toDay: to.day, toMeal: to.meal };
    await db.transaction(async (transaction) => {
      // Waits for the same request when that is still running.
      const [added] = await transaction
        .insert(copies)
        .values({ id, userId, ...wanted })
        .onConflictDoNothing()
        .returning();
      if (!added) {
        const own = and(eq(copies.id, id), eq(copies.userId, userId));
        const [earlier] = await transaction.select().from(copies).where(own).for('update');
        if (!earlier || earlier.undone) {
          throw new HTTPException(409, { message: 'The ID is taken' });
        }
        if (
          earlier.fromDay === from.day &&
          earlier.fromMeal === from.meal &&
          earlier.toDay === to.day &&
          earlier.toMeal === to.meal
        ) {
          return;
        }
        await transaction.update(copies).set(wanted).where(own);
        await removeCopied(transaction, id);
      }
      await addCopied(transaction, id, userId, from, to);
    });
    return c.body(null, 204);
  });

  // Also succeeds when there is no such copy, so that a repeated request does.
  app.delete('/copies/:id', async (c) => {
    const id = readId(c.req.param('id'));
    requireSameUser(c, c.req.query('userId'));
    await db.transaction(async (transaction) => {
      const [undone] = await transaction
        .update(copies)
        .set({ undone: true })
        .where(and(eq(copies.id, id), eq(copies.userId, c.var.user.id), eq(copies.undone, false)))
        .returning();
      // Only once, because a removed entry can have been brought back since.
      if (undone) {
        await removeCopied(transaction, id);
      }
    });
    return c.body(null, 204);
  });

  return app;
}

/**
 * Copies entries with everything stored in them (ADR-0004), in their order. It happens inside the
 * database, because the Worker has little time for reading and writing a full day.
 */
async function addCopied(
  transaction: Transaction,
  copyId: string,
  userId: string,
  from: DiaryPart,
  to: DiaryPart,
): Promise<void> {
  const changed: Record<string, SQL> = {
    id: sql`gen_random_uuid()`,
    day: sql`${to.day}::date`,
    copyId: sql`${copyId}::uuid`,
    ...(to.meal && { meal: sql`${to.meal}::text` }),
  };
  // The database numbers the position.
  const columns = Object.entries(getTableColumns(entries)).filter(([key]) => key !== 'position');
  const names = columns.map(([, column]) => sql.identifier(column.name));
  const values = columns.map(([key, column]) => changed[key] ?? sql`${column}`);
  const source = and(
    eq(entries.userId, userId),
    eq(entries.day, from.day),
    from.meal ? eq(entries.meal, from.meal) : undefined,
  );
  const { rowCount } = await transaction.execute(sql`
    INSERT INTO ${entries} (${sql.join(names, sql`, `)})
    SELECT ${sql.join(values, sql`, `)} FROM ${entries}
    WHERE ${source} ORDER BY ${entries.position} LIMIT ${MAX_COPIED_ENTRIES + 1}`);
  if (!rowCount) {
    throw new HTTPException(404, { message: 'There is nothing to copy' });
  }
  if (rowCount > MAX_COPIED_ENTRIES) {
    throw new HTTPException(422, { message: 'There is too much to copy at once' });
  }
}

/** Removes what a copy added, also when it was changed or moved since. */
async function removeCopied(transaction: Transaction, copyId: string): Promise<void> {
  await transaction.delete(entries).where(eq(entries.copyId, copyId));
}

function readPart(value: Partial<DiaryPart> | null | undefined): DiaryPart {
  const { day, meal } = value ?? {};
  if (!isDay(day)) {
    throw new HTTPException(400, { message: 'A day must be a date as YYYY-MM-DD' });
  }
  return { day, meal: meal === null ? null : readMeal(meal) };
}
