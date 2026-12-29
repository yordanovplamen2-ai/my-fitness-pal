import { describe, expect, it } from 'vitest';
import { checkFood, expectedCalories, fitFood } from './index';

const BANITSA = {
  name: 'Banitsa',
  calories: 290.5,
  protein: 9.25,
  carbs: 27,
  fat: 16,
  fibre: 1.2,
  sugar: null,
  saturatedFat: 0,
  salt: 1.31,
  servings: [
    { name: 'slice', grams: 120 },
    { name: 'tray', grams: 1450.5 },
  ],
};

const slices = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ name: `slice ${index}`, grams: 30 }));

describe('checkFood', () => {
  it('should accept a food, and keep unknown nutrients apart from 0', () => {
    expect(checkFood(BANITSA)).toEqual({ food: BANITSA, problems: {} });
  });

  it('should leave out everything that is not entered for a food', () => {
    const sent = { ...BANITSA, id: 'other', ownerId: 'other', isGeneric: true };

    expect(checkFood(sent).food).toEqual(BANITSA);
  });

  it('should clean the names', () => {
    const { food } = checkFood({
      ...BANITSA,
      name: '  Кисело \t мляко\n3,6% ',
      servings: [{ name: ' small  cup ', grams: 200 }],
    });

    expect(food?.name).toBe('Кисело мляко 3,6%');
    expect(food?.servings).toEqual([{ name: 'small cup', grams: 200 }]);
  });

  it('should remove marks that turn the text around them', () => {
    const { food } = checkFood({ ...BANITSA, name: '\u202EBanitsa\u2066 pie\u200F' });

    expect(food?.name).toBe('Banitsa pie');
    expect(checkFood({ ...BANITSA, name: '\u202E' }).problems).toEqual({ name: 'missing' });
  });

  it.each([
    ['100 g of macros', { protein: 33.33, carbs: 33.33, fat: 33.34 }],
    ['nothing in it', { calories: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 }],
    ['pure fat', { calories: 900, protein: 0, carbs: 0, fat: 100, saturatedFat: 100 }],
    ['all carbs as sugar', { sugar: 27 }],
    ['fibre that a European label has next to the carbs', { carbs: 2, fibre: 34 }],
    ['no servings', { servings: [] }],
    ['the longest name', { name: 'a'.repeat(100) }],
    ['the most servings', { servings: slices(10) }],
  ])('should accept %s', (_, changes) => {
    expect(checkFood({ ...BANITSA, ...changes }).problems).toEqual({});
  });

  it.each([
    [{ name: '' }, { name: 'missing' }],
    [{ name: ' \n ' }, { name: 'missing' }],
    [{ name: undefined }, { name: 'invalid' }],
    [{ name: 5 }, { name: 'invalid' }],
    [{ name: 'a'.repeat(101) }, { name: 'invalid' }],
    [{ name: '!?' }, { name: 'invalid' }],
    [{ name: 'Bani\u0000tsa' }, { name: 'invalid' }],
    [{ name: 'Bani\ud800tsa' }, { name: 'invalid' }],
    [{ calories: null }, { calories: 'missing' }],
    [{ fat: null }, { fat: 'missing' }],
    [{ calories: undefined }, { calories: 'invalid' }],
    [{ calories: -1 }, { calories: 'invalid' }],
    [{ calories: 900.1 }, { calories: 'invalid' }],
    [{ calories: '290' }, { calories: 'invalid' }],
    [{ calories: NaN }, { calories: 'invalid' }],
    [{ protein: 1.234 }, { protein: 'invalid' }],
    [{ salt: 100.1 }, { salt: 'invalid' }],
    [{ fibre: undefined }, { fibre: 'invalid' }],
    [{ protein: 60, carbs: 30, fat: 10.01 }, { macros: 'tooMuch' }],
    [
      { protein: 60, carbs: 41, fat: null },
      { fat: 'missing', macros: 'tooMuch' },
    ],
    [{ sugar: 27.01 }, { sugar: 'aboveWhole' }],
    [{ saturatedFat: 16.5 }, { saturatedFat: 'aboveWhole' }],
    [{ carbs: null, sugar: 5 }, { carbs: 'missing' }],
    [{ servings: undefined }, { servings: 'invalid' }],
    [{ servings: slices(11) }, { servings: 'invalid' }],
    [{ servings: [null] }, { 'serving-0-name': 'invalid', 'serving-0-grams': 'invalid' }],
    [
      { servings: [{ name: '', grams: null }] },
      { 'serving-0-name': 'missing', 'serving-0-grams': 'missing' },
    ],
    [{ servings: [{ name: 'a'.repeat(51), grams: 1 }] }, { 'serving-0-name': 'invalid' }],
    [{ servings: [{ name: 'cup', grams: 0 }] }, { 'serving-0-grams': 'invalid' }],
    [{ servings: [{ name: 'cup', grams: 5000.1 }] }, { 'serving-0-grams': 'invalid' }],
    [{ servings: [{ name: 'cup', grams: 1.25 }] }, { 'serving-0-grams': 'invalid' }],
    [
      {
        servings: [
          { name: 'cup', grams: 200 },
          { name: 'Cup ', grams: 250 },
        ],
      },
      { 'serving-1-name': 'taken' },
    ],
  ])('should refuse %j', (changes, problems) => {
    expect(checkFood({ ...BANITSA, ...changes })).toEqual({ food: null, problems });
  });
});

