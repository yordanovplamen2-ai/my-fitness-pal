import {
  addUpFoods,
  amountDecimals,
  amountFromGrams,
  type Assumption,
  caloriesInFood,
  type DescribedAmount,
  fitAmount,
  type FoundFood,
  gramsInAmount,
  type MatchedPart,
  maxAmount,
  maxSavedMealAmount,
  nutrientsInShare,
  parseDecimal,
  PORTION,
  roundNutrient,
  roundTo,
  type SavedMeal,
  type SaveEntryRequest,
  type Serving,
  servingsOfSavedMeal,
  takeAmount,
  type WeighedAmount,
} from '@calorie-tracker/shared';
import type { Numbers } from '../core/numbers';
import type { EntryProblem } from '../diary/entry-problem';

/** What the draft assumed about an amount, with the serving that it is about. */
interface Note {
  /** `onePortion` is for a saved meal without an amount. */
  readonly kind: Assumption | 'onePortion';
  readonly serving?: Serving;
}

/** What a part of a description stands for. */
export type Match =
  | { readonly kind: 'food'; readonly food: FoundFood }
  | { readonly kind: 'savedMeal'; readonly savedMeal: SavedMeal };

/** A part of the description in the draft, with its amount as it was typed. */
export interface DraftRow {
  /** The ID that its entry gets. It stays when it is tried again, so that nothing is logged twice. */
  readonly id: string;
  /** The words of the user. */
  readonly text: string;
  readonly name: string;
  readonly described: DescribedAmount | null;
  readonly state: MatchedPart['state'];
  /** `null` until the user chooses a food. */
  readonly match: Match | null;
  readonly amountText: string;
  readonly serving: string | null;
  /** It is gone once the user changes the amount. */
  readonly note: Note | null;
  readonly problem: EntryProblem | null;
  /** Whether it can be in the diary, because an answer was lost. */
  readonly maybeStored: boolean;
}

/** An amount that can be logged. */
interface ReadyAmount extends WeighedAmount {
  /** Rounded, as in the diary. */
  readonly calories: number;
}

/**
 * Starts the row of a part.
 *
 * @param part - The part, as the API matched it.
 * @param numbers - Writes the amount.
 * @returns The row.
 */
export function toRow(part: MatchedPart, numbers: Numbers): DraftRow {
  const { text, name, amount, state, food, savedMeal, lastAmount } = part;
  const row: DraftRow = {
    id: crypto.randomUUID(),
    ...{ text, name, described: amount, state, match: null, amountText: '', serving: null },
    ...{ note: null, problem: null, maybeStored: false },
  };
  if (savedMeal) {
    const serving = amount?.unit === 'g' ? null : PORTION;
    const described = amount ? amount.amount : 1;
    const count = described === null ? null : roundTo(described, amountDecimals(serving));
    return {
      ...row,
      match: { kind: 'savedMeal', savedMeal },
      ...describeAmount(count, serving, numbers),
      note: !amount ? { kind: 'onePortion' } : count === null ? { kind: 'unclear' } : null,
    };
  }
  return food ? matchFood(row, food, numbers, lastAmount) : row;
}

/**
 * Gives a row a food, in the amount that the user described.
 *
 * @param row - The row.
 * @param food - The food.
 * @param numbers - Writes the amount.
 * @param last - The amount of it that the user logged last, if known.
 * @returns The changed row.
 */
export function matchFood(
  row: DraftRow,
  food: FoundFood,
  numbers: Numbers,
  last: WeighedAmount | null = null,
): DraftRow {
  const fitted = fitAmount(row.described, food.servings, last);
  const { amount, serving, assumption, basis } = fitted;
  const own = food.servings.find(({ name }) => name === serving);
  return {
    ...row,
    match: { kind: 'food', food },
    ...describeAmount(amount, serving, numbers),
    note: assumption && { kind: assumption, serving: basis ?? own },
    problem: null,
  };
}

/**
 * Finds the servings of what a row stands for.
 *
 * @param match - The food or saved meal.
 * @returns The servings, and whether it can also be logged in grams.
 */
export function unitsOf(match: Match): {
  readonly servings: readonly Serving[];
  readonly inGrams: boolean;
} {
  return match.kind === 'food'
    ? { servings: match.food.servings, inGrams: true }
    : {
        servings: servingsOfSavedMeal(addUpFoods(match.savedMeal.foods, match.savedMeal)),
        inGrams: match.savedMeal.cookedGrams !== null,
      };
}

/**
 * Reads the amount in a row.
 *
 * @param row - The row.
 * @returns The amount with its calories, or `null` without a match or a valid amount.
 */
export function readAmount({ match, amountText, serving }: DraftRow): ReadyAmount | null {
  const amount = parseDecimal(amountText, amountDecimals(serving));
  if (!match || amount === null) {
    return null;
  }
  if (match.kind === 'food') {
    const grams = gramsInAmount(amount, serving, match.food.servings);
    return grams === null
      ? null
      : { amount, serving, grams, calories: caloriesInFood(match.food, grams) };
  }
  const whole = addUpFoods(match.savedMeal.foods, match.savedMeal);
  const taken = takeAmount(whole, { amount, serving });
  if (!taken) {
    return null;
  }
  const { calories } = nutrientsInShare(whole, taken.share);
  return { amount, serving, grams: taken.grams, calories: roundNutrient('calories', calories) };
}

/**
 * Changes the unit of a row and converts its amount.
 *
 * @param row - The row.
 * @param serving - The name of a serving, or `null` for grams.
 * @param numbers - Writes the amount.
 * @returns The changed row.
 */
export function changeUnit(row: DraftRow, serving: string | null, numbers: Numbers): DraftRow {
  const amount = readAmount(row);
  const servings = row.match ? unitsOf(row.match).servings : [];
  return {
    ...row,
    serving,
    note: null,
    ...(amount && {
      amountText: numbers.writeField(amountFromGrams(amount.grams, serving, servings) || null),
    }),
  };
}

/**
 * Finds the limits of the amount in a row.
 *
 * @param match - What the row stands for.
 * @param serving - The unit.
 * @returns The largest amount, and how many decimals it can have.
 */
export function limitsOf(match: Match, serving: string | null) {
  const max =
    match.kind === 'food'
      ? maxAmount(serving, match.food.servings)
      : maxSavedMealAmount(addUpFoods(match.savedMeal.foods, match.savedMeal), serving);
  return { max, decimals: amountDecimals(serving) };
}

/**
 * Builds what is sent to log a row.
 *
 * @param row - The row.
 * @returns The food and its amount, or `null` when the row can't be added yet.
 */
export function toEntry(
  row: DraftRow,
): Pick<SaveEntryRequest, 'foodId' | 'savedMealId' | 'amount' | 'serving'> | null {
  const ready = readAmount(row);
  if (!row.match || !ready) {
    return null;
  }
  const { amount, serving } = ready;
  return row.match.kind === 'food'
    ? { foodId: row.match.food.id, amount, serving }
    : { savedMealId: row.match.savedMeal.id, amount, serving };
}

function describeAmount(amount: number | null, serving: string | null, numbers: Numbers) {
  return { amountText: numbers.writeField(amount), serving };
}
