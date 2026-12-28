/**
 * Scales a nutrient to an amount of food.
 *
 * @param per100g - The nutrient per 100 g, or `null` when unknown.
 * @param grams - The amount of food in grams.
 * @returns The nutrient in that amount, or `null` when unknown.
 */
export function nutrientForAmount(per100g: number, grams: number): number;
export function nutrientForAmount(per100g: number | null, grams: number): number | null;
export function nutrientForAmount(per100g: number | null, grams: number): number | null {
  return per100g === null ? null : (per100g * grams) / 100;
}
