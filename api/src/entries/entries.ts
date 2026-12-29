import {
  type Amount,
  canBeLogged,
  type ChangeEntryRequest,
  type EntriesResponse,
  type Entry,
  gramsInAmount,
  isDay,
  isTooHeavy,
  type Nutrients,
  nutrientsForAmount,
  nutrientsInSavedMeal,
  nutrientsPer100g,
  PORTION,
  type RestoreEntryRequest,
  type SavedMealFood,
  type SaveEntryRequest,
  type Serving,
  servingsOfAmount,
  servingsOfSavedMeal,
} from '@calorie-tracker/shared';
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { requireSameUser, type UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { entries, foods, removedEntries, savedMeals } from '../db/schema';
import type { Usda } from '../foods/usda';
import { fetchMissingFood, saveUsdaFood } from '../foods/save-usda-food';
import { isForEveryone, isVisibleTo } from '../foods/visible-foods';
import { readId, readMeal } from '../read-request';
import { readPortions, updateFoods } from '../saved-meals/meal-foods';

/** The largest `integer` in PostgreSQL. */
const MAX_INTEGER = 2 ** 31 - 1;

/**
 * Builds the endpoints for the user's diary. They need a session and consent.
 *
 * @param db - The database.
 * @param usda - USDA, or `undefined` without a key.
 * @returns The endpoints, relative to `/api`.
 */
export function createEntriesRoutes(db: Database, usda: Usda | undefined) {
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
    const { userId: shownUserId, day, meal, foodId, usdaId, savedMealId } = body ?? {};
    const { amount, serving } = body ?? {};
    if (!isDay(day) || !canBeLogged(day, new Date())) {
      throw new HTTPException(400, { message: 'The day must be within a year of today' });
    }
    const knownMeal = readMeal(meal);
    if (savedMealId !== undefined) {
      const wantedId = readId(savedMealId);
      requireSameUser(c, shownUserId);
      const eaten = await readSavedMeal(db, c.var.user.id, wantedId, { amount, serving });
      const values = { day, meal: knownMeal, ...eaten };
      return c.json<Entry>(toEntry(await saveEntry(db, id, c.var.user.id, values)));
    }
    const wantedFood =
      usdaId === undefined
        ? and(eq(foods.id, readId(foodId)), isVisibleTo(c.var.user.id))
        : and(eq(foods.usdaId, readUsdaId(usdaId)), isForEveryone);
    requireSameUser(c, shownUserId);
    const userId = c.var.user.id;
    const newFood = usdaId && (await fetchMissingFood(db, usda, userId, usdaId));
    const save = async (database: Pick<Database, 'insert' | 'select'>) => {
      if (newFood) {
        await saveUsdaFood(database, newFood);
      }
      const [food] = await database.select().from(foods).where(wantedFood);
      if (!food) {
        throw new HTTPException(404, { message: 'The food does not exist' });
      }
      const eaten = readAmount(amount, serving, food.servings);
      return saveEntry(database, id, userId, {
        day,
        meal: knownMeal,
        foodId: food.id,
        savedMealId: null,
        savedMealFoods: null,
        name: food.name,
        ...eaten,
        servings: food.servings,
        ...nutrientsForAmount(food, eaten.grams),
      });
    };
    // Together, so that a refused entry does not leave a food behind.
    const saved = newFood ? await db.transaction(save) : await save(db);
    return c.json<Entry>(toEntry(saved));
  });

  // Never reads the food, because it can have changed or be gone (ADR-0004).
  app.patch('/entries/:id', async (c) => {
    const id = readId(c.req.param('id'));
    const body = await c.req.json<Partial<ChangeEntryRequest> | null>().catch(() => null);
    const { userId: shownUserId, meal, amount, serving } = body ?? {};
    const knownMeal = readMeal(meal);
    requireSameUser(c, shownUserId);
    const own = and(eq(entries.id, id), eq(entries.userId, c.var.user.id));
    const [row] = await db.select().from(entries).where(own);
    if (!row) {
      throw entryMissing();
    }
    const entry = toEntry(row);
    const eaten = readAmount(amount, serving, entry.servings);
    const nutrients = row.savedMealFoods
      ? nutrientsInPortions(row.savedMealFoods, eaten)
      : nutrientsForAmount(nutrientsPer100g(entry.nutrients, entry.grams), eaten.grams);
    const [changed] = await db
      .update(entries)
      .set({ meal: knownMeal, ...eaten, servings: entry.servings, ...nutrients })
      .where(own)
      .returning();
    if (!changed) {
      throw entryMissing();
    }
    return c.json<Entry>(toEntry(changed));
  });

  // Also succeeds when there is no such entry, so that a repeated request does.
  app.delete('/entries/:id', async (c) => {
    const id = readId(c.req.param('id'));
    requireSameUser(c, c.req.query('userId'));
    await db.transaction(async (transaction) => {
      const [removed] = await transaction
        .delete(entries)
        .where(and(eq(entries.id, id), eq(entries.userId, c.var.user.id)))
        .returning();
      if (removed) {
        await transaction
          .insert(removedEntries)
          .values(removed)
          .onConflictDoUpdate({ target: removedEntries.userId, set: removed });
      }
    });
    return c.body(null, 204);
  });

  // Also succeeds when the entry is already back, so that a repeated request does.
  app.post('/entries/:id/restore', async (c) => {
    const id = readId(c.req.param('id'));
    const body = await c.req.json<Partial<RestoreEntryRequest> | null>().catch(() => null);
    requireSameUser(c, body?.userId);
    const userId = c.var.user.id;
    const restored = await db.transaction(async (transaction) => {
      const [removed] = await transaction
        .delete(removedEntries)
        .where(and(eq(removedEntries.id, id), eq(removedEntries.userId, userId)))
        .returning();
      if (removed) {
        // Keeps the position, and with it the place among the other entries.
        await transaction
          .insert(entries)
          .overridingSystemValue()
          .values(removed)
          .onConflictDoNothing();
      }
      const [entry] = await transaction
        .select()
        .from(entries)
        .where(and(eq(entries.id, id), eq(entries.userId, userId)));
      return entry;
    });
    if (!restored) {
      throw entryMissing();
    }
    return c.json<Entry>(toEntry(restored));
  });

  return app;
}

