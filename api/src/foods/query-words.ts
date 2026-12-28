/** A word of a search, with what it can stand for. */
export interface QueryWord {
  readonly text: string;
  /** The word in singular and plural. Some are not real words, which match nothing. */
  readonly forms: readonly string[];
  /** The forms of the word with two neighbouring letters swapped, such as `milk` for `mlik`. */
  readonly swapped: readonly string[];
  /** How many letters can be wrong. */
  readonly typos: number;
}

const MAX_WORDS = 8;
const IGNORED = new Set(['a', 'an', 'and', 'in', 'of', 'or', 'the', 'with']);

/**
 * Splits a search into words.
 *
 * @param query - What the user typed.
 * @returns The words in lower case and without accents. Words such as "with" are left out, unless
 *   there are no others.
 */
export function readQueryWords(query: string): QueryWord[] {
  const words = removeAccents(query.toLowerCase()).match(/[\p{L}\p{N}]+/gu);
  const all = [...new Set(words)];
  const important = all.filter((word) => !IGNORED.has(word));
  return (important.length > 0 ? important : all).slice(0, MAX_WORDS).map((text) => ({
    text,
    forms: listForms(text),
    swapped: text.length < 3 ? [] : swapNeighbours(text).flatMap(listForms),
    typos: text.length < 3 ? 0 : text.length < 8 ? 1 : 2,
  }));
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
 * Checks whether our search would find a text without allowing typos.
 *
 * @param text - A food's name and other names.
 * @param words - The words of a search.
 * @returns Whether the text has every word in singular or plural, or as the start of a longer one.
 */
export function hasEveryWord(text: string, words: readonly QueryWord[]): boolean {
  const inText = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.every((word) =>
    inText.some((other) => word.forms.includes(other) || other.startsWith(word.text)),
  );
}

function listForms(word: string): string[] {
  // Twice, so that misspelled plurals such as "potatos" and "berrys" lead to the right ones.
  return [...new Set([word].flatMap(changeNumber).flatMap(changeNumber))];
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
