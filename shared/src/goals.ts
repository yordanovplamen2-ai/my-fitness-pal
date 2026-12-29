import type { WizardAnswers } from './goal-wizard';

/** The macros, in the order they are shown. */
export const MACROS = ['protein', 'carbs', 'fat'] as const;

export type Macro = (typeof MACROS)[number];

/** What goals are set for, in the order they are shown. */
export const CALORIES_AND_MACROS = ['calories', ...MACROS] as const;

/** An amount of each macro, in grams or as a percentage of calories. */
export type Macros = Readonly<Record<Macro, number>>;

/** Macros in a form, where a field can be empty. */
export type MacroFields = Readonly<Record<Macro, number | null>>;

/** Daily goals: calories in kcal, macros in grams with at most one decimal. */
export interface Goals extends Macros {
  readonly calories: number;
}

/** The body of `GET /api/goals?day=<day>`: the goals that apply on that day, if there are any. */
export type GoalsResponse = Goals | null;

/** The body of `PUT /api/goals`. */
export interface SaveGoalsRequest extends Goals {
  /** The user who entered them. Another one can have signed in since, in another tab. */
  readonly userId: string;
  /** The user's date, as `YYYY-MM-DD`. The goals apply from this day. */
  readonly day: string;
  /** The answers in the goal wizard, when the goals come from there. */
  readonly answers?: WizardAnswers;
}

/** Bounds that catch typing mistakes. The most grams are the most calories in carbs. */
export const GOAL_RANGES = { minCalories: 500, maxCalories: 10_000, maxGrams: 2500 } as const;

const KCAL_PER_GRAM: Macros = { protein: 4, carbs: 4, fat: 9 };

/**
 * Checks daily calories.
 *
 * @param value - Anything, such as part of a request.
 * @returns Whether they are whole and within {@link GOAL_RANGES}.
 */
export function isCalorieGoal(value: unknown): value is number {
  return (
    Number.isInteger(value) &&
    (value as number) >= GOAL_RANGES.minCalories &&
    (value as number) <= GOAL_RANGES.maxCalories
  );
}

/**
 * Checks a macro in grams.
 *
 * @param value - Anything, such as part of a request.
 * @returns Whether it has at most one decimal and is within {@link GOAL_RANGES}.
 */
export function isMacroGoal(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    value >= 0 &&
    value <= GOAL_RANGES.maxGrams &&
    roundToTenth(value) === value
  );
}

/**
 * Checks daily goals.
 *
 * @param value - Anything, such as part of a request.
 * @returns Whether the calories and all macros are within {@link GOAL_RANGES}.
 */
export function isGoals<T extends Partial<Goals>>(value: T | null | undefined): value is Goals & T {
  return isCalorieGoal(value?.calories) && MACROS.every((macro) => isMacroGoal(value?.[macro]));
}

/**
 * Adds up the calories in macros.
 *
 * @param grams - The macros in grams. An empty field counts as 0.
 * @returns The calories, rounded.
 */
export function caloriesInMacros(grams: MacroFields): number {
  return Math.round(sum(MACROS.map((macro) => (grams[macro] ?? 0) * KCAL_PER_GRAM[macro])));
}

/**
 * Converts macros from percentages of calories to grams.
 *
 * @param percentages - The percentages. An empty field stays empty.
 * @param calories - The daily calories.
 * @returns The grams, with at most one decimal. Whole percentages survive converting back.
 */
export function percentagesToGrams<T extends MacroFields>(percentages: T, calories: number): T {
  return mapMacros(percentages, (percentage, macro) =>
    roundToTenth((calories * percentage) / 100 / KCAL_PER_GRAM[macro]),
  );
}

/**
 * Converts macros from grams to whole percentages of calories.
 *
 * They are rounded together, so that thirds become 34, 33 and 33 and not 99 in total.
 *
 * @param grams - The grams. An empty field stays empty.
 * @param calories - The daily calories, above 0.
 * @returns The percentages. They add up to 100 only when the macros match the calories.
 */
export function gramsToPercentages<T extends MacroFields>(grams: T, calories: number): T {
  const exact = MACROS.flatMap((macro) => {
    const amount = grams[macro];
    return amount === null
      ? []
      : [{ macro, percentage: (amount * KCAL_PER_GRAM[macro] * 100) / calories }];
  });
  const missing =
    Math.round(sum(exact.map(({ percentage }) => percentage))) -
    sum(exact.map(({ percentage }) => Math.floor(percentage)));
  const roundedUp = exact
    .sort((a, b) => (b.percentage % 1) - (a.percentage % 1))
    .slice(0, missing)
    .map(({ macro }) => macro);
  const floors = new Map(exact.map(({ macro, percentage }) => [macro, Math.floor(percentage)]));
  return mapMacros(
    grams,
    (_, macro) => (floors.get(macro) ?? 0) + (roundedUp.includes(macro) ? 1 : 0),
  );
}

/**
 * Adds up percentages.
 *
 * @param percentages - The percentages. An empty field counts as 0.
 * @returns The total, which has to be 100.
 */
export function totalPercentage(percentages: MacroFields): number {
  return sum(MACROS.map((macro) => percentages[macro] ?? 0));
}

function mapMacros<T extends MacroFields>(
  macros: T,
  change: (amount: number, macro: Macro) => number,
): T {
  return Object.fromEntries(
    MACROS.map((macro) => {
      const amount = macros[macro];
      return [macro, amount === null ? null : change(amount, macro)];
    }),
  ) as unknown as T;
}

function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
