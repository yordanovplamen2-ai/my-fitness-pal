import type { Serving } from './food';
import { roundTo } from './nutrition';

/** Bounds that catch typing mistakes. */
export const AMOUNT_RANGES = { minGrams: 0.1, maxGrams: 5000, maxServings: 100 } as const;

/** How many decimals an amount can have. */
export const AMOUNT_DECIMALS = { grams: 1, servings: 2 } as const;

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
  const [decimals, max, weight] =
    serving === null
      ? [AMOUNT_DECIMALS.grams, AMOUNT_RANGES.maxGrams, 1]
      : [
          AMOUNT_DECIMALS.servings,
          AMOUNT_RANGES.maxServings,
          servings.find(({ name }) => name === serving)?.grams,
        ];
  if (
    weight === undefined ||
    typeof amount !== 'number' ||
    !(amount > 0 && amount <= max) ||
    roundTo(amount, decimals) !== amount
  ) {
    return null;
  }
  const grams = roundTo(amount * weight, AMOUNT_DECIMALS.grams);
  return grams >= AMOUNT_RANGES.minGrams && grams <= AMOUNT_RANGES.maxGrams ? grams : null;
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
