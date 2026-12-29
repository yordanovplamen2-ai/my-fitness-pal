import { computed, inject, Injectable } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { CurrentDay } from './current-day';

/** Languages whose dates are not written as in their default country. */
const LOCALES: Record<string, string> = { en: 'en-GB' };

/**
 * Writes dates in the language of the app.
 */
@Injectable({ providedIn: 'root' })
export class DayNames {
  private readonly language = inject(TranslocoService).activeLang;
  private readonly today = inject(CurrentDay).day;

  private readonly weekday = this.createFormat({ weekday: 'short' });
  private readonly date = this.createFormat({ weekday: 'long', day: 'numeric', month: 'long' });
  private readonly shortDate = this.createFormat({ day: 'numeric', month: 'short' });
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

  private createFormat(options: Intl.DateTimeFormatOptions) {
    return computed(() => {
      const language = this.language();
      const locale = LOCALES[language] ?? language;
      return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    });
  }
}

function format(dateFormat: Intl.DateTimeFormat, day: string): string {
  return dateFormat.format(new Date(`${day}T00:00:00Z`));
}
