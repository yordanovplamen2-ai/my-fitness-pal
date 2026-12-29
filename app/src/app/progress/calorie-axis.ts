/** The vertical axis of the calorie chart, in kcal. It starts at 0, because bars show amounts. */
export interface CalorieAxis {
  readonly max: number;
  /** The calories with a line and a label, from 0. */
  readonly ticks: readonly number[];
}

const MAX_STEPS = 5;
const MIN_STEP = 100;

/**
 * Finds the axis for the calories in a chart.
 *
 * @param calories - The bars and goals.
 * @returns The axis, which is long enough for all of them.
 */
export function createCalorieAxis(calories: readonly number[]): CalorieAxis {
  const highest = Math.max(...calories, 0);
  let step = MIN_STEP;
  // 100, 200, 500, 1000, 2000 and so on.
  for (let index = 1; highest / step > MAX_STEPS; index++) {
    step = MIN_STEP * [1, 2, 5][index % 3] * 10 ** Math.floor(index / 3);
  }
  const steps = Math.max(1, Math.ceil(highest / step));
  return { max: steps * step, ticks: Array.from({ length: steps + 1 }, (_, i) => i * step) };
}
