import type { FoundFood } from '@calorie-tracker/shared';
import { sql } from 'drizzle-orm';
import { foods } from '../db/schema';

/** What the app shows of a food. */
export const shownColumns = {
  name: foods.name,
  nameBg: foods.nameBg,
  calories: foods.calories,
  protein: foods.protein,
  carbs: foods.carbs,
  fat: foods.fat,
  fibre: foods.fibre,
  sugar: foods.sugar,
  saturatedFat: foods.saturatedFat,
  salt: foods.salt,
  servings: foods.servings,
};

/**
 * What the app gets of a food that a user found.
 *
 * @param userId - The user.
 * @returns The columns.
 */
export function foundColumns(userId: string) {
  return {
    id: foods.id,
    ...shownColumns,
    barcode: foods.barcode,
    fromOpenFoodFacts: foods.isFromOpenFoodFacts,
    addedBy: sql<FoundFood['addedBy']>`CASE
      WHEN ${foods.ownerId} = ${userId} THEN 'me'
      WHEN ${foods.isShared} THEN 'other'
    END`,
  };
}
