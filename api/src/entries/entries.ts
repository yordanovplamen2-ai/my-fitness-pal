import {
  addUpFoods,
  type Amount,
  canBeLogged,
  type ChangeEntryFoodsRequest,
  type ChangeEntryRequest,
  divideFoods,
  type EntriesResponse,
  type Entry,
  type EntryFoodsResponse,
  gramsInAmount,
  isDay,
  isTooHeavy,
  MAX_SAVE_ATTEMPTS,
  multiplyFoods,
  type NamedAmount,
  nutrientsForAmount,
  nutrientsInShare,
  nutrientsPer100g,
  type RestoreEntryRequest,
  roundTo,
  type SavedMealAmount,
  type SaveEntryRequest,
  type Serving,
  servingsOfAmount,
  servingsOfSavedMeal,
  takeAmount,
  type WholeSavedMeal,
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
import { readLoggedSavedMeal, readWholeFoods, updateFoods } from '../saved-meals/meal-foods';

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
        savedMealPortions: null,
        savedMealCookedGrams: null,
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
    const changed = await db.transaction(async (transaction) => {
      // Waits for a change of its foods, whose nutrients count.
      const [row] = await transaction.select().from(entries).where(own).for('update');
      if (!row) {
        throw entryMissing();
      }
      const values = changeAmount(row, { amount, serving });
      const [stored] = await transaction
        .update(entries)
        .set({ meal: knownMeal, ...values })
        .where(own)
        .returning();
      return stored;
    });
    return c.json<Entry>(toEntry(changed));
  });

  app.get('/entries/:id/foods', async (c) => {
    const id = readId(c.req.param('id'));
    const [row] = await db
      .select()
      .from(entries)
      .where(and(eq(entries.id, id), eq(entries.userId, c.var.user.id)));
    const logged = row && readLoggedSavedMeal(row);
    if (!logged) {
      throw entryMissing();
    }
    const foods = multiplyFoods(logged.foods, logged.share);
    return c.json<EntryFoodsResponse>({ entry: toEntry(row), foods });
  });

  // Reads neither the saved meal nor its foods, like a change of the amount.
  app.put('/entries/:id/foods', async (c) => {
    const id = readId(c.req.param('id'));
    const body = await c.req.json<Partial<ChangeEntryFoodsRequest> | null>().catch(() => null);
    const { basedOn, amounts, attempts } = readFoodChange(body);
    requireSameUser(c, body?.userId);
    const own = and(eq(entries.id, id), eq(entries.userId, c.var.user.id));
    const changed = await db.transaction(async (transaction) => {
      const [row] = await transaction.select().from(entries).where(own).for('update');
      const logged = row && readLoggedSavedMeal(row);
      if (!logged) {
        throw entryMissing();
      }
      const eaten = multiplyFoods(logged.foods, logged.share);
      // Nothing to change, or a repeated request.
      if (isResultOf(eaten, basedOn, amounts)) {
        return row;
      }
      const before = [basedOn, ...attempts].find((earlier) => isResultOf(eaten, basedOn, earlier));
      if (!before || amounts.some((amount, index) => amount && !before[index])) {
        throw new HTTPException(412, { message: 'The entry was changed meanwhile' });
      }
      const wanted = amounts.filter((_, index) => before[index]);
      const foods = eaten.flatMap((food, index) => {
        const amount = wanted[index];
        return amount
          ? { ...food, ...readAmount(amount.amount, amount.serving, food.servings) }
          : [];
      });
      // From now on, what was eaten is the whole. So the nutrients are the sum of these foods.
      const portions = roundTo(logged.share * logged.whole.portions, 6);
      const cookedGrams = logged.whole.cookedGrams === null ? null : row.grams;
      const whole = addUpFoods(foods, { portions, cookedGrams });
      const [stored] = await transaction
        .update(entries)
        .set({
          savedMealFoods: divideFoods(foods, portions),
          savedMealPortions: portions,
          savedMealCookedGrams: cookedGrams,
          ...describeAmount(whole, readSavedMealAmount(whole, logged.amount)),
        })
        .where(own)
        .returning();
      return stored;
    });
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
  Pick<
    EntryRow,
    'foodId' | 'savedMealId' | 'savedMealFoods' | 'savedMealPortions' | 'savedMealCookedGrams'
  >;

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
  const { name, portions, cookedGrams } = savedMeal;
  const stored = readWholeFoods(savedMeal.foods, portions);
  const now = (await updateFoods(db, userId, stored))(stored, portions);
  const whole = addUpFoods(now, { portions, cookedGrams });
  if (isTooHeavy(whole)) {
    throw new HTTPException(422, { message: 'The saved meal weighs too much now' });
  }
  return {
    foodId: null,
    savedMealId: id,
    savedMealFoods: divideFoods(now, portions),
    savedMealPortions: portions,
    savedMealCookedGrams: cookedGrams,
    name,
    ...describeAmount(whole, readSavedMealAmount(whole, { amount, serving })),
  };
}

/** Finds the columns of an entry that change with its amount. The food is not read. */
function changeAmount(row: EntryRow, { amount, serving }: Partial<Amount>) {
  const logged = readLoggedSavedMeal(row);
  if (logged) {
    return describeAmount(logged.whole, readSavedMealAmount(logged.whole, { amount, serving }));
  }
  const servings = servingsOfAmount(row, row.servings);
  const eaten = readAmount(amount, serving, servings);
  const nutrients = nutrientsForAmount(nutrientsPer100g(row, row.grams), eaten.grams);
  return { ...eaten, servings, ...nutrients };
}

function describeAmount(whole: WholeSavedMeal, { amount, serving, grams, share }: SavedMealAmount) {
  const servings = servingsOfSavedMeal(whole);
  return { amount, serving, grams, servings, ...nutrientsInShare(whole, share) };
}

/** Leaves out what only the database needs. */
function toEntry(row: EntryRow): Entry {
  const { id, meal, foodId, savedMealId, name, amount, serving, grams } = row;
  const { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt } = row;
  const nutrients = { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt };
  const shown = { id, meal, foodId, savedMealId, name, grams };
  const logged = readLoggedSavedMeal(row);
  if (!logged) {
    const servings = servingsOfAmount(row, row.servings);
    return { ...shown, isSavedMeal: false, whole: null, amount, serving, servings, nutrients };
  }
  const { whole } = logged;
  return {
    ...{ ...shown, isSavedMeal: true, whole, ...logged.amount },
    servings: servingsOfSavedMeal(whole),
    nutrients: { ...nutrients, incomplete: whole.nutrients.incomplete },
  };
}

/** Refuses grams without a cooked weight, because the foods can weigh something else once cooked. */
function readSavedMealAmount(whole: WholeSavedMeal, amount: Partial<Amount>): SavedMealAmount {
  const eaten = takeAmount(whole, amount);
  if (!eaten) {
    throw new HTTPException(400, {
      message: 'The amount is out of range, or in grams without a cooked weight',
    });
  }
  return eaten;
}

/** Reads the form of the request. Whether the amounts are possible depends on the foods. */
function readFoodChange(
  body: Partial<ChangeEntryFoodsRequest> | null,
): Omit<ChangeEntryFoodsRequest, 'userId'> {
  const { basedOn, amounts, attempts } = body ?? {};
  const isAmounts = (value: unknown): value is (Amount | null)[] =>
    Array.isArray(value) &&
    value.length === basedOn?.length &&
    value.every((amount: unknown) => typeof amount === 'object');
  if (
    !isAmounts(basedOn) ||
    basedOn.includes(null) ||
    !isAmounts(amounts) ||
    amounts.every((amount) => amount === null) ||
    !Array.isArray(attempts) ||
    attempts.length > MAX_SAVE_ATTEMPTS ||
    !attempts.every(isAmounts)
  ) {
    throw new HTTPException(400, { message: 'The foods are not valid' });
  }
  return { basedOn: basedOn, amounts, attempts };
}

/** Checks whether foods are what a change of the amounts led to. */
function isResultOf(
  foods: readonly NamedAmount[],
  basedOn: readonly NamedAmount[],
  amounts: readonly (Amount | null)[],
): boolean {
  const result = basedOn.flatMap(({ name }, index) => {
    const amount = amounts[index];
    return amount ? { name, amount: amount.amount, serving: amount.serving } : [];
  });
  return (
    foods.length === result.length &&
    foods.every(
      ({ name, amount, serving }, index) =>
        name === result[index].name &&
        amount === result[index].amount &&
        serving === result[index].serving,
    )
  );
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
