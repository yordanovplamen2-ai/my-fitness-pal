import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { GenericFood } from './generic-food';
import { parseTable, type Row } from './parse-table';

/** USDA's IDs of the nutrients, which are per 100 g. */
const NUTRIENT_IDS = {
  calories: '1008',
  protein: '1003',
  carbs: '1005',
  fat: '1004',
  fibre: '1079',
  sugar: '2000',
  saturatedFat: '1258',
  sodium: '1093',
} as const;

/** Labels in the EU give salt, as 2.5 times the sodium. */
const SALT_PER_SODIUM = 2.5;

/**
 * Builds `generic-foods.json` from the curated list and USDA's data. The README describes the list.
 *
 * @param usdaFolder - The folder with the CSV files of FoodData Central's "SR Legacy" download.
 * @throws Error when USDA does not have a food, one of its servings, or its calories or macros.
 */
async function build(usdaFolder: string): Promise<void> {
  const list = parseTable(await readFile(join(import.meta.dirname, 'generic-foods.tsv'), 'utf8'), {
    separator: '\t',
  });
  const readUsda = async (name: string) =>
    parseTable(await readFile(join(usdaFolder, `${name}.csv`), 'utf8'), { separator: ',' });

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
      amounts.get(`${row.usda_id} ${NUTRIENT_IDS[nutrient]}`) ?? null;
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
      name: row.name,
      otherNames: row.other_names,
      calories: readRequired('calories'),
      protein: readRequired('protein'),
      carbs: readRequired('carbs'),
      fat: readRequired('fat'),
      fibre: read('fibre'),
      sugar: read('sugar'),
      saturatedFat: read('saturatedFat'),
      salt: sodium === null ? null : round((sodium * SALT_PER_SODIUM) / 1000, 3),
      servings: row.servings
        .split('; ')
        .filter(Boolean)
        .map((serving) => readServing(serving, row, portions)),
    };
  });

  const lines = foods.map((food) => JSON.stringify(food)).join(',\n');
  await writeFile(join(import.meta.dirname, 'generic-foods.json'), `[\n${lines}\n]\n`);
  console.log(`Built ${foods.length} foods`);
}

function readServing(serving: string, food: Row, portions: ReadonlyMap<string, Row>) {
  const [, id, whole, name] = /^(\d+)(\*?) (.+)$/.exec(serving) ?? [];
  const portion = portions.get(id);
  if (portion?.fdc_id !== food.usda_id) {
    throw new Error(`"${serving}" is not a USDA portion of ${food.name}`);
  }
  const grams = Number(portion.gram_weight) / (whole ? 1 : Number(portion.amount));
  return { name, grams: round(grams, 1) };
}

function round(value: number, decimals: number): number {
  return Number(value.toFixed(decimals));
}

const [usdaFolder] = process.argv.slice(2);
if (!usdaFolder) {
  throw new Error('Pass the folder with the USDA files');
}
await build(usdaFolder);
