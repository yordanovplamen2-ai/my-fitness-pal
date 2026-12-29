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
 * Checks that it is a date somewhere in the world.
 *
 * @param day - The date, as `YYYY-MM-DD`.
 * @param now - The current time.
 * @returns Whether a user can have this date today.
 */
export function canBeToday(day: string, now: Date): boolean {
  const { first, last } = possibleTodays(now);
  return day >= first && day <= last;
}

/**
 * Finds the dates that users can have today. Time zones go from UTC-12 to UTC+14.
 *
 * @param now - The current time.
 * @returns The first and the last one, as `YYYY-MM-DD`.
 */
export function possibleTodays(now: Date): { readonly first: string; readonly last: string } {
  return {
    first: utcDay(now.getTime() - 12 * HOUR_MS),
    last: utcDay(now.getTime() + 14 * HOUR_MS),
  };
}

/**
 * Checks that food can be logged to a date: at most a year before or after today.
 *
 * @param day - The date, as `YYYY-MM-DD`.
 * @param now - The current time.
 * @returns Whether it is within a year of a date that a user can have today.
 */
export function canBeLogged(day: string, now: Date): boolean {
  const { first, last } = possibleTodays(now);
  return isWithinYear(day, first) || isWithinYear(day, last);
}

/**
 * Checks that a date is at most a year before or after another one.
 *
 * With the user's date as `today`, {@link canBeLogged} accepts it too.
 *
 * @param day - The date, as `YYYY-MM-DD`.
 * @param today - The other date, as `YYYY-MM-DD`.
 * @returns Whether it is within a year.
 */
export function isWithinYear(day: string, today: string): boolean {
  const { first, last } = yearAround(today);
  return day >= first && day <= last;
}

/**
 * Finds the dates that {@link isWithinYear} accepts.
 *
 * @param today - The date in the middle, as `YYYY-MM-DD`.
 * @returns The first and the last one.
 */
export function yearAround(today: string): { readonly first: string; readonly last: string } {
  // The year before or after a leap year has no February 29.
  return {
    first: addYears(today, -1).replace('-02-29', '-03-01'),
    last: addYears(today, 1).replace('-02-29', '-02-28'),
  };
}

/**
 * Finds the week of a date, from Monday to Sunday.
 *
 * @param day - The date, as `YYYY-MM-DD`.
 * @returns Its dates in order. Those before year 1 or after year 9999 are left out.
 */
export function weekOf(day: string): string[] {
  const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => addDays(day, index - weekday)).filter(isDay);
}

/**
 * Finds the date some days before or after another one.
 *
 * @param day - The date, as `YYYY-MM-DD`.
 * @param days - How many days later, or earlier when negative.
 * @returns The date as `YYYY-MM-DD`, for years 1 to 9999.
 */
export function addDays(day: string, days: number): string {
  // In UTC, where every day has 24 hours.
  return utcDay(Date.parse(`${day}T00:00:00Z`) + days * 24 * HOUR_MS);
}

/**
 * Counts the days from one date to another.
 *
 * @param from - The first date, as `YYYY-MM-DD`.
 * @param to - The other date, as `YYYY-MM-DD`.
 * @returns How many days later the other one is. It is negative when it is earlier.
 */
export function daysBetween(from: string, to: string): number {
  // In UTC, where every day has 24 hours.
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / (24 * HOUR_MS);
}

/**
 * Counts the full years from one date to another, like an age.
 *
 * @param from - The first date, as `YYYY-MM-DD`.
 * @param to - The other date, as `YYYY-MM-DD`.
 * @returns The years. A year after February 29 ends on March 1.
 */
export function yearsBetween(from: string, to: string): number {
  const years = Number(to.slice(0, 4)) - Number(from.slice(0, 4));
  return to.slice(4) < from.slice(4) ? years - 1 : years;
}

/** The date may not exist, because February 29 stays the same in every year. */
function addYears(day: string, years: number): string {
  return String(Number(day.slice(0, 4)) + years).padStart(4, '0') + day.slice(4);
}

function utcDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}
