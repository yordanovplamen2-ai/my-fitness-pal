import {
  canBeLogged,
  type EntriesResponse,
  type Entry,
  gramsInAmount,
  isDay,
  isMeal,
  nutrientsForAmount,
  type SaveEntryRequest,
} from '@calorie-tracker/shared';
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { requireSameUser, type UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { entries, foods } from '../db/schema';

const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;

/**
 * Builds the endpoints for the user's diary. They need a session and consent.
 *
 * @param db - The database.
 * @returns The endpoints, relative to `/api`.
 */
export function createEntriesRoutes(db: Database) {
  const app = new Hono<UserEnv>();

  app.get('/entries', async (c) => {
    const day = c.req.query('day');
    if (!isDay(day)) {
      throw new HTTPException(400, { message: 'The day must be a date as YYYY-MM-DD' });
    }
    const found = await db
      .select()
      .from(entries)
      .where(and(eq(entries.userId, c.var.user.id), eq(entries.day, day)))
      .orderBy(entries.position);
    return c.json<EntriesResponse>({ entries: found.map(toEntry) });
  });

  app.put('/entries/:id', async (c) => {
    const id = readId(c.req.param('id'));
    const body = await c.req.json<Partial<SaveEntryRequest> | null>().catch(() => null);
    const { userId: shownUserId, day, meal, foodId, amount, serving } = body ?? {};
    if (!isDay(day) || !canBeLogged(day, new Date())) {
      throw new HTTPException(400, { message: 'The day must be within a year of today' });
    }
    if (!isMeal(meal)) {
      throw new HTTPException(400, { message: 'The meal is unknown' });
    }
    const wantedFoodId = readId(foodId);
    requireSameUser(c, shownUserId);
    const [food] = await db.select().from(foods).where(eq(foods.id, wantedFoodId));
    if (!food) {
      throw new HTTPException(404, { message: 'The food does not exist' });
    }
    const grams = gramsInAmount(amount, serving, food.servings);
    if (grams === null || amount === undefined || serving === undefined) {
      throw new HTTPException(400, {
        message: 'The amount is out of range or has no such serving',
      });
    }
    const values = {
      day,
      meal,
      foodId: food.id,
      name: food.name,
      amount,
      serving,
      grams,
      ...nutrientsForAmount(food, grams),
    };
    const [saved] = await db
      .insert(entries)
      .values({ id, userId: c.var.user.id, ...values })
      .onConflictDoUpdate({
        target: entries.id,
        set: values,
        setWhere: eq(entries.userId, c.var.user.id),
      })
      .returning();
    if (!saved) {
      throw new HTTPException(409, { message: 'The ID is taken' });
    }
    return c.json<Entry>(toEntry(saved));
  });

  // Also succeeds when there is no such entry, so that a repeated request does.
  app.delete('/entries/:id', async (c) => {
    const id = readId(c.req.param('id'));
    requireSameUser(c, c.req.query('userId'));
    await db.delete(entries).where(and(eq(entries.id, id), eq(entries.userId, c.var.user.id)));
    return c.body(null, 204);
  });

  return app;
}

/** Leaves out what only the database needs. */
function toEntry(row: typeof entries.$inferSelect): Entry {
  const { id, meal, foodId, name, amount, serving, grams } = row;
  const { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt } = row;
  const nutrients = { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt };
  return { id, meal, foodId, name, amount, serving, grams, nutrients };
}

function readId(value: unknown): string {
  if (typeof value !== 'string' || !UUID.test(value)) {
    throw new HTTPException(400, { message: 'An ID must be a UUID' });
  }
  return value;
}
