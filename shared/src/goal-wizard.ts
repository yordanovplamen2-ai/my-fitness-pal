import { parseDecimal } from './amount';
import type { Goals } from './goals';
import { roundNutrient, roundTo } from './nutrition';
import type { Weight } from './weight';

/** What the formula for maintenance calories distinguishes. */
export const SEXES = ['female', 'male'] as const;

export type Sex = (typeof SEXES)[number];

/** What a user wants to do with their weight. */
export const AIMS = ['lose', 'maintain', 'gain'] as const;

export type Aim = (typeof AIMS)[number];

/** The usual factors for Mifflin-St Jeor, from the least to the most active. */
const ACTIVITY_FACTORS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  veryActive: 1.9,
} as const;

export type Activity = keyof typeof ACTIVITY_FACTORS;

export const ACTIVITIES = Object.keys(ACTIVITY_FACTORS) as readonly Activity[];

/** The paces of each aim: how many percent the calories are below or above maintenance. */
export const PACES: Readonly<Record<Aim, readonly number[]>> = {
  lose: [10, 15, 20],
  maintain: [],
  gain: [5, 10],
};

/** The answers in the goal wizard that are kept for the next time, without the weight. */
export interface Profile {
  readonly sex: Sex;
  /** In whole years, on the day the goals were saved. */
  readonly age: number;
  /** In cm, with at most one decimal. */
  readonly height: number;
  readonly activity: Activity;
  readonly aim: Aim;
  /** One of the {@link PACES} of the aim, or `null` when it has none. */
  readonly pace: number | null;
}

/** All answers in the goal wizard. */
export interface WizardAnswers extends Profile {
  /** In kg, with at most one decimal. */
  readonly weight: number;
}

/** The body of `GET /api/goal-wizard`: what the goal wizard can start with. */
export interface GoalWizardResponse {
  /** The user whose answers these are. Another one can have signed in since, in another tab. */
  readonly userId: string;
  /** The answers from the last time, or `null` when no calculated goals were saved yet. */
  readonly profile: Profile | null;
  /**
   * The user's latest weight and its day, or `null` when there is none. It was logged, or goals were
   * calculated with it.
   */
  readonly weight: Weight | null;
}

/** From this age on, the goal wizard calculates goals. */
export const ADULT_AGE = 18;

/**
 * Bounds that catch typing mistakes, and the most decimals. Within them, calculated goals are always
 * within `GOAL_RANGES`.
 */
export const WIZARD_LIMITS = {
  /** Users have to be at least 14. */
  age: { min: 14, max: 100, decimals: 0 },
  /** In cm. */
  height: { min: 100, max: 250, decimals: 1 },
  /** In kg. */
  weight: { min: 30, max: 300, decimals: 1 },
} as const;

export type WizardNumber = keyof typeof WIZARD_LIMITS;

const LOWEST_CALORIES: Readonly<Record<Sex, number>> = { female: 1200, male: 1500 };

/** How much of the calories is fat. */
export const FAT_PERCENTAGE = 30;

/** Goals that the goal wizard suggests, with how they came about. */
export interface CalculatedGoals {
  readonly goals: Goals;
  /** The grams of protein for each kg of weight. */
  readonly proteinPerKilogram: number;
  /** The calories that keep the weight the same. */
  readonly maintenance: number;
  /** The calories for the aim and pace. The goals have more when they were raised. */
  readonly wanted: number;
  /**
   * Why the goals have more calories than wanted: they would be below the lowest suggestion, or
   * could not hold the protein and fat. It is `null` when they have as many as wanted.
   */
  readonly raisedFor: 'lowest' | 'macros' | null;
}

/**
 * Reads a number that a user typed in the goal wizard, with a decimal point or comma.
 *
 * @param name - What it is.
 * @param text - What was typed.
 * @returns The number, or `null` when it is not within {@link WIZARD_LIMITS}.
 */
export function parseWizardNumber(name: WizardNumber, text: string): number | null {
  const value = parseDecimal(text, WIZARD_LIMITS[name].decimals);
  return isWithinLimits(name, value) ? value : null;
}

/**
 * Checks the answers of an adult.
 *
 * @param value - Anything, such as part of a request.
 * @returns Whether goals can be calculated with it. It is `false` below {@link ADULT_AGE}.
 */
export function isAdultAnswers(value: unknown): value is WizardAnswers {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { sex, age, height, weight, activity, aim, pace } = value as Partial<WizardAnswers>;
  return (
    includes(SEXES, sex) &&
    includes(ACTIVITIES, activity) &&
    includes(AIMS, aim) &&
    (PACES[aim].length === 0 ? pace === null : includes(PACES[aim], pace)) &&
    isWithinLimits('age', age) &&
    age >= ADULT_AGE &&
    isWithinLimits('height', height) &&
    isWithinLimits('weight', weight)
  );
}

/**
 * Calculates goals for an adult.
 *
 * Maintenance calories are Mifflin-St Jeor times the activity. When the carbs would be below 0, the
 * calories go up until protein and fat fit in, so that the macros always contain the calories.
 *
 * @param answers - The answers, which {@link isAdultAnswers} accepts.
 * @returns The goals, as they are shown and stored.
 */
export function calculateGoals(answers: WizardAnswers): CalculatedGoals {
  const { sex, age, height, weight, activity, aim, pace } = answers;
  const atRest = 10 * weight + 6.25 * height - 5 * age + (sex === 'male' ? 5 : -161);
  const maintenance = atRest * ACTIVITY_FACTORS[activity];
  const change = ((pace ?? 0) / 100) * (aim === 'lose' ? -1 : 1);
  const wanted = roundNutrient('calories', maintenance * (1 + change));

  const proteinPerKilogram = aim === 'maintain' ? 1.4 : 1.8;
  const protein = roundNutrient('protein', weight * proteinPerKilogram);
  const forMacros = Math.ceil(roundTo((protein * 4 * 100) / (100 - FAT_PERCENTAGE), 6));
  const calories = Math.max(wanted, LOWEST_CALORIES[sex], forMacros);
  const fat = roundNutrient('fat', (calories * FAT_PERCENTAGE) / 100 / 9);
  // Takes up the rounding of protein and fat.
  const carbs = Math.max(0, roundNutrient('carbs', (calories - protein * 4 - fat * 9) / 4));

  return {
    goals: { calories, protein, carbs, fat },
    proteinPerKilogram,
    maintenance: roundNutrient('calories', maintenance),
    wanted,
    raisedFor: calories === wanted ? null : calories === LOWEST_CALORIES[sex] ? 'lowest' : 'macros',
  };
}

function isWithinLimits(name: WizardNumber, value: unknown): value is number {
  const { min, max, decimals } = WIZARD_LIMITS[name];
  return (
    typeof value === 'number' && value >= min && value <= max && roundTo(value, decimals) === value
  );
}

function includes<T>(values: readonly T[], value: unknown): value is T {
  return (values as readonly unknown[]).includes(value);
}
