import { type Food, type Nutrients, OPTIONAL_NUTRIENTS, type Serving } from './food';
import { caloriesInMacros, MACROS } from './goals';
import { chooseName, chooseServingName } from './food-names';
import { roundTo } from './nutrition';
import type { Language } from './settings';

/** How many foods a user can have, so that one user cannot fill the database. */
export const MAX_MY_FOODS = 500;

/** How many unanswered attempts a request can name. */
export const MAX_SAVE_ATTEMPTS = 20;

/** Bounds for a food that a user enters. Nutrients are per 100 g. */
export const FOOD_LIMITS = {
  nameLength: 100,
  /** What pure fat has on a label. */
  calories: 900,
  nutrientGrams: 100,
  /** As many as labels have. More are refused, because "1,500" could mean 1.5 or 1500. */
  nutrientDecimals: 2,
  servings: 10,
  servingNameLength: 50,
  minServingGrams: 0.1,
  maxServingGrams: 5000,
  servingDecimals: 1,
} as const;

/** How far calories can be from the macros: the larger of the two. */
const TOLERANCE = { kcal: 20, share: 0.15 } as const;

/** What fibre has on labels in the EU. Others give it none, or as much as other carbs. */
const FIBRE_KCAL_PER_GRAM = 2;

/** What a user enters about a food, with its nutrients per 100 g. */
export type FoodDetails = Omit<Food, 'id' | 'nameBg'>;

/** A food that the user added. */
export interface MyFood extends Food {
  /** Changes with each save. */
  readonly revision: string;
  /** Whether everyone can find it. */
  readonly shared: boolean;
  /**
   * The ID of the food that this one corrects, and replaces in the user's search. It is `null` for
   * other foods, and after that food was deleted. A corrected copy can't be shared.
   */
  readonly copyOf: string | null;
  /** As `parseBarcode` returns it, or `null` for a food without one. */
  readonly barcode: string | null;
  /** Whether it started with values from Open Food Facts, which has to be credited then. */
  readonly fromOpenFoodFacts: boolean;
}

/** The body of `GET /api/my-foods`: the foods that the user added, by name. */
export interface MyFoodsResponse {
  readonly foods: readonly MyFood[];
}

/**
 * The body of `PUT /api/my-foods/<id>`, which is answered with the {@link MyFood}.
 *
 * It adds a food or replaces all of it. The app chooses the ID of a new food. `DELETE` on the same
 * address, with `?userId=<userId>`, removes it.
 *
 * The status of an error is 412 when the food was changed elsewhere, 404 when it is gone, 422 above
 * {@link MAX_MY_FOODS}, and 423 when it would be the second shared product with its barcode.
 */
export interface SaveMyFoodRequest extends FoodDetails {
  /** The user who saves it. Another one can have signed in since, in another tab. */
  readonly userId: string;
  /** The revision that was edited, or `null` for a new food. */
  readonly basedOn: string | null;
  /**
   * The new revision, a UUID that the app chooses. It stays the same when the same food is sent again,
   * and differs when anything was changed, so that another device notices it.
   */
  readonly revision: string;
  /**
   * The revisions of earlier attempts without an answer, which can be stored already. This one
   * replaces them. At most {@link MAX_SAVE_ATTEMPTS}.
   */
  readonly attempts: readonly string[];
  /** Whether everyone can find it. Without it, that stays as it is, and a new food is private. */
  readonly shared?: boolean;
  /**
   * The ID of the food that a new one corrects. It is ignored when the user can't see that food
   * anymore, so that nothing typed is lost, and for the user's own foods.
   */
  readonly copyOf?: string | null;
  /**
   * The barcode of a new food, in any form that `parseBarcode` reads. It can't be changed later. A
   * corrected copy gets the one of its original instead. A product with a shop barcode can't be
   * shared.
   */
  readonly barcode?: string | null;
  /**
   * Whether a new food starts with values from Open Food Facts. It needs a barcode then, and it can't
   * be changed later.
   */
  readonly fromOpenFoodFacts?: boolean;
}

/** Anything in place of what a user enters, such as part of a request. */
export type FoodInput = Readonly<Partial<Record<keyof FoodDetails, unknown>>>;

/** A part of the form for a food. `macros` stands for their sum. */
export type FoodField =
  keyof FoodDetails | 'macros' | `serving-${number}-name` | `serving-${number}-grams`;

