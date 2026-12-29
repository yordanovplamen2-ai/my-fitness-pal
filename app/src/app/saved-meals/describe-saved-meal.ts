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
    portions,
    calories: roundNutrient('calories', calories).toLocaleString(),
  };
}
