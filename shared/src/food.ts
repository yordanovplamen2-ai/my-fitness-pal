import type { Macros } from './goals';

/** The nutrients that a food can leave unknown, in the order they are shown. */
export const OPTIONAL_NUTRIENTS = ['fibre', 'sugar', 'saturatedFat', 'salt'] as const;

/** What a food contains: calories in kcal, the rest in grams. */
export interface Nutrients extends Macros {
  readonly calories: number;
  /** `null` when unknown, like the ones below. */
  readonly fibre: number | null;
  readonly sugar: number | null;
  readonly saturatedFat: number | null;
  readonly salt: number | null;
}

/** A named amount of a food, such as a slice. */
export interface Serving {
  readonly name: string;
  readonly grams: number;
}

/** A food, with its nutrients per 100 g. */
export interface Food extends Nutrients {
  readonly id: string;
  readonly name: string;
  /** The most common one is first. There can be none. */
  readonly servings: readonly Serving[];
}

/** The body of `POST /api/foods/search`. It is not a `GET`, so that no log has the query in a URL. */
export interface SearchFoodsRequest {
  /** At most {@link MAX_FOOD_QUERY_LENGTH} characters. */
  readonly query: string;
}

/** The answer to `POST /api/foods/search`: the best matches first. */
export interface SearchFoodsResponse {
  readonly foods: readonly Food[];
}

export const MAX_FOOD_QUERY_LENGTH = 100;
