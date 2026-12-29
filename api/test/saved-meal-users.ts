import { randomUUID } from 'node:crypto';
import type {
  Entry,
  LoggedFoodsResponse,
  MyFood,
  SavedMeal,
  SavedMealFood,
  SavedMealsResponse,
} from '@calorie-tracker/shared';
import { expect } from 'vitest';
import { DAY, type User } from './food-users';

export const AYRAN = {
  ...{ name: 'Ayran', calories: 35, protein: 1.7, carbs: 2.5, fat: 2 },
  ...{ fibre: null, sugar: 2.5, saturatedFat: null, salt: 0.5, servings: [] },
};
/** A food as the app sends it. */
export function pick(
  { id, name, servings, ...food }: MyFood,
  amount = 2,
  serving: string | null = 'slice',
): SavedMealFood {
  const { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt } = food;
  const nutrients = { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt };
  const grams = amount * (servings.find((other) => other.name === serving)?.grams ?? 1);
  return { foodId: id, name, nameBg: null, servings, ...nutrients, amount, serving, grams };
}

export function save(
  user: User,
  mealFoods: readonly object[],
  changes: object = {},
  id: string = randomUUID(),
): Promise<Response> {
  return user.send('PUT', `/api/saved-meals/${id}`, {
    userId: user.userId,
    basedOn: null,
    revision: randomUUID(),
    attempts: [],
    name: 'Breakfast',
    foods: mealFoods,
    ...changes,
  });
}

export async function create(user: User, mealFoods: readonly object[], changes?: object) {
  const response = await save(user, mealFoods, changes);
  expect(response.status).toBe(200);
  return (await response.json()) as SavedMeal;
}

export async function list(user: User): Promise<readonly SavedMeal[]> {
  const response = await user.send('GET', '/api/saved-meals');
  expect(response.status).toBe(200);
  return ((await response.json()) as SavedMealsResponse).savedMeals;
}

export function logMeal(
  user: User,
  savedMealId: string,
  changes: object = {},
  id: string = randomUUID(),
) {
  return user.send('PUT', `/api/entries/${id}`, {
    ...{ userId: user.userId, day: DAY, meal: 'breakfast', savedMealId },
    ...{ amount: 1, serving: 'portion', ...changes },
  });
}

export async function logged(user: User, savedMealId: string, changes?: object): Promise<Entry> {
  const response = await logMeal(user, savedMealId, changes);
  expect(response.status).toBe(200);
  return (await response.json()) as Entry;
}

export function change(user: User, id: string, changes: object) {
  return user.send('PATCH', `/api/entries/${id}`, {
    ...{ userId: user.userId, meal: 'breakfast', amount: 1, serving: 'portion', ...changes },
  });
}

export async function readFromDiary(user: User, meal = 'breakfast', day = DAY) {
  const response = await user.send('GET', `/api/saved-meals/from-diary?day=${day}&meal=${meal}`);
  expect(response.status).toBe(200);
  return ((await response.json()) as LoggedFoodsResponse).foods;
}

export function removeMeal(user: User, id: string, userId = user.userId) {
  return user.send('DELETE', `/api/saved-meals/${id}?userId=${userId}`);
}
