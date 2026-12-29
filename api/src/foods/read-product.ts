import {
  checkFood,
  cleanName,
  expectedCalories,
  FOOD_LIMITS,
  type FoodDetails,
  type IncompleteProduct,
  MACROS,
  type Nutrients,
  removeAccents,
  roundTo,
  type Serving,
  textLanguage,
} from '@calorie-tracker/shared';
import { KJ_PER_KCAL, saltInSodium } from './read-usda-food';

const MAX_OTHER_NAMES_LENGTH = 500;
/** Longer texts take too much time. */
const MAX_TEXT_LENGTH = 500;
/** One percent by volume is 0.79 g in 100 ml, with 7 kcal per gram. */
const KCAL_PER_PERCENT_ALCOHOL = 5.5;

/** "< 0.5" is close enough to 0.5, "> 5" could be anything, and "~" is calculated. */
const USABLE_MODIFIERS: readonly unknown[] = [undefined, null, '', '<', '<=', '≤'];

/** Values from a label. The others are estimates, and we don't take an estimate for a fact. */
const LABEL_SOURCES = ['packaging', 'manufacturer'];

/** An amount with its unit at the end of a serving's name, such as "(30 g)". */
const AMOUNT_AT_END =
  /[\s([]*\d+(?:[.,]\d+)?\s*(?:g|gr|gram|grams|ml|cl|l|г|гр|грама|мл|л)[.)\]\s]*$/i;

/** The fields that we ask Open Food Facts for. */
export const PRODUCT_FIELDS = [
  'code',
  'product_type',
  'product_name_bg',
  'product_name_en',
  'product_name',
  'brands',
  'serving_size',
  'serving_quantity',
  'serving_quantity_unit',
  'nutrition',
] as const;

/**
 * What we read of a product at Open Food Facts (product schema 1004). Volunteers enter it, so that
 * anything can be missing or be of another type.
 */
export type ProductAnswer = Readonly<Partial<Record<(typeof PRODUCT_FIELDS)[number], unknown>>>;

/** A product from Open Food Facts: one to save, or what is known of it. */
export type ReadProduct =
  | {
      /** Its name is in English when Open Food Facts has one, or else its only name. */
      readonly food: FoodDetails;
      /** The Bulgarian name, or `null` when there is no other name or the two are the same. */
      readonly nameBg: string | null;
      readonly otherNames: string;
    }
  | { readonly food: null; readonly incomplete: IncompleteProduct };

/** Nutrients that can each be unknown. */
type KnownNutrients = Record<keyof Nutrients, number | null>;

/**
 * Converts a product from Open Food Facts to ours, per 100 g.
 *
 * Drinks have their values per 100 ml. We count 1 ml as 1 g, so that they are right when the user
 * enters millilitres as grams.
 *
 * @param answer - The product.
 * @returns The product to save, or what is known when it has no name, calories or macros, or when
 *   its calories don't fit its macros. It is `null` when nothing is known. A nutrient that is
 *   missing, estimated or not possible is `null`.
 */
export function readProduct(answer: ProductAnswer): ReadProduct | null {
  const name = readName(answer);
  const amounts = readLabel(answer);
  const alcohol = readAmount(amounts.alcohol, '% vol', 100) ?? 0;
  const nutrients = readNutrients(amounts, alcohol);
  const servings = readServings(answer);
  if (!name && Object.values(nutrients).every((amount) => amount === null)) {
    return null;
  }
  const both = readBothNames(answer);
  const { food } = checkFood({ name: both.name, ...nutrients, servings });
  // Everyone would find it, so a user checks values that don't fit together.
  if (!food || !fitsMacros(food, alcohol)) {
    return { food: null, incomplete: { name, nutrients, servings } };
  }
  const { nameBg } = both;
  return { food, nameBg, otherNames: readOtherNames(answer, [food.name, nameBg ?? food.name]) };
}

/**
 * Checks whether a label gives the calories and all macros, also when the values are not possible.
 *
 * @param answer - The product.
 * @returns Whether `readProduct` had all of them to read.
 */
