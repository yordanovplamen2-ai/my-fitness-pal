import { createWeightAxis } from './weight-axis';

describe('createWeightAxis', () => {
  it.each<[string, number[], number | null, number[], boolean]>([
    ['one weight', [82.4], null, [80, 81, 82, 83, 84, 85], false],
    ['a small change', [82, 82.3], null, [80, 81, 82, 83, 84, 85], false],
    ['a change of 4 kg', [80, 84], null, [80, 81, 82, 83, 84], false],
    ['a large change', [70, 92], null, [70, 75, 80, 85, 90, 95], false],
    ['the whole range', [20, 500], null, [0, 100, 200, 300, 400, 500], false],
    ['a target nearby', [80, 82], 75, [74, 76, 78, 80, 82], true],
    ['a target at the limit', [80, 85], 75, [74, 76, 78, 80, 82, 84, 86], true],
    ['a target far away', [80, 85], 74.9, [80, 81, 82, 83, 84, 85], false],
    ['a target between far weights', [70, 92], 80, [70, 75, 80, 85, 90, 95], true],
  ])('should fit %s', (_, weights, target, ticks, hasTarget) => {
    expect(createWeightAxis(weights, target)).toEqual({
      min: ticks[0],
      max: ticks[ticks.length - 1],
      ticks,
      hasTarget,
    });
  });
});
