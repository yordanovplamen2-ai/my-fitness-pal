import { weekOf } from './day';
import { CALORIES_AND_MACROS, type Goals, type Macros } from './goals';
import { roundNutrient } from './nutrition';
import { type Period, PERIODS } from './weight';

/** What was eaten: calories in kcal, macros in grams. They are always known. */
export interface EatenAmounts extends Macros {
  readonly calories: number;
}

/** What was eaten on a day, and the goals that applied. */
export interface DayTotals {
  /** A date in the user's time zone, as `YYYY-MM-DD`. */
  readonly day: string;
  /** The total of the entries, each rounded as it is shown, or `null` without entries. */
  readonly eaten: EatenAmounts | null;
  /** The latest goals that started on or before the day, or `null` before the first ones. */
  readonly goals: Goals | null;
}

/** The body of `GET /api/day-totals?from=<day>&to=<day>`, for at most {@link MAX_TOTAL_DAYS}. */
export interface DayTotalsResponse {
  /** Every day from the first to the last, in order. */
  readonly days: readonly DayTotals[];
}

/** The most days that can be read at once: the longest period. */
export const MAX_TOTAL_DAYS = PERIODS.threeMonths;

/** The calories of a day, or their average in a week. */
export interface CalorieBar {
  readonly firstDay: string;
  /** The same as the first day for a single day. */
  readonly lastDay: string;
  /** Rounded, or `null` without entries. */
  readonly calories: number | null;
  /** The calorie goal, averaged over the same days as the calories, or over all without entries. */
  readonly goal: number | null;
  /** Whether it is today, which does not count towards averages. */
  readonly isToday: boolean;
}

/** What was eaten in a period, on average over the days with entries before today. */
export interface PeriodAverages {
  /** The days in the chart, in order. */
  readonly days: readonly DayTotals[];
  /** How many days with entries the averages are based on. */
  readonly loggedDays: number;
  /** Rounded as they are shown, or `null` without such days. */
  readonly eaten: EatenAmounts | null;
  /** The goals of the same days, averaged when they changed, or `null` when no day had goals. */
  readonly goals: Goals | null;
  /** Whether not all of these days had the same goals. Days without goals don't count. */
  readonly goalsChanged: boolean;
  /** How many of these days were before the first goals. */
  readonly daysWithoutGoals: number;
  /** Whether the bars are weeks from Monday to Sunday, as in 3 months, and not days. */
  readonly isWeekly: boolean;
  readonly bars: readonly CalorieBar[];
}

/**
 * Finds the averages in a period.
 *
 * @param totals - The days of the longest period, in order. The last one is today.
 * @param period - The period. It includes today, which only has a bar when bars are days.
 * @returns The averages.
 */
export function averagesInPeriod(totals: readonly DayTotals[], period: Period): PeriodAverages {
  const all = totals.slice(-PERIODS[period]);
  const past = all.slice(0, -1);
  const logged = past.filter(({ eaten }) => eaten);
  const goals = goalsOf(logged);
  const isWeekly = period === 'threeMonths';
  return {
    days: isWeekly ? past : all,
    loggedDays: logged.length,
    eaten: average(logged.flatMap(({ eaten }) => eaten ?? [])),
    goals: average(goals),
    goalsChanged: goals.some((one) =>
      CALORIES_AND_MACROS.some((name) => one[name] !== goals[0][name]),
    ),
    daysWithoutGoals: logged.length - goals.length,
    isWeekly,
    bars: isWeekly
      ? splitIntoWeeks(past).map((week) => createBar(week, false))
      : all.map((day, index) => createBar([day], index === all.length - 1)),
  };
}

function createBar(days: readonly DayTotals[], isToday: boolean): CalorieBar {
  const logged = days.filter(({ eaten }) => eaten);
  return {
    firstDay: days[0].day,
    lastDay: days[days.length - 1].day,
    calories: average(logged.flatMap(({ eaten }) => eaten ?? []))?.calories ?? null,
    goal: average(goalsOf(logged.length > 0 ? logged : days))?.calories ?? null,
    isToday,
  };
}

/** Splits days that follow each other. The first and the last week can be shorter. */
function splitIntoWeeks(days: readonly DayTotals[]): DayTotals[][] {
  const weeks = new Map<string, DayTotals[]>();
  for (const day of days) {
    const [monday] = weekOf(day.day);
    weeks.set(monday, [...(weeks.get(monday) ?? []), day]);
  }
  return [...weeks.values()];
}

function goalsOf(days: readonly DayTotals[]): Goals[] {
  return days.flatMap(({ goals }) => goals ?? []);
}

function average(amounts: readonly EatenAmounts[]): EatenAmounts | null {
  if (amounts.length === 0) {
    return null;
  }
  const averageOf = (name: (typeof CALORIES_AND_MACROS)[number]) =>
    roundNutrient(name, amounts.reduce((sum, one) => sum + one[name], 0) / amounts.length);
  return {
    calories: averageOf('calories'),
    protein: averageOf('protein'),
    carbs: averageOf('carbs'),
    fat: averageOf('fat'),
  };
}
