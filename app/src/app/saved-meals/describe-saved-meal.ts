import {
  addUpFoods,
  nutrientsInShare,
  roundNutrient,
  type SavedMeal,
} from '@calorie-tracker/shared';

/**
 * Writes what a list shows of a saved meal.
 *
 * @param savedMeal - The saved meal.
 * @returns Its name, the names of its foods, the portions it makes and the calories in one of them.
 */
export function describeSavedMeal(savedMeal: SavedMeal) {
  const { id, name, foods, portions } = savedMeal;
  const { calories } = nutrientsInShare(addUpFoods(foods, savedMeal));
  return {
    id,
    name,
    foods: foods.map((food) => food.name).join(', '),
    /** The key of the text about its foods. */
    text: portions > 1 ? 'savedMeals.onePortion' : 'savedMeals.foods',
    portions,
    calories: roundNutrient('calories', calories).toLocaleString(),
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
