/** The vertical axis of the weight chart, in whole kilograms. */
export interface WeightAxis {
  readonly min: number;
  readonly max: number;
  /** The weights with a line and a label, from the lowest. */
  readonly ticks: readonly number[];
  /** Whether the target weight is on the axis. */
  readonly hasTarget: boolean;
}

/** Keeps a change of some hundred grams from looking dramatic. */
const MIN_SPAN = 4;

/** A target weight that makes the axis longer than this would flatten the trend, and is left out. */
const MAX_SPAN_WITH_TARGET = 10;

const STEPS = [1, 2, 5, 10, 20, 50, 100];
const MAX_STEPS = 5;

/**
 * Finds the axis for the weights in a chart.
 *
 * @param weights - The logged weights and the trend, at least one.
 * @param target - The target weight, or `null`.
 * @returns The axis. It does not start at 0, because weights are never near it.
 */
export function createWeightAxis(weights: readonly number[], target: number | null): WeightAxis {
  const [low, high] = [Math.min(...weights), Math.max(...weights)];
  const [lowWithTarget, highWithTarget] = [
    Math.min(low, target ?? low),
    Math.max(high, target ?? high),
  ];
  const hasTarget =
    target !== null &&
    (highWithTarget - lowWithTarget <= MAX_SPAN_WITH_TARGET || (target >= low && target <= high));
  const [first, last] = hasTarget ? [lowWithTarget, highWithTarget] : [low, high];
  const missing = Math.max(0, MIN_SPAN - (last - first)) / 2;
  const span = last - first + 2 * missing;
  const step = STEPS.find((size) => span / size <= MAX_STEPS) ?? STEPS[STEPS.length - 1];
  const min = Math.floor((first - missing) / step) * step;
  const max = Math.ceil((last + missing) / step) * step;
  const ticks = Array.from({ length: (max - min) / step + 1 }, (_, index) => min + index * step);
  return { min, max, ticks, hasTarget };
}
