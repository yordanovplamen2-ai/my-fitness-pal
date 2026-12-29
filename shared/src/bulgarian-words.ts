/** The shortest part of a word that endings are taken from, so that short words don't match much. */
const MIN_STEM = 3;

const ARTICLES = ['ият', 'ия', 'ът', 'ят', 'та', 'то', 'те'];
/** Endings of nouns and adjectives without an article. The longer ones first. */
const ENDINGS = ['ове', 'еве', 'ища', 'ета', 'а', 'я', 'о', 'е', 'и'];
const NEW_ENDINGS = ['', ...ENDINGS];
const VOWEL = /[аеиоуъюя]/;

/** The Bulgarian letters that a Latin one can stand for, the most likely first. Longer ones count first. */
const CYRILLIC: Readonly<Record<string, readonly string[]>> = {
  sht: ['щ'],
  ...{ sh: ['ш'], ch: ['ч'], zh: ['ж'], ts: ['ц'], tz: ['ц'], ya: ['я'], ia: ['я', 'иа'] },
  ...{ yu: ['ю'], iu: ['ю'], yo: ['ьо', 'йо'], io: ['ьо', 'ио'], ck: ['к'], ph: ['ф'] },
  ...{ a: ['а', 'ъ'], b: ['б'], c: ['ц', 'к'], d: ['д'], e: ['е'], f: ['ф'], g: ['г'], h: ['х'] },
  ...{ i: ['и', 'й'], j: ['ж', 'й'], k: ['к'], l: ['л'], m: ['м'], n: ['н'], o: ['о'], p: ['п'] },
  ...{ q: ['я'], r: ['р'], s: ['с'], t: ['т'], u: ['у', 'ъ', 'ю'], v: ['в'], w: ['в'] },
  ...{ x: ['х', 'кс'], y: ['й', 'ъ', 'и'], z: ['з'], '4': ['ч'], '6': ['ш'] },
};
/** What a word can end with in singular, by its ending in plural. */
const SINGULAR_ENDINGS = { и: ['', 'а', 'я'], а: ['о', 'е'], я: ['е'] };
const MAX_TRANSLITERATIONS = 24;
/** How many of them are also looked for in other forms. */
const MAX_WITH_FORMS = 6;

/**
 * Checks whether a word is in Cyrillic.
 *
 * @param word - The word.
 * @returns Whether it has a Cyrillic letter.
 */
export function isCyrillicWord(word: string): boolean {
  return /\p{Script=Cyrillic}/u.test(word);
}

/** Latin letters and the Cyrillic ones that look the same, in the same order. */
const LATIN_LOOKALIKES = 'ABCEHKMOPTXYaceopxykmt';
const CYRILLIC_LOOKALIKES = 'АВСЕНКМОРТХУасеорхукмт';

/**
 * Repairs words that have letters of both alphabets which look the same, because people switch the
 * keyboard too late.
 *
 * @param text - A text.
 * @returns The text with each such word in one alphabet, and as long as before. A single Latin "c" is
 *   the Bulgarian "с" between Bulgarian words and in "с.л.".
 */
export function unmixLetters(text: string): string {
  const change = (word: string, from: string, to: string) =>
    word.replace(/./gu, (letter) => to[from.indexOf(letter)] ?? letter);
  return text
    .replace(/\p{L}+/gu, (word) => {
      if (!isCyrillicWord(word) || !/\p{Script=Latin}/u.test(word)) {
        return word;
      }
      const inCyrillic = change(word, LATIN_LOOKALIKES, CYRILLIC_LOOKALIKES);
      const inLatin = change(word, CYRILLIC_LOOKALIKES, LATIN_LOOKALIKES);
      return !/\p{Script=Latin}/u.test(inCyrillic)
        ? inCyrillic
        : isCyrillicWord(inLatin)
          ? word
          : inLatin;
    })
    .replace(/(?<=\p{Script=Cyrillic}\s+)c(?=\s+\p{Script=Cyrillic})/gu, 'с')
    .replace(/(?<!\p{L})c(?=\s?\.\s?л(?!\p{L}))/giu, 'с');
}

/**
 * Lists a Bulgarian word without and with its article.
 *
 * @param word - The word in lower case.
 * @returns The word first, then what is left without an article, such as `яйце` for `яйцето`.
 */
