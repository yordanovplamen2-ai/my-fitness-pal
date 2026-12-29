import { describe, expect, it } from 'vitest';
import { chooseName, chooseServingName, textLanguage } from './index';

describe('textLanguage', () => {
  it.each([
    ['Баница', 'bg'],
    ['Мляко Danone', 'bg'],
    ['Milk 3%', 'en'],
    ['Сыр', null],
    ['100 %', null],
  ])('should tell for "%s"', (text, language) => {
    expect(textLanguage(text)).toBe(language);
  });
});

describe('chooseName', () => {
  it.each([
    [{ name: 'Egg', nameBg: 'Яйце' }, 'bg', { text: 'Яйце', lang: null }],
    [{ name: 'Egg', nameBg: 'Яйце' }, 'en', { text: 'Egg', lang: null }],
    [{ name: 'Egg', nameBg: null }, 'bg', { text: 'Egg', lang: 'en' }],
    [{ name: 'Яйце' }, 'en', { text: 'Яйце', lang: 'bg' }],
    [{ name: 'Яйце' }, 'bg', { text: 'Яйце', lang: null }],
  ] as const)('should choose from %j in %s', (food, language, expected) => {
    expect(chooseName(food, language)).toEqual(expected);
  });
});

describe('chooseServingName', () => {
  const slice = { name: 'slice', bg: { one: 'филия', many: 'филии' } };

  it.each([
    [slice, 'bg', true, { text: 'филия', lang: null }],
    [slice, 'bg', false, { text: 'филии', lang: null }],
    [slice, 'en', false, { text: 'slice', lang: null }],
    [{ name: 'slice' }, 'bg', false, { text: 'slice', lang: 'en' }],
  ] as const)('should choose from %j in %s', (serving, language, isOne, expected) => {
    expect(chooseServingName(serving, language, isOne)).toEqual(expected);
  });
});
