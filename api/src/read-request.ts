import { isMeal, type Meal } from '@calorie-tracker/shared';
import { HTTPException } from 'hono/http-exception';

const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;

/**
 * Reads an ID that the app sent.
 *
 * @param value - The value from the request.
 * @returns The ID.
 * @throws HTTPException when it is not a UUID.
 */
export function readId(value: unknown): string {
  if (typeof value !== 'string' || !UUID.test(value)) {
    throw new HTTPException(400, { message: 'An ID must be a UUID' });
  }
  return value;
}

/**
 * Reads a meal that the app sent.
 *
 * @param value - The value from the request.
 * @returns The meal.
 * @throws HTTPException when it is not a meal.
 */
export function readMeal(value: unknown): Meal {
  if (!isMeal(value)) {
    throw new HTTPException(400, { message: 'The meal is unknown' });
  }
  return value;
}
