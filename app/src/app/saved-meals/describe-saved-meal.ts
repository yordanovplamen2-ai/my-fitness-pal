import { nutrientsInSavedMeal, roundNutrient, type SavedMeal } from '@calorie-tracker/shared';

/**
 * Writes what a list shows of a saved meal.
 *
 * @param savedMeal - The saved meal.
 * @returns Its name, the names of its foods and the calories in one portion.
 */
export function describeSavedMeal({ id, name, foods }: SavedMeal) {
  const { calories } = nutrientsInSavedMeal(foods);
  return {
    id,
    name,
    foods: foods.map((food) => food.name).join(', '),
    calories: roundNutrient('calories', calories).toLocaleString(),
  };
}
