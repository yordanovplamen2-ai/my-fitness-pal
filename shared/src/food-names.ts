import { isCyrillicWord } from './bulgarian-words';
import type { Serving } from './food';
import type { Language } from './settings';

/** A text with its language, when that is not the one of the page. */
export interface ShownText {
  readonly text: string;
  /** For the `lang` attribute. `null` when the page's language or no known one. */
  readonly lang: Language | null;
}

/** The names of a food. */
export interface FoodNames {
  /** In English, or the only name of a food that has one. */
  readonly name: string;
  /** The name in Bulgarian, when there is one in both languages. Earlier versions leave it out. */
  readonly nameBg?: string | null;
}

/** Letters of other languages in Cyrillic, such as Russian and Serbian. */
const NOT_BULGARIAN = /[ыэёіїєўґѓќѕјљњђћџ]/iu;

/**
 * Finds the language of a name from its letters, because users and Open Food Facts don't always say.
 *
 * @param text - The name.
 * @returns Bulgarian with any Cyrillic letter, English with only Latin ones, or `null`.
 */
export function textLanguage(text: string): Language | null {
  if (isCyrillicWord(text)) {
    return NOT_BULGARIAN.test(text) ? null : 'bg';
  }
  return /\p{Script=Latin}/u.test(text) ? 'en' : null;
}

/**
 * Chooses the name of a food for the app's language.
 *
 * @param food - The food, or an entry with a copy of its names.
 * @param language - The app's language.
 * @returns The name in that language, or the only one that the food has.
 */
export function chooseName({ name, nameBg }: FoodNames, language: Language): ShownText {
  return describeText(language === 'bg' ? (nameBg ?? name) : name, language);
}

/**
 * Chooses the name of a serving for the app's language.
 *
 * @param serving - The serving.
 * @param language - The app's language.
 * @param isOne - Whether it is exactly one, because Bulgarian has another form after other numbers.
 * @returns The name in that language, or the only one that the serving has.
 */
export function chooseServingName(
  { name, bg }: Pick<Serving, 'name' | 'bg'>,
  language: Language,
  isOne: boolean,
): ShownText {
  const inBulgarian = bg && (isOne ? bg.one : bg.many);
  return describeText(language === 'bg' ? (inBulgarian ?? name) : name, language);
}

function describeText(text: string, language: Language): ShownText {
  const lang = textLanguage(text);
  return { text, lang: lang === language ? null : lang };
}
