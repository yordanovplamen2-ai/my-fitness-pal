import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { downloadProducts, readDownloadVersion } from '../src/foods/product-download';

const OPTIONS = { fetch, appVersion: 'import', waitMs: 5_000 };

const [target] = process.argv.slice(2);
if (!target) {
  throw new Error('Usage: npm run products:download -w api -- <new file.jsonl.gz | --version>');
}

// The workflow reads this first, to see whether it has the products of this download already.
if (target === '--version') {
  console.log(await readDownloadVersion(OPTIONS));
} else {
  await download(target);
}

async function download(path: string): Promise<void> {
  let count = 0;
  async function* readLines() {
    for await (const product of downloadProducts(OPTIONS)) {
      count++;
      yield `${product}\n`;
    }
  }

  await pipeline(Readable.from(readLines()), createGzip(), createWriteStream(path));
  if (count === 0) {
    throw new Error('The download has no products sold in Bulgaria');
  }
  console.log(`Kept ${count} products sold in Bulgaria`);
}
