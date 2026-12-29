import { describe, expect, it } from 'vitest';
import {
  addDays,
  type CalculatedBefore,
  calculateGoals,
  findGoalOffer,
  type GoalOffer,
  isOfferDismissed,
  type Profile,
  type Weight,
} from './index';

const TODAY = '2026-12-28';
const STARTS_ON = '2026-12-01';
const MAN: Profile = {
  sex: 'male',
  age: 30,
  height: 180,
  activity: 'moderate',
  aim: 'lose',
  pace: 20,
};
const GIRL: Profile = {
  sex: 'female',
  age: 16,
  height: 161.6,
  activity: 'teenActive',
  aim: 'maintain',
  pace: null,
};

/** Goals as the goal wizard saved them, with the weight 84 unless told otherwise. */
function saved(profile = MAN, changes: Partial<CalculatedBefore> = {}): CalculatedBefore {
  const calculationWeight = changes.calculationWeight ?? 84;
  return {
    goals: calculateGoals({ ...profile, weight: calculationWeight }).goals,
    startsOn: STARTS_ON,
    calculationWeight,
    profile,
    answeredOn: STARTS_ON,
    ...changes,
  };
}

/** The same weight on two days, so that it is the trend. */
const steady = (kilograms: number, daysAgo = 0): Weight[] => [
  { day: addDays(TODAY, -daysAgo - 1), kilograms },
  { day: addDays(TODAY, -daysAgo), kilograms },
];
const find = (before: CalculatedBefore, weights: Weight[], today = TODAY) =>
  findGoalOffer(before, weights, today);

