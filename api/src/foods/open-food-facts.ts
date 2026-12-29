import { CONTACT_EMAIL, type SiteResponse } from '@calorie-tracker/shared';
import { PRODUCT_FIELDS, type ProductAnswer, readProduct, type ReadProduct } from './read-product';
import { type Answer, requestOverSocket } from './socket-request';

/** The version is fixed, because each one can change the format. */
const BASE_URL = 'https://world.openfoodfacts.org/api/v3.6/product/';
/** The user waits for it with the product in their hand. */
const TIMEOUT_MS = 5_000;
/** The products we tried had up to 12 kB. */
const MAX_BYTES = 500_000;
/** Where their products that are not food are. */
const OTHER_SITES = /^https:\/\/([a-z-]+\.)?open(beauty|petfood|products)facts\.org\//;

/** How to reach Open Food Facts. Tests and local development replace it with a fake. */
export interface OpenFoodFacts {
  /** The version of this app, which tells them who asks. */
  readonly appVersion: string;
  /** Where they can write when a request causes trouble. It is empty without an address. */
  readonly contactEmail: string;
  /**
   * How many products can be looked up per minute. They allow 15 per IP address, which the test site
   * and the live site can share.
   */
  readonly maxPerMinute: number;
  readonly request: (
    url: URL,
    headers: Readonly<Record<string, string>>,
    signal: AbortSignal,
  ) => Promise<Answer>;
}

/** Open Food Facts did not answer as it should. */
export class OpenFoodFactsError extends Error {
  override readonly name = 'OpenFoodFactsError';

  constructor(
    readonly code: string,
    options?: ErrorOptions,
  ) {
    super(code, options);
  }
}

/**
 * Describes the real Open Food Facts. Only a Worker can reach it.
 *
 * @param site - The running site.
 * @returns Open Food Facts.
 */
export function createOpenFoodFacts({ version }: SiteResponse): OpenFoodFacts {
  return {
    appVersion: version,
    contactEmail: CONTACT_EMAIL,
    maxPerMinute: 7,
    request: (url, headers, signal) =>
      requestOverSocket(
        async (hostname) => {
          const { connect } = await import('cloudflare:sockets');
          return connect({ hostname, port: 443 }, { secureTransport: 'on', allowHalfOpen: false });
        },
        url,
        headers,
        { signal, maxBytes: MAX_BYTES },
      ),
  };
}

/**
 * Looks up a product at Open Food Facts. Only its barcode is sent.
 *
 * @param openFoodFacts - Open Food Facts.
 * @param barcode - The barcode, as `parseBarcode` returns it.
 * @returns The product, or `null` when they don't have it or know nothing about it.
 * @throws OpenFoodFactsError when they don't answer as they should.
 */
export async function fetchProduct(
  openFoodFacts: OpenFoodFacts,
  barcode: string,
): Promise<ReadProduct | null> {
  const url = new URL(barcode, BASE_URL);
  url.searchParams.set('fields', PRODUCT_FIELDS.join(','));
  const { appVersion, contactEmail } = openFoodFacts;
  // They ask for the name, the version and a contact (ADR-0008).
  const headers = {
    'User-Agent': `CalorieTracker/${appVersion}${contactEmail && ` (${contactEmail})`}`,
    Accept: 'application/json',
  };
  try {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    const { status, location, body } = await openFoodFacts.request(url, headers, signal);
    if (location && OTHER_SITES.test(location)) {
      return null;
    }
    if (status !== 200 && status !== 404) {
      throw new OpenFoodFactsError(`open_food_facts_${status}`);
    }
    const answer = JSON.parse(body) as {
      result?: { id?: unknown };
      product?: ProductAnswer;
    } | null;
    if (status === 404 && answer?.result?.id === 'product_not_found') {
      return null;
    }
    const product = answer?.product;
    if (status === 404 || !product || !isSameBarcode(product.code, barcode)) {
      throw new OpenFoodFactsError('open_food_facts_unexpected');
    }
    return (product.product_type ?? 'food') === 'food' ? readProduct(product) : null;
  } catch (error) {
    throw error instanceof OpenFoodFactsError
      ? error
      : new OpenFoodFactsError('open_food_facts_failed', { cause: error });
  }
}

/** Compares them without the zeros at the start, whose number can differ. */
function isSameBarcode(code: unknown, barcode: string): boolean {
  return typeof code === 'string' && code.replace(/^0+/, '') === barcode.replace(/^0+/, '');
}
