import { addDays, yearsBetween } from './day';
import {
  ADULT_AGE,
  type Aim,
  type CalculatedGoals,
  calculateGoals,
  isWizardAnswers,
  type Profile,
  TEEN_LIMITS,
  WIZARD_LIMITS,
} from './goal-wizard';
import { CALORIES_AND_MACROS, type Goals } from './goals';
import { calculateTrend, roundWeight, type Weight } from './weight';

/** How far the trend has to be from a weight for an offer, in kg, both up and down. */
const OFFER_DISTANCE = 3;

/** An offer needs {@link RECENT_WEIGHTS} within this many days, the last of which is today. */
const RECENT_DAYS = 30;

const RECENT_WEIGHTS = 2;

/** An offer to replace calculated goals, because the weight trend has moved away from their weight. */
export interface GoalOffer {
  /** The weight trend in kg, as it is shown. */
  readonly weight: number;
  /** The weight in kg that the current goals were calculated with. */
  readonly calculationWeight: number;
  readonly current: Goals;
  /** Whether the current goals are not the ones that were calculated, such as after a change. */
  readonly isChanged: boolean;
  readonly aim: Aim;
  /**
   * The new goals. It is `null` when the answers in the goal wizard don't fit anymore, so that the
   * user has to answer again.
   */
  readonly calculated: CalculatedGoals | null;
}

/** The body of `GET /api/goal-offer?day=<day>`. */
export interface GoalOfferResponse {
  /** The user whose offer it is. Another one can have signed in since, in another tab. */
  readonly userId: string;
  readonly offer: GoalOffer | null;
}

/** What the user saw. The answer is 412 when it is not the current offer anymore. */
export interface ShownOffer extends Pick<GoalOffer, 'weight' | 'calculationWeight' | 'current'> {
  /** The new goals, or `null` when there were none. */
  readonly goals: Goals | null;
}

/** The body of `PUT /api/goal-offer`, the answer to an offer. A repeated one changes nothing. */
export interface AnswerGoalOfferRequest {
  /** The user who answered. Another one can have signed in since, in another tab. */
  readonly userId: string;
  /** The user's date, as `YYYY-MM-DD`. New goals apply from this day. */
  readonly day: string;
  /** Whether to use the new goals. Otherwise the offer is dismissed. */
  readonly accepted: boolean;
  readonly shown: ShownOffer;
}

/** The latest goals, and the answers that they were calculated with. */
export interface CalculatedBefore {
  readonly goals: Goals;
  readonly startsOn: string;
  readonly calculationWeight: number;
  readonly profile: Profile;
  /** The day on which the profile had its age. */
  readonly answeredOn: string;
}

/**
 * Finds out whether to offer new goals. It does not know whether the user dismissed the offer.
 *
 * @param before - The latest goals. An offer needs them to apply already.
 * @param weights - The weights since `firstTrendDay`, oldest first.
 * @param today - The user's date, as `YYYY-MM-DD`.
 * @returns The offer, or `null` when the trend is near the weight of the goals, is not known well
 *   enough, or leads to the same goals.
 */
export function findGoalOffer(
  before: CalculatedBefore,
  weights: readonly Weight[],
  today: string,
): GoalOffer | null {
  const { goals: current, startsOn, calculationWeight, profile } = before;
  const latest = calculateTrend(weights).at(-1);
  const recentFrom = addDays(today, 1 - RECENT_DAYS);
  if (
    startsOn > today ||
    !latest ||
    latest.day < startsOn ||
    weights.filter(({ day }) => day >= recentFrom).length < RECENT_WEIGHTS
  ) {
    return null;
  }
  const weight = roundWeight(latest.trend);
  // The trend can lag behind the weight that was entered in the goal wizard.
  const confirmsTrend =
    Math.abs(latest.kilograms - weight) < Math.abs(latest.kilograms - calculationWeight);
  if (!isFar(weight, calculationWeight) || !confirmsTrend) {
    return null;
  }
  const ageOn = (day: string) => profile.age + Math.max(0, yearsBetween(before.answeredOn, day));
  const answers = { ...profile, age: ageOn(today), weight };
  const limits = answers.age < ADULT_AGE ? TEEN_LIMITS : WIZARD_LIMITS;
  if (answers.age > limits.age.max || weight < limits.weight.min || weight > limits.weight.max) {
    // The goal wizard would refuse these, too.
    return null;
  }
  const calculated = isWizardAnswers(answers) ? calculateGoals(answers) : null;
  if (calculated && isSameGoals(calculated.goals, current)) {
    return null;
  }
  const suggested = calculateGoals({ ...profile, age: ageOn(startsOn), weight: calculationWeight });
  return {
    weight,
    calculationWeight,
    current,
    isChanged: !isSameGoals(suggested.goals, current),
    aim: profile.aim,
    calculated,
  };
}

/**
 * Checks whether a dismissal still hides an offer.
 *
 * @param offer - The offer.
 * @param dismissedWeight - The trend in the offer that was dismissed, or `null` without one.
 * @returns `false` once the trend has moved on by {@link OFFER_DISTANCE}.
 */
export function isOfferDismissed(offer: GoalOffer, dismissedWeight: number | null): boolean {
  return dismissedWeight !== null && !isFar(offer.weight, dismissedWeight);
}

/**
 * Picks what identifies an offer.
 *
 * @param offer - The offer.
 * @returns What an answer to it has to contain.
 */
export function toShownOffer(offer: GoalOffer): ShownOffer {
  const { weight, calculationWeight, current, calculated } = offer;
  return { weight, calculationWeight, current, goals: calculated?.goals ?? null };
}

/**
 * Compares goals.
 *
 * @param a - Goals, or `null` for none.
 * @param b - Other goals, or `null` for none.
 * @returns Whether all amounts are the same.
 */
export function isSameGoals(a: Goals | null, b: Goals | null): boolean {
  return a === null || b === null
    ? a === b
    : CALORIES_AND_MACROS.every((nutrient) => a[nutrient] === b[nutrient]);
}

/** Compares weights as they are shown, so that exactly 3.0 kg is enough. */
function isFar(a: number, b: number): boolean {
  return roundWeight(Math.abs(a - b)) >= OFFER_DISTANCE;
}
