import { describe, expect, it } from 'vitest';
import { hasEveryWord, readQueryWords } from './index';

describe('hasEveryWord', () => {
  it.each([
    ['omelette with ham', 'ham omelettes', true, true],
    ['omelette with ham', 'omel', true, true],
    ['omelette with ham', 'omlette', false, true],
    ['omelette with ham', 'omlet', false, true],
    ['omelette with ham', 'hma', false, true],
    ['закуска с яйце', 'яйца', true, true],
    ['закуска с яйце', 'яйцата', true, true],
    ['закуска с яйце', 'яцйе', false, true],
    ['закуска с яйце', 'qice', false, true],
    ['omelette with ham', 'omelette soup', false, false],
    // The start of a longer word can be misspelled, as in the search for foods.
    ['breakfast', 'bread', false, true],
    ['breakfast', 'toast', false, false],
    ['ice cream', 'soup', false, false],
    ['ab', 'ac', false, false],
  ])('should tell for "%s" and "%s": %s, with typos %s', (text, query, exact, withTypos) => {
    const words = readQueryWords(query);

    expect(hasEveryWord(text, words)).toBe(exact);
    expect(hasEveryWord(text, words, true)).toBe(withTypos);
  });
});
