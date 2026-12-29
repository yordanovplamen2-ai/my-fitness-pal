import { amountDecimals, gramsInAmount, maxAmount } from './amount';
import type { Amount, WeighedAmount } from './entry';
import type { Nutrients, Serving } from './food';
import type { FoodNames } from './food-names';
import {
  nutrientsForAmount,
  type NutrientTotals,
  roundTo,
  scaleNutrients,
  totalNutrients,
} from './nutrition';

/** How many saved meals a user can have, so that one user cannot fill the database. */
export const MAX_SAVED_MEALS = 100;

/** How many foods a saved meal can have. */
export const MAX_SAVED_MEAL_FOODS = 50;

/** How many portions a saved meal can make. */
export const MAX_PORTIONS = 100;

/** The name of the serving in which a saved meal is logged. */
export const PORTION = 'portion';

/** A food in a saved meal, with its nutrients per 100 g and its amount. */
export interface SavedMealFood extends FoodNames, Nutrients, WeighedAmount {
  /**
   * The food, which gives the name, the servings and the nutrients as they are now. It is `null` when
   * the user can't log it anymore. The rest is then as it was when the meal was saved.
   */
  readonly foodId: string | null;
  readonly servings: readonly Serving[];
}

/** What a saved meal makes. */
export interface SavedMealYield {
  /** A whole number from 1 to {@link MAX_PORTIONS}. */
  readonly portions: number;
  /** What all portions weigh together once they are cooked, or `null` when it was not entered. */
  readonly cookedGrams: number | null;
}

/** A list of foods that the user logs together. Only that user can see it. */
export interface SavedMeal extends SavedMealYield {
  readonly id: string;
  readonly name: string;
  /** Changes with each save. */
  readonly revision: string;
  /** The foods in all portions together. At least one. */
  readonly foods: readonly SavedMealFood[];
}

/** All portions of a saved meal together, to find what is in some of it. */
export interface WholeSavedMeal extends SavedMealYield {
  /** What the foods weigh together before cooking. */
  readonly grams: number;
  readonly nutrients: NutrientTotals;
}

/** An amount of a saved meal. */
export interface SavedMealAmount extends WeighedAmount {
  /** Which part of the whole saved meal it is. 1 is all of it. */
  readonly share: number;
}

/** The body of `GET /api/saved-meals`: new ones first, then the ones that were logged last. */
export interface SavedMealsResponse {
  readonly savedMeals: readonly SavedMeal[];
}

/**
 * The body of `GET /api/saved-meals/from-diary?day=<day>&meal=<meal>`: what the user logged to a meal,
 * to start a saved meal with. The foods of a logged saved meal are listed one by one.
 */
export interface LoggedFoodsResponse {
  readonly foods: readonly SavedMealFood[];
}

/**
 * The body of `PUT /api/saved-meals/<id>`, which is answered with the {@link SavedMeal}.
 *
 * It adds a saved meal or replaces all of it. The app chooses the ID of a new one. `DELETE` on the
 * same address, with `?userId=<userId>`, removes it.
 *
 * An earlier version of the app sends no {@link SavedMealYield}. It stays as it was then, and is one
 * portion for a new saved meal.
 *
 * The status of an error is 412 when it was changed elsewhere, 404 when it is gone, 422 above
 * {@link MAX_SAVED_MEALS}, and 424 with a {@link MissingFoodsResponse}.
 */
export interface SaveSavedMealRequest extends Partial<SavedMealYield> {
  /** The user who saves it. Another one can have signed in since, in another tab. */
  readonly userId: string;
  /** The revision that was edited, or `null` for a new saved meal. */
  readonly basedOn: string | null;
  /** As in `SaveMyFoodRequest`, like `attempts`. */
  readonly revision: string;
  readonly attempts: readonly string[];
  readonly name: string;
  /**
   * The foods with their amounts in all portions together. The rest of a food only counts without a
   * `foodId`. Otherwise it is read from the food.
   */
  readonly foods: readonly SavedMealFood[];
}

/** The answer when a saved meal was not stored, because the user can't log some foods anymore. */
export interface MissingFoodsResponse {
  readonly error: string;
  /** The IDs of these foods. They can be sent again without the ID, to keep them as they were. */
  readonly missing: readonly string[];
}

/**
 * Checks a number of portions that a saved meal makes.
 *
 * @param value - The number. Anything, such as part of a request.
 * @returns Whether it is possible.
 */
export function isPortions(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= MAX_PORTIONS;
}

/**
 * Adds up the foods of a saved meal, so that the nutrients are the same as when they are logged one
 * by one.
 *
 * @param foods - Its foods, in all portions together.
 * @param makes - What it makes. One portion without a cooked weight when left out.
 * @returns The whole saved meal.
 */
export function addUpFoods(
  foods: readonly SavedMealFood[],
  { portions, cookedGrams }: SavedMealYield = { portions: 1, cookedGrams: null },
): WholeSavedMeal {
  return {
    portions,
    cookedGrams,
    grams: roundTo(
      foods.reduce((sum, food) => sum + food.grams, 0),
      1,
    ),
    nutrients: totalNutrients(foods.map((food) => nutrientsForAmount(food, food.grams))),
  };
}

