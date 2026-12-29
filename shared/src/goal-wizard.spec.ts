import { describe, expect, it } from 'vitest';
import {
  ADULT_ACTIVITIES,
  AIMS,
  calculateGoals,
  canLoseWeight,
  caloriesInMacros,
  gramsToPercentages,
  isWizardAnswers,
  isCalorieGoal,
  isMacroGoal,
  MACROS,
  PACES,
  parseWizardNumber,
  SEXES,
  TEEN_ACTIVITIES,
  TEEN_LIMITS,
  totalPercentage,
  WIZARD_LIMITS,
  type WizardAnswers,
} from './index';

const MAN: WizardAnswers = {
  sex: 'male',
  age: 30,
  height: 180,
  weight: 80,
  activity: 'moderate',
  aim: 'maintain',
  pace: null,
};
const WOMAN: WizardAnswers = { ...MAN, sex: 'female', height: 165, weight: 60, activity: 'light' };

const BOY: WizardAnswers = {
  sex: 'male',
  age: 16,
  height: 173.3,
  weight: 49.1,
  activity: 'teenLowActive',
  aim: 'maintain',
  pace: null,
};
const GIRL: WizardAnswers = { ...BOY, sex: 'female', height: 161.6, weight: 88 };

const goals = (calories: number, protein: number, carbs: number, fat: number) => ({
  calories,
  protein,
  carbs,
  fat,
});

describe('calculateGoals', () => {
  it.each<[string, WizardAnswers, ReturnType<typeof goals>, number]>([
    // At rest: 800 + 1125 - 150 + 5 = 1780 for him, 600 + 1031.25 - 150 - 161 = 1320.25 for her.
    ['a man, to maintain', MAN, goals(2759, 112, 370.8, 92), 2759],
    ['a woman, to maintain', WOMAN, goals(1815, 84, 233.6, 60.5), 1815],
    ['to lose at 10%', { ...MAN, aim: 'lose', pace: 10 }, goals(2483, 144, 290.5, 82.8), 2759],
    ['to lose at 15%', { ...MAN, aim: 'lose', pace: 15 }, goals(2345, 144, 266.3, 78.2), 2759],
    ['to lose at 20%', { ...MAN, aim: 'lose', pace: 20 }, goals(2207, 144, 242.2, 73.6), 2759],
    ['to gain at 5%', { ...MAN, aim: 'gain', pace: 5 }, goals(2897, 144, 362.9, 96.6), 2759],
    ['to gain at 10%', { ...MAN, aim: 'gain', pace: 10 }, goals(3035, 144, 387.1, 101.2), 2759],
    ['sedentary', { ...MAN, activity: 'sedentary' }, goals(2136, 112, 261.8, 71.2), 2136],
    ['light', { ...MAN, activity: 'light' }, goals(2448, 112, 316.4, 81.6), 2448],
    ['active', { ...MAN, activity: 'active' }, goals(3071, 112, 425.4, 102.4), 3071],
    ['very active', { ...MAN, activity: 'veryActive' }, goals(3382, 112, 479.9, 112.7), 3382],
  ])('should follow the rules for %s', (_, answers, expected, maintenance) => {
    expect(calculateGoals(answers)).toMatchObject({
      goals: expected,
      proteinPerKilogram: answers.aim === 'maintain' ? 1.4 : 1.8,
      maintenance,
      wanted: expected.calories,
      raisedFor: null,
    });
  });

  it('should round only at the end', () => {
    const answers = {
      ...WOMAN,
      age: 41,
      height: 167.5,
      weight: 71.3,
      aim: 'lose',
      pace: 15,
    } as const;

    expect(calculateGoals(answers)).toMatchObject({
      goals: goals(1629, 128.3, 156.8, 54.3),
      maintenance: 1917,
      wanted: 1629,
      raisedFor: null,
    });
  });

  const SMALL_WOMAN = {
    sex: 'female',
    age: 85,
    height: 145,
    weight: 42,
    activity: 'sedentary',
  } as const;

  it.each<[string, WizardAnswers, object]>([
    [
      'a woman who loses weight',
      { ...SMALL_WOMAN, age: 50, height: 155, weight: 55, aim: 'lose', pace: 20 },
      { goals: goals(1200, 99, 111, 40), maintenance: 1329, wanted: 1063 },
    ],
    [
      'a man who loses weight',
      { ...MAN, age: 60, height: 170, weight: 65, activity: 'sedentary', aim: 'lose', pace: 20 },
      { goals: goals(1500, 117, 145.5, 50), maintenance: 1701, wanted: 1361 },
    ],
    [
      'a woman who needs less to maintain her weight',
      { ...SMALL_WOMAN, aim: 'maintain', pace: null },
      { goals: goals(1200, 58.8, 151.2, 40), maintenance: 888, wanted: 888 },
    ],
    [
      'the lightest and oldest woman',
      { ...SMALL_WOMAN, age: 100, height: 100, weight: 30, aim: 'lose', pace: 20 },
      { goals: goals(1200, 54, 156, 40), maintenance: 317, wanted: 253 },
    ],
  ])('should not go below the lowest suggestion for %s', (_, answers, expected) => {
    expect(calculateGoals(answers)).toMatchObject({ ...expected, raisedFor: 'lowest' });
  });

  it('should raise the calories until protein and fat fit in, with no carbs left', () => {
    const answers = {
      ...SMALL_WOMAN,
      age: 100,
      height: 100,
      weight: 130,
      aim: 'lose',
      pace: 20,
    } as const;

    expect(calculateGoals(answers)).toMatchObject({
      // 234 g of protein are 936 kcal, which are 70% of 1337.1 kcal.
      goals: goals(1338, 234, 0.2, 44.6),
      maintenance: 1517,
      wanted: 1213,
      raisedFor: 'macros',
    });
  });

  it('should always give goals that can be saved and whose macros contain the calories', () => {
    const wrong: unknown[] = [];
    const { age, height, weight } = WIZARD_LIMITS;
    for (const answers of combine({
      sex: SEXES,
      age: [18, 47, age.max],
      height: [height.min, 151.3, 178, height.max],
      weight: [weight.min, 44.4, 61.7, 88.8, 130, 199.9, weight.max],
      activity: ADULT_ACTIVITIES,
    })) {
      for (const aim of AIMS) {
        for (const pace of aim === 'maintain' ? [null] : PACES[aim]) {
          const { goals } = calculateGoals({ ...answers, aim, pace });
          const fits =
            isCalorieGoal(goals.calories) &&
            MACROS.every((macro) => isMacroGoal(goals[macro])) &&
            goals.calories >= (answers.sex === 'female' ? 1200 : 1500) &&
            caloriesInMacros(goals) === goals.calories &&
            totalPercentage(gramsToPercentages(goals, goals.calories)) === 100;
          if (!fits) {
            wrong.push({ answers, aim, pace, goals });
          }
        }
      }
    }

    expect(wrong).toEqual([]);
  });
});

