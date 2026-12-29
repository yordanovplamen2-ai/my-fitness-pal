import type { WeighedAmount } from './entry';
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
 * @param portions - For how many portions the amount is, which raises the limits. Less than one counts
 *   as one.
 * @returns The grams, with at most one decimal. It is `null` when the food has no such serving, or
 *   the amount has too many decimals or is not within {@link AMOUNT_RANGES}.
 */
export function gramsInAmount(
  amount: unknown,
  serving: unknown,
  servings: readonly Serving[],
  portions = 1,
): number | null {
  const times = Math.max(portions, 1);
  const weight = findWeight(serving, servings);
  if (
    weight === undefined ||
    typeof amount !== 'number' ||
    !(amount > 0 && amount <= maxCount(serving) * times) ||
    roundTo(amount, amountDecimals(serving)) !== amount
  ) {
    return null;
  }
  const grams = roundTo(amount * weight, AMOUNT_DECIMALS.grams);
  return grams >= AMOUNT_RANGES.minGrams && grams <= AMOUNT_RANGES.maxGrams * times ? grams : null;
}

/**
 * Finds the servings in which a logged amount can be changed.
 *
 * @param logged - The amount, with its grams.
 * @param servings - The servings that the food had when it was logged, or `null` when unknown.
 * @returns These servings, or only the amount's own one when they don't lead to its grams.
 */
export function servingsOfAmount(
  { amount, serving, grams }: WeighedAmount,
  servings: readonly Serving[] | null,
): readonly Serving[] {
  if (servings && gramsInAmount(amount, serving, servings) === grams) {
    return servings;
  }
  // Enough decimals for the same grams again.
  return serving === null ? [] : [{ name: serving, grams: roundTo(grams / amount, 4) }];
}

/**
 * Finds the amount to log of a food as it is now, for the amount of it that was logged before.
 *
 * @param logged - The amount, with its grams.
 * @param servings - The servings that the food has now.
 * @param portions - As in {@link gramsInAmount}.
 * @returns The same number of servings, whatever they weigh now. It is the grams from then when the
 *   food has no such serving anymore, or would be out of range.
 */
export function sameAmountAgain(
  { amount, serving, grams }: WeighedAmount,
  servings: readonly Serving[],
  portions = 1,
): WeighedAmount {
  const now = gramsInAmount(amount, serving, servings, portions);
  return now === null ? { amount: grams, serving: null, grams } : { amount, serving, grams: now };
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
 * @param portions - As in {@link gramsInAmount}.
 * @returns The amount.
 */
export function maxAmount(
  serving: string | null,
  servings: readonly Serving[],
  portions = 1,
): number {
  const times = Math.max(portions, 1);
  const factor = 10 ** amountDecimals(serving);
  const inGrams = (AMOUNT_RANGES.maxGrams * times) / (findWeight(serving, servings) ?? 1);
  return Math.min(maxCount(serving) * times, Math.floor(inGrams * factor) / factor);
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
