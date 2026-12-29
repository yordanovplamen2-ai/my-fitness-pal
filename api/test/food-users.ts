import { randomUUID } from 'node:crypto';
import type {
  EntriesResponse,
  Entry,
  FindBarcodeResponse,
  FoundFood,
  MyFood,
  MyFoodsResponse,
  SearchFoodsResponse,
  SessionResponse,
} from '@calorie-tracker/shared';
import { expect } from 'vitest';
import type { createFakeGoogle } from '../dev/fake-google';
import { createBrowser } from './browser';

export const DAY = '2026-12-28';
export const BANITSA = {
  name: 'Banitsa',
  calories: 290.5,
  protein: 9.25,
  carbs: 27,
  fat: 16,
  fibre: 0,
  sugar: null,
  saturatedFat: 7,
  salt: 1.31,
  servings: [{ name: 'slice', grams: 120 }],
};

/** Makes the barcodes of many products. They are in ascending order. */
export function createBarcodes(count: number, prefix = '380'): string[] {
  return Array.from({ length: count }, (_, index) => {
    const digits = `${prefix}${String(index).padStart(9, '0')}`;
    const sum = [...digits].reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 3 : 1), 0);
    return digits + String((10 - (sum % 10)) % 10);
  });
}

export type User = Awaited<ReturnType<ReturnType<typeof createStart>>>;

/**
 * Lets users sign in to an app.
 *
 * @param app - The API.
 * @param google - The fake Google.
 * @returns Signs in a user by name, and gives consent unless told otherwise.
 */
export function createStart(
  app: Parameters<typeof createBrowser>[0],
  google: ReturnType<typeof createFakeGoogle>,
) {
  return async function start(name: string, consent = true) {
    const browser = createBrowser(app);
    await browser.signIn(google, { sub: name, email: `${name}@example.com` });
    const session = await browser.request('/api/session');
    const { userId } = (await session.json()) as SessionResponse;
    const send = (method: string, path: string, body?: object) =>
      browser.request(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
      });
    if (consent) {
      await send('POST', '/api/consent', { userId, storeHealthData: true, atLeast14: true });
    }
    return { userId, send };
  };
}

export function save(
  user: User,
  changes: object = {},
  id: string = randomUUID(),
): Promise<Response> {
  return user.send('PUT', `/api/my-foods/${id}`, {
    userId: user.userId,
    basedOn: null,
    revision: randomUUID(),
    attempts: [],
    ...BANITSA,
    ...changes,
  });
}

export async function add(user: User, changes: object = {}): Promise<MyFood> {
  const response = await save(user, changes);
  expect(response.status).toBe(200);
  return (await response.json()) as MyFood;
}

export function edit(user: User, { id, ...food }: MyFood, changes: object): Promise<Response> {
  return save(user, { ...food, basedOn: food.revision, revision: randomUUID(), ...changes }, id);
}

export async function remove(user: User, id: string, userId = user.userId): Promise<number> {
  return (await user.send('DELETE', `/api/my-foods/${id}?userId=${userId}`)).status;
}

export async function list(user: User): Promise<readonly MyFood[]> {
  const response = await user.send('GET', '/api/my-foods');
  expect(response.status).toBe(200);
  return ((await response.json()) as MyFoodsResponse).foods;
}

export async function search(user: User, query: string): Promise<readonly FoundFood[]> {
  const response = await user.send('POST', '/api/foods/search', { query });
  return ((await response.json()) as SearchFoodsResponse).foods;
}

export async function findByBarcode(user: User, barcode: string): Promise<FoundFood | null> {
  const response = await user.send('POST', '/api/foods/find-barcode', { barcode });
  expect(response.status).toBe(200);
  return ((await response.json()) as FindBarcodeResponse).food;
}

export async function searchNames(user: User, query: string): Promise<string[]> {
  return (await search(user, query)).map(({ name }) => name);
}

export function log(user: User, foodId: string, changes: object = {}, id: string = randomUUID()) {
  return user.send('PUT', `/api/entries/${id}`, {
    userId: user.userId,
    day: DAY,
    meal: 'lunch',
    foodId,
    amount: 2,
    serving: 'slice',
    ...changes,
  });
}

export async function readDiary(user: User, day = DAY): Promise<readonly Entry[]> {
  const response = await user.send('GET', `/api/entries?day=${day}`);
  return ((await response.json()) as EntriesResponse).entries;
}