export function removeArticle(word: string): string[] {
  const found = ARTICLES.filter(
    (article) => word.endsWith(article) && word.length - article.length >= MIN_STEM,
  ).map((article) => word.slice(0, -article.length) + (article.startsWith('ия') ? 'и' : ''));
  // "Чай" for "чая" and "чаят".
  const [, beforeY] = /^(.+[аеиоу])ят?$/.exec(word) ?? [];
  return [...new Set([word, ...(beforeY ? [`${beforeY}й`] : []), ...found])];
}

/**
 * Lists the most likely singulars of a Bulgarian word, to compare them for typos.
 *
 * @param word - The word in lower case.
 * @returns The word first, then without its article, and what each can be the plural of, such as
 *   `яйце` for `яйца`.
 */
export function listCloseBulgarianForms(word: string): string[] {
  const forms = removeArticle(word);
  const singulars = forms.flatMap((form) =>
    Object.entries(SINGULAR_ENDINGS).flatMap(([plural, endings]) =>
      form.endsWith(plural) && form.length - plural.length >= MIN_STEM
        ? endings.map((ending) => form.slice(0, -plural.length) + ending)
        : [],
    ),
  );
  return [...new Set([...forms, ...singulars])];
}

/**
 * Lists the forms of a Bulgarian noun or adjective: singular, plural and genders. Most of them are
 * not real words, which match nothing.
 *
 * @param word - The word in lower case, also with an article.
 * @returns The forms, the word first.
 */
export function listBulgarianForms(word: string): string[] {
  const stems = removeArticle(word).flatMap(listStems);
  const forms = [...new Set(stems)].flatMap((stem) => [
    ...NEW_ENDINGS.map((ending) => stem + ending),
    // "Фъстък" and "фъстъци".
    ...(stem.endsWith('к') ? [`${stem.slice(0, -1)}ци`] : []),
  ]);
  return [...new Set([word, ...forms])];
}

/** Lists what can come before an ending, with the letters that change in other forms. */
function listStems(word: string): string[] {
  const plain = [
    word,
    ...ENDINGS.filter(
      (ending) => word.endsWith(ending) && word.length - ending.length >= MIN_STEM,
    ).map((ending) => word.slice(0, -ending.length)),
  ];
  const consonants = plain.flatMap((stem) => {
    const [before, last] = [stem.slice(0, -1), stem.slice(-1)];
    const vowel = before.slice(-1);
    return [
      stem,
      ...(word.endsWith('ци') && last === 'ц' ? [`${before}к`] : []),
      // "Пресен" and "пресни", "сладък" and "сладки".
      ...(/[нклр]/.test(last) && /[еъ]/.test(vowel) && stem.length > MIN_STEM + 1
        ? [before.slice(0, -1) + last]
        : []),
      ...(stem !== word && /[нлр]/.test(last) && !VOWEL.test(vowel) ? [`${before}е${last}`] : []),
      ...(stem !== word && last === 'к' && !VOWEL.test(vowel) ? [`${before}ък`] : []),
    ];
  });
  // "Мляко" and "млека", "бял" and "бели".
  return consonants.flatMap((stem) => [
    stem,
    stem.replace(/я(?=[^аеиоуъюя]+$)/, 'е'),
    stem.replace(/е(?=[^аеиоуъюя]+$)/, 'я'),
  ]);
}

/**
 * Lists the Bulgarian words that someone can mean who types in Latin letters, such as `баница` for
 * `banitsa` and `banica`.
 *
 * @param word - The word in lower case.
 * @returns The words, the most likely first, and the other forms of the first ones. Most of them are
 *   not real words. There are none for a short word and for one with other letters.
 */
export function readLatinLetters(word: string): {
  readonly words: readonly string[];
  readonly forms: readonly string[];
} {
  if (word.length < MIN_STEM) {
    return { words: [], forms: [] };
  }
  let found = [{ text: '', guesses: 0 }];
  for (let start = 0; start < word.length;) {
    const letter = [3, 2, 1]
      .map((size) => word.slice(start, start + size))
      .find((some) => some in CYRILLIC);
    if (!letter) {
      return { words: [], forms: [] };
    }
    start += letter.length;
    found = found
      .flatMap(({ text, guesses }) =>
        CYRILLIC[letter].map((other, index) => ({ text: text + other, guesses: guesses + index })),
      )
      .sort((one, other) => one.guesses - other.guesses)
      .slice(0, MAX_TRANSLITERATIONS);
  }
  const words = found.map(({ text }) => text);
  const forms = new Set(words.slice(0, MAX_WITH_FORMS).flatMap(listBulgarianForms));
  return { words, forms: [...forms].filter((form) => !words.includes(form)) };
}
