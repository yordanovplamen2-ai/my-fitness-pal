import type { Nutrients, Serving } from '@calorie-tracker/shared';

/** A food in `generic-foods.json`. */
export interface GenericFood extends Nutrients {
  /** The food's ID in USDA FoodData Central, or `null` for a calculated food. */
  readonly usdaId: number | null;
  /** Our own ID of a calculated food, or `null` for a food from USDA. */
  readonly localId: string | null;
  readonly name: string;
  readonly nameBg: string;
  /** More words to find it by in both languages, which are not shown. */
  readonly otherNames: string;
  /** The first one is shown in search results. */
  readonly servings: readonly Serving[];
}