/**
 * Finds the servings of a saved meal.
 *
 * @param whole - The whole saved meal.
 * @returns One portion, with its cooked weight, or else the weight of its foods.
 */
export function servingsOfSavedMeal({
  portions,
  grams,
  cookedGrams,
}: WholeSavedMeal): readonly Serving[] {
  // Enough decimals for the same whole again. No portion weighs nothing, however many there are.
  return [{ name: PORTION, grams: Math.max(roundTo((cookedGrams ?? grams) / portions, 4), 0.1) }];
}

/**
 * Checks an amount of a saved meal and finds which part of it that is.
 *
 * @param whole - The whole saved meal.
 * @param amount - How many portions, or grams of the cooked weight. Anything, as in
 *   {@link gramsInAmount}.
 * @returns The amount. It is `null` when it is out of range, also when its foods weighed too much
 *   before cooking, or in grams without a cooked weight.
 */
export function takeAmount(
  whole: WholeSavedMeal,
  { amount, serving }: { readonly amount?: unknown; readonly serving?: unknown },
): SavedMealAmount | null {
  const grams = gramsInAmount(amount, serving, servingsOfSavedMeal(whole));
  if (grams === null || (serving === null && whole.cookedGrams === null)) {
    return null;
  }
  // It is a valid amount, because it has a weight.
  const valid = { amount: amount as number, serving: serving as string | null };
  const share = shareOf(whole, valid);
  return roundTo(whole.grams * share, 1) > maxAmount(null, []) ? null : { ...valid, grams, share };
}

/**
 * Finds which part of a saved meal an amount is, without checking it.
 *
 * @param whole - The whole saved meal.
 * @param amount - How many portions, or grams of the cooked weight.
 * @returns The part. 1 is all of it.
 */
export function shareOf(
  { portions, grams, cookedGrams }: WholeSavedMeal,
  { amount, serving }: Amount,
): number {
  return amount / (serving === null ? (cookedGrams ?? grams) : portions);
}

/**
 * Finds the largest amount of a saved meal that can be logged at once.
 *
 * @param whole - The whole saved meal.
 * @param serving - `PORTION`, or `null` for grams.
 * @returns The amount.
 */
export function maxSavedMealAmount(whole: WholeSavedMeal, serving: string | null): number {
  const factor = 10 ** amountDecimals(serving);
  const heaviest = Math.max(whole.grams, whole.cookedGrams ?? 0);
  const inGrams = maxAmount(null, []) / (heaviest * shareOf(whole, { amount: 1, serving }));
  // Without the errors of floating point, which could end just below the limit.
  const rounded = Math.floor(roundTo(inGrams * factor, 3)) / factor;
  return Math.min(maxAmount(serving, [{ name: PORTION, grams: 1 }]), rounded);
}

/**
 * Checks whether a saved meal is too heavy to be logged.
 *
 * @param whole - The whole saved meal.
 * @returns Whether one portion is above the largest amount.
 */
export function isTooHeavy(whole: WholeSavedMeal): boolean {
  return whole.grams > 0 && takeAmount(whole, { amount: 1, serving: PORTION }) === null;
}

/**
 * Finds the nutrients in a part of a saved meal.
 *
 * @param whole - The whole saved meal.
 * @param share - The part, as in {@link SavedMealAmount}. One portion when left out.
 * @returns The nutrients, with the ones that some foods don't know.
 */
export function nutrientsInShare(
  { portions, nutrients }: Pick<WholeSavedMeal, 'portions' | 'nutrients'>,
  share = 1 / portions,
): NutrientTotals {
  return { ...scaleNutrients(nutrients, share), incomplete: nutrients.incomplete };
}

/**
 * Multiplies the amounts of foods.
 *
 * @param foods - The foods.
 * @param factor - What to multiply them with.
 * @param portions - For how many portions the result is, as in {@link gramsInAmount}.
 * @returns The foods in servings as before, or in grams when their servings can't be divided exactly.
 */
export function multiplyFoods(
  foods: readonly SavedMealFood[],
  factor: number,
  portions = 1,
): readonly SavedMealFood[] {
  return foods.map((food) => {
    const amount = roundTo(food.amount * factor, 2);
    // No food disappears, however small its share is.
    const grams = Math.max(roundTo(food.grams * factor, 1), 0.1);
    const inServing = gramsInAmount(amount, food.serving, food.servings, portions);
    return food.serving !== null && inServing === grams
      ? { ...food, amount, grams }
      : { ...food, amount: grams, serving: null, grams };
  });
}

/**
 * Finds the foods in one portion, with so many decimals that {@link multiplyFoods} gets back the same
 * foods.
 *
 * @param foods - The foods in all portions.
 * @param portions - How many portions.
 * @returns The foods in one portion, to be stored and not to be shown.
 */
export function divideFoods(
  foods: readonly SavedMealFood[],
  portions: number,
): readonly SavedMealFood[] {
  return foods.map((food) => ({
    ...food,
    amount: roundTo(food.amount / portions, 6),
    grams: roundTo(food.grams / portions, 6),
  }));
}
