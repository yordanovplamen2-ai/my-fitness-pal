import {
  type DescribedPart,
  type DescribedUnit,
  type DescribeFoodsRequest,
  type DescribeFoodsResponse,
  isDescriptionLanguage,
  isSameName,
  type LastAmountResponse,
  listPossibleNames,
  MAX_DESCRIBED_FOODS,
  MAX_DESCRIPTION_LENGTH,
  parseDescription,
  readName,
  type ReadName,
  VOLUME_UNITS,
} from '@calorie-tracker/shared';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { savedMeals } from '../db/schema';
import { readId } from '../read-request';
import { findSavedMeals } from '../saved-meals/saved-meals';
import { findBestFoods } from './foods';
import { findKnownNames } from './known-names';
import { findLastAmounts } from './logged-foods';

/**
 * Builds the endpoints that read a description of foods. They need a session and consent, and store
 * nothing.
 *
 * @param db - The database.
 * @returns The endpoints, relative to `/api`.
 */
export function createDescribeRoutes(db: Database) {
  const app = new Hono<UserEnv>();

  app.post('/foods/describe', async (c) => {
    const body = await c.req.json<Partial<DescribeFoodsRequest> | null>().catch(() => null);
    const { text, language } = body ?? {};
    if (typeof text !== 'string' || text.length > MAX_DESCRIPTION_LENGTH) {
      throw new HTTPException(400, {
        message: `The text must have at most ${MAX_DESCRIPTION_LENGTH} characters`,
      });
    }
    if (!isDescriptionLanguage(language)) {
      throw new HTTPException(400, { message: 'The language is unknown' });
    }
    const userId = c.var.user.id;
    const rows = await db
      .select({ id: savedMeals.id, name: savedMeals.name, cookedGrams: savedMeals.cookedGrams })
      .from(savedMeals)
      .where(eq(savedMeals.userId, userId));
    // Read once, because there can be many.
    const ownMeals = rows.map((meal) => ({ ...meal, name: readName(meal.name) }));
    const possible = listPossibleNames(text, language);
    const known = new Set([
      ...(await findKnownNames(db, userId, possible)),
      ...possible.filter((name) => {
        const read = readName(name);
        return ownMeals.some((meal) => isSameName(read, meal.name));
      }),
    ]);
    const all = parseDescription(text, language, (name) => known.has(name));
    const parts = all.slice(0, MAX_DESCRIBED_FOODS);

    const mealIds = parts.map(
      (part) => ownMeals.find((meal) => isSavedMeal(part, meal))?.id ?? null,
    );
    const wantedMeals = mealIds.filter((id) => id !== null);
    const meals = wantedMeals.length > 0 ? await findSavedMeals(db, userId, wantedMeals) : [];
    const foods = await findBestFoods(
      db,
      userId,
      parts.map(({ name, amount }, index) => ({
        name: mealIds[index] === null ? name : '',
        serving: amount && describeServing(amount.unit),
      })),
    );
    const withoutAmount = foods.flatMap((food, index) =>
      food && !parts[index].amount ? food.id : [],
    );
    const lastAmounts = await findLastAmounts(db, userId, withoutAmount);
    return c.json<DescribeFoodsResponse>({
      parts: all.map((part, index) => {
        const food = foods.at(index) ?? null;
        const savedMeal = meals.find(({ id }) => id === mealIds.at(index)) ?? null;
        const state = index >= parts.length ? 'skipped' : food || savedMeal ? 'found' : 'unknown';
        const lastAmount = food && !part.amount ? (lastAmounts.get(food.id) ?? null) : null;
        return { ...part, state, food, savedMeal, lastAmount };
      }),
    });
  });

  app.get('/foods/:id/last-amount', async (c) => {
    const id = readId(c.req.param('id'));
    const amounts = await findLastAmounts(db, c.var.user.id, [id]);
    return c.json<LastAmountResponse>({ lastAmount: amounts.get(id) ?? null });
  });

  return app;
}

/** Writes a regular expression for the servings that fit a unit, or `null` when it needs none. */
function describeServing(unit: DescribedUnit): string | null {
  if (unit === null) {
    return '';
  }
  if (unit === 'g') {
    return null;
  }
  // The weight of a volume can come from another one.
  return VOLUME_UNITS.includes(unit) ? `\\m(${VOLUME_UNITS.join('|')})` : `\\m${unit}`;
}

/** Checks that a part names a saved meal, in an amount that it can be logged with. */
function isSavedMeal(
  { name, amount }: DescribedPart,
  meal: { readonly name: ReadName; readonly cookedGrams: number | null },
): boolean {
  const unit = amount?.unit ?? null;
  return (
    (unit === null || (unit === 'g' && meal.cookedGrams !== null)) &&
    isSameName(readName(name), meal.name)
  );
}
