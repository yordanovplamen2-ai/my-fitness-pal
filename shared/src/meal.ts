/** The four parts of a day, in the order they are shown. */
export const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'] as const;

export type Meal = (typeof MEALS)[number];
