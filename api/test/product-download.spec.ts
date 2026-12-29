import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { createProduct } from '../dev/fake-open-food-facts';
import { DOWNLOAD_URL, downloadProducts } from '../src/foods/product-download';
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

  it('should give up after a few failures', async () => {
    const down = () => new Response('down', { status: 503 });
    const fake = serve(Buffer.alloc(0), { 1: down, 2: down, 3: down, 4: down, 5: down });

    await expect(readAll(fake)).rejects.toThrow('503');
    expect(fake.requests).toHaveLength(5);
  });
});
