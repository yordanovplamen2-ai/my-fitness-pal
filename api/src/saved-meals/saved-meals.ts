import {
  addUpFoods,
  cleanName,
  divideFoods,
  findNameProblem,
  FOOD_LIMITS,
  isDay,
  isTooHeavy,
  type LoggedFoodsResponse,
  MAX_PORTIONS,
  MAX_SAVED_MEALS,
  type MissingFoodsResponse,
  type SavedMeal,
  type SavedMealFood,
  type SavedMealsResponse,
  type SaveSavedMealRequest,
} from '@calorie-tracker/shared';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { requireSameUser, type UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { entries, savedMeals, users } from '../db/schema';
import { readAttempts, readId, readMeal } from '../read-request';
import { listFoods, readWholeFoods, updateFoods } from './meal-foods';
import { readMealFoods, readYield } from './read-meal-foods';

/**
 * Builds the endpoints for the user's saved meals. They need a session and consent.
 *
 * @param db - The database.
 * @returns The endpoints, relative to `/api`.
 */
export function createSavedMealsRoutes(db: Database) {
  const app = new Hono<UserEnv>();

  app.get('/saved-meals', async (c) => {
    return c.json<SavedMealsResponse>({ savedMeals: await findSavedMeals(db, c.var.user.id) });
  });

  app.get('/saved-meals/from-diary', async (c) => {
    const day = c.req.query('day');
    if (!isDay(day)) {
      throw new HTTPException(400, { message: 'The day must be a date as YYYY-MM-DD' });
    }
    const meal = readMeal(c.req.query('meal'));
    const userId = c.var.user.id;
    const logged = await db
      .select()
      .from(entries)
      .where(and(eq(entries.userId, userId), eq(entries.day, day), eq(entries.meal, meal)))
      .orderBy(entries.position);
    const foods = logged.flatMap(listFoods);
    return c.json<LoggedFoodsResponse>({
      foods: (await updateFoods(db, userId, foods))(foods),
    });
  });

  app.put('/saved-meals/:id', async (c) => {
    const id = readId(c.req.param('id'));
    const body = await c.req.json<Partial<SaveSavedMealRequest> | null>().catch(() => null);
    const name = typeof body?.name === 'string' ? cleanName(body.name) : '';
    if (findNameProblem(name, FOOD_LIMITS.nameLength)) {
      throw new HTTPException(400, { message: 'The name is not valid' });
    }
    const sentYield = readYield(body);
    // The weight of one portion is checked below, once their number is known.
    const mostPortions = sentYield.portions ?? MAX_PORTIONS;
    const sent = readMealFoods(body?.foods, mostPortions);
    const revision = readId(body?.revision);
    const basedOn = body?.basedOn === null ? null : readId(body?.basedOn);
    const replaceable = [basedOn, revision, ...readAttempts(body?.attempts)];
    requireSameUser(c, body?.userId);
    const userId = c.var.user.id;

    const foods = (await updateFoods(db, userId, sent))(sent, mostPortions);
    const missing = sent.flatMap(({ foodId }, index) =>
      foodId !== null && foods[index].foodId === null ? foodId : [],
    );
    if (missing.length > 0) {
      const error = 'Some foods do not exist';
      return c.json<MissingFoodsResponse>({ error, missing: [...new Set(missing)] }, 424);
    }

    const saved = await db.transaction(async (transaction) => {
      // One save of a user at a time, so that several can't pass the limit or the revision together.
      await transaction
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .for('no key update');
      const own = and(eq(savedMeals.id, id), eq(savedMeals.userId, userId));
      const [stored] = await transaction
        .select({
          revision: savedMeals.revision,
          portions: savedMeals.portions,
          cookedGrams: savedMeals.cookedGrams,
        })
        .from(savedMeals)
        .where(own);
      // An earlier version of the app does not know what the saved meal makes.
      const { portions = stored?.portions ?? 1, cookedGrams = stored?.cookedGrams ?? null } =
        sentYield;
      if (isTooHeavy(addUpFoods(foods, { portions, cookedGrams }))) {
        throw new HTTPException(400, { message: 'A portion weighs too much' });
      }
      const values = {
        ...{ name, revision, portions, cookedGrams },
        foods: divideFoods(foods, portions),
      };
      if (stored) {
        if (!replaceable.includes(stored.revision)) {
          throw new HTTPException(412, { message: 'The saved meal was changed meanwhile' });
        }
        return transaction.update(savedMeals).set(values).where(own).returning();
      }
      if (basedOn !== null) {
        throw new HTTPException(404, { message: 'The saved meal does not exist' });
      }
      const count = await transaction.$count(savedMeals, eq(savedMeals.userId, userId));
      if (count >= MAX_SAVED_MEALS) {
        throw new HTTPException(422, { message: `A user can have ${MAX_SAVED_MEALS} saved meals` });
      }
      return transaction
        .insert(savedMeals)
        .values({ id, userId, ...values })
        .onConflictDoNothing()
        .returning();
    });
    if (saved.length === 0) {
      throw new HTTPException(409, { message: 'The ID is taken' });
    }
    return c.json<SavedMeal>(toSavedMeal(saved[0], foods));
  });

  // Also succeeds when there is no such saved meal, so that a repeated request does. Entries stay.
  app.delete('/saved-meals/:id', async (c) => {
    const id = readId(c.req.param('id'));
    requireSameUser(c, c.req.query('userId'));
    await db
      .delete(savedMeals)
      .where(and(eq(savedMeals.id, id), eq(savedMeals.userId, c.var.user.id)));
    return c.body(null, 204);
  });

  return app;
}

/**
 * Finds the saved meals of a user, with their foods as they are now.
 *
 * @param db - The database.
 * @param userId - The user.
 * @param ids - Only these, or all when left out.
 * @returns New ones first, then the ones that were logged last.
 */
export async function findSavedMeals(
  db: Database,
  userId: string,
  ids?: readonly string[],
): Promise<SavedMeal[]> {
  const lastLogged = sql`(
    SELECT max(${entries.position}) FROM ${entries}
    WHERE ${entries.savedMealId} = ${savedMeals.id}
  )`;
  const found = await db
    .select()
    .from(savedMeals)
    .where(and(eq(savedMeals.userId, userId), ids && inArray(savedMeals.id, [...ids])))
    .orderBy(sql`${lastLogged} DESC NULLS FIRST`, sql`lower(${savedMeals.name})`, savedMeals.id);
  const stored = found.map((row) => ({ row, foods: readWholeFoods(row.foods, row.portions) }));
  const update = await updateFoods(
    db,
    userId,
    stored.flatMap(({ foods }) => foods),
  );
  return stored.map(({ row, foods }) => toSavedMeal(row, update(foods, row.portions)));
}

function toSavedMeal(
  { id, name, revision, portions, cookedGrams }: typeof savedMeals.$inferSelect,
  foods: readonly SavedMealFood[],
): SavedMeal {
  return { id, name, revision, portions, cookedGrams, foods };
}
