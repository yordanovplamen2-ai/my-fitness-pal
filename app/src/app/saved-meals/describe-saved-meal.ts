import {
  addUpFoods,
  nutrientsInShare,
  roundNutrient,
  type SavedMeal,
} from '@calorie-tracker/shared';
import type { FoodTexts } from '../core/food-texts';

/**
 * Writes what a list shows of a saved meal.
 *
 * @param savedMeal - The saved meal.
 * @param texts - Finds the names to show.
 * @returns Its name, the names of its foods, the portions it makes and the calories in one of them.
 */
export function describeSavedMeal(savedMeal: SavedMeal, texts: FoodTexts) {
  const { id, foods, portions } = savedMeal;
  const { calories } = nutrientsInShare(addUpFoods(foods, savedMeal));
  return {
    id,
    name: texts.name(savedMeal),
    foods: foods.map((food) => texts.name(food)),
    portions,
    calories: roundNutrient('calories', calories),
  };
}

/**
 * Checks whether a saved meal uses the extra in its form, so that it can be logged in several ways.
 *
 * @param savedMeal - The saved meal, or `null` for a new one.
 * @returns Whether it makes several portions or has a cooked weight.
 */
export function usesExtra(savedMeal: SavedMeal | null): boolean {
  return savedMeal !== null && (savedMeal.portions > 1 || savedMeal.cookedGrams !== null);
}
