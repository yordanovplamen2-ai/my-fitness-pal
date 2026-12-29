import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { createProduct } from '../dev/fake-open-food-facts';
import { DOWNLOAD_URL, downloadProducts, readDownloadVersion } from '../src/foods/product-download';
import { readProduct } from '../src/foods/read-product';

const SOLD_HERE = { countries_tags: ['en:france', 'en:bulgaria'] };
const PRODUCT = createProduct('3800123456787', { product_name_bg: 'Лютеница' });

function pack(products: readonly object[]): Buffer {
  return gzipSync(products.map((product) => JSON.stringify(product) + '\n').join(''));
}

/** Sends a file in parts, and `answers` can replace some answers. */
function serve(file: Buffer, answers: Record<number, (from: number) => Response> = {}) {
  const requests: { url: string; headers: Record<string, string> }[] = [];
  const fakeFetch = ((url: string, { headers }: { headers: Record<string, string> }) => {
    const from = Number(/^bytes=(\d+)-$/.exec(headers.Range)?.[1]);
    requests.push({ url, headers });
    return Promise.resolve(answers[requests.length]?.(from) ?? sendPart(file, from));
  }) as unknown as typeof fetch;
  return { requests, fetch: fakeFetch };
}

function sendPart(
  file: Buffer,
  from: number,
  body: BodyInit = new Uint8Array(file.subarray(from)),
  etag = '"1"',
) {
  return new Response(body, {
    status: 206,
    headers: { 'Content-Range': `bytes ${from}-${file.length - 1}/${file.length}`, ETag: etag },
  });
}

/** Sends some bytes and then breaks. */
function breakAfter(bytes: Buffer): ReadableStream {
  let sent = false;
  return new ReadableStream({
    pull(controller) {
      if (sent) {
        controller.error(new Error('Connection lost'));
      } else {
        controller.enqueue(bytes);
        sent = true;
      }
    },
  });
}

async function readAll(fake: ReturnType<typeof serve>) {
  const products: Record<string, unknown>[] = [];
  for await (const line of downloadProducts({ fetch: fake.fetch, appVersion: 'test', waitMs: 0 })) {
    products.push(JSON.parse(line) as Record<string, unknown>);
  }
  return products;
}

describe('downloading the products', () => {
  it('should keep only what is sold in Bulgaria, and only the fields that we read', async () => {
    const others = Array.from({ length: 5000 }, (_, index) => ({
      ...createProduct(String(index)),
      countries_tags: ['en:france'],
    }));
    const file = pack([
      ...others,
      { ...PRODUCT, ...SOLD_HERE, creator: 'someone' },
      { ...PRODUCT, countries_tags: [], removed_countries_tags: ['en:bulgaria'] },
      ...others,
      { code: '1', ...SOLD_HERE },
    ]);

    const found = await readAll(serve(file));

    expect(found.map(({ code }) => code)).toEqual(['3800123456787', '1']);
    expect(JSON.stringify(found)).not.toContain('someone');
    expect(readProduct(found[0])).toEqual(readProduct(PRODUCT));
  });

  it('should convert products in the older format', async () => {
    const older = {
      ...PRODUCT,
      ...SOLD_HERE,
      nutrition: undefined,
      nutriments: {
        energy_100g: 335,
        proteins_100g: 2,
        carbohydrates_100g: 12,
        carbohydrates_serving: 24,
        fat_100g: 2.5,
        fat_modifier: '<',
        fiber_100g: 0,
        fiber_modifier: '-',
        salt_100g: 0.21000000000000002,
        salt_prepared_100g: 5,
      },
    };
    const file = pack([
      older,
      { ...older, product_quantity_unit: 'ml' },
      { ...older, nutriments: { ...older.nutriments, 'energy-kj_100g': 340 } },
      { ...older, no_nutrition_data: 'on' },
      { ...older, nutriments: undefined },
    ]);

    const found = (await readAll(serve(file))).map((product) => readProduct(product)?.food);

    expect(found[0]).toMatchObject({
      calories: 80,
      protein: 2,
      carbs: 12,
      fat: 2.5,
      fibre: null,
      salt: 0.21,
      servings: [],
    });
    expect(found[1]?.servings).toEqual([{ name: '100 ml', grams: 100 }]);
    expect(found[2]?.calories).toBe(81);
    expect(found.slice(3)).toEqual([null, null]);
  });

  it('should say who asks, without personal details', async () => {
    const fake = serve(pack([PRODUCT]));

    await readAll(fake);

    expect(fake.requests).toEqual([
      {
        url: DOWNLOAD_URL,
        headers: {
          'User-Agent': 'CalorieTracker/test',
          'Accept-Encoding': 'identity',
          Range: 'bytes=0-',
        },
      },
    ]);
  });

  it('should go on where it stopped when the connection breaks', async () => {
    const file = pack([{ ...PRODUCT, ...SOLD_HERE }]);
    const fake = serve(file, {
      1: (from) => sendPart(file, from, breakAfter(file.subarray(0, 20))),
      2: () => new Response('busy', { status: 503 }),
    });

    expect(await readAll(fake)).toHaveLength(1);
    expect(fake.requests.map(({ headers }) => headers.Range)).toEqual([
      'bytes=0-',
      'bytes=20-',
      'bytes=20-',
    ]);
  });

  it('should fail when the file is replaced meanwhile', async () => {
    const file = pack([{ ...PRODUCT, ...SOLD_HERE }]);
    const fake = serve(file, {
      1: (from) => sendPart(file, from, breakAfter(file.subarray(0, 20))),
      2: (from) => sendPart(file, from, undefined, '"2"'),
    });

    await expect(readAll(fake)).rejects.toThrow('replaced');
    expect(fake.requests).toHaveLength(2);
  });

  it('should pass on a line that is broken, to be counted', async () => {
    const broken = '{"countries_tags":["en:bulgaria"]';
    const fake = serve(gzipSync(`${broken}\n`));
    const lines: string[] = [];

    for await (const line of downloadProducts({
      fetch: fake.fetch,
      appVersion: 'test',
      waitMs: 0,
    })) {
      lines.push(line);
    }

    expect(lines).toEqual([broken]);
  });

  it('should tell which file is there', async () => {
    const answer = (init: ResponseInit) =>
      readDownloadVersion({
        fetch: () => Promise.resolve(new Response(null, init)),
        appVersion: 'test',
      });

    expect(await answer({ headers: { ETag: '"a1-85"' } })).toBe('a1-85');
    await expect(answer({ status: 503 })).rejects.toThrow('503');
    await expect(answer({})).rejects.toThrow('200');
  });

  it('should give up after a few failures', async () => {
    const down = () => new Response('down', { status: 503 });
    const fake = serve(Buffer.alloc(0), { 1: down, 2: down, 3: down, 4: down, 5: down });

    await expect(readAll(fake)).rejects.toThrow('503');
    expect(fake.requests).toHaveLength(5);
  });
});