describe('calculateGoals for ages 14 to 17', () => {
  // Results of tables M-1 and M-2 in "Dietary Reference Intakes for Energy" (2023), as quoted in search
  // results. They are for ages 14 to 18, and 16 is inferred: it is the only age at which all match.
  it.each<[string, WizardAnswers, number]>([
    ['an inactive boy', { ...BOY, activity: 'teenInactive' }, 2532],
    ['a low active boy', { ...BOY, activity: 'teenLowActive' }, 2588],
    ['an active boy', { ...BOY, activity: 'teenActive' }, 2889],
    ['a very active boy', { ...BOY, activity: 'teenVeryActive' }, 3214],
    ['an inactive girl', { ...GIRL, activity: 'teenInactive' }, 2584],
    ['a low active girl', { ...GIRL, activity: 'teenLowActive' }, 2726],
    ['an active girl', { ...GIRL, activity: 'teenActive' }, 2986],
    ['a very active girl', { ...GIRL, activity: 'teenVeryActive' }, 3153],
  ])('should give the published calories for %s', (_, answers, calories) => {
    expect(calculateGoals(answers)).toMatchObject({
      goals: { calories },
      maintenance: calories,
      wanted: calories,
      raisedFor: null,
    });
  });

  it('should split the calories by the same rules as for adults', () => {
    // 49.1 kg x 1.4 g, 30% of 2588 kcal, and the rest.
    expect(calculateGoals(BOY)).toMatchObject({
      goals: goals(2588, 68.7, 384.1, 86.3),
      proteinPerKilogram: 1.4,
    });
  });

  it('should count the age', () => {
    expect(calculateGoals({ ...BOY, age: 14 }).maintenance).toBe(2580);
    expect(calculateGoals({ ...GIRL, age: 17 }).maintenance).toBe(2704);
  });

  it('should not raise the calories to the lowest suggestion, which is for adults', () => {
    const smallest = { height: 100, weight: 30 };

    expect(calculateGoals({ ...GIRL, ...smallest, age: 17 })).toMatchObject({
      goals: { calories: 1063 },
      maintenance: 1063,
      raisedFor: null,
    });
    expect(
      calculateGoals({ ...BOY, ...smallest, age: 14, activity: 'teenInactive' }),
    ).toMatchObject({ goals: { calories: 1320 }, maintenance: 1320, raisedFor: null });
  });

  it('should always give maintenance calories that can be saved', () => {
    const { height, weight } = TEEN_LIMITS;
    const wrong = combine({
      sex: SEXES,
      age: [14, 15, 16, 17],
      height: [height.min, 151.3, 178, height.max],
      weight: [weight.min, 44.4, 61.7, 130, weight.max],
      activity: TEEN_ACTIVITIES,
    }).filter((answers) => {
      const { goals, maintenance } = calculateGoals({ ...answers, aim: 'maintain', pace: null });
      return !(
        isCalorieGoal(goals.calories) &&
        MACROS.every((macro) => isMacroGoal(goals[macro])) &&
        goals.calories === maintenance &&
        caloriesInMacros(goals) === goals.calories
      );
    });

    expect(wrong).toEqual([]);
  });
});

