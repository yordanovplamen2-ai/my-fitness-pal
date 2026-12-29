import type { QueryWord } from '@calorie-tracker/shared';
import {
  DATA_TYPES,
  readUsdaFood,
  type UsdaAnswer,
  type UsdaFoodDetails,
  WANTED_NUTRIENTS,
} from './read-usda-food';

const BASE_URL = 'https://api.nal.usda.gov/fdc/v1';
const TIMEOUT_MS = 10_000;
/** USDA returns the details of at most 20 foods at once. */
const MAX_RESULTS = 20;

/** How to reach USDA FoodData Central. Tests and local development replace it with a fake. */
export interface Usda {
  readonly apiKey: string;
  readonly fetch: (url: string, init: RequestInit) => Promise<Response>;
}

/** The key is missing until the developer adds it. */
export interface UsdaEnv {
  readonly USDA_API_KEY?: string;
}

/** USDA did not answer as it should. */
export class UsdaError extends Error {
  override readonly name = 'UsdaError';

  constructor(
    readonly code: string,
    /** What our API answers. It is never 401 or 403, which the app takes as an ended session. */
    readonly status: 429 | 502 | 503,
    options?: ErrorOptions,
  ) {
    super(code, options);
  }
}

/**
 * Reads the key for USDA.
 *
 * @param env - The settings.
 * @returns The real USDA, or `undefined` when the key is missing.
 */
export function readUsda(env: UsdaEnv): Usda | undefined {
  const apiKey = env.USDA_API_KEY?.trim();
  return apiKey
    ? {
        apiKey,
        // Workers refuse a `fetch` that is called as a method of another object.
        fetch: (url, init) => fetch(url, init),
      }
    : undefined;
}

/**
 * Finds foods at USDA that have every word.
 *
 * @param usda - USDA.
 * @param words - The words of the search, at least one.
 * @returns The best matches first, without foods that lack calories or macros.
 * @throws UsdaError when USDA does not answer as it should.
 */
export async function searchUsda(
  usda: Usda,
  words: readonly QueryWord[],
): Promise<UsdaFoodDetails[]> {
  // For both requests together.
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  // Words have only letters and digits, so they can't be operators. The plus requires them.
  const query = words.map(({ text }) => `+${text}`).join(' ');
  const search = { query, dataType: DATA_TYPES, pageSize: MAX_RESULTS };
  const usdaIds = await request(usda, '/foods/search', search, signal, (answer) =>
    (answer as { foods: UsdaAnswer[] }).foods.map(({ fdcId }) => Number(fdcId)),
  );
  return usdaIds.length > 0 ? fetchDetails(usda, usdaIds, signal) : [];
}

/**
 * Reads one food from USDA.
 *
 * @param usda - USDA.
 * @param usdaId - The food's ID in FoodData Central.
 * @returns The food, or `undefined` when USDA does not have it or it can't be used.
 * @throws UsdaError when USDA does not answer as it should.
 */
export async function fetchUsdaFood(
  usda: Usda,
  usdaId: number,
): Promise<UsdaFoodDetails | undefined> {
  return (await fetchDetails(usda, [usdaId], AbortSignal.timeout(TIMEOUT_MS))).at(0);
}

/** Reads foods in the order of their IDs. The search has no servings, so it needs this too. */
async function fetchDetails(
  usda: Usda,
  usdaIds: readonly number[],
  signal: AbortSignal,
): Promise<UsdaFoodDetails[]> {
  const body = { fdcIds: usdaIds, format: 'full', nutrients: WANTED_NUTRIENTS };
  const found = await request(usda, '/foods', body, signal, (answer) =>
    (answer as UsdaAnswer[]).map(readUsdaFood),
  );
  return usdaIds.flatMap((usdaId) => found.find((food) => food?.usdaId === usdaId) ?? []);
}

async function request<T>(
  usda: Usda,
  path: string,
  body: object,
  signal: AbortSignal,
  read: (answer: unknown) => T,
): Promise<T> {
  try {
    const response = await usda.fetch(BASE_URL + path, {
      method: 'POST',
      // In a header, because addresses are logged.
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': usda.apiKey },
      body: JSON.stringify(body),
      // Never sends the key to another site.
      redirect: 'manual',
      signal,
    });
    if (!response.ok) {
      throw new UsdaError(`usda_${response.status}`, toStatus(response.status));
    }
    return read(await response.json());
  } catch (error) {
    throw error instanceof UsdaError ? error : new UsdaError('usda_failed', 502, { cause: error });
  }
}

/** Tells a used up limit and a refused key from other failures. */
function toStatus(status: number): 429 | 502 | 503 {
  if (status === 429) {
    return 429;
  }
  return status === 401 || status === 403 ? 503 : 502;
}
