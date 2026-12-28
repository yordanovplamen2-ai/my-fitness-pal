import type { Nutrients, Serving } from '@calorie-tracker/shared';

/** A food in `generic-foods.json`. */
export interface GenericFood extends Nutrients {
  /** The food's ID in USDA FoodData Central. */
  readonly usdaId: number;
  readonly name: string;
  /** More words to find it by, which are not shown. */
  readonly otherNames: string;
  /** The first one is shown in search results. */
  readonly servings: readonly Serving[];
}
