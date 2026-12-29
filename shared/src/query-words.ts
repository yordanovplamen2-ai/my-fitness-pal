import {
  isCyrillicWord,
  listCloseBulgarianForms,
  listBulgarianForms,
  readLatinLetters,
} from './bulgarian-words';

/** A word of a search, with what it can stand for. */
export interface QueryWord {
  readonly text: string;
  /**
   * The word in singular and plural, in Bulgarian also without the article and in all genders. Some
   * are not real words, which match nothing.
   */
  readonly forms: readonly string[];
  /** The few forms that are compared for typos. */
  readonly closeForms: readonly string[];
  /** The Bulgarian words that it can be in Latin letters, such as `баница` for `banica`. */
  readonly inCyrillic: readonly string[];
  /** Other forms of {@link inCyrillic}, such as `баници`. */
  readonly cyrillicForms: readonly string[];
  /** The close forms of the word with two neighbouring letters swapped, such as `milk` for `mlik`. */
  readonly swapped: readonly string[];
  /** How many letters can be wrong. */
  readonly typos: number;
}

const MAX_WORDS = 8;
const IGNORED = new Set([
  ...['a', 'an', 'and', 'in', 'of', 'or', 'the', 'with'],
  ...['в', 'във', 'за', 'и', 'или', 'на', 'от', 'с', 'със'],
]);
const BETWEEN_FOODS = new Set(['and', 'with', ',']);
/** What else can be written for the words between foods. */
const SAME_WORDS = new Map([
  ['&', 'and'],
  ['и', 'and'],
  ['с', 'with'],
  ['със', 'with'],
]);

/**
 * Splits a search into words.
 *
 * @param query - What the user typed.
 * @returns The words in lower case and without accents. Words such as "with" are left out, unless
 *   there are no others.
 */
export function readQueryWords(query: string): QueryWord[] {
  return [...new Set(listWords(query))].slice(0, MAX_WORDS).map((text) => {
    const { words, forms } = readLatinLetters(text);
    return {
      text,
      forms: listForms(text),
      closeForms: listCloseForms(text),
      inCyrillic: words,
      cyrillicForms: forms,
      swapped: text.length < 3 ? [] : swapNeighbours(text).flatMap(listCloseForms),
      typos: text.length < 3 ? 0 : text.length < 8 ? 1 : 2,
    };
  });
}

/** A name to compare with others. */
export interface ReadName {
  readonly words: readonly string[];
  /** Each word as in {@link QueryWord.forms}. */
  readonly forms: readonly (readonly string[])[];
}

/**
 * Reads a name, so that it can be compared with many others.
 *
 * @param text - The name.
 * @returns Its words. "And", "with" and commas count, because "rice and milk" is not rice milk. "И" and "&" are
 *   the same as "and", and "с" and "със" the same as "with".
 */
export function readName(text: string): ReadName {
  const all = removeAccents(text.toLowerCase()).match(/[\p{L}\p{N}]+|[&,]/gu) ?? [];
  const words = all
    .map((word) => SAME_WORDS.get(word) ?? word)
    .filter((word) => BETWEEN_FOODS.has(word) || !IGNORED.has(word));
  return { words, forms: words.map(listForms) };
}

/**
 * Checks whether a text is the name of a food, and not only a part of it.
 *
 * @param text - What the user typed.
 * @param name - The name.
 * @returns Whether both have the same words in the same order, each in singular or plural. The text
 *   can leave out all commas.
 */
export function isSameName(text: ReadName, name: ReadName): boolean {
  const inName = text.words.includes(',') ? name.words : name.words.filter((word) => word !== ',');
  return (
    text.words.length === inName.length &&
    text.words.some((word) => !BETWEEN_FOODS.has(word)) &&
    inName.every((word, index) => text.forms[index].includes(word))
  );
}

/** Lists the words that count, or all when none does. */
function listWords(text: string): string[] {
  const all = removeAccents(text.toLowerCase()).match(/[\p{L}\p{N}]+/gu) ?? [];
  const important = all.filter((word) => !IGNORED.has(word));
  return important.length > 0 ? important : all;
}

/**
 * Removes the accents that a search ignores.
 *
 * @param text - A text in lower case.
 * @returns The text with plain Latin letters. Others stay, because the Cyrillic й is another letter
 *   than и.
 */
export function removeAccents(text: string): string {
  return text
    .normalize('NFD')
    .replace(/([a-z])\p{M}+/gu, '$1')
    .normalize('NFC');
}

/**
 * Checks whether a search finds a text.
 *
 * @param text - A food's name and other names.
 * @param words - The words of a search.
 * @param allowTypos - Whether words can have as many wrong letters as {@link QueryWord.typos}.
 * @returns Whether the text has every word in singular or plural, or as the start of a longer one.
 */
export function hasEveryWord(
  text: string,
  words: readonly QueryWord[],
  allowTypos = false,
): boolean {
  const inText = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.every((word) =>
    inText.some(
      (other) =>
        word.forms.includes(other) ||
        other.startsWith(word.text) ||
        (allowTypos && isMisspelled(other, word)),
    ),
  );
}

function isMisspelled(other: string, word: QueryWord): boolean {
  const { text, closeForms, inCyrillic, cyrillicForms, swapped, typos } = word;
  if ([swapped, inCyrillic, cyrillicForms].some((words) => words.includes(other))) {
    return true;
  }
  // The start of a longer word, which can have a letter more. Short words would match too much.
  const starts = text.length > 4 ? [0, 1].map((more) => other.slice(0, text.length + more)) : [];
  return (
    typos > 0 &&
    (closeForms.some((form) => countWrongLetters(form, other) <= typos) ||
      starts.some((start) => countWrongLetters(text, start) <= typos))
  );
}

/** Counts the letters to add, remove or replace (Levenshtein distance). */
function countWrongLetters(one: string, other: string): number {
  let row = Array.from({ length: other.length + 1 }, (_, index) => index);
  for (let i = 1; i <= one.length; i++) {
    const next = [i];
    for (let j = 1; j <= other.length; j++) {
      const replaced = row[j - 1] + (one[i - 1] === other[j - 1] ? 0 : 1);
      next.push(Math.min(replaced, row[j] + 1, next[j - 1] + 1));
    }
    row = next;
  }
  return row[other.length];
}

function listForms(word: string): string[] {
  if (isCyrillicWord(word)) {
    return listBulgarianForms(word);
  }
  // Twice, so that misspelled plurals such as "potatos" and "berrys" lead to the right ones.
  return [...new Set([word].flatMap(changeNumber).flatMap(changeNumber))];
}

function listCloseForms(word: string): string[] {
  return isCyrillicWord(word) ? listCloseBulgarianForms(word) : listForms(word);
}

/** Lists the word itself, its possible plurals, and its possible singulars. */
function changeNumber(word: string): string[] {
  const forms = [word, `${word}s`, `${word}es`];
  for (const [ending, others] of [
    ['s', ['']],
    ['es', ['']],
    ['y', ['ies']],
    ['ies', ['y']],
    ['f', ['ves']],
    ['fe', ['ves']],
    ['ves', ['f', 'fe']],
  ] as const) {
    if (word.endsWith(ending) && word.length - ending.length >= 2) {
      forms.push(...others.map((other) => word.slice(0, -ending.length) + other));
    }
  }
  return forms;
}

function swapNeighbours(word: string): string[] {
  return Array.from(
    { length: word.length - 1 },
    (_, index) => word.slice(0, index) + word[index + 1] + word[index] + word.slice(index + 2),
  ).filter((swapped) => swapped !== word);
}
