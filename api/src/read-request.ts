import {
  canBeToday,
  isDay,
  isMeal,
  MAX_SAVE_ATTEMPTS,
  type Meal,
  parseBarcode,
} from '@calorie-tracker/shared';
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
 * Reads the revisions of earlier saves without an answer.
 *
 * @param value - The value from the request.
 * @returns The revisions.
 * @throws HTTPException when they are not UUIDs, or too many.
 */
export function readAttempts(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_SAVE_ATTEMPTS) {
    throw new HTTPException(400, { message: 'The attempts are not valid' });
  }
  return value.map(readId);
}

/**
 * Reads a day that the app sent.
 *
 * @param value - The value from the request.
 * @returns The day, as `YYYY-MM-DD`.
 * @throws HTTPException when it is not a date.
 */
export function readDay(value: unknown): string {
  if (!isDay(value)) {
    throw new HTTPException(400, { message: 'The day must be a date as YYYY-MM-DD' });
  }
  return value;
}

/**
 * Reads the user's date.
 *
 * @param value - The value from the request.
 * @returns The day, as `YYYY-MM-DD`.
 * @throws HTTPException when no user can have this date today.
 */
export function readToday(value: unknown): string {
  if (!isDay(value) || !canBeToday(value, new Date())) {
    throw new HTTPException(400, { message: 'The day must be today' });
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

/**
 * Reads a barcode that the app sent.
 *
 * @param value - The value from the request.
 * @returns The barcode in the form in which we store it.
 * @throws HTTPException when it is not a barcode, or its check digit is wrong.
 */
export function readBarcode(value: unknown): string {
  const barcode = typeof value === 'string' ? parseBarcode(value).barcode : null;
  if (barcode === null) {
    throw new HTTPException(400, { message: 'The barcode is not valid' });
  }
  return barcode;
}
