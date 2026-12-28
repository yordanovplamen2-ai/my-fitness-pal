/** The four parts of a day, in the order they are shown. */
export const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'] as const;

export type Meal = (typeof MEALS)[number];

/**
 * Checks a meal.
 *
 * @param value - Anything, such as part of a request.
 * @returns Whether it is one of {@link MEALS}.
 */
export function isMeal(value: unknown): value is Meal {
  return (MEALS as readonly unknown[]).includes(value);
}
