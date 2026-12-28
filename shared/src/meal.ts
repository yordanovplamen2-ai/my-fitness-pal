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

/** The hour at which the time for each meal ends. After the last one, it is snacks again. */
const MEAL_ENDS: readonly (readonly [number, Meal])[] = [
  [5, 'snacks'],
  [11, 'breakfast'],
  [15, 'lunch'],
  [17, 'snacks'],
  [22, 'dinner'],
];

/**
 * Finds the meal that fits the time of day. Only the user's device knows it, so the app calls this.
 *
 * @param now - The current time.
 * @returns The meal at this time in the device's time zone.
 */
export function mealAt(now: Date): Meal {
  return MEAL_ENDS.find(([end]) => now.getHours() < end)?.[1] ?? 'snacks';
}
