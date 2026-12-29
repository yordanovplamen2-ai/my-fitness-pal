import { computed, Injectable } from '@angular/core';
import { injectLocale } from './locales';

/**
 * Writes numbers in the language of the app. Numbers in a text need no call, because the text writes
 * them itself.
 */
@Injectable({ providedIn: 'root' })
export class Numbers {
  private readonly locale = injectLocale();
  private readonly shown = computed(() => new Intl.NumberFormat(this.locale()));
  private readonly plain = computed(
    () => new Intl.NumberFormat(this.locale(), { useGrouping: false }),
  );
  private readonly plurals = computed(() => new Intl.PluralRules(this.locale()));

  /**
   * Writes a number to read, such as "1,234.5" in English.
   *
   * @param value - The number.
   * @returns The text.
   */
  write(value: number): string {
    return this.shown().format(value);
  }

  /**
   * Writes a number for a field, without separators for thousands, which a field can't have.
   *
   * @param value - The number, or nothing for an empty field.
   * @returns The text.
   */
  writeField(value: number | null | undefined): string {
    return value === null || value === undefined ? '' : this.plain().format(value);
  }

  /**
   * Finds the form of a word after a number.
   *
   * @param value - The number.
   * @param one - The form after 1.
   * @param other - The form after other numbers.
   * @returns The form.
   */
  choose(value: number, one: string, other: string): string {
    return this.plurals().select(value) === 'one' ? one : other;
  }
}