describe('fitFood', () => {
  const food = { id: 'other', ...BANITSA };

  it('should keep a food that is within the limits', () => {
    expect(fitFood(food, 'en')).toEqual(BANITSA);
  });

  it('should only keep the names in the language', () => {
    const servings = [{ name: 'slice', grams: 30, bg: { one: 'филия', many: 'филии' } }];
    const both = { ...food, name: 'Bread', nameBg: 'Хляб', servings };

    expect(fitFood(both, 'bg')).toEqual({
      ...{ ...BANITSA, name: 'Хляб' },
      servings: [{ name: 'филия', grams: 30 }],
    });
    expect(fitFood(both, 'en')).toEqual({
      ...{ ...BANITSA, name: 'Bread' },
      servings: [{ name: 'slice', grams: 30 }],
    });
  });

  it.each([
    [
      'pure fat',
      { calories: 902, protein: 0.112, carbs: 0, fat: 100 },
      { calories: 900, fat: 99.89 },
    ],
    ['three decimals', { protein: 1.095, fat: 0.335 }, { protein: 1.1, fat: 0.34 }],
    ['sugar above the carbs', { carbs: 4.804, sugar: 5.05 }, { carbs: 4.8, sugar: 4.8 }],
    ['saturated fat above the fat', { fat: 0, saturatedFat: 0.002 }, { fat: 0, saturatedFat: 0 }],
    ['a long name', { name: 'a'.repeat(300) }, { name: 'a'.repeat(100) }],
    [
      'servings that it can not have',
      {
        servings: [
          { name: `${'b'.repeat(49)} cup`, grams: 200.04 },
          { name: 'Cup', grams: 200 },
          { name: 'cup', grams: 210 },
          { name: 'crumb', grams: 0.04 },
          ...slices(12),
        ],
      },
      {
        servings: [{ name: 'b'.repeat(49), grams: 200 }, { name: 'Cup', grams: 200 }, ...slices(8)],
      },
    ],
  ])('should fit %s', (_, changes, expected) => {
    const fitted = fitFood({ ...food, ...changes }, 'en');

    expect(fitted).toMatchObject(expected);
    expect(checkFood(fitted)).toEqual({ food: fitted, problems: {} });
  });
});

describe('expectedCalories', () => {
  const macros = { protein: 10, carbs: 50, fat: 10, fibre: null };

  it.each([
    ['exactly the macros', 330, macros],
    ['a rounded label', 300, macros],
    ['fibre inside the carbs that gives no energy', 170, { ...macros, fibre: 40 }],
    ['fibre next to the carbs that gives energy', 410, { ...macros, fibre: 40 }],
    ['a food without energy', 0, { protein: 0, carbs: 0, fat: 0, fibre: null }],
    ['a vegetable', 12, { protein: 0.65, carbs: 3.6, fat: 0.1, fibre: 0.5 }],
  ])('should accept %s', (_, calories, nutrients) => {
    expect(expectedCalories({ calories, ...nutrients })).toBeNull();
  });

  it.each([
    ['kilojoules', 900, macros, 330],
    ['a missing digit', 33, macros, 330],
    ['forgotten macros', 330, { protein: 0, carbs: 0, fat: 0, fibre: null }, 0],
    ['alcohol', 231, { protein: 0, carbs: 0, fat: 0, fibre: 0 }, 0],
    ['too few calories even without fibre', 100, { ...macros, fibre: 40 }, 170],
    ['too many calories even with fibre', 600, { ...macros, fibre: 40 }, 410],
  ])('should tell what fits in place of %s', (_, calories, nutrients, expected) => {
    expect(expectedCalories({ calories, ...nutrients })).toBe(expected);
  });
});