export function hasCaloriesAndMacros(answer: ProductAnswer): boolean {
  const amounts = readLabel(answer);
  const isGiven = (name: string) => {
    const { value, source, modifier } = readObject(amounts[name]);
    return (
      value !== undefined &&
      value !== null &&
      LABEL_SOURCES.includes(String(source)) &&
      USABLE_MODIFIERS.includes(modifier)
    );
  };
  return [
    ['energy-kcal', 'energy-kj'],
    ['proteins'],
    ['carbohydrates', 'carbohydrates-total'],
    ['fat'],
  ].every((names) => names.some(isGiven));
}

/** Prefers Bulgarian, then English, then the product's own language. */
function readName(answer: ProductAnswer): string {
  return addBrand(readNames(answer).at(0), answer);
}

/** Finds the names in English and Bulgarian. A product without an English one has only one name. */
function readBothNames(answer: ProductAnswer): { name: string; nameBg: string | null } {
  const { product_name_bg, product_name_en, product_name } = answer;
  const [bulgarian, english, own] = [product_name_bg, product_name_en, product_name].map(readText);
  if (!hasWord(english) || isBulgarian(english)) {
    return { name: readName(answer), nameBg: null };
  }
  const name = addBrand(english, answer);
  const other = hasWord(bulgarian) ? bulgarian : isBulgarian(own) ? own : english;
  const nameBg = addBrand(other, answer);
  return { name, nameBg: nameBg === name ? null : nameBg };
}

/** The brand comes last. */
function addBrand(name: string | undefined, answer: ProductAnswer): string {
  const brands = readBrands(answer);
  const max = FOOD_LIMITS.nameLength;
  const known = name ?? brands.at(0) ?? '';
  const isNamed = brands.some((brand) => known.toLowerCase().includes(brand.toLowerCase()));
  const full = isNamed || brands.length === 0 ? known : `${known}, ${brands[0]}`;
  return cut(full.length > max ? known : full, max);
}

/** More words to find it by: its names in other languages, and all without accents. */
function readOtherNames(answer: ProductAnswer, shown: readonly string[]): string {
  const others = [...readNames(answer), ...readBrands(answer)].filter(
    (other) => !shown.some((name) => name.includes(other)),
  );
  const plain = [...shown, ...others]
    .map((other) => other.toLowerCase())
    .filter((lower) => removeAccents(lower) !== lower)
    .map(removeAccents);
  return cut([...new Set([...others, ...plain])].join('; '), MAX_OTHER_NAMES_LENGTH);
}

function readNames({ product_name_bg, product_name_en, product_name }: ProductAnswer): string[] {
  return [product_name_bg, product_name_en, product_name].map(readText).filter(hasWord);
}

function readBrands({ brands }: ProductAnswer): string[] {
  return readText(brands)
    .split(',')
    .map((brand) => brand.trim())
    .filter(hasWord);
}

/** Reads the amounts by the name of their nutrient. */
function readLabel({ nutrition }: ProductAnswer): Readonly<Record<string, unknown>> {
  // It has the values of all sources in g, kcal and kJ, also those that are given per serving.
  const set = readObject(readObject(nutrition).aggregated_set);
  // Those of a prepared product, such as a soup, don't fit what is in the package.
  const isUsable =
    (set.per === '100g' || set.per === '100ml') &&
    (set.preparation === undefined || set.preparation === 'as_sold');
  return isUsable ? readObject(set.nutrients) : {};
}

function readNutrients(known: Readonly<Record<string, unknown>>, alcohol: number): KnownNutrients {
  const grams = (name: string, max: number = FOOD_LIMITS.nutrientGrams) =>
    readAmount(known[name], 'g', max);
  const sodium = grams('sodium');
  const nutrients: KnownNutrients = {
    calories: null,
    protein: grams('proteins'),
    carbs: grams('carbohydrates') ?? grams('carbohydrates-total'),
    fat: grams('fat'),
    fibre: grams('fiber'),
    sugar: grams('sugars'),
    saturatedFat: grams('saturated-fat'),
    salt: grams('salt') ?? (sodium === null ? null : round(saltInSodium(sodium))),
  };
  nutrients.calories = readCalories(known, nutrients, alcohol);
  // The name and servings are checked elsewhere.
  const { problems } = checkFood({ name: 'any', ...nutrients, servings: [] });
  for (const name of Object.keys(nutrients) as (keyof Nutrients)[]) {
    const isMacro = (MACROS as readonly string[]).includes(name);
    if (problems[name] || (isMacro && problems.macros)) {
      nutrients[name] = null;
    }
  }
  return nutrients;
}

