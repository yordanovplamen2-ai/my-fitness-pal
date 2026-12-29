import {
  cleanName,
  findNameProblem,
  gramsInAmount,
  isPortions,
  CALORIES_AND_MACROS,
  MAX_SAVED_MEAL_FOODS,
  type Nutrients,
  OPTIONAL_NUTRIENTS,
  roundTo,
  type SavedMealFood,
  type SavedMealYield,
  type Serving,
} from '@calorie-tracker/shared';
import { HTTPException } from 'hono/http-exception';
import { readId } from '../read-request';

/** Above what any food has in 100 g, because fat has about 900 kcal. */
const MAX_NUTRIENT = 1000;
/** Our own foods can have longer names than those that users add. */
const MAX_NAME_LENGTH = 300;
const MAX_SERVINGS = 100;
const MAX_SERVING_GRAMS = 10_000;
/** Fits the database. How much a portion can weigh is less. */
const MAX_COOKED_GRAMS = 500_000;

/**
 * Reads the foods of a saved meal that the app sent.
 *
 * @param value - The value from the request.
 * @param portions - How many portions the foods are for, which raises their limits.
 * @returns The foods. Of those with an ID, only the ID and the amount are to be trusted.
 * @throws HTTPException when there are none or too many, or one is not valid.
 */
export function readMealFoods(value: unknown, portions: number): SavedMealFood[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_SAVED_MEAL_FOODS) {
    throw new HTTPException(400, {
      message: `A saved meal needs 1 to ${MAX_SAVED_MEAL_FOODS} foods`,
    });
  }
  return value.map((food: Parameters<typeof readFood>[0]) => readFood(food, portions));
}

/**
 * Reads what a saved meal makes, as the app sent it.
 *
 * @param body - The request.
 * @returns The portions and the cooked weight. What an earlier version of the app did not send is
 *   `undefined`.
 * @throws HTTPException when one is not valid. Whether they fit the foods is not checked.
 */
export function readYield(
  body: Partial<Record<keyof SavedMealYield, unknown>> | null,
): Partial<SavedMealYield> {
  const { portions, cookedGrams } = body ?? {};
  if (portions !== undefined && !isPortions(portions)) {
    throw new HTTPException(400, { message: 'The number of portions is not valid' });
  }
  if (cookedGrams === undefined || cookedGrams === null) {
    return { portions, cookedGrams };
  }
  if (
    typeof cookedGrams !== 'number' ||
    !(cookedGrams > 0 && cookedGrams <= MAX_COOKED_GRAMS) ||
    roundTo(cookedGrams, 1) !== cookedGrams
  ) {
    throw new HTTPException(400, { message: 'The cooked weight is not valid' });
  }
  return { portions, cookedGrams };
}

function readFood(
  value: Partial<Record<keyof SavedMealFood, unknown>> | null,
  portions: number,
): SavedMealFood {
  const name = typeof value?.name === 'string' ? cleanName(value.name) : '';
  if (!value || findNameProblem(name, MAX_NAME_LENGTH)) {
    throw invalid();
  }
  const servings = readServings(value.servings);
  const { amount, serving } = value;
  const grams = gramsInAmount(amount, serving, servings, portions);
  if (grams === null) {
    throw invalid();
  }
  const foodId = value.foodId === null ? null : readId(value.foodId);
  const nameBg = value.nameBg == null ? null : readShownText(value.nameBg);
  return {
    foodId,
    name,
    nameBg,
    // Without an ID they are stored as sent, so only the one in use, to keep the food small.
    servings: foodId ? servings : servings.filter((one) => one.name === serving).slice(0, 1),
    // It has such an amount, because it has a weight.
    amount: amount as number,
    serving: serving as string | null,
    grams,
    ...readNutrients(value),
  };
}

function readServings(value: unknown): Serving[] {
  if (!Array.isArray(value) || value.length > MAX_SERVINGS) {
    throw invalid();
  }
  return (value as (Partial<Record<keyof Serving, unknown>> | null)[]).map((serving) => {
    const { name, grams, bg } = serving ?? {};
    if (
      typeof name !== 'string' ||
      findNameProblem(name, MAX_NAME_LENGTH) ||
      typeof grams !== 'number' ||
      !(grams > 0 && grams <= MAX_SERVING_GRAMS)
    ) {
      throw invalid();
    }
    if (bg === undefined) {
      return { name, grams };
    }
    const { one, many } = (bg ?? {}) as Record<string, unknown>;
    return { name, grams, bg: { one: readShownText(one), many: readShownText(many) } };
  });
}

/** Reads another text that is only shown, in place of a name. */
function readShownText(value: unknown): string {
  const text = typeof value === 'string' ? cleanName(value) : '';
  if (findNameProblem(text, MAX_NAME_LENGTH)) {
    throw invalid();
  }
  return text;
}

function readNutrients(value: Partial<Record<keyof Nutrients, unknown>>): Nutrients {
  const read = (name: keyof Nutrients) => {
    const amount = value[name];
    if (typeof amount !== 'number' || !(amount >= 0 && amount <= MAX_NUTRIENT)) {
      throw invalid();
    }
    return [name, roundTo(amount, 3)] as const;
  };
  return Object.fromEntries([
    ...CALORIES_AND_MACROS.map(read),
    ...OPTIONAL_NUTRIENTS.map((name) =>
      value[name] === null ? ([name, null] as const) : read(name),
    ),
  ]) as unknown as Nutrients;
}

function invalid(): HTTPException {
  return new HTTPException(400, { message: 'A food or its amount is not valid' });
}
