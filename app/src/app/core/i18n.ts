import { EnvironmentProviders, Injectable, isDevMode } from '@angular/core';
import { provideTransloco, Translation, TranslocoLoader } from '@jsverse/transloco';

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
 * Provides the app's texts, in English.
 *
 * @returns The providers for the app and for component tests.
 */
export function provideI18n(): EnvironmentProviders[] {
  return provideTransloco({
    config: {
      availableLangs: Object.keys(LANGUAGES),
      defaultLang: 'en',
      reRenderOnLangChange: true,
      prodMode: !isDevMode(),
    },
    loader: I18nLoader,
  });
}
