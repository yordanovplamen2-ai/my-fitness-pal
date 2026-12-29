import {
  checkFood,
  isShopBarcode,
  MAX_MY_FOODS,
  MAX_SAVE_ATTEMPTS,
  type MyFood,
  type MyFoodsResponse,
  type SaveMyFoodRequest,
} from '@calorie-tracker/shared';
import { and, DrizzleQueryError, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { requireSameUser, type UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { foods, users } from '../db/schema';
import { readBarcode, readId } from '../read-request';
import { shownColumns } from './food-columns';
import { removeAccents } from './query-words';
import { isForEveryone } from './visible-foods';

const myFoodColumns = {
  id: foods.id,
  ...shownColumns,
  revision: foods.revision,
  shared: foods.isShared,
  copyOf: foods.copyOf,
  barcode: foods.barcode,
  fromOpenFoodFacts: foods.isFromOpenFoodFacts,
};

/**
 * Builds the endpoints for the foods that the user added. They need a session and consent.
 *
 * @param db - The database.
 * @returns The endpoints, relative to `/api`.
 */
export function createMyFoodsRoutes(db: Database) {
  const app = new Hono<UserEnv>();

  app.get('/my-foods', async (c) => {
    const found = await db
      .select(myFoodColumns)
      .from(foods)
      .where(eq(foods.ownerId, c.var.user.id))
      .orderBy(sql`lower(${foods.name})`, foods.id);
    return c.json<MyFoodsResponse>({ foods: found });
  });

  app.put('/my-foods/:id', async (c) => {
    const id = readId(c.req.param('id'));
    const body = await c.req.json<Partial<SaveMyFoodRequest> | null>().catch(() => null);
    const { food, problems } = checkFood(body ?? {});
    if (!food) {
      // Without the values, because errors can be logged.
      throw new HTTPException(400, { message: `Not valid: ${Object.keys(problems).join(', ')}` });
    }
    const revision = readId(body?.revision);
    const basedOn = body?.basedOn === null ? null : readId(body?.basedOn);
    const replaceable = [basedOn, revision, ...readAttempts(body?.attempts)];
    const shared = readShared(body?.shared);
    const copyOf = body?.copyOf == null ? null : readId(body.copyOf);
    const barcode = body?.barcode == null ? null : readBarcode(body.barcode);
    const isFromOpenFoodFacts = body?.fromOpenFoodFacts === true;
    if (isFromOpenFoodFacts && barcode === null) {
      throw new HTTPException(400, { message: 'A product from Open Food Facts needs a barcode' });
    }
    requireSameUser(c, body?.userId);
    const userId = c.var.user.id;
    const values = { ...food, otherNames: listPlainWords(food.name), revision, isShared: shared };
    const save = async (transaction: Pick<Database, 'select' | 'update' | 'insert' | '$count'>) => {
      // One save of a user at a time, so that several can't pass the limit or the revision together.
      await transaction
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .for('no key update');
      const own = and(eq(foods.id, id), eq(foods.ownerId, userId));
      const [stored] = await transaction
        .select({ revision: foods.revision, copyOf: foods.copyOf, barcode: foods.barcode })
        .from(foods)
        .where(own)
        .for('update');
      if (stored) {
        if (!replaceable.includes(stored.revision)) {
          throw new HTTPException(412, { message: 'The food was changed meanwhile' });
        }
        refuseSharing(shared, stored);
        return transaction.update(foods).set(values).where(own).returning(myFoodColumns);
      }
      if (basedOn !== null) {
        throw new HTTPException(404, { message: 'The food does not exist' });
      }
      if ((await transaction.$count(foods, eq(foods.ownerId, userId))) >= MAX_MY_FOODS) {
        throw new HTTPException(422, { message: `A user can have ${MAX_MY_FOODS} foods` });
      }
      const original = copyOf && (await findOriginal(transaction, copyOf, userId));
      const origin = original
        ? {
            copyOf: original.id,
            barcode: original.barcode,
            isFromOpenFoodFacts: original.isFromOpenFoodFacts,
          }
        : { copyOf: null, barcode, isFromOpenFoodFacts };
      refuseSharing(shared, origin);
      return transaction
        .insert(foods)
        .values({ id, ownerId: userId, ...values, ...origin })
        .onConflictDoNothing({ target: foods.id })
        .returning(myFoodColumns);
    };
    const saved = await db.transaction(save).catch((error: unknown) => {
      if (isBarcodeTaken(error)) {
        throw new HTTPException(423, { message: 'A product with this barcode is already shared' });
      }
      throw error;
    });
    if (saved.length === 0) {
      throw new HTTPException(409, { message: 'The ID is taken' });
    }
    return c.json<MyFood>(saved[0]);
  });

  // Also succeeds when there is no such food, so that a repeated request does. Entries stay.
  app.delete('/my-foods/:id', async (c) => {
    const id = readId(c.req.param('id'));
    requireSameUser(c, c.req.query('userId'));
    await db.delete(foods).where(and(eq(foods.id, id), eq(foods.ownerId, c.var.user.id)));
    return c.body(null, 204);
  });

  return app;
}

/** Without a value, as from an earlier version of the app, the food stays as shared as it is. */
function readShared(shared: unknown): boolean | undefined {
  if (shared !== undefined && typeof shared !== 'boolean') {
    throw new HTTPException(400, { message: 'Whether the food is shared must be true or false' });
  }
  return shared;
}

/**
 * Finds the food that a new one corrects. Without one, the new food is stored on its own, also when
 * the original was unshared or deleted meanwhile, or never was for the user to see.
 */
async function findOriginal(
  transaction: Pick<Database, 'select'>,
  id: string,
  userId: string,
): Promise<Pick<typeof foods.$inferSelect, 'id' | 'barcode' | 'isFromOpenFoodFacts'> | undefined> {
  const [original] = await transaction
    .select({
      id: foods.id,
      barcode: foods.barcode,
      isFromOpenFoodFacts: foods.isFromOpenFoodFacts,
    })
    .from(foods)
    .where(and(eq(foods.id, id), isForEveryone, sql`${foods.ownerId} IS DISTINCT FROM ${userId}`))
    // It can't be deleted until the copy refers to it.
    .for('key share');
  return original;
}

function refuseSharing(
  shared: boolean | undefined,
  { copyOf, barcode }: Pick<MyFood, 'copyOf' | 'barcode'>,
): void {
  if (shared && copyOf) {
    throw new HTTPException(400, { message: "A corrected copy can't be shared" });
  }
  if (shared && barcode && isShopBarcode(barcode)) {
    throw new HTTPException(400, { message: "A product with a shop barcode can't be shared" });
  }
}

/** Checks whether a save failed because everyone can find another product with the barcode. */
function isBarcodeTaken(error: unknown): boolean {
  const cause = error instanceof DrizzleQueryError ? error.cause : undefined;
  return (
    cause !== undefined &&
    'constraint' in cause &&
    cause.constraint === 'foods_barcode_for_everyone_index'
  );
}

function readAttempts(attempts: unknown): string[] {
  if (!Array.isArray(attempts) || attempts.length > MAX_SAVE_ATTEMPTS) {
    throw new HTTPException(400, { message: 'The attempts are not valid' });
  }
  return attempts.map(readId);
}

/** Lists the words of a name without accents when it has some, because a search has none. */
function listPlainWords(name: string): string {
  const lower = name.toLowerCase();
  const plain = removeAccents(lower);
  return plain === lower ? '' : plain;
}
