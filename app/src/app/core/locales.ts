import { computed, inject, type Signal } from '@angular/core';
import type { Language } from '@calorie-tracker/shared';
import { TranslocoService } from '@jsverse/transloco';

/** How dates and numbers are written in each language of the app. */
const LOCALES: Readonly<Record<Language, string>> = { en: 'en-GB', bg: 'bg-BG' };

/** The language of the app as a locale, for `Intl`. */
export function injectLocale(): Signal<string> {
  const language = inject(TranslocoService).activeLang;
  return computed(() => LOCALES[language() as Language]);
}