describe('isWizardAnswers', () => {
  it.each<[object]>([
    [{}],
    [{ sex: 'female' }],
    [{ age: 18 }],
    [{ age: 100 }],
    [{ height: 100 }],
    [{ height: 175.5 }],
    [{ weight: 30 }],
    [{ weight: 300 }],
    [{ aim: 'lose', pace: 20 }],
    [{ aim: 'gain', pace: 5 }],
  ])('should accept %j', (change) => {
    expect(isWizardAnswers({ ...MAN, ...change })).toBe(true);
  });

  it.each<[object]>([
    [{ sex: 'other' }],
    [{ sex: undefined }],
    [{ age: 17 }],
    [{ age: 101 }],
    [{ age: 30.5 }],
    [{ age: '30' }],
    [{ age: -30 }],
    [{ height: 99.9 }],
    [{ height: 250.1 }],
    [{ height: 175.55 }],
    [{ height: 1.8 }],
    [{ weight: 0 }],
    [{ weight: 29.9 }],
    [{ weight: 300.1 }],
    [{ weight: NaN }],
    [{ weight: null }],
    [{ activity: 'toString' }],
    [{ activity: 'teenActive' }],
    [{ aim: 'constructor' }],
    [{ aim: 'lose', pace: null }],
    [{ aim: 'lose', pace: 5 }],
    [{ aim: 'gain', pace: 20 }],
    [{ aim: 'maintain', pace: 10 }],
    [{ pace: undefined }],
  ])('should refuse %j', (change) => {
    expect(isWizardAnswers({ ...MAN, ...change })).toBe(false);
  });

  it.each<[object]>([
    [{}],
    [{ age: 14 }],
    [{ age: 17 }],
    [{ activity: 'teenVeryActive' }],
    [{ weight: 250 }],
  ])('should accept %j at 14 to 17', (change) => {
    expect(isWizardAnswers({ ...BOY, ...change })).toBe(true);
  });

  it.each<[object]>([
    [{ age: 13 }],
    [{ age: 18 }],
    [{ aim: 'lose', pace: 10 }],
    [{ aim: 'lose', pace: null }],
    [{ aim: 'gain', pace: 5 }],
    [{ aim: 'gain', pace: null }],
    [{ pace: 10 }],
    [{ pace: undefined }],
    [{ activity: 'moderate' }],
    [{ activity: 'active' }],
    [{ weight: 250.1 }],
    [{ weight: 29.9 }],
    [{ height: 250.1 }],
  ])('should refuse %j at 14 to 17', (change) => {
    expect(isWizardAnswers({ ...BOY, ...change })).toBe(false);
  });

  it.each([null, undefined, 'answers', 30, []])('should refuse %j as a whole', (value) => {
    expect(isWizardAnswers(value)).toBe(false);
  });
});

describe('losing weight at a low weight', () => {
  // The limit is 74 kg at 200 cm, and 55.37 kg at 173 cm.
  const CASES = [
    [200, 73.9, false],
    [200, 74, true],
    [200, 74.1, true],
    // Rounded, this would be 18.5.
    [173, 55.3, false],
    [173, 55.4, true],
  ] as const;

  it.each(CASES)('should be possible at %s cm and %s kg: %s', (height, weight, expected) => {
    expect(canLoseWeight(height, weight)).toBe(expected);
    for (const sex of SEXES) {
      const answers = { ...MAN, sex, height, weight, aim: 'lose', pace: 10 };
      expect(isWizardAnswers(answers)).toBe(expected);
    }
  });

  it('should leave maintaining and gaining', () => {
    const low = { ...MAN, height: 200, weight: 73.9 };

    expect(isWizardAnswers(low)).toBe(true);
    expect(isWizardAnswers({ ...low, aim: 'gain', pace: 5 })).toBe(true);
  });

  it('should not change maintenance at 14 to 17', () => {
    expect(canLoseWeight(BOY.height, BOY.weight)).toBe(false);
    expect(isWizardAnswers(BOY)).toBe(true);
  });
});

describe('parseWizardNumber', () => {
  it.each([
    ['age', '14', 14],
    ['age', ' 100 ', 100],
    ['age', '13', null],
    ['age', '30.5', null],
    ['height', '175,5', 175.5],
    ['height', '175.5', 175.5],
    ['height', '1.75', null],
    ['height', '175.55', null],
    ['weight', '82,4', 82.4],
    ['weight', '0', null],
    ['weight', '-82', null],
    ['weight', '8e1', null],
    ['weight', '1000', null],
    ['weight', 'eighty', null],
    ['weight', '', null],
  ] as const)('should read the %s "%s" as %s', (name, text, expected) => {
    expect(parseWizardNumber(name, text)).toBe(expected);
  });
});

/** Lists every combination of the values. */
function combine<T extends Record<string, readonly unknown[]>>(values: T) {
  return Object.entries(values).reduce<object[]>(
    (all, [name, options]) =>
      all.flatMap((before) => options.map((option) => ({ ...before, [name]: option }))),
    [{}],
  ) as { [K in keyof T]: T[K][number] }[];
}