/** What is wrong with a {@link FoodField}. */
export type FoodProblem =
  | 'missing'
  /** Not readable, or not within {@link FOOD_LIMITS}. */
  | 'invalid'
  /** More than 100 g in 100 g. */
  | 'tooMuch'
  /** More sugar than carbs, or more saturated fat than fat. */
  | 'aboveWhole'
  /** Another serving has the name. */
  | 'taken';

/** The result of {@link checkFood}. */
export interface CheckedFood {
  /** The food with clean names, or `null` when there is a problem. */
  readonly food: FoodDetails | null;
  readonly problems: Readonly<Partial<Record<FoodField, FoodProblem>>>;
}

/**
 * Checks a food that a user enters.
 *
 * @param input - The food. A nutrient that was left empty is `null`.
 * @returns The food, or what is wrong with it.
 */
export function checkFood(input: FoodInput): CheckedFood {
  const problems: Partial<Record<FoodField, FoodProblem>> = {};
  const note = (field: FoodField, problem: FoodProblem | null) => {
    if (problem) {
      problems[field] = problem;
    }
  };

  const name = typeof input.name === 'string' ? cleanName(input.name) : input.name;
  note('name', findNameProblem(name, FOOD_LIMITS.nameLength));

  note('calories', findNutrientProblem(input.calories, FOOD_LIMITS.calories));
  for (const macro of MACROS) {
    note(macro, findNutrientProblem(input[macro], FOOD_LIMITS.nutrientGrams));
  }
  for (const nutrient of OPTIONAL_NUTRIENTS) {
    if (input[nutrient] !== null) {
      note(nutrient, findNutrientProblem(input[nutrient], FOOD_LIMITS.nutrientGrams));
    }
  }
  const known = (field: keyof Nutrients) => (problems[field] ? 0 : Number(input[field]));
  if (roundTo(known('protein') + known('carbs') + known('fat'), 2) > 100) {
    note('macros', 'tooMuch');
  }
  for (const [part, whole] of [
    ['sugar', 'carbs'],
    ['saturatedFat', 'fat'],
  ] as const) {
    if (!problems[whole] && known(part) > known(whole)) {
      note(part, 'aboveWhole');
    }
  }

  const servings = readServings(input.servings, note);
  if (Object.keys(problems).length > 0) {
    return { food: null, problems };
  }
  const { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt } = input as Nutrients;
  const nutrients = { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt };
  return { food: { name: name as string, ...nutrients, servings }, problems };
}

/**
 * Compares the calories of a food with its macros.
 *
 * Labels in the EU have fibre next to the carbs, with 2 kcal per gram, and others as part of the
 * carbs, often without energy. It can't be known which one it is, so both fit.
 *
 * @param nutrients - The calories, macros and fibre per 100 g.
 * @returns The nearest calories that fit, or `null` when they roughly match. Foods with alcohol or
 *   sweeteners don't match, although they can be right.
 */
export function expectedCalories(
  nutrients: Pick<Nutrients, 'calories' | 'fibre' | (typeof MACROS)[number]>,
): number | null {
  const { calories, carbs } = nutrients;
  const fibre = nutrients.fibre ?? 0;
  const least = caloriesInMacros({ ...nutrients, carbs: Math.max(0, carbs - fibre) });
  const most = caloriesInMacros(nutrients) + Math.round(fibre * FIBRE_KCAL_PER_GRAM);
  const nearest = Math.min(Math.max(calories, least), most);
  const tolerance = Math.max(TOLERANCE.kcal, nearest * TOLERANCE.share);
  return Math.abs(calories - nearest) > tolerance ? nearest : null;
}

function readServings(
  value: unknown,
  note: (field: FoodField, problem: FoodProblem | null) => void,
): Serving[] {
  if (!Array.isArray(value) || value.length > FOOD_LIMITS.servings) {
    note('servings', 'invalid');
    return [];
  }
  const taken = new Set<string>();
  return (value as (Partial<Record<keyof Serving, unknown>> | null)[]).map((serving, index) => {
    const name = typeof serving?.name === 'string' ? cleanName(serving.name) : serving?.name;
    const key = String(name).toLowerCase();
    note(
      `serving-${index}-name`,
      findNameProblem(name, FOOD_LIMITS.servingNameLength) ?? (taken.has(key) ? 'taken' : null),
    );
    taken.add(key);
    const grams = serving?.grams;
    note(
      `serving-${index}-grams`,
      findNumberProblem(
        grams,
        FOOD_LIMITS.minServingGrams,
        FOOD_LIMITS.maxServingGrams,
        FOOD_LIMITS.servingDecimals,
      ),
    );
    return { name: name as string, grams: grams as number };
  });
}

