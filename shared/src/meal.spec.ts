import { afterEach, describe, expect, it, vi } from 'vitest';
import { mealAt } from './index';

describe('mealAt', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['00:00:00', 'snacks'],
    ['04:59:59', 'snacks'],
    ['05:00:00', 'breakfast'],
    ['10:59:59', 'breakfast'],
    ['11:00:00', 'lunch'],
    ['14:59:59', 'lunch'],
    ['15:00:00', 'snacks'],
    ['16:59:59', 'snacks'],
    ['17:00:00', 'dinner'],
    ['21:59:59', 'dinner'],
    ['22:00:00', 'snacks'],
    ['23:59:59', 'snacks'],
  ])('should at %s be %s', (time, meal) => {
    expect(mealAt(new Date(`2026-12-28T${time}`))).toBe(meal);
  });

  it.each([
    ['Europe/Sofia', '2026-12-28T03:00:00Z', 'breakfast'],
    // Summer time.
    ['Europe/Sofia', '2026-06-30T02:00:00Z', 'breakfast'],
    ['America/Los_Angeles', '2026-12-28T03:00:00Z', 'dinner'],
    ['Pacific/Kiritimati', '2026-12-28T03:00:00Z', 'dinner'],
    ['Asia/Kolkata', '2026-12-28T05:30:00Z', 'lunch'],
  ])('should use the time in %s at %s', (timeZone, now, meal) => {
    vi.stubEnv('TZ', timeZone);

    expect(mealAt(new Date(now))).toBe(meal);
  });
});
