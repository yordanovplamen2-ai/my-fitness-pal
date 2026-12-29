import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Nutrients, Serving } from '@calorie-tracker/shared';
import { saltInSodium } from '../src/foods/read-usda-food';
import type { GenericFood } from './generic-food';
import { parseTable } from './parse-table';

/** USDA's IDs of the nutrients, which are per 100 g: in "SR Legacy", then in "FNDDS". */
const NUTRIENT_IDS = {
  calories: ['1008', '208'],
  protein: ['1003', '203'],
  carbs: ['1005', '205'],
  fat: ['1004', '204'],
  fibre: ['1079', '291'],
  sugar: ['2000', '269'],
  saturatedFat: ['1258', '606'],
  sodium: ['1093', '307'],
} as const;

/** How much can be missing of a nutrient, per 100 g of a calculated food. */
const MAX_UNKNOWN_GRAMS = 0.1;

/** A food in `calculated-foods.json`, which the README describes. */
interface CalculatedFood {
  readonly localId: string;
  readonly name: string;
  readonly otherNames: string;
  readonly nameBg: string;
  readonly otherNamesBg: string;
  /** Like in the list, with grams in place of a portion's ID. */
  readonly servings: string;
  readonly servingsBg: string;
  readonly ingredients: readonly { readonly usdaId: number; readonly grams: number }[];
  /** What the dish weighs, in grams. */
  readonly yield: number;
  /** Whether the recipe says how much salt goes in. */
  readonly isSaltKnown: boolean;
}

/**
 * Builds `generic-foods.json` from the curated lists and USDA's data. The README describes the lists.
 *
 * @param usdaFolders - The folders with the CSV files of FoodData Central's downloads "SR Legacy" and
 *   "FNDDS".
 * @throws Error when USDA does not have a food, one of its servings, or its calories or macros.
 */
async function build(usdaFolders: readonly string[]): Promise<void> {
  const list = parseTable(await readFile(join(import.meta.dirname, 'generic-foods.tsv'), 'utf8'), {
    separator: '\t',
  });
  const calculated = JSON.parse(
    await readFile(join(import.meta.dirname, 'calculated-foods.json'), 'utf8'),
  ) as CalculatedFood[];
  const readUsda = async (name: string) => {
    const tables = await Promise.all(
      usdaFolders.map(async (folder) =>
        parseTable(await readFile(join(folder, `${name}.csv`), 'utf8'), { separator: ',' }),
      ),
    );
    return tables.flat();
  };

  const usdaIds = new Set(list.map((row) => row.usda_id));
  const knownIds = new Set((await readUsda('food')).map((row) => row.fdc_id));
  const portions = new Map((await readUsda('food_portion')).map((row) => [row.id, row]));
  const amounts = new Map(
    (await readUsda('food_nutrient'))
      .filter((row) => usdaIds.has(row.fdc_id))
      .map((row) => [`${row.fdc_id} ${row.nutrient_id}`, round(Number(row.amount), 3)]),
  );

  const foods = list.map((row): GenericFood => {
    if (!knownIds.has(row.usda_id)) {
      throw new Error(`USDA has no food ${row.usda_id}, ${row.name}`);
    }
    const read = (nutrient: keyof typeof NUTRIENT_IDS) =>
      NUTRIENT_IDS[nutrient]
        .map((id) => amounts.get(`${row.usda_id} ${id}`))
        .find((amount) => amount !== undefined) ?? null;
    const readRequired = (nutrient: keyof typeof NUTRIENT_IDS) => {
      const amount = read(nutrient);
      if (amount === null) {
        throw new Error(`USDA has no ${nutrient} for ${row.name}`);
      }
      return amount;
    };
    const sodium = read('sodium');
    return {
      usdaId: Number(row.usda_id),
      localId: null,
      name: row.name,
      nameBg: row.name_bg,
      otherNames: joinNames(row.other_names, row.other_names_bg),
      calories: readRequired('calories'),
      protein: readRequired('protein'),
      carbs: readRequired('carbs'),
      fat: readRequired('fat'),
      fibre: read('fibre'),
      sugar: read('sugar'),
      saturatedFat: read('saturatedFat'),
      salt: sodium === null ? null : round(saltInSodium(sodium) / 1000, 3),
      servings: readServings(row.servings, row.servings_bg, row.name, (id, whole) => {
        const portion = portions.get(id);
        if (portion?.fdc_id !== row.usda_id) {
          throw new Error(`"${id}" is not a USDA portion of ${row.name}`);
        }
        // "FNDDS" leaves the amount empty, and has it in the description.
        return Number(portion.gram_weight) / (whole ? 1 : Number(portion.amount || 1));
      }),
    };
  });
  const byUsdaId = new Map(foods.map((food) => [food.usdaId, food]));
  foods.push(...calculated.map((food) => calculate(food, byUsdaId)));

  const lines = foods.map((food) => JSON.stringify(food)).join(',\n');
  await writeFile(join(import.meta.dirname, 'generic-foods.json'), `[\n${lines}\n]\n`);
  console.log(`Built ${foods.length} foods`);
}

