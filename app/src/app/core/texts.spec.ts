import bg from '../../i18n/bg.json';
import en from '../../i18n/en.json';

type Texts = Readonly<Record<string, string>>;

/** Lists the texts by their path, such as "copy.title". Items of a list have their number. */
function flatten(texts: object, path = ''): Texts {
  return Object.fromEntries(
    Object.entries(texts).flatMap(([key, value]: [string, unknown]) =>
      typeof value === 'object' && value !== null
        ? Object.entries(flatten(value, `${path}${key}.`))
        : [[path + key, String(value)]],
    ),
  );
}

/** Finds the names of the values of a text. */
function valuesOf(text = ''): string[] {
  return [...new Set([...text.matchAll(/\{\{\s*(\w+)/g)].map(([, name]) => name))].sort();
}

/** What is left of a text without its values, in which a brace is a mistake. */
const withoutValues = (text: string) =>
  text.replace(/\{\{\s*\w+\s*(:[^|{}]*[^\s|{}][^|{}]*\|[^|{}]*[^\s|{}][^|{}]*)?\}\}/g, '');

const LANGUAGES = { en: flatten(en), bg: flatten(bg) };

/** Finds what is wrong with the texts of one language, compared to another. */
function findProblems(texts: Texts, others: Texts): string[] {
  return [
    ...Object.keys(others)
      .filter((key) => !(key in texts))
      .map((key) => `${key} is missing`),
    ...Object.entries(texts).flatMap(([key, text]) => [
      ...(text.trim() ? [] : [`${key} is empty`]),
      ...(/[{}]/.test(withoutValues(text)) ? [`${key} has a wrong value`] : []),
      ...(key in others && valuesOf(text).join() !== valuesOf(others[key]).join()
        ? [`${key} has other values`]
        : []),
    ]),
  ];
}

describe('texts', () => {
  it('should be complete in every language', () => {
    expect(findProblems(LANGUAGES.bg, LANGUAGES.en)).toEqual([]);
    expect(findProblems(LANGUAGES.en, LANGUAGES.bg)).toEqual([]);
  });

  it('should have no Latin letters that look like Cyrillic ones, or the other way round', () => {
    const mixed = Object.entries(LANGUAGES.bg).filter(([, text]) =>
      /\p{Script=Cyrillic}\p{Script=Latin}|\p{Script=Latin}\p{Script=Cyrillic}/u.test(
        text.replace(/\{\{\s*\w+/g, ''),
      ),
    );

    expect(mixed).toEqual([]);
  });

  it('should find what is missing, empty or different', () => {
    const others = flatten({ a: 'A', b: { c: '{{ n }}', d: 'D' }, e: ['1', '2'], f: '{{ n }}' });
    const texts = flatten({ a: ' ', b: { c: '{{ m }}' }, e: ['1'], f: '{{ n: one | }}' });

    expect(findProblems(texts, others)).toEqual([
      'b.d is missing',
      'e.1 is missing',
      'a is empty',
      'b.c has other values',
      'f has a wrong value',
    ]);
  });
});
