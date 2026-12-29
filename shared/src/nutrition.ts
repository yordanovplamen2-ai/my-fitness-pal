import type { Nutrients } from './food';

/** How many decimals of each nutrient are shown and added up. */
const DECIMALS: Readonly<Record<keyof Nutrients, number>> = {
  calories: 0,
  protein: 1,
  carbs: 1,
  fat: 1,
  fibre: 1,
  sugar: 1,
  saturatedFat: 1,
  salt: 2,
};

const NAMES = Object.keys(DECIMALS) as (keyof Nutrients)[];

/** How many decimals the nutrients of a food have per 100 g. */
const PER_100_G_DECIMALS = 3;

/** Enough for the exact amount in grams with one decimal of a food with three decimals per 100 g. */
const EXACT_DECIMALS = 6;

/** The sum of several entries. */
export interface NutrientTotals extends Nutrients {
  /**
   * The nutrients that at least one entry does not know. Their totals only have the known amounts,
   * and are `null` when no entry knows them.
   */
  readonly incomplete: readonly (keyof Nutrients)[];
}

/**
 * Scales nutrients to an amount of food.
 *
 * @param per100g - The nutrients per 100 g.
 * @param grams - The amount of food in grams.
 * @returns The nutrients in that amount, not rounded. The unknown ones stay `null`.
 */
export function nutrientsForAmount(per100g: Nutrients, grams: number): Nutrients {
  return scaleNutrients(per100g, grams / 100);
}

/**
 * Multiplies nutrients.
 *
 * @param nutrients - The nutrients.
 * @param factor - What to multiply them with.
 * @returns The nutrients, not rounded as they are shown. The unknown ones stay `null`.
 */
export function scaleNutrients(nutrients: Nutrients, factor: number): Nutrients {
  return mapNutrients((name) => {
    const amount = nutrients[name];
    return amount === null ? null : roundTo(amount * factor, EXACT_DECIMALS);
  });
}

/**
 * Finds the nutrients per 100 g from those in an amount of food.
 *
 * It returns exactly what {@link nutrientsForAmount} was given, so an amount can be changed any
 * number of times without adding up rounding errors.
 *
 * @param nutrients - The nutrients in the amount, not rounded.
 * @param grams - The amount of food in grams.
 * @returns The nutrients per 100 g. The unknown ones stay `null`.
 */
export function nutrientsPer100g(nutrients: Nutrients, grams: number): Nutrients {
  return mapNutrients((name) => {
    const amount = nutrients[name];
    return amount === null ? null : roundTo((amount * 100) / grams, PER_100_G_DECIMALS);
  });
}

/**
 * Calculates the calories to show for an amount of food.
 *
 * @param per100g - The nutrients per 100 g.
 * @param grams - The amount of food in grams.
 * @returns The calories, rounded.
 */
export function caloriesInFood(per100g: Nutrients, grams: number): number {
  return roundNutrient('calories', nutrientsForAmount(per100g, grams).calories);
}

/**
 * Rounds a nutrient to what is shown.
 *
 * This is the only rounding of what was eaten. Totals add up rounded amounts, so that they agree
 * with what is shown for each entry and meal.
 *
 * @param name - The nutrient.
 * @param amount - Its amount, in kcal or grams.
 * @returns Whole calories, salt with two decimals, or another nutrient with one.
 */
export function roundNutrient(name: keyof Nutrients, amount: number): number {
  return roundTo(amount, DECIMALS[name]);
}

/**
 * Adds up nutrients, each rounded as it is shown.
 *
 * @param entries - The nutrients of entries, or the totals of meals.
 * @returns The totals. An unknown nutrient is never counted as 0 without saying so.
 */
export function totalNutrients(entries: readonly (Nutrients | NutrientTotals)[]): NutrientTotals {
  const totals = mapNutrients((name) => {
    const known = entries.flatMap((entry) => entry[name] ?? []);
    return known.length === 0 && entries.length > 0
      ? null
      : roundNutrient(
          name,
          known.reduce((total, amount) => total + roundNutrient(name, amount), 0),
        );
  });
  const incomplete = NAMES.filter((name) =>
    entries.some(
      (entry) => entry[name] === null || ('incomplete' in entry && entry.incomplete.includes(name)),
    ),
  );
  return { ...totals, incomplete };
}

function mapNutrients(read: (name: keyof Nutrients) => number | null): Nutrients {
  // Calories and macros are always known, so they are only `null` if they were before.
  return Object.fromEntries(NAMES.map((name) => [name, read(name)])) as unknown as Nutrients;
}

/**
 * Rounds a number, half up. It rounds what is meant, because 1.005 is slightly less in floating point.
 *
 * @param value - The number.
 * @param decimals - How many decimals to keep.
 * @returns The rounded number.
 */
export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(Number((value * factor).toPrecision(12))) / factor;
}
