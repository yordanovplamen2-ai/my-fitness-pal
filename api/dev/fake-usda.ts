import type { Usda } from '../src/foods/usda';
import type { UsdaAnswer } from '../src/foods/usda-food';

const API_KEY = 'fake-usda-key';

type Problem = 'down' | 'nonsense' | 'over-limit' | 'refused' | 'slow';

/** Ways to make the fake USDA answer wrongly. */
export interface FakeUsdaFaults {
  problem?: Problem;
}

/** A search for "usda" and one of these words has the problem, to try it in the browser. */
const PROBLEM_WORDS: Readonly<Record<string, Problem>> = {
  down: 'down',
  limit: 'over-limit',
  slow: 'slow',
};

/** The foods it always has, in the format of FoodData Central. */
const FOODS: readonly UsdaAnswer[] = [
  createUsdaFood(2709215, 'Dragon fruit, raw', {
    otherNames: ['pitaya', 'strawberry pear'],
    nutrients: { 203: 0.36, 204: 0.14, 205: 15.2, 208: 57, 269: 9.75, 291: 3.1, 307: 1, 606: 0 },
    portions: [
      ['Quantity not specified', 170],
      ['1 cup', 180],
      ['1 fl oz', 25],
      ['1 fruit, any size', 340],
    ],
  }),
  createUsdaFood(2709216, 'Guava, raw', {
    nutrients: { 203: 2.55, 204: 0.95, 205: 14.32, 208: 68 },
    portions: [['1 fruit', 55]],
  }),
  createUsdaFood(
    2709217,
    'Guava shell with a very long name that says how it was prepared, canned in heavy syrup, drained solids, with added ascorbic acid',
    {
      nutrients: { 203: 0.36, 204: 0.14, 205: 21.1, 208: 79 },
    },
  ),
  createUsdaFood(2709218, 'Guava without calories', { nutrients: { 203: 1, 204: 1, 205: 1 } }),
];

/** What a food from the fake USDA contains. */
interface FakeFood {
  readonly dataType?: string;
  readonly otherNames?: readonly string[];
  /** Amounts by USDA's number of the nutrient, in its usual unit. */
  readonly nutrients?: Readonly<Record<number, number>>;
  /** Descriptions as in FNDDS, with their grams. */
  readonly portions?: readonly (readonly [string, number])[];
}

/**
 * Creates a food in the format of FoodData Central.
 *
 * @param fdcId - Its ID there.
 * @param description - Its name.
 * @param food - What it contains.
 * @returns The food.
 */
export function createUsdaFood(
  fdcId: number,
  description: string,
  {
    dataType = 'Survey (FNDDS)',
    otherNames = [],
    nutrients = { 203: 1, 204: 2, 205: 10, 208: 62 },
    portions = [],
  }: FakeFood = {},
): UsdaAnswer {
  return {
    fdcId,
    dataType,
    description,
    foodNutrients: Object.entries(nutrients).map(([number, amount]) => ({
      nutrient: {
        number,
        unitName: { 208: 'kcal', 957: 'kcal', 958: 'kcal', 268: 'kJ', 307: 'mg' }[number] ?? 'g',
      },
      amount,
    })),
    foodPortions: portions.map(([portionDescription, gramWeight], index) => ({
      portionDescription,
      gramWeight,
      sequenceNumber: index + 1,
    })),
    foodAttributes: otherNames.map((value) => ({
      value,
      foodAttributeType: { name: 'Additional Description' },
    })),
  };
}

/**
 * Creates a USDA FoodData Central with a few foods, for tests and local development.
 *
 * It also has a "Novelty <number>" for every number of 9 digits, so that each browser test can look
 * for a food that nobody has saved yet.
 *
 * Nothing in `src` may import it, so it is never part of a deployed site.
 *
 * @param foods - The foods it has.
 * @param faults - Ways to make it answer wrongly. They can be changed later.
 * @returns The USDA to look foods up in, and the requests it got.
 */
export function createFakeUsda(foods: readonly UsdaAnswer[] = FOODS, faults: FakeUsdaFaults = {}) {
  const requests: { url: string; init: RequestInit }[] = [];

  const usda: Usda = {
    apiKey: API_KEY,
    fetch: async (url, init) => {
      requests.push({ url, init });
      if (new Headers(init.headers).get('X-Api-Key') !== API_KEY) {
        return refuse(403, 'API_KEY_INVALID');
      }
      const body = JSON.parse(init.body as string) as { query?: string; fdcIds?: number[] };
      const words = (body.query ?? '').split(' ').map((word) => word.replace('+', ''));
      const problem = faults.problem ?? (words[0] === 'usda' ? PROBLEM_WORDS[words[1]] : undefined);
      switch (problem) {
        case 'down':
          return new Response('<h1>Bad gateway</h1>', { status: 502 });
        case 'nonsense':
          return new Response('<h1>Maintenance</h1>');
        case 'over-limit':
          return refuse(429, 'OVER_RATE_LIMIT');
        case 'refused':
          return refuse(403, 'API_KEY_DISABLED');
        case 'slow':
          return waitForAbort(init.signal);
      }
      switch (new URL(url).pathname) {
        case '/fdc/v1/foods/search':
          return Response.json({ foods: search(words) });
        case '/fdc/v1/foods':
          return Response.json(body.fdcIds?.flatMap((id) => findFood(id) ?? []));
        default:
          throw new Error(`The fake USDA has no ${url}`);
      }
    },
  };

  function search(words: readonly string[]): { fdcId?: number }[] {
    const novelty = words[0] === 'novelty' ? findFood(Number(words[1])) : undefined;
    const found = foods.filter((food) => {
      const names = JSON.stringify([food.description, food.foodAttributes]).toLowerCase();
      return words.every((word) => names.includes(word));
    });
    return [...found, ...(novelty ? [novelty] : [])].map(({ fdcId }) => ({ fdcId }));
  }

  function findFood(id: number): UsdaAnswer | undefined {
    const isNovelty = id >= 1e8 && id < 1e9;
    return (
      foods.find(({ fdcId }) => fdcId === id) ??
      (isNovelty
        ? createUsdaFood(id, `Novelty ${id}, cooked`, { portions: [['1 cup', 150]] })
        : undefined)
    );
  }

  return { usda, requests };
}

function refuse(status: number, code: string): Response {
  return Response.json({ error: { code, message: 'Refused' } }, { status });
}

/** Never answers, like a server that is too slow. */
function waitForAbort(signal: AbortSignal | null | undefined): Promise<Response> {
  return new Promise((_, reject) => {
    signal?.addEventListener('abort', () => reject(signal.reason as Error));
  });
}
