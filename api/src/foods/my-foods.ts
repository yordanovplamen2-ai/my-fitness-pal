import {
  checkFood,
  MAX_MY_FOODS,
  MAX_SAVE_ATTEMPTS,
  type MyFood,
  type MyFoodsResponse,
  type SaveMyFoodRequest,
} from '@calorie-tracker/shared';
import { and, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { requireSameUser, type UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { foods, users } from '../db/schema';
import { readId } from '../read-request';
import { shownColumns } from './foods';
import { removeAccents } from './query-words';

const myFoodColumns = { id: foods.id, ...shownColumns, revision: foods.revision };

/**
 * Builds the endpoints for the foods that the user added. They need a session and consent.
 *
 * @param db - The database.
 * @returns The endpoints, relative to `/api`.
 */
export function createMyFoodsRoutes(db: Database) {
  const app = new Hono<UserEnv>();

  app.get('/my-foods', async (c) => {
    const found = await db
      .select(myFoodColumns)
      .from(foods)
      .where(eq(foods.ownerId, c.var.user.id))
      .orderBy(sql`lower(${foods.name})`, foods.id);
    return c.json<MyFoodsResponse>({ foods: found });
  });

  app.put('/my-foods/:id', async (c) => {
    const id = readId(c.req.param('id'));
    const body = await c.req.json<Partial<SaveMyFoodRequest> | null>().catch(() => null);
    const { food, problems } = checkFood(body ?? {});
    if (!food) {
      // Without the values, because errors can be logged.
      throw new HTTPException(400, { message: `Not valid: ${Object.keys(problems).join(', ')}` });
    }
    const revision = readId(body?.revision);
    const basedOn = body?.basedOn === null ? null : readId(body?.basedOn);
    const replaceable = [basedOn, revision, ...readAttempts(body?.attempts)];
    requireSameUser(c, body?.userId);
    const userId = c.var.user.id;
    const values = { ...food, otherNames: listPlainWords(food.name), revision };
    const saved = await db.transaction(async (transaction) => {
      // One save of a user at a time, so that several can't pass the limit or the revision together.
      await transaction
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .for('no key update');
      const own = and(eq(foods.id, id), eq(foods.ownerId, userId));
      const [stored] = await transaction
        .select({ revision: foods.revision })
        .from(foods)
        .where(own)
        .for('update');
      if (stored) {
        if (!replaceable.includes(stored.revision)) {
          throw new HTTPException(412, { message: 'The food was changed meanwhile' });
        }
        return transaction.update(foods).set(values).where(own).returning(myFoodColumns);
      }
      if (basedOn !== null) {
        throw new HTTPException(404, { message: 'The food does not exist' });
      }
      if ((await transaction.$count(foods, eq(foods.ownerId, userId))) >= MAX_MY_FOODS) {
        throw new HTTPException(422, { message: `A user can have ${MAX_MY_FOODS} foods` });
      }
      return transaction
        .insert(foods)
        .values({ id, ownerId: userId, ...values })
        .onConflictDoNothing()
        .returning(myFoodColumns);
    });
    if (saved.length === 0) {
      throw new HTTPException(409, { message: 'The ID is taken' });
    }
    return c.json<MyFood>(saved[0]);
  });

  // Also succeeds when there is no such food, so that a repeated request does. Entries stay.
  app.delete('/my-foods/:id', async (c) => {
    const id = readId(c.req.param('id'));
    requireSameUser(c, c.req.query('userId'));
    await db.delete(foods).where(and(eq(foods.id, id), eq(foods.ownerId, c.var.user.id)));
    return c.body(null, 204);
  });

  return app;
}

function readAttempts(attempts: unknown): string[] {
  if (!Array.isArray(attempts) || attempts.length > MAX_SAVE_ATTEMPTS) {
    throw new HTTPException(400, { message: 'The attempts are not valid' });
  }
  return attempts.map(readId);
}

/** Lists the words of a name without accents when it has some, because a search has none. */
function listPlainWords(name: string): string {
  const lower = name.toLowerCase();
  const plain = removeAccents(lower);
  return plain === lower ? '' : plain;
}