describe('findGoalOffer', () => {
  it.each([
    [84, false],
    [81.1, false],
    [81, true],
    [80.9, true],
    [86.9, false],
    [87, true],
  ])('should compare a trend of %s kg with 84 kg', (kilograms, expected) => {
    expect(find(saved(), steady(kilograms)) !== null).toBe(expected);
  });

  it('should show the current goals and those for the trend', () => {
    expect(find(saved(), steady(80))).toEqual({
      weight: 80,
      calculationWeight: 84,
      current: calculateGoals({ ...MAN, weight: 84 }).goals,
      isChanged: false,
      aim: 'lose',
      calculated: calculateGoals({ ...MAN, weight: 80 }),
    });
  });

  it('should compare the trend and not the last weight', () => {
    const weights = [...steady(84, 1), { day: TODAY, kilograms: 78 }];

    expect(find(saved(), weights)).toBeNull();
  });

  it('should compare the trend as it is shown', () => {
    // The trend is 81.03, which is shown as 81.
    const weights = [
      { day: addDays(TODAY, -7), kilograms: 82.06 },
      { day: TODAY, kilograms: 80 },
    ];

    expect(find(saved(), weights)).toMatchObject({ weight: 81 });
  });

  it.each([
    ['no weights', []],
    ['one weight', [{ day: TODAY, kilograms: 80 }]],
    ['one weight in 30 days', [...steady(80, 60), { day: TODAY, kilograms: 80 }]],
    ['only old weights', steady(80, 40)],
  ])('should not offer anything with %s', (_, weights) => {
    expect(find(saved(MAN, { startsOn: '2026-10-01' }), weights)).toBeNull();
  });

  it('should count weights of the last 30 days', () => {
    const weights = [
      { day: addDays(TODAY, -29), kilograms: 80 },
      { day: addDays(TODAY, -10), kilograms: 80 },
    ];

    expect(find(saved(), weights)).not.toBeNull();
    expect(find(saved(), weights, addDays(TODAY, 1))).toBeNull();
  });

  it('should need a weight since the goals were calculated', () => {
    expect(find(saved(MAN, { startsOn: TODAY }), steady(80, 1))).toBeNull();
    expect(find(saved(MAN, { startsOn: TODAY }), steady(80))).not.toBeNull();
  });

  it('should not go back to a trend that lags behind the weight in the goal wizard', () => {
    // The trend is 83.3, and the user entered 78 in the goal wizard.
    const weights = [...steady(84, 1), { day: TODAY, kilograms: 78 }];

    expect(find(saved(MAN, { startsOn: TODAY, calculationWeight: 78 }), weights)).toBeNull();
  });

  it('should wait for goals that start tomorrow after flying west', () => {
    expect(find(saved(MAN, { startsOn: addDays(TODAY, 1) }), steady(80))).toBeNull();
  });

  it('should notice that the user changed the result', () => {
    const goals = { ...saved().goals, calories: 2500 };

    expect(find(saved(MAN, { goals }), steady(80))).toMatchObject({
      isChanged: true,
      current: goals,
      calculated: { goals: calculateGoals({ ...MAN, weight: 80 }).goals },
    });
  });

  it('should not offer the goals that the user already has', () => {
    const { goals } = calculateGoals({ ...MAN, weight: 80 });

    expect(find(saved(MAN, { goals }), steady(80))).toBeNull();
  });

  it('should count full years since the answers', () => {
    const before = saved(MAN, { answeredOn: '2024-12-28', startsOn: '2024-12-28' });

    expect(find(before, steady(80))?.calculated).toEqual(
      calculateGoals({ ...MAN, age: 32, weight: 80 }),
    );
    expect(find({ ...before, answeredOn: '2024-12-29' }, steady(80))?.calculated).toEqual(
      calculateGoals({ ...MAN, age: 31, weight: 80 }),
    );
  });

  it('should not take a new age for a change by the user', () => {
    // Goals that came from an offer, two years after the answers.
    const { goals } = calculateGoals({ ...MAN, age: 32, weight: 84 });

    expect(find(saved(MAN, { goals, answeredOn: '2024-11-01' }), steady(80))).toMatchObject({
      isChanged: false,
    });
  });

  it('should explain raised calories', () => {
    const woman: Profile = { ...MAN, sex: 'female', age: 60, height: 150, activity: 'sedentary' };

    expect(find(saved(woman, { calculationWeight: 60 }), steady(56))?.calculated).toMatchObject({
      goals: { calories: 1200 },
      raisedFor: 'lowest',
    });
  });

  it.each([
    [74, true],
    [73.9, false],
  ])('should calculate at 200 cm and %s kg to lose weight: %s', (kilograms, expected) => {
    const offer = find(saved({ ...MAN, height: 200 }), steady(kilograms));

    expect(offer?.calculated !== null).toBe(expected);
    expect(offer).toMatchObject({ weight: kilograms, calculationWeight: 84 });
  });

  it('should still calculate at a low weight to maintain it', () => {
    const profile: Profile = { ...MAN, height: 200, aim: 'maintain', pace: null };

    expect(find(saved(profile), steady(73))?.calculated).not.toBeNull();
  });

  it('should calculate for a teenager, until they have certainly turned 18', () => {
    const before = saved(GIRL, { calculationWeight: 60, answeredOn: '2025-01-10' });

    expect(find(before, steady(64))?.calculated).toEqual(
      calculateGoals({ ...GIRL, age: 17, weight: 64 }),
    );
    expect(find({ ...before, answeredOn: '2024-12-28' }, steady(64))).toMatchObject({
      calculated: null,
    });
  });

  it.each([
    ['a weight below the limits', saved(), 29],
    ['a weight above the limits', saved(), 301],
    ['a weight above the limits for teenagers', saved(GIRL), 251],
    ['an age above the limits', saved({ ...MAN, age: 100 }, { answeredOn: '2025-12-01' }), 80],
  ])('should not offer anything for %s, which the goal wizard refuses', (_, before, kilograms) => {
    expect(find(before, steady(kilograms))).toBeNull();
  });
});

describe('isOfferDismissed', () => {
  it.each([
    [null, false],
    [80, true],
    [82.9, true],
    [83, false],
    [77.1, true],
    [77, false],
  ])('should compare a trend of 80 kg with a dismissal at %s kg', (dismissed, expected) => {
    expect(isOfferDismissed({ weight: 80 } as GoalOffer, dismissed)).toBe(expected);
  });
});