type EntryRow = typeof entries.$inferSelect;
type NewEntry = Omit<typeof entries.$inferInsert, 'id' | 'userId' | 'copyId'> &
  // Named, so that an entry that replaces another keeps nothing of it.
  Pick<EntryRow, 'foodId' | 'savedMealId' | 'savedMealFoods'>;

/** Adds an entry, or replaces the user's own with the same ID. */
async function saveEntry(
  database: Pick<Database, 'insert'>,
  id: string,
  userId: string,
  values: NewEntry,
): Promise<EntryRow> {
  const [entry] = await database
    .insert(entries)
    .values({ id, userId, ...values })
    .onConflictDoUpdate({
      target: entries.id,
      set: values,
      setWhere: eq(entries.userId, userId),
    })
    .returning();
  if (!entry) {
    throw new HTTPException(409, { message: 'The ID is taken' });
  }
  return entry;
}

/** Reads one of the user's saved meals, with its foods as they are now, for an entry. */
async function readSavedMeal(
  db: Database,
  userId: string,
  id: string,
  { amount, serving }: Partial<Amount>,
) {
  const [savedMeal] = await db
    .select()
    .from(savedMeals)
    .where(and(eq(savedMeals.id, id), eq(savedMeals.userId, userId)));
  if (!savedMeal) {
    throw new HTTPException(404, { message: 'The saved meal does not exist' });
  }
  const savedMealFoods = savedMeal.foods.map(await updateFoods(db, userId, savedMeal.foods));
  if (isTooHeavy(savedMealFoods)) {
    throw new HTTPException(422, { message: 'The saved meal weighs too much now' });
  }
  const servings = servingsOfSavedMeal(savedMealFoods);
  const eaten = readAmount(amount, serving, servings);
  return {
    foodId: null,
    savedMealId: id,
    savedMealFoods,
    name: savedMeal.name,
    ...eaten,
    servings,
    ...nutrientsInPortions(savedMealFoods, eaten),
  };
}

/** Refuses grams, because the foods can weigh something else once they are cooked. */
function nutrientsInPortions(
  foods: readonly SavedMealFood[],
  { amount, serving }: Amount,
): Nutrients {
  if (serving === null) {
    throw new HTTPException(400, { message: 'A saved meal is logged in portions' });
  }
  return nutrientsInSavedMeal(foods, amount);
}

/** Leaves out what only the database needs. */
function toEntry(row: EntryRow): Entry {
  const { id, meal, foodId, savedMealId, savedMealFoods, name, grams } = row;
  const { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt } = row;
  const known = { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt };
  const nutrients = savedMealFoods
    ? { ...known, incomplete: nutrientsInSavedMeal(savedMealFoods).incomplete }
    : known;
  const { amount, serving } = savedMealFoods
    ? { amount: readPortions(row, savedMealFoods), serving: PORTION }
    : row;
  const servings = savedMealFoods
    ? servingsOfSavedMeal(savedMealFoods)
    : servingsOfAmount(row, row.servings);
  const isSavedMeal = savedMealFoods !== null;
  const source = { foodId, savedMealId, isSavedMeal };
  return { id, meal, ...source, name, amount, serving, grams, servings, nutrients };
}

function readAmount(
  amount: number | undefined,
  serving: string | null | undefined,
  servings: readonly Serving[],
): Amount & { grams: number } {
  const grams = gramsInAmount(amount, serving, servings);
  if (grams === null || amount === undefined || serving === undefined) {
    throw new HTTPException(400, {
      message: 'The amount is out of range or has no such serving',
    });
  }
  return { amount, serving, grams };
}

function readUsdaId(value: unknown): number {
  if (!Number.isInteger(value) || !(Number(value) > 0 && Number(value) <= MAX_INTEGER)) {
    throw new HTTPException(400, { message: 'A USDA ID must be a positive integer' });
  }
  return Number(value);
}

function entryMissing(): HTTPException {
  return new HTTPException(404, { message: 'The entry does not exist' });
}
