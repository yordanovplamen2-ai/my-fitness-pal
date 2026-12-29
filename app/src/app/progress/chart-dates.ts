import { addDays, daysBetween } from '@calorie-tracker/shared';

/** Which part of the period each date below a chart stands for. */
const DATE_SHARES = [0, 1 / 3, 2 / 3, 1];

/**
 * Finds the dates to write below a chart.
 *
 * @param firstDay - The first day in the chart, as `YYYY-MM-DD`.
 * @param lastDay - The last day in the chart.
 * @returns Four dates with about the same distance.
 */
export function findChartDates(firstDay: string, lastDay: string): string[] {
  const days = daysBetween(firstDay, lastDay);
  return DATE_SHARES.map((share) => addDays(firstDay, Math.round(share * days)));
}
