import { parseDecimal } from './amount';
import { addDays, daysBetween, possibleTodays } from './day';
import { roundTo } from './nutrition';

/** A user's weight on a day. */
export interface Weight {
  /** A date in the user's time zone, as `YYYY-MM-DD`. */
  readonly day: string;
  /** With at most one decimal. */
  readonly kilograms: number;
}

/** The body of `GET /api/weights?from=<day>`. */
export interface WeightsResponse {
  /** The user whose weights these are. Another one can have signed in since, in another tab. */
  readonly userId: string;
  /** The weights from that day on, oldest first. */
  readonly weights: readonly Weight[];
  /** The target weight in kg, or `null` when there is none. */
  readonly targetWeight: number | null;
}

/**
 * The body of `PUT /api/weights/<day>`, which saves the weight of a day or removes it. There is one
 * weight per day, so a repeated request changes nothing.
 */
export type SaveWeightRequest =
  | {
      /** The user who entered it. Another one can have signed in since, in another tab. */
      readonly userId: string;
      /** The weight. It replaces the one of that day. */
      readonly kilograms: number;
      /** Undoes a removal: another weight of that day stays, and the answer is 412. */
      readonly onlyIfMissing?: boolean;
    }
  | {
      readonly userId: string;
      /** Removes the weight of that day. */
      readonly kilograms: null;
      /** The weight that the user saw. Another one stays, and the answer is 412. */
      readonly shown: number;
    };

/** The body of `PUT /api/target-weight`. */
export interface SaveTargetWeightRequest {
  /** The user who entered it. Another one can have signed in since, in another tab. */
  readonly userId: string;
  /** The target weight, or `null` to remove it. */
  readonly kilograms: number | null;
}

/** Bounds that catch typing mistakes, in kg. */
export const WEIGHT_RANGE = { min: 20, max: 500 } as const;

export const WEIGHT_DECIMALS = 1;

/** The periods that Progress can show, with their days. Today is the last one. */
export const PERIODS = { week: 7, month: 30, threeMonths: 91 } as const;

export type Period = keyof typeof PERIODS;

/** After this many days, a weight counts for half as much in the trend. */
const HALF_LIFE_DAYS = 7;

/** A longer gap before a period separates it from the weights before. */
const MAX_GAP_DAYS = 90;

/**
 * Checks a weight or a target weight.
 *
 * @param value - Anything, such as part of a request.
 * @returns Whether it is within {@link WEIGHT_RANGE}, with at most one decimal.
 */
export function isWeight(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    value >= WEIGHT_RANGE.min &&
    value <= WEIGHT_RANGE.max &&
    roundTo(value, WEIGHT_DECIMALS) === value
  );
}

/**
 * Reads a weight that a user typed, with a decimal point or comma.
 *
 * @param text - What was typed.
 * @returns The weight, or `null` when {@link isWeight} refuses it.
 */
export function parseWeight(text: string): number | null {
  const kilograms = parseDecimal(text, WEIGHT_DECIMALS);
  return isWeight(kilograms) ? kilograms : null;
}

/**
 * Finds the first day whose weight can be entered: the first one that Progress can show.
 *
 * @param today - The user's date, as `YYYY-MM-DD`.
 * @returns The day.
 */
export function firstWeightDay(today: string): string {
  return addDays(today, 1 - PERIODS.threeMonths);
}

/**
 * Checks that a weight can be entered for a day: today, or a day since {@link firstWeightDay}.
 *
 * @param day - The date, as `YYYY-MM-DD`.
 * @param now - The current time.
 * @returns Whether it is possible for a date that a user can have today.
 */
export function canHaveWeight(day: string, now: Date): boolean {
  const today = possibleTodays(now);
  return day >= firstWeightDay(today.first) && day <= today.last;
}

/**
 * Finds the day from which weights are needed for every period and the trend at its start.
 *
 * @param today - The user's date, as `YYYY-MM-DD`.
 * @returns The day.
 */
export function firstTrendDay(today: string): string {
  return addDays(firstWeightDay(today), -MAX_GAP_DAYS);
}

/** A logged weight, with the trend on its day. */
export interface TrendWeight extends Weight {
  /** The trend in kg, not rounded. */
  readonly trend: number;
}

/**
 * Smooths weights with a moving average that knows how many days are between them.
 *
 * The trend starts at the first weight. Each later weight moves it, by a tenth of the difference
 * after a day, by half after {@link HALF_LIFE_DAYS} and almost completely after a long gap. A later
 * weight never changes the trend of the days before it.
 *
 * @param weights - The weights, oldest first.
 * @returns The weights with their trend.
 */
export function calculateTrend(weights: readonly Weight[]): TrendWeight[] {
  const points: TrendWeight[] = [];
  for (const { day, kilograms } of weights) {
    const before = points.at(-1);
    const kept = before ? 0.5 ** (daysBetween(before.day, day) / HALF_LIFE_DAYS) : 0;
    const trend = kept * (before?.trend ?? 0) + (1 - kept) * kilograms;
    points.push({ day, kilograms, trend });
  }
  return points;
}

/** A point on the line of the trend. */
export interface TrendPoint {
  readonly day: string;
  /** The trend in kg, not rounded. */
  readonly trend: number;
}

/** The weight trend in a period. */
export interface PeriodTrend {
  readonly firstDay: string;
  readonly lastDay: string;
  /** The weights that were logged in the period. */
  readonly weights: readonly TrendWeight[];
  /**
   * The line. It ends at the last weight. It starts with the period when there is a weight at most
   * {@link MAX_GAP_DAYS} days before, and otherwise at the first weight.
   */
  readonly line: readonly TrendPoint[];
  /**
   * How far the trend moved along the line, in kg, or `null` when the line is a single point. It is
   * the difference of the rounded trends, so that it fits what is shown.
   */
  readonly change: number | null;
}

/**
 * Finds the weight trend in a period.
 *
 * @param weights - The weights since {@link firstTrendDay}, oldest first.
 * @param period - The period.
 * @param today - The user's date, as `YYYY-MM-DD`. The period ends then, or with a later weight,
 *   which exists after flying west.
 * @returns The trend.
 */
export function trendInPeriod(
  weights: readonly Weight[],
  period: Period,
  today: string,
): PeriodTrend {
  const all = calculateTrend(weights);
  const lastLogged = all.at(-1)?.day ?? today;
  const lastDay = lastLogged > today ? lastLogged : today;
  const firstDay = addDays(lastDay, 1 - PERIODS[period]);
  const logged = all.filter(({ day }) => day >= firstDay);
  const line: TrendPoint[] = logged.map(({ day, trend }) => ({ day, trend }));
  const before = all.at(-logged.length - 1);
  if (
    before &&
    logged.length > 0 &&
    logged[0].day > firstDay &&
    daysBetween(before.day, firstDay) <= MAX_GAP_DAYS
  ) {
    const [next] = logged;
    const share = daysBetween(before.day, firstDay) / daysBetween(before.day, next.day);
    line.unshift({ day: firstDay, trend: before.trend + share * (next.trend - before.trend) });
  }
  const change =
    line.length < 2
      ? null
      : roundWeight(roundWeight(line[line.length - 1].trend) - roundWeight(line[0].trend));
  return { firstDay, lastDay, weights: logged, line, change };
}

/**
 * Rounds a weight to what is shown.
 *
 * @param kilograms - The weight or trend.
 * @returns It with one decimal.
 */
export function roundWeight(kilograms: number): number {
  return roundTo(kilograms, WEIGHT_DECIMALS);
}
