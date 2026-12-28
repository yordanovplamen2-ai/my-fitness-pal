const HOUR_MS = 60 * 60 * 1000;

/**
 * Finds the user's date. Only their device knows it, so the app calls this and sends the result.
 *
 * @param now - The current time.
 * @returns The date in the device's time zone, as `YYYY-MM-DD`.
 */
export function localDay(now: Date): string {
  const parts = [
    String(now.getFullYear()).padStart(4, '0'),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ];
  return parts.join('-');
}

/**
 * Checks that a value is a date that exists.
 *
 * @param value - Anything, such as part of a request.
 * @returns Whether it is a date as `YYYY-MM-DD`.
 */
export function isDay(value: unknown): value is string {
  // PostgreSQL has no year 0.
  if (typeof value !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && utcDay(date.getTime()) === value;
}

/**
 * Checks that it is a date somewhere in the world. Time zones go from UTC-12 to UTC+14.
 *
 * @param day - The date, as `YYYY-MM-DD`.
 * @param now - The current time.
 * @returns Whether a user can have this date today.
 */
export function canBeToday(day: string, now: Date): boolean {
  return day >= utcDay(now.getTime() - 12 * HOUR_MS) && day <= utcDay(now.getTime() + 14 * HOUR_MS);
}

/**
 * Checks that food can be logged to a date: at most a year before or after today.
 *
 * The bounds catch mistakes. They leave room to add what was forgotten and to plan ahead.
 *
 * @param day - The date, as `YYYY-MM-DD`.
 * @param now - The current time.
 * @returns Whether it is within a year of a date that a user can have today.
 */
export function canBeLogged(day: string, now: Date): boolean {
  return (
    day >= addYears(utcDay(now.getTime() - 12 * HOUR_MS), -1) &&
    day <= addYears(utcDay(now.getTime() + 14 * HOUR_MS), 1)
  );
}

/** Only for comparing, because February 29 stays the same in every year. */
function addYears(day: string, years: number): string {
  return String(Number(day.slice(0, 4)) + years).padStart(4, '0') + day.slice(4);
}

function utcDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}
