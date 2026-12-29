import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { PRODUCT_FIELDS, type ProductAnswer } from './read-product';

/** All their products, one per line, in the format that `readProduct` reads. It is made every night. */
export const DOWNLOAD_URL = 'https://static.openfoodfacts.org/data/openfoodfacts-products.jsonl.gz';

const SOLD_IN_BULGARIA = Buffer.from('"en:bulgaria"');
const NEW_LINE = 10;
const MAX_FAILURES_IN_A_ROW = 5;

/** How to get the file. Tests replace it with a fake. */
export interface DownloadOptions {
  readonly fetch: typeof fetch;
  /** The version of this app, which tells them who asks. */
  readonly appVersion: string;
  readonly waitMs: number;
}

/** What we read of a line of the file. */
interface DownloadedProduct extends ProductAnswer {
  readonly countries_tags?: unknown;
  readonly product_quantity_unit?: unknown;
  /** Where products that nobody changed since 2026 have their amounts. */
  readonly nutriments?: Readonly<Record<string, unknown>>;
  readonly no_nutrition_data?: unknown;
}

/** The older names of the nutrients that we read, with their units. */
const OLDER_NUTRIENTS = {
  'energy-kcal': 'kcal',
  'energy-kj': 'kJ',
  energy: 'kJ',
  proteins: 'g',
  carbohydrates: 'g',
  fat: 'g',
  fiber: 'g',
  sugars: 'g',
  'saturated-fat': 'g',
  salt: 'g',
  sodium: 'g',
  alcohol: '% vol',
} as const;

/**
 * Downloads all products and keeps the ones sold in Bulgaria. The file is never stored, because it has
 * more than 80 GB when it is unpacked.
 *
 * @param options - How to get the file.
 * @returns The products, each as JSON with only the fields that `readProduct` reads.
 * @throws Error when the file does not arrive whole.
 */
export async function* downloadProducts(options: DownloadOptions): AsyncGenerator<string> {
  for await (const line of downloadLines(options)) {
    const product = parse(line);
    if (!product) {
      // The import counts it.
      yield line;
      continue;
    }
    const countries = product.countries_tags;
    // Other fields can have the word, too.
    if (Array.isArray(countries) && countries.includes('en:bulgaria')) {
      const { aggregated_set } = (product.nutrition ?? convertNutriments(product)) as {
        aggregated_set?: unknown;
      };
      const fields = PRODUCT_FIELDS.map((field) => [field, product[field]]);
      yield JSON.stringify({ ...Object.fromEntries(fields), nutrition: { aggregated_set } });
    }
  }
}

/** Converts the older format of the amounts as their API does. It has them per 100 g or 100 ml. */
function convertNutriments(product: DownloadedProduct): { aggregated_set?: object } {
  const { nutriments, no_nutrition_data } = product;
  if (!nutriments || no_nutrition_data === 'on') {
    return {};
  }
  const nutrients = Object.entries(OLDER_NUTRIENTS).flatMap(([name, unit]) => {
    const value = nutriments[`${name}_100g`];
    const modifier = nutriments[`${name}_modifier`];
    // The kJ can be in "energy" only. With "-", the label does not have the nutrient.
    const isRepeated = name === 'energy' && nutriments['energy-kj_100g'] !== undefined;
    return value === undefined || modifier === '-' || isRepeated
      ? []
      : [[name === 'energy' ? 'energy-kj' : name, { value, unit, modifier, source: 'packaging' }]];
  });
  const isLiquid = (product.product_quantity_unit ?? product.serving_quantity_unit) === 'ml';
  return {
    aggregated_set: {
      per: isLiquid ? '100ml' : '100g',
      preparation: 'as_sold',
      nutrients: Object.fromEntries(nutrients) as object,
    },
  };
}

function parse(line: string): DownloadedProduct | null {
  try {
    return JSON.parse(line) as DownloadedProduct;
  } catch {
    return null;
  }
}

/**
 * Asks which download is there now, without reading it.
 *
 * @param options - How to get the file.
 * @returns A short text that changes with every new file.
 * @throws Error when Open Food Facts does not say.
 */
export async function readDownloadVersion({
  fetch,
  appVersion,
}: Pick<DownloadOptions, 'fetch' | 'appVersion'>): Promise<string> {
  const response = await fetch(DOWNLOAD_URL, {
    method: 'HEAD',
    headers: { 'User-Agent': `CalorieTracker/${appVersion}` },
  });
  const version = response.headers.get('ETag')?.replace(/[^\w-]/g, '');
  if (!response.ok || !version) {
    throw new Error(`Open Food Facts answered with ${response.status}`);
  }
  return version;
}

async function* downloadLines(options: DownloadOptions): AsyncGenerator<string> {
  const chunks = Readable.from(downloadChunks(options), { objectMode: false });
  const unpacked = createGunzip({ chunkSize: 1024 * 1024 });
  chunks.on('error', (error) => unpacked.destroy(error));
  yield* findLines(chunks.pipe(unpacked) as AsyncIterable<Buffer>);
}

/** Continues where it stopped when the connection breaks, unless the file was replaced meanwhile. */
async function* downloadChunks({
  fetch,
  appVersion,
  waitMs,
}: DownloadOptions): AsyncGenerator<Uint8Array> {
  let [received, size, failures] = [0, Infinity, 0];
  let version: string | null = null;
  while (received < size) {
    try {
      const response = await fetch(DOWNLOAD_URL, {
        headers: {
          'User-Agent': `CalorieTracker/${appVersion}`,
          'Accept-Encoding': 'identity',
          Range: `bytes=${received}-`,
        },
      });
      const range = /^bytes (\d+)-\d+\/(\d+)$/.exec(response.headers.get('Content-Range') ?? '');
      if (response.status !== 206 || !response.body || Number(range?.[1]) !== received) {
        await response.body?.cancel();
        throw new Error(`Open Food Facts answered with ${response.status}`);
      }
      const etag = response.headers.get('ETag');
      if (received > 0 && etag !== version) {
        await response.body.cancel();
        throw new ReplacedError('Open Food Facts replaced the file during the download');
      }
      [version, size] = [etag, Number(range?.[2])];
      for await (const chunk of response.body) {
        received += chunk.length;
        failures = 0;
        yield chunk;
      }
    } catch (error) {
      failures++;
      if (error instanceof ReplacedError || failures >= MAX_FAILURES_IN_A_ROW) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, waitMs * failures));
    }
  }
}

class ReplacedError extends Error {}

/** Looks for the word in many lines at once, which is much faster than reading each one. */
async function* findLines(chunks: AsyncIterable<Buffer>): AsyncGenerator<string> {
  let rest: Buffer[] = [];
  for await (const chunk of chunks) {
    const end = chunk.lastIndexOf(NEW_LINE) + 1;
    if (end === 0) {
      rest.push(chunk);
      continue;
    }
    const lines = Buffer.concat([...rest, chunk.subarray(0, end)]);
    rest = [chunk.subarray(end)];
    yield* findIn(lines);
  }
  yield* findIn(Buffer.concat(rest));
}

function* findIn(lines: Buffer): Generator<string> {
  let found = lines.indexOf(SOLD_IN_BULGARIA);
  while (found >= 0) {
    const start = lines.lastIndexOf(NEW_LINE, found) + 1;
    const end = lines.indexOf(NEW_LINE, found);
    yield lines.toString('utf8', start, end < 0 ? lines.length : end);
    found = end < 0 ? -1 : lines.indexOf(SOLD_IN_BULGARIA, end);
  }
}