/** Adds up the nutrients of the ingredients. One that is unknown in an ingredient mostly stays unknown. */
function calculate(
  food: CalculatedFood,
  byUsdaId: ReadonlyMap<number | null, GenericFood>,
): GenericFood {
  const ingredients = food.ingredients.map(({ usdaId, grams }) => {
    const ingredient = byUsdaId.get(usdaId);
    if (!ingredient) {
      throw new Error(`The list has no ${usdaId}, which is in ${food.name}`);
    }
    return { ingredient, grams };
  });
  const add = (nutrient: keyof Nutrients) =>
    round(
      ingredients.reduce(
        (sum, { ingredient, grams }) => sum + (ingredient[nutrient] ?? 0) * grams,
        0,
      ) / food.yield,
      3,
    );
  /** Unknown when it can matter: none has more than the macro that it is a part of. */
  const addKnown = (nutrient: keyof Nutrients, macro: 'carbs' | 'fat' | null = null) => {
    const unknown = ingredients.filter(({ ingredient }) => ingredient[nutrient] === null);
    const most = unknown.reduce(
      (sum, { ingredient, grams }) => sum + (macro ? ingredient[macro] : Infinity) * grams,
      0,
    );
    return most / food.yield < MAX_UNKNOWN_GRAMS ? add(nutrient) : null;
  };
  return {
    usdaId: null,
    localId: food.localId,
    name: food.name,
    nameBg: food.nameBg,
    otherNames: joinNames(food.otherNames, food.otherNamesBg),
    calories: add('calories'),
    protein: add('protein'),
    carbs: add('carbs'),
    fat: add('fat'),
    fibre: addKnown('fibre', 'carbs'),
    sugar: addKnown('sugar', 'carbs'),
    saturatedFat: addKnown('saturatedFat', 'fat'),
    salt: food.isSaltKnown ? addKnown('salt') : null,
    servings: readServings(food.servings, food.servingsBg, food.name, Number),
  };
}

function joinNames(...names: string[]): string {
  return names.filter(Boolean).join(', ');
}

/** @param weigh - Returns the grams of a serving from the number before its name. */
function readServings(
  servings: string,
  servingsBg: string,
  food: string,
  weigh: (number: string, whole: boolean) => number,
): Serving[] {
  const inBulgarian = servingsBg.split('; ').filter(Boolean);
  const inEnglish = servings.split('; ').filter(Boolean);
  if (inBulgarian.length !== inEnglish.length) {
    throw new Error(`${food} does not have every serving in both languages`);
  }
  return inEnglish.map((serving, index) => {
    const [, number, whole, name] = /^(\d+)(\*?) (.+)$/.exec(serving) ?? [];
    const [one, many] = inBulgarian[index].split('/');
    if (!name || !one || !many) {
      throw new Error(`"${serving}" or "${inBulgarian[index]}" of ${food} is not a serving`);
    }
    return { name, grams: round(weigh(number, Boolean(whole)), 1), bg: { one, many } };
  });
}

function round(value: number, decimals: number): number {
  return Number(value.toFixed(decimals));
}

const usdaFolders = process.argv.slice(2);
if (usdaFolders.length !== 2) {
  throw new Error('Pass the folders with the USDA files of SR Legacy and FNDDS');
}
await build(usdaFolders);
