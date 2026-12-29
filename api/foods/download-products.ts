import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { downloadProducts } from '../src/foods/product-download';

const [target] = process.argv.slice(2);
if (!target) {
  throw new Error('Usage: npm run products:download -w api -- <new file.jsonl.gz>');
}

let count = 0;
async function* readLines() {
  const products = downloadProducts({ fetch, appVersion: 'import', waitMs: 5_000 });
  for await (const product of products) {
    count++;
    yield `${product}\n`;
  }
}

await pipeline(Readable.from(readLines()), createGzip(), createWriteStream(target));
if (count === 0) {
  throw new Error('The download has no products sold in Bulgaria');
}
console.log(`Kept ${count} products sold in Bulgaria`);
