import { describe, expect, it } from 'vitest';
import {
  listBulgarianForms,
  listCloseBulgarianForms,
  readLatinLetters,
  unmixLetters,
} from './bulgarian-words';

describe('unmixLetters', () => {
  // Words are written with \u where the letter is not in the alphabet of the rest.
  it.each([
    ['хл\u0061б', 'хлаб'],
    ['\u0041йран', 'Айран'],
    ['\u043cl', 'ml'],
    ['хляб \u0063 масло', 'хляб с масло'],
    ['2 \u0063.л. мед', '2 с.л. мед'],
    ['1 c milk', '1 c milk'],
    ['vitamin c', 'vitamin c'],
    ['bioмляко', 'bioмляко'],
    ['200г ориз and eggs', '200г ориз and eggs'],
  ])('should change "%s" to "%s"', (text, expected) => {
    expect(unmixLetters(text)).toBe(expected);
  });
});

describe('listBulgarianForms', () => {
  it.each([
    ['яйцата', ['яйце', 'яйца']],
    ['хляба', ['хляб']],
    ['чаят', ['чай']],
    ['фъстъците', ['фъстък', 'фъстъци']],
    ['кюфтетата', ['кюфте', 'кюфтета']],
    ['пресните', ['пресен', 'прясна', 'прясно']],
    ['сладък', ['сладка', 'сладки']],
    ['белият', ['бял', 'бяла', 'бели']],
    ['сокове', ['сок']],
  ])('should have the other forms of "%s"', (word, forms) => {
    const all = listBulgarianForms(word);

    expect(all[0]).toBe(word);
    expect(all).toEqual(expect.arrayContaining(forms));
  });

  it.each([
    ['мед', 'меден'],
    ['сол', 'солен'],
    ['сок', 'соя'],
    ['лук', 'лукчета'],
    ['ор', 'оризи'],
  ])('should not take "%s" for "%s"', (word, other) => {
    expect(listBulgarianForms(word)).not.toContain(other);
  });
});

describe('listCloseBulgarianForms', () => {
  it.each([
    ['яйца', 'яйце'],
    ['ябълките', 'ябълка'],
    ['доматите', 'домат'],
  ])('should have the singular of "%s"', (word, singular) => {
    expect(listCloseBulgarianForms(word)).toContain(singular);
  });

  it('should have no very short words', () => {
    expect(listCloseBulgarianForms('чаи')).toEqual(['чаи']);
  });
});

describe('readLatinLetters', () => {
  it.each([
    ['banitsa', 'баница'],
    ['banica', 'баница'],
    ['kiufte', 'кюфте'],
    ['shkembe', 'шкембе'],
    ['6unka', 'шунка'],
    ['yaitsa', 'яйца'],
    ['qgoda', 'ягоди'],
  ])('should read "%s" as "%s"', (word, expected) => {
    const { words, forms } = readLatinLetters(word);

    expect([...words, ...forms]).toContain(expected);
  });

  it.each(['ab', 'ñame', '100'])('should not read "%s"', (word) => {
    expect(readLatinLetters(word)).toEqual({ words: [], forms: [] });
  });

  it('should stay short for a long word', () => {
    const { words, forms } = readLatinLetters('a'.repeat(100));

    expect(words.length + forms.length).toBeLessThan(500);
  });
});
