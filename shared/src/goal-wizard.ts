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

export type AdultActivity = keyof typeof ACTIVITY_FACTORS;

export const ADULT_ACTIVITIES = Object.keys(ACTIVITY_FACTORS) as readonly AdultActivity[];

/**
 * What a user under {@link ADULT_AGE} can answer, from the least to the most active. The names differ
 * from those for adults, because the two mean different things.
 */
export const TEEN_ACTIVITIES = [
  'teenInactive',
  'teenLowActive',
  'teenActive',
  'teenVeryActive',
] as const;

export type TeenActivity = (typeof TEEN_ACTIVITIES)[number];

export type Activity = AdultActivity | TeenActivity;

/** The constant, and what each year, cm and kg adds to it. */
interface Equation {
  readonly constant: number;
  readonly age: number;
  readonly height: number;
  readonly weight: number;
}

/**
 * The equations for ages 14 to 18. The constants are without {@link TEEN_GROWTH}.
 *
 * @see https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html
 */
const TEEN_EQUATIONS: Readonly<Record<Sex, Readonly<Record<TeenActivity, Equation>>>> = {
  male: {
    teenInactive: { constant: -447.51, age: 3.68, height: 13.01, weight: 13.15 },
    teenLowActive: { constant: 19.12, age: 3.68, height: 8.62, weight: 20.28 },
    teenActive: { constant: -388.19, age: 3.68, height: 12.66, weight: 20.46 },
    teenVeryActive: { constant: -671.75, age: 3.68, height: 15.38, weight: 23.25 },
  },
  female: {
    teenInactive: { constant: 55.59, age: -22.25, height: 8.43, weight: 17.07 },
    teenLowActive: { constant: -297.54, age: -22.25, height: 12.77, weight: 14.73 },
    teenActive: { constant: -189.55, age: -22.25, height: 11.74, weight: 18.34 },
    teenVeryActive: { constant: -709.59, age: -22.25, height: 18.22, weight: 14.25 },
  },
};

/** The calories for growing that the equations add at these ages. */
const TEEN_GROWTH = 20;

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
  /** The answers from the last time, with the age today, or `null` when no calculated goals were saved yet. */
  readonly profile: Profile | null;
  /**
   * The user's latest weight and its day, or `null` when there is none. It was logged, or goals were
   * calculated with it.
   */
  readonly weight: Weight | null;
}

/** Below this age, the goal wizard has another formula and only maintains the weight. */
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

/**
 * The bounds below {@link ADULT_AGE}. The most weight is lower, because the formula can give more
 * calories than `GOAL_RANGES` allows above it.
 */
export const TEEN_LIMITS = {
  ...WIZARD_LIMITS,
  weight: { ...WIZARD_LIMITS.weight, max: 250 },
} as const;

export type WizardNumber = keyof typeof WIZARD_LIMITS;

interface Limits {
  readonly min: number;
  readonly max: number;
  readonly decimals: number;
}

export type WizardLimits = Readonly<Record<WizardNumber, Limits>>;

/** The lowest suggestion, for adults. */
const LOWEST_CALORIES: Readonly<Record<Sex, number>> = { female: 1200, male: 1500 };

/** The lowest BMI, in kg per m², at which adults can choose to lose weight. */
const LOWEST_BMI_TO_LOSE = 18.5;

/** How much of the calories is fat. */
export const FAT_PERCENTAGE = 30;

