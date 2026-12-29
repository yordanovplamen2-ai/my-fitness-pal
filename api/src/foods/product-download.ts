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
}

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
    const product = JSON.parse(line) as DownloadedProduct;
    const countries = product.countries_tags;
    // Other fields can have the word, too.
    if (Array.isArray(countries) && countries.includes('en:bulgaria')) {
      const { aggregated_set } = (product.nutrition ?? {}) as { aggregated_set?: unknown };
      const fields = PRODUCT_FIELDS.map((field) => [field, product[field]]);
      yield JSON.stringify({ ...Object.fromEntries(fields), nutrition: { aggregated_set } });
    }
  }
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
