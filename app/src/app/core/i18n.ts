import { EnvironmentProviders, Injectable, isDevMode } from '@angular/core';
import {
  DefaultTranspiler,
  provideTransloco,
  provideTranslocoTranspiler,
  Translation,
  TranslocoLoader,
  type TranspileParams,
} from '@jsverse/transloco';

const LANGUAGES: Record<string, () => Promise<{ default: Translation }>> = {
  en: () => import('../../i18n/en.json'),
};

/**
 * Loads a language's texts from its file in `src/i18n`.
 *
 * The files are bundled, so a cached app never shows texts of another version.
 */
@Injectable({ providedIn: 'root' })
class I18nLoader implements TranslocoLoader {
  /**
   * Loads the texts of one language.
   *
   * @param language - A key of {@link LANGUAGES}.
   * @returns The texts, by key.
   */
  async getTranslation(language: string): Promise<Translation> {
    return (await LANGUAGES[language]()).default;
  }
}

/**
 * Fills in the values of a text once. Transloco fills in the values themselves too, so a food that
 * someone named "{{ name }}" would keep it busy forever.
 */
@Injectable()
class SafeTranspiler extends DefaultTranspiler {
  /**
   * Fills in the values.
   *
   * @param text - The text or texts, with the values by name.
   * @returns The text to show.
   */
  override transpile(text: TranspileParams): unknown {
    const { value, params = {} } = text;
    return typeof value === 'string'
      ? value.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => String(params[name] ?? ''))
      : super.transpile(text);
  }
}

/**
 * Provides the app's texts, in English.
 *
 * @returns The providers for the app and for component tests.
 */
export function provideI18n(): EnvironmentProviders[] {
  return [
    ...provideTransloco({
      config: {
        availableLangs: Object.keys(LANGUAGES),
        defaultLang: 'en',
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
      loader: I18nLoader,
    }),
    provideTranslocoTranspiler(SafeTranspiler),
  ];
}