/**
 * Changes a food as little as needed to pass {@link checkFood}, to start a corrected copy with it.
 *
 * Foods from USDA have more decimals, up to 902 kcal, and rounded values that add up to slightly
 * more than their whole.
 *
 * The food has one name, so it is the one that the user sees. The servings' are, too.
 *
 * @param food - The food.
 * @param language - The app's language.
 * @returns The food within {@link FOOD_LIMITS}.
 */
export function fitFood(food: Food, language: Language): FoodDetails {
  const { nameLength, nutrientDecimals, servingDecimals } = FOOD_LIMITS;
  const fit = (value: number, max: number) => Math.min(roundTo(value, nutrientDecimals), max);
  const fitOptional = (value: number | null, max: number = FOOD_LIMITS.nutrientGrams) =>
    value === null ? null : fit(value, max);
  const macros = {
    protein: fit(food.protein, FOOD_LIMITS.nutrientGrams),
    carbs: fit(food.carbs, FOOD_LIMITS.nutrientGrams),
    fat: fit(food.fat, FOOD_LIMITS.nutrientGrams),
  };
  const excess = macros.protein + macros.carbs + macros.fat - 100;
  if (excess > 0) {
    const [largest] = [...MACROS].sort((one, other) => macros[other] - macros[one]);
    macros[largest] = roundTo(macros[largest] - excess, nutrientDecimals);
  }
  const servings = new Map<string, Serving>();
  for (const serving of food.servings) {
    const shown = chooseServingName(serving, language, true).text;
    const name = shown.slice(0, FOOD_LIMITS.servingNameLength).trim();
    const grams = roundTo(serving.grams, servingDecimals);
    const isWithin = grams >= FOOD_LIMITS.minServingGrams && grams <= FOOD_LIMITS.maxServingGrams;
    if (isWithin && !servings.has(name.toLowerCase())) {
      servings.set(name.toLowerCase(), { name, grams });
    }
  }
  return {
    name: chooseName(food, language).text.slice(0, nameLength).trim(),
    calories: fit(food.calories, FOOD_LIMITS.calories),
    ...macros,
    fibre: fitOptional(food.fibre),
    sugar: fitOptional(food.sugar, macros.carbs),
    saturatedFat: fitOptional(food.saturatedFat, macros.fat),
    salt: fitOptional(food.salt),
    servings: [...servings.values()].slice(0, FOOD_LIMITS.servings),
  };
}

/**
 * Writes a name on one line, with every letter as one character. Marks that change the direction of
 * text are removed, because they could garble what is shown to others next to the name.
 *
 * @param name - The name.
 * @returns The clean name.
 */
export function cleanName(name: string): string {
  return name
    .normalize('NFC')
    .replace(/\p{Bidi_Control}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Checks a name that a user enters.
 *
 * @param name - The name, after {@link cleanName}. Anything, such as part of a request.
 * @param maxLength - How many characters it can have.
 * @returns What is wrong with it, or `null`.
 */
export function findNameProblem(name: unknown, maxLength: number): FoodProblem | null {
  if (name === '') {
    return 'missing';
  }
  const valid =
    typeof name === 'string' &&
    name.length <= maxLength &&
    // Otherwise no search finds it.
    /[\p{L}\p{N}]/u.test(name) &&
    // The database can't store these.
    !/[\p{Cc}\p{Cs}]/u.test(name);
  return valid ? null : 'invalid';
}

function findNutrientProblem(value: unknown, max: number): FoodProblem | null {
  return findNumberProblem(value, 0, max, FOOD_LIMITS.nutrientDecimals);
}

function findNumberProblem(
  value: unknown,
  min: number,
  max: number,
  decimals: number,
): FoodProblem | null {
  if (value === null) {
    return 'missing';
  }
  const valid =
    typeof value === 'number' && value >= min && value <= max && roundTo(value, decimals) === value;
  return valid ? null : 'invalid';
}
