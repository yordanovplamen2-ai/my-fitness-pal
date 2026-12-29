import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import { openDatabase } from '../src/db/database';
import { requireEnv } from '../src/env';
import { logError } from '../src/errors';
import { measureSearch } from '../src/foods/foods';
import { importProducts, STORAGE_LIMIT_BYTES } from '../src/foods/import-products';

/** Common and rare words, several words, both alphabets, and typos. */
const SEARCHES = [
  'c',
  'milk',
  'шоколад',
  'chicken breast',
  'dark chocolate with hazelnuts',
  'chocolat',
  'кисело мляко',
  'whole milk plain organic greek yogurt with honey nuts',
];

const [source] = process.argv.slice(2);
if (!source) {
  throw new Error('Usage: npm run products:import -w api -- <file.jsonl.gz>');
}

/** Opens the file only when the first line is read, because `readline` drops what comes before that. */
async function* readLines(path: string): AsyncGenerator<string> {
  const unpacked = createGunzip();
  const file = createReadStream(path).on('error', (error) => unpacked.destroy(error));
  yield* createInterface({ input: file.pipe(unpacked), crlfDelay: Infinity });
}

const inMb = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;
const db = openDatabase(requireEnv('DATABASE_URL'));
try {
  const { skipped, bytesBefore, bytesAfter, ...counts } = await importProducts(
    db,
    readLines(source),
  );

  console.log('| Products | |\n| --- | ---: |');
  for (const [name, count] of [
    ['Sold in Bulgaria', counts.read],
    ...Object.entries(skipped).map(([reason, count]) => [`Skipped: ${reason}`, count]),
    ['Added', counts.added],
    ['Updated', counts.updated],
    ['Unchanged', counts.unchanged],
    ["Skipped: a user's product stays", counts.keptFromUsers],
    ['Earlier ones that stay, gone or skipped this time', counts.notImported],
  ]) {
    console.log(`| ${name} | ${count} |`);
  }
  const share = ((bytesAfter / STORAGE_LIMIT_BYTES) * 100).toFixed(1);
  console.log('\n| Database | |\n| --- | ---: |');
  console.log(`| Before | ${inMb(bytesBefore)} |`);
  console.log(`| After | ${inMb(bytesAfter)}, ${share}% of ${inMb(STORAGE_LIMIT_BYTES)} |`);

  console.log('\n| Search, ms in the database | Exact | With typos |\n| --- | ---: | ---: |');
  for (const query of SEARCHES) {
    // The first one also reads from the disk.
    await measureSearch(db, randomUUID(), query);
    const times = await measureSearch(db, randomUUID(), query);
    console.log(`| ${query} | ${times.map((ms) => ms.toFixed(0)).join(' | ')} |`);
  }
} catch (error) {
  // Without the message, which can name the server.
  logError('The import failed', error);
  process.exitCode = 1;
} finally {
  await db.$client.end();
}
