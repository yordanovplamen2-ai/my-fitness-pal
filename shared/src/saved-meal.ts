import { gramsInAmount } from './amount';
import type { WeighedAmount } from './entry';
import type { Nutrients, Serving } from './food';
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

/** The name of the serving in which a saved meal is logged. */
export const PORTION = 'portion';

/** A food in a saved meal, with its nutrients per 100 g and its amount. */
export interface SavedMealFood extends Nutrients, WeighedAmount {
  /**
   * The food, which gives the name, the servings and the nutrients as they are now. It is `null` when
   * the user can't log it anymore. The rest is then as it was when the meal was saved.
   */
  readonly foodId: string | null;
  readonly name: string;
  readonly servings: readonly Serving[];
}

/** A list of foods that the user logs together. Only that user can see it. */
export interface SavedMeal {
  readonly id: string;
  readonly name: string;
  /** Changes with each save. */
  readonly revision: string;
  /** At least one. */
  readonly foods: readonly SavedMealFood[];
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
 * The status of an error is 412 when it was changed elsewhere, 404 when it is gone, 422 above
 * {@link MAX_SAVED_MEALS}, and 424 with a {@link MissingFoodsResponse}.
 */
export interface SaveSavedMealRequest {
  /** The user who saves it. Another one can have signed in since, in another tab. */
  readonly userId: string;
  /** The revision that was edited, or `null` for a new saved meal. */
  readonly basedOn: string | null;
  /** As in `SaveMyFoodRequest`, like `attempts`. */
  readonly revision: string;
  readonly attempts: readonly string[];
  readonly name: string;
  /**
   * The foods with their amounts. The rest of a food only counts without a `foodId`. Otherwise it is
   * read from the food.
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
 * Finds the servings of a saved meal.
 *
 * @param foods - Its foods.
 * @returns One portion, with the weight of all foods.
 */
export function servingsOfSavedMeal(foods: readonly WeighedAmount[]): readonly Serving[] {
  const grams = foods.reduce((sum, food) => sum + food.grams, 0);
  return [{ name: PORTION, grams: roundTo(grams, 1) }];
}

/**
 * Checks whether the foods together are too heavy to be logged at once.
 *
 * @param foods - The foods of a saved meal.
 * @returns Whether one portion is above the largest amount.
 */
export function isTooHeavy(foods: readonly WeighedAmount[]): boolean {
  return foods.length > 0 && gramsInAmount(1, PORTION, servingsOfSavedMeal(foods)) === null;
}

/**
 * Adds up the nutrients of a saved meal, so that they are the same as when its foods are logged one
 * by one.
 *
 * @param foods - Its foods.
 * @param portions - How many portions.
 * @returns The nutrients, with the ones that some foods don't know.
 */
export function nutrientsInSavedMeal(
  foods: readonly SavedMealFood[],
  portions = 1,
): NutrientTotals {
  const total = totalNutrients(foods.map((food) => nutrientsForAmount(food, food.grams)));
  return { ...scaleNutrients(total, portions), incomplete: total.incomplete };
}

/**
 * Lists the foods in a number of portions.
 *
 * @param foods - The foods of one portion.
 * @param portions - How many portions.
 * @returns The foods in servings as before, or in grams when their servings can't be divided exactly.
 */
export function multiplyFoods(
  foods: readonly SavedMealFood[],
  portions: number,
): readonly SavedMealFood[] {
  return foods.map((food) => {
    const amount = roundTo(food.amount * portions, 2);
    // No food disappears, however small its share is.
    const grams = Math.max(roundTo(food.grams * portions, 1), 0.1);
    return food.serving !== null && gramsInAmount(amount, food.serving, food.servings) === grams
      ? { ...food, amount, grams }
      : { ...food, amount: grams, serving: null, grams };
  });
}
