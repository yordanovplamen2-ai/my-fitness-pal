import { EnvironmentProviders, inject, Injectable, Injector, isDevMode } from '@angular/core';
import type { Language } from '@calorie-tracker/shared';
import {
  DefaultTranspiler,
  provideTransloco,
  provideTranslocoTranspiler,
  Translation,
  TranslocoLoader,
  type TranspileParams,
} from '@jsverse/transloco';
import { defer, map, type Observable } from 'rxjs';
import { Numbers } from './numbers';

const FILES: Record<Language, () => Promise<{ default: Translation }>> = {
  en: () => import('../../i18n/en.json'),
  bg: () => import('../../i18n/bg.json'),
};

/**
 * Loads a language's texts from its file in `src/i18n`.
 *
 * The files are bundled, so a cached app never shows texts of another version.
 */
@Injectable({ providedIn: 'root' })
class I18nLoader implements TranslocoLoader {
  /**
   * Loads the texts of one language. Each subscription tries again, as Transloco does after an error.
   *
   * @param language - The language.
   * @returns The texts, by key.
   */
  getTranslation(language: Language): Observable<Translation> {
    return defer(() => FILES[language]()).pipe(map((file) => file.default));
  }
}

/** `{{ days }}` is a value, and `{{ days: day | days }}` the word that fits after it. */
const VALUE = /\{\{\s*(\w+)\s*(?::([^|}]*)\|([^|}]*))?\}\}/g;

/**
 * Fills in the values of a text, with numbers as the language writes them.
 *
 * It does so once. Transloco fills in the values themselves too, so a food that someone named
 * "{{ name }}" would keep it busy forever.
 */
@Injectable()
class SafeTranspiler extends DefaultTranspiler {
  private readonly injector = inject(Injector);

  /**
   * Fills in the values.
   *
   * @param text - The text or texts, with the values by name.
   * @returns The text to show.
   */
  override transpile(text: TranspileParams): unknown {
    const { value, params = {} } = text;
    if (typeof value !== 'string') {
      return super.transpile(text);
    }
    // Not injected at the start, because Transloco needs this class for its own service.
    const numbers = this.injector.get(Numbers);
    return value.replace(VALUE, (_, name: string, one?: string, other?: string) => {
      const filled = params[name] as string | number | null | undefined;
      if (one !== undefined && other !== undefined) {
        return numbers.choose(Number(filled), one.trim(), other.trim());
      }
      return typeof filled === 'number' ? numbers.write(filled) : (filled ?? '');
    });
  }
}

/**
 * Provides the app's texts. They are in English until {@link AppLanguage} chooses a language.
 *
 * @returns The providers for the app and for component tests.
 */
export function provideI18n(): EnvironmentProviders[] {
  return [
    ...provideTransloco({
      config: {
        availableLangs: Object.keys(FILES),
        defaultLang: 'en',
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
      loader: I18nLoader,
    }),
    provideTranslocoTranspiler(SafeTranspiler),
  ];
}
