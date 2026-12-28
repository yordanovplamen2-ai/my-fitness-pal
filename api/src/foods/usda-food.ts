import type { Serving, UsdaFood } from '@calorie-tracker/shared';

/** USDA's numbers of the nutrients we store. Energy can come in several ways, the best one first. */
const NUTRIENT_NUMBERS = {
  // As used in most data, then by Atwater's specific and general factors, then in kJ.
  calories: ['208', '958', '957', '268'],
  protein: ['203'],
  carbs: ['205'],
  fat: ['204'],
  fibre: ['291'],
  sugar: ['269'],
  saturatedFat: ['606'],
  sodium: ['307'],
} as const;

/** All of {@link NUTRIENT_NUMBERS}, to ask USDA for only these. */
export const WANTED_NUTRIENTS = Object.values(NUTRIENT_NUMBERS).flat().map(Number);

/**
 * The data that we use: per 100 g, with calories and macros.
 *
 * - Foundation has the foods of SR Legacy again under other IDs, new ones after each update, and
 *   calories are often missing.
 * - Branded has American products by barcode, which are not sold here, from labels per serving.
 */
export const DATA_TYPES = ['SR Legacy', 'Survey (FNDDS)'];

const KCAL_PER_UNIT: Readonly<Record<string, number>> = { kcal: 1, kj: 1 / 4.184 };
const GRAMS_PER_UNIT: Readonly<Record<string, number>> = { g: 1, mg: 0.001 };

/** Pure fat has the most: 902 kcal in USDA's data. */
const MAX_CALORIES = 902;
/** The macros of pure fats add up to slightly more than 100 g in USDA's data. */
const MAX_MACROS = 101;
/** The most that can be logged at once. */
const MAX_SERVING_GRAMS = 5000;

/** Units that we don't use, such as in "fl oz (no ice)". */
const IMPERIAL =
  /^(fl )?(oz|ounces?|lbs?|pounds?|pints?|quarts?|gallons?|((cubic|surface) )?inch)\b/i;

/** The attributes of a food that hold other names for it. */
const OTHER_NAMES_ATTRIBUTE = 'Additional Description';

/** A food from USDA, as we save it. */
export interface UsdaFoodDetails extends UsdaFood {
  /** More words to find it by, which are not shown. */
  readonly otherNames: string;
}

/** The parts we read of a food in USDA's answer to `/foods`. Any of them can be missing. */
export interface UsdaAnswer {
  readonly fdcId?: number;
  readonly dataType?: string;
  readonly description?: string;
  readonly foodNutrients?: readonly {
    readonly nutrient?: { readonly number?: string; readonly unitName?: string };
    readonly amount?: number;
  }[];
  readonly foodPortions?: readonly UsdaPortion[];
  readonly foodAttributes?: readonly {
    readonly value?: unknown;
    readonly foodAttributeType?: { readonly name?: string };
  }[];
}

interface UsdaPortion {
  readonly sequenceNumber?: number;
  /** Only in FNDDS, such as "1 cup". */
  readonly portionDescription?: string;
  /** In SR Legacy the unit of `amount`, such as "cup", and in FNDDS a code. */
  readonly modifier?: string;
  readonly amount?: number;
  readonly gramWeight?: number;
}

/**
 * Converts sodium to salt, as labels in the EU do.
 *
 * @param sodium - The sodium in grams.
 * @returns The salt in grams.
 */
export function saltInSodium(sodium: number): number {
  return sodium * 2.5;
}

/**
 * Converts a food from USDA to ours, per 100 g.
 *
 * @param answer - The food in USDA's answer.
 * @returns The food, or `null` when it is of other data, has no calories or macros, or has values
 *   that are not possible. An unknown optional nutrient is `null`.
 */
export function readUsdaFood(answer: UsdaAnswer): UsdaFoodDetails | null {
  const calories = readNutrient(answer, 'calories', KCAL_PER_UNIT);
  const readGrams = (name: keyof typeof NUTRIENT_NUMBERS) =>
    readNutrient(answer, name, GRAMS_PER_UNIT);
  const [protein, carbs, fat] = [readGrams('protein'), readGrams('carbs'), readGrams('fat')];
  const { fdcId, dataType = '', description } = answer;
  const name = description?.trim();
  if (
    !fdcId ||
    !name ||
    !DATA_TYPES.includes(dataType) ||
    calories === null ||
    protein === null ||
    carbs === null ||
    fat === null ||
    calories > MAX_CALORIES ||
    protein + carbs + fat > MAX_MACROS
  ) {
    return null;
  }
  const readOptional = (nutrient: 'fibre' | 'sugar' | 'saturatedFat' | 'sodium') => {
    const amount = readGrams(nutrient);
    return amount === null || amount > 100 ? null : amount;
  };
  const sodium = readOptional('sodium');
  const salt = sodium === null ? null : saltInSodium(sodium);
  return {
    usdaId: fdcId,
    name,
    otherNames: readOtherNames(answer),
    calories: round(calories, 3),
    protein: round(protein, 3),
    carbs: round(carbs, 3),
    fat: round(fat, 3),
    fibre: roundKnown(readOptional('fibre')),
    sugar: roundKnown(readOptional('sugar')),
    saturatedFat: roundKnown(readOptional('saturatedFat')),
    salt: salt === null || salt > 100 ? null : round(salt, 3),
    servings: readServings(answer.foodPortions ?? []),
  };
}

function readNutrient(
  { foodNutrients = [] }: UsdaAnswer,
  name: keyof typeof NUTRIENT_NUMBERS,
  units: Readonly<Record<string, number>>,
): number | null {
  for (const number of NUTRIENT_NUMBERS[name]) {
    for (const { nutrient, amount } of foodNutrients) {
      const factor = units[nutrient?.unitName?.toLowerCase() ?? ''];
      if (nutrient?.number === number && factor && isAmount(amount)) {
        return amount * factor;
      }
    }
  }
  return null;
}

function readOtherNames({ foodAttributes = [] }: UsdaAnswer): string {
  return foodAttributes
    .filter(({ foodAttributeType }) => foodAttributeType?.name === OTHER_NAMES_ATTRIBUTE)
    .map(({ value }) => value)
    .filter((value) => typeof value === 'string')
    .join('; ');
}

function readServings(portions: readonly UsdaPortion[]): Serving[] {
  const servings = new Map<string, number>();
  const inOrder = [...portions].sort((a, b) => (a.sequenceNumber ?? 0) - (b.sequenceNumber ?? 0));
  for (const { portionDescription, modifier, amount, gramWeight } of inOrder) {
    // Others are no servings, such as "Quantity not specified", or several ones, such as "5 balls".
    const name =
      portionDescription === undefined
        ? modifier?.trim()
        : /^1 (.+)$/.exec(portionDescription)?.[1];
    const grams = isAmount(gramWeight) ? round(gramWeight / (amount ?? 1), 1) : 0;
    if (name && !IMPERIAL.test(name) && !servings.has(name) && isServing(grams)) {
      servings.set(name, grams);
    }
  }
  return [...servings].map(([name, grams]) => ({ name, grams }));
}

function isAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isServing(grams: number): boolean {
  return grams > 0 && grams <= MAX_SERVING_GRAMS;
}

function roundKnown(value: number | null): number | null {
  return value === null ? null : round(value, 3);
}

function round(value: number, decimals: number): number {
  return Number(value.toFixed(decimals));
}
