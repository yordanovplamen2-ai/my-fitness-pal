import type { DescribedPart } from './description';
import type { DescriptionLanguage } from './description-words';
import type { WeighedAmount } from './entry';
import type { FoodNames } from './food-names';
import type { Macros } from './goals';
import type { SavedMeal } from './saved-meal';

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
  /** In English for our foods. Amounts refer to it, whatever the app's language. */
  readonly name: string;
  readonly grams: number;
  /** The name in Bulgarian, after one and after more. Only our foods have it. */
  readonly bg?: { readonly one: string; readonly many: string };
}

/** A food, with its nutrients per 100 g. */
export interface Food extends FoodNames, Nutrients {
  readonly id: string;
  /** The most common one is first. There can be none. */
  readonly servings: readonly Serving[];
}

/** The body of `POST /api/foods/search`. It is not a `GET`, so that no log has the query in a URL. */
export interface SearchFoodsRequest {
  /** At most {@link MAX_FOOD_QUERY_LENGTH} characters. */
  readonly query: string;
}

/**
 * The body of `GET /api/foods/open-food-facts`: a part of the products that we have from there. The
 * next part is at `?after=<next>`.
 */
export interface ProductListResponse {
  readonly products: readonly object[];
  /** The last barcode of this part. It is `null` in the last part, and missing in an earlier version. */
  readonly next?: string | null;
  /** The credit, the licence and the units. */
  readonly [about: string]: unknown;
}

/** A food that a search found. */
export interface FoundFood extends Food {
  /** Whether the user who searches added it, or another one, who is never named. */
  readonly addedBy: 'me' | 'other' | null;
  /** As `parseBarcode` returns it, or `null` for a food without one. */
  readonly barcode: string | null;
  /** Whether some of its values come from Open Food Facts, which has to be credited then. */
  readonly fromOpenFoodFacts: boolean;
}

/**
 * Checks whether a found food has a name that nobody checked, so that a search may lack a better
 * match: it is from another user or from Open Food Facts.
 *
 * @param food - The food.
 * @returns Whether it is not the user's own and not from us or USDA.
 */
export function isFromVolunteers({ addedBy, fromOpenFoodFacts }: FoundFood): boolean {
  return addedBy === 'other' || (addedBy === null && fromOpenFoodFacts);
}

/** A food that the user logs often. */
export interface FrequentFood extends FoundFood {
  /** The amount that the user usually logs, which the food can be logged with now. */
  readonly usual: WeighedAmount;
}

/** The body of `GET /api/foods/frequent`: the most frequent first. It is empty for a new user. */
export interface FrequentFoodsResponse {
  readonly foods: readonly FrequentFood[];
}

/** What Open Food Facts knows of a product that can't be saved without the user, per 100 g. */
export interface IncompleteProduct extends Pick<Food, 'servings'> {
  /** Empty when unknown. */
  readonly name: string;
  /** Each one is `null` when it is unknown or not possible. */
  readonly nutrients: Readonly<Record<keyof Nutrients, number | null>>;
}

/** The answer to `POST /api/foods/search`: the best matches first. */
export interface SearchFoodsResponse {
  readonly foods: readonly FoundFood[];
}

/**
 * The body of `POST /api/foods/find-barcode`. It is not a `GET`, so that no log has the barcode in a
 * URL.
 */
export interface FindBarcodeRequest {
  /** The digits in any form that `parseBarcode` reads. */
  readonly barcode: string;
}

/** The answer to `POST /api/foods/find-barcode`. */
export interface FindBarcodeResponse {
  /**
   * The product: the user's own before one for everyone, or one that was just found at Open Food
   * Facts. It is `null` when there is none.
   */
  readonly food: FoundFood | null;
  /** What Open Food Facts knows of the product, when it lacks something or its values don't fit. */
  readonly incomplete: IncompleteProduct | null;
  /** Whether Open Food Facts could not be asked, so that it may have the product. */
  readonly lookupFailed: boolean;
}

/** How many parts of a description are matched with foods. */
export const MAX_DESCRIBED_FOODS = 20;

/**
 * The body of `POST /api/foods/describe`. It is not a `GET`, so that no log has the text in a URL.
 * Nothing of it is stored.
 */
export interface DescribeFoodsRequest {
  /** At most `MAX_DESCRIPTION_LENGTH` characters. */
  readonly text: string;
  readonly language: DescriptionLanguage;
}

/** A part of a description, with the food or saved meal that matches it best. */
export interface MatchedPart extends DescribedPart {
  /** `skipped` is a part after the first {@link MAX_DESCRIBED_FOODS}, which was not searched for. */
  readonly state: 'found' | 'unknown' | 'skipped';
  readonly food: FoundFood | null;
  /** One of the user's saved meals that has exactly this name, in place of a food. */
  readonly savedMeal: SavedMeal | null;
  /** The user's last amount of the food, when the part has none. The food can be logged with it now. */
  readonly lastAmount: WeighedAmount | null;
}

/** The answer to `POST /api/foods/describe`: every part in its order. */
export interface DescribeFoodsResponse {
  readonly parts: readonly MatchedPart[];
}

/** The body of `GET /api/foods/<id>/last-amount`. */
export interface LastAmountResponse {
  /** An amount that the food can be logged with now, or `null` when the user never logged it. */
  readonly lastAmount: WeighedAmount | null;
}

/** A food from USDA FoodData Central, which our database may not have yet. */
export interface UsdaFood extends Omit<Food, 'id'> {
  /** The food's ID in FoodData Central. */
  readonly usdaId: number;
}

/**
 * The answer to `POST /api/foods/search-more`, which takes a {@link SearchFoodsRequest} and looks in
 * FoodData Central: the best matches first.
 *
 * The status of an error is 429 after too many searches, 503 when FoodData Central is not available
 * to us, and 502 when it does not answer well.
 */
export interface SearchMoreFoodsResponse {
  readonly foods: readonly UsdaFood[];
}

export const MAX_FOOD_QUERY_LENGTH = 100;