/** Goals that the goal wizard suggests, with how they came about. */
export interface CalculatedGoals {
  readonly goals: Goals;
  /** The grams of protein for each kg of weight. */
  readonly proteinPerKilogram: number;
  /** The calories that keep the weight the same, and below {@link ADULT_AGE} also allow growing. */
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
 * @param limits - The bounds for the user's age.
 * @returns The number, or `null` when it is not within the limits.
 */
export function parseWizardNumber(
  name: WizardNumber,
  text: string,
  limits: WizardLimits = WIZARD_LIMITS,
): number | null {
  const value = parseDecimal(text, limits[name].decimals);
  return isWithinLimits(limits[name], value) ? value : null;
}

/**
 * Finds out whether an adult can choose to lose weight.
 *
 * @param height - In cm.
 * @param weight - In kg.
 * @returns `false` when the weight is already low for the height.
 */
export function canLoseWeight(height: number, weight: number): boolean {
  return weight / (height / 100) ** 2 >= LOWEST_BMI_TO_LOSE;
}

/**
 * Checks the answers. Below {@link ADULT_AGE}, the only aim is to maintain the weight. Adults can
 * only lose weight when {@link canLoseWeight} allows it.
 *
 * @param value - Anything, such as part of a request.
 * @returns Whether goals can be calculated with it.
 */
export function isWizardAnswers(value: unknown): value is WizardAnswers {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { sex, age, height, weight, activity, aim, pace } = value as Partial<WizardAnswers>;
  if (!isWithinLimits(WIZARD_LIMITS.age, age)) {
    return false;
  }
  const isTeen = age < ADULT_AGE;
  const limits = isTeen ? TEEN_LIMITS : WIZARD_LIMITS;
  return (
    includes(SEXES, sex) &&
    includes<Activity>(isTeen ? TEEN_ACTIVITIES : ADULT_ACTIVITIES, activity) &&
    includes<Aim>(isTeen ? ['maintain'] : AIMS, aim) &&
    (PACES[aim].length === 0 ? pace === null : includes(PACES[aim], pace)) &&
    isWithinLimits(limits.height, height) &&
    isWithinLimits(limits.weight, weight) &&
    (aim !== 'lose' || canLoseWeight(height, weight))
  );
}

/**
 * Calculates goals.
 *
 * When the carbs would be below 0, the calories go up until protein and fat fit in, so that the
 * macros always contain the calories. The lowest suggestion only applies to adults.
 *
 * @param answers - The answers, which {@link isWizardAnswers} accepts.
 * @returns The goals, as they are shown and stored.
 */
export function calculateGoals(answers: WizardAnswers): CalculatedGoals {
  const { sex, age, weight, aim, pace } = answers;
  const maintenance = calculateMaintenance(answers);
  const lowest = age < ADULT_AGE ? 0 : LOWEST_CALORIES[sex];
  const change = ((pace ?? 0) / 100) * (aim === 'lose' ? -1 : 1);
  const wanted = roundNutrient('calories', maintenance * (1 + change));

  const proteinPerKilogram = aim === 'maintain' ? 1.4 : 1.8;
  const protein = roundNutrient('protein', weight * proteinPerKilogram);
  const forMacros = Math.ceil(roundTo((protein * 4 * 100) / (100 - FAT_PERCENTAGE), 6));
  const calories = Math.max(wanted, lowest, forMacros);
  const fat = roundNutrient('fat', (calories * FAT_PERCENTAGE) / 100 / 9);
  // Takes up the rounding of protein and fat.
  const carbs = Math.max(0, roundNutrient('carbs', (calories - protein * 4 - fat * 9) / 4));

  return {
    goals: { calories, protein, carbs, fat },
    proteinPerKilogram,
    maintenance: roundNutrient('calories', maintenance),
    wanted,
    raisedFor: calories === wanted ? null : calories === lowest ? 'lowest' : 'macros',
  };
}

/**
 * Finds what raised calories mean for the weight.
 *
 * @param result - The calculated goals.
 * @param aim - The aim that they were calculated for.
 * @returns The meaning, or `null` when the calories are as wanted.
 */
export function effectOfRaise(
  { goals, maintenance, raisedFor }: CalculatedGoals,
  aim: Aim,
): 'loseSlower' | 'loseNothing' | 'maintain' | 'gain' | null {
  if (!raisedFor) {
    return null;
  }
  return aim !== 'lose' ? aim : goals.calories < maintenance ? 'loseSlower' : 'loseNothing';
}

/** Uses Mifflin-St Jeor times the activity for adults, and an equation per activity for teenagers. */
function calculateMaintenance({ sex, age, height, weight, activity }: WizardAnswers): number {
  if (isTeenActivity(activity)) {
    const equation = TEEN_EQUATIONS[sex][activity];
    return (
      equation.constant +
      equation.age * age +
      equation.height * height +
      equation.weight * weight +
      TEEN_GROWTH
    );
  }
  const atRest = 10 * weight + 6.25 * height - 5 * age + (sex === 'male' ? 5 : -161);
  return atRest * ACTIVITY_FACTORS[activity];
}

function isTeenActivity(activity: Activity): activity is TeenActivity {
  return includes(TEEN_ACTIVITIES, activity);
}

function isWithinLimits({ min, max, decimals }: Limits, value: unknown): value is number {
  return (
    typeof value === 'number' && value >= min && value <= max && roundTo(value, decimals) === value
  );
}

function includes<T>(values: readonly T[], value: unknown): value is T {
  return (values as readonly unknown[]).includes(value);
}