/** Takes the kcal, or the kJ when only these are given or only these fit the macros. */
function readCalories(
  known: Readonly<Record<string, unknown>>,
  { protein, carbs, fat, fibre }: KnownNutrients,
  alcohol: number,
): number | null {
  const kcal = readAmount(known['energy-kcal'], 'kcal', FOOD_LIMITS.calories);
  const kj = readAmount(known['energy-kj'], 'kJ', FOOD_LIMITS.calories * KJ_PER_KCAL);
  const inKcal = kj === null ? null : Math.round(kj / KJ_PER_KCAL);
  const all = [kcal, inKcal].filter((calories) => calories !== null);
  const fitting =
    protein === null || carbs === null || fat === null
      ? undefined
      : all.find((calories) => fitsMacros({ calories, protein, carbs, fat, fibre }, alcohol));
  return fitting ?? all.at(0) ?? null;
}

/** Compares the calories with the macros and the alcohol, in percent by volume. */
function fitsMacros(food: Parameters<typeof expectedCalories>[0], alcohol: number): boolean {
  const calories = food.calories - alcohol * KCAL_PER_PERCENT_ALCOHOL;
  return expectedCalories({ ...food, calories }) === null;
}

/** Reads an amount from a label. Ones that they calculated or estimated are unknown. */
function readAmount(nutrient: unknown, wantedUnit: string, max: number): number | null {
  const { value, unit, source, modifier } = readObject(nutrient);
  const amount = readNumber(value);
  const isKnown =
    amount !== null &&
    unit === wantedUnit &&
    LABEL_SOURCES.includes(String(source)) &&
    USABLE_MODIFIERS.includes(modifier) &&
    amount <= max;
  return isKnown ? round(amount) : null;
}

function readServings(answer: ProductAnswer): Serving[] {
  const { serving_size, serving_quantity, serving_quantity_unit, nutrition } = answer;
  const servings: Serving[] = [];
  const isLiquid = readObject(readObject(nutrition).aggregated_set).per === '100ml';
  const grams = roundTo(readNumber(serving_quantity) ?? 0, FOOD_LIMITS.servingDecimals);
  if (
    grams >= FOOD_LIMITS.minServingGrams &&
    grams <= FOOD_LIMITS.maxServingGrams &&
    (serving_quantity_unit === 'g' || serving_quantity_unit === 'ml')
  ) {
    const text = readText(serving_size)
      .replace(AMOUNT_AT_END, '')
      .replace(/^1 (?=\p{L})/u, '');
    const name = cut(text, FOOD_LIMITS.servingNameLength);
    servings.push({ name: /\p{L}/u.test(name) ? name : 'serving', grams });
  }
  // Shows that 1 ml counts as 1 g.
  if (isLiquid && servings.every(({ name }) => name !== '100 ml')) {
    servings.push({ name: '100 ml', grams: 100 });
  }
  return servings;
}

/** Reads a number that is not negative, also from a text. */
function readNumber(value: unknown): number | null {
  const number =
    typeof value === 'string' && /^\s*\d+([.,]\d+)?\s*$/.test(value)
      ? Number(value.replace(',', '.'))
      : value;
  return typeof number === 'number' && Number.isFinite(number) && number >= 0 ? number : null;
}

function readObject(value: unknown): Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

/** Reads a text on one line. Open Food Facts stores some characters as HTML does. */
function readText(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }
  const text = value
    .slice(0, MAX_TEXT_LENGTH)
    .replace(/&(quot|lt|gt|apos|#0?39);/g, (_, code: string) => HTML_CHARACTERS[code] ?? "'")
    .replace(/&amp;/g, '&')
    .replace(/[\p{Cc}\p{Cs}]/gu, ' ');
  return cleanName(text);
}

const HTML_CHARACTERS: Readonly<Record<string, string>> = { quot: '"', lt: '<', gt: '>' };

/** Without a letter or digit, no search finds it. */
function hasWord(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text);
}

function isBulgarian(text: string): boolean {
  return textLanguage(text) === 'bg';
}

/** Shortens a text without leaving half a character at the end. */
function cut(text: string, maxLength: number): string {
  return text
    .slice(0, maxLength)
    .replace(/\p{Cs}$/u, '')
    .trim();
}

function round(amount: number): number {
  return roundTo(amount, FOOD_LIMITS.nutrientDecimals);
}
