import { type Food, type Nutrients, OPTIONAL_NUTRIENTS, type Serving } from './food';
import { caloriesInMacros, MACROS } from './goals';
import { roundTo } from './nutrition';

/** How many foods a user can have, because each search reads all of them. */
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
export type FoodDetails = Omit<Food, 'id'>;

/** A food that the user added. */
export interface MyFood extends Food {
  /** Changes with each save. */
  readonly revision: string;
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
 * The status of an error is 412 when the food was changed elsewhere, 404 when it is gone, and 422
 * above {@link MAX_MY_FOODS}.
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

  const name = cleanName(input.name);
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
    const name = cleanName(serving?.name);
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

/** Writes a name on one line, with every letter as one character. */
function cleanName(value: unknown): unknown {
  return typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : value;
}

function findNameProblem(name: unknown, maxLength: number): FoodProblem | null {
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
