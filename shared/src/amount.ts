import type { Serving } from './food';
import { roundTo } from './nutrition';

/** Bounds that catch typing mistakes. */
const AMOUNT_RANGES = { minGrams: 0.1, maxGrams: 5000, maxServings: 100 } as const;

const AMOUNT_DECIMALS = { grams: 1, servings: 2 } as const;

/**
 * Checks an amount of a food and converts it to grams.
 *
 * @param amount - How many grams or servings. Anything, such as part of a request.
 * @param serving - The name of the serving, or `null` for grams. Anything, too.
 * @param servings - The food's servings.
 * @returns The grams, with at most one decimal. It is `null` when the food has no such serving, or
 *   the amount has too many decimals or is not within {@link AMOUNT_RANGES}.
 */
export function gramsInAmount(
  amount: unknown,
  serving: unknown,
  servings: readonly Serving[],
): number | null {
  const weight = findWeight(serving, servings);
  if (
    weight === undefined ||
    typeof amount !== 'number' ||
    !(amount > 0 && amount <= maxCount(serving)) ||
    roundTo(amount, amountDecimals(serving)) !== amount
  ) {
    return null;
  }
  const grams = roundTo(amount * weight, AMOUNT_DECIMALS.grams);
  return grams >= AMOUNT_RANGES.minGrams && grams <= AMOUNT_RANGES.maxGrams ? grams : null;
}

/**
 * Converts grams to an amount in another unit.
 *
 * @param grams - The grams.
 * @param serving - The name of one of the servings, or `null` for grams.
 * @param servings - The food's servings.
 * @returns The amount, rounded to the decimals it can have. It can be 0.
 */
export function amountFromGrams(
  grams: number,
  serving: string | null,
  servings: readonly Serving[],
): number {
  return roundTo(grams / (findWeight(serving, servings) ?? 1), amountDecimals(serving));
}

/**
 * Finds the largest amount that can be logged at once.
 *
 * @param serving - The name of one of the servings, or `null` for grams.
 * @param servings - The food's servings.
 * @returns The amount.
 */
export function maxAmount(serving: string | null, servings: readonly Serving[]): number {
  const factor = 10 ** amountDecimals(serving);
  const inGrams = AMOUNT_RANGES.maxGrams / (findWeight(serving, servings) ?? 1);
  return Math.min(maxCount(serving), Math.floor(inGrams * factor) / factor);
}

/**
 * Tells how many decimals an amount can have.
 *
 * @param serving - The name of a serving, or `null` for grams.
 * @returns The number of decimals.
 */
export function amountDecimals(serving: unknown): number {
  return serving === null ? AMOUNT_DECIMALS.grams : AMOUNT_DECIMALS.servings;
}

function maxCount(serving: unknown): number {
  return serving === null ? AMOUNT_RANGES.maxGrams : AMOUNT_RANGES.maxServings;
}

/** Finds the grams in one serving, or in one gram. */
function findWeight(serving: unknown, servings: readonly Serving[]): number | undefined {
  return serving === null ? 1 : servings.find(({ name }) => name === serving)?.grams;
}

/**
 * Reads a number that a user typed, with a decimal point or comma.
 *
 * @param text - What was typed.
 * @param maxDecimals - How many decimals it can have. More are refused, because "1,500" is
 *   probably not meant as 1.5.
 * @returns The number, or `null` when it is not one.
 */
export function parseDecimal(text: string, maxDecimals: number): number | null {
  const [, whole, decimals = ''] = /^(\d*)(?:[.,](\d*))?$/.exec(text.trim()) ?? [];
  if (whole === undefined || whole + decimals === '' || decimals.length > maxDecimals) {
    return null;
  }
  return Number(`${whole}.${decimals}`);
}
