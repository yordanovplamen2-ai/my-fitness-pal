import { computed, inject, Injectable } from '@angular/core';
import { CurrentDay } from './current-day';
import { injectLocale } from './locales';

/**
 * Writes dates in the language of the app.
 */
@Injectable({ providedIn: 'root' })
export class DayNames {
  private readonly locale = injectLocale();
  private readonly today = inject(CurrentDay).day;

  private readonly weekday = this.createFormat({ weekday: 'short' });
  private readonly date = this.createFormat({ weekday: 'long', day: 'numeric', month: 'long' });
  private readonly shortDate = this.createFormat({ day: 'numeric', month: 'short' });
  private readonly monthAndYear = this.createFormat({ month: 'long', year: 'numeric' });
  private readonly dayMonthAndYear = this.createFormat({
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  private readonly dateWithYear = this.createFormat({
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  /**
   * Writes a date, such as "Monday 28 December". Another year than this one is added.
   *
   * @param day - The date, as `YYYY-MM-DD`.
   * @returns The date in words.
   */
  long(day: string): string {
    const sameYear = day.slice(0, 4) === this.today().slice(0, 4);
    return format(sameYear ? this.date() : this.dateWithYear(), day);
  }

  /**
   * Writes a date as {@link long} does, to stand on its own. It starts with a capital letter, which
   * Bulgarian weekdays don't have in a sentence.
   *
   * @param day - The date, as `YYYY-MM-DD`.
   * @returns The date in words.
   */
  title(day: string): string {
    const text = this.long(day);
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  /**
   * Writes the month of a date, such as "December 2026".
   *
   * @param day - The date, as `YYYY-MM-DD`.
   * @returns The month and the year.
   */
  month(day: string): string {
    return format(this.monthAndYear(), day);
  }

  /**
   * Writes a date without its weekday and year, such as "28 Dec".
   *
   * @param day - The date, as `YYYY-MM-DD`.
   * @returns The short date.
   */
  short(day: string): string {
    return format(this.shortDate(), day);
  }

  /**
   * Writes the weekday of a date, such as "Mon".
   *
   * @param day - The date, as `YYYY-MM-DD`.
   * @returns The short name.
   */
  shortWeekday(day: string): string {
    return format(this.weekday(), day);
  }

  /**
   * Writes a date without its weekday, such as "28 December 2026".
   *
   * @param day - The date, as `YYYY-MM-DD`.
   * @returns The date with its year.
   */
  withoutWeekday(day: string): string {
    return format(this.dayMonthAndYear(), day);
  }

  private createFormat(options: Intl.DateTimeFormatOptions) {
    return computed(() => new Intl.DateTimeFormat(this.locale(), { ...options, timeZone: 'UTC' }));
  }
}

function format(dateFormat: Intl.DateTimeFormat, day: string): string {
  return dateFormat.format(new Date(`${day}T00:00:00Z`));
}
