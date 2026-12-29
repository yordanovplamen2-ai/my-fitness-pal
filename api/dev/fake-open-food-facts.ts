import type { OpenFoodFacts } from '../src/foods/open-food-facts';
import type { ProductAnswer } from '../src/foods/read-product';
import type { Answer } from '../src/foods/socket-request';

type Problem = 'down' | 'nonsense' | 'refused' | 'slow' | 'moved' | 'not-food';

/** Ways to make the fake Open Food Facts answer wrongly. */
export interface FakeOpenFoodFactsFaults {
  problem?: Problem;
}

/** What the barcodes with these first digits do. No country uses 381, 382 and 384. */
const PREFIXES: Readonly<Record<string, Problem | 'known' | 'incomplete'>> = {
  '381': 'known',
  '382': 'incomplete',
  '3840': 'down',
  '3841': 'slow',
};

/** What a product from the fake Open Food Facts contains. */
interface FakeProduct extends ProductAnswer {
  /** Amounts by their name of the nutrient, in g, kcal or kJ. */
  readonly nutrients?: Readonly<Record<string, unknown>>;
  readonly per?: string;
  readonly preparation?: string;
  readonly source?: string;
}

/**
 * Creates a product in the format of Open Food Facts.
 *
 * @param code - Its barcode.
 * @param product - What it contains.
 * @returns The product.
 */
export function createProduct(
  code: string,
  {
    nutrients = { 'energy-kcal': 80, proteins: 2, carbohydrates: 12, fat: 2.5 },
    per = '100g',
    preparation = 'as_sold',
    source = 'packaging',
    ...fields
  }: FakeProduct = {},
): ProductAnswer {
  const amounts = Object.entries(nutrients).map(([name, value]) => [
    name,
    { value, unit: { 'energy-kcal': 'kcal', 'energy-kj': 'kJ' }[name] ?? 'g', source },
  ]);
  return {
    code,
    product_type: 'food',
    product_name: `Product ${code}`,
    nutrition: {
      aggregated_set: { nutrients: Object.fromEntries(amounts) as object, per, preparation },
    },
    ...fields,
  };
}

/**
 * Creates an Open Food Facts for tests and local development. Besides the given products, it has one
 * for every barcode that starts with 381, and one without calories for 382.
 *
 * Nothing in `src` may import it, so it is never part of a deployed site.
 *
 * @param products - The products it has.
 * @param faults - Ways to make it answer wrongly. They can be changed later.
 * @returns The Open Food Facts to look products up in, and the requests it got.
 */
export function createFakeOpenFoodFacts(
  products: readonly ProductAnswer[] = [],
  faults: FakeOpenFoodFactsFaults = {},
) {
  const requests: { url: URL; headers: Readonly<Record<string, string>> }[] = [];

  const openFoodFacts: OpenFoodFacts = {
    appVersion: 'test',
    contactEmail: '',
    // The browser tests share one database.
    maxPerMinute: 1000,
    request: async (url, headers, signal) => {
      requests.push({ url, headers });
      const code = url.pathname.split('/').at(-1) ?? '';
      const special = Object.entries(PREFIXES).find(([prefix]) => code.startsWith(prefix))?.[1];
      const product = products.find((other) => other.code === code);
      switch (faults.problem ?? (product ? 'known' : special)) {
        case 'down':
          return answer(503, '<h1>Service unavailable</h1>');
        case 'nonsense':
          return answer(200, '<h1>Maintenance</h1>');
        case 'refused':
          return answer(429, '');
        case 'slow':
          return waitForAbort(signal);
        case 'moved':
          return answer(302, '', 'https://example.com/');
        case 'not-food':
          return answer(302, '', `https://world.openbeautyfacts.org${url.pathname}`);
        case 'known':
          return found(product ?? createProduct(code, { product_name_en: `Looked up ${code}` }));
        case 'incomplete':
          return found(
            createProduct(code, {
              product_name_en: `Half known ${code}`,
              nutrients: { proteins: 2, carbohydrates: 12 },
            }),
          );
        default:
          return answer(404, JSON.stringify({ code, result: { id: 'product_not_found' } }));
      }
    },
  };

  return { openFoodFacts, requests };
}

function found(product: ProductAnswer): Answer {
  return answer(200, JSON.stringify({ product, result: { id: 'product_found' } }));
}

function answer(status: number, body: string, location: string | null = null): Answer {
  return { status, body, location };
}

/** Never answers, like a server that is too slow. */
function waitForAbort(signal: AbortSignal): Promise<Answer> {
  return new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason as Error));
  });
}
