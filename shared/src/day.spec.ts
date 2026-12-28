import { afterEach, describe, expect, it, vi } from 'vitest';
import { canBeLogged, canBeToday, isDay, localDay } from './index';

describe('localDay', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['Europe/Sofia', '2026-12-28T21:59:59Z', '2026-12-28'],
    ['Europe/Sofia', '2026-12-28T22:00:00Z', '2026-12-29'],
    // Summer time is an hour earlier, and starts and ends in the night.
    ['Europe/Sofia', '2026-06-30T20:59:59Z', '2026-06-30'],
    ['Europe/Sofia', '2026-06-30T21:00:00Z', '2026-07-01'],
    ['Europe/Sofia', '2026-03-28T22:00:00Z', '2026-03-29'],
    ['Europe/Sofia', '2026-03-29T20:59:59Z', '2026-03-29'],
    ['Europe/Sofia', '2026-10-24T21:00:00Z', '2026-10-25'],
    ['Europe/Sofia', '2026-10-25T21:59:59Z', '2026-10-25'],
    ['America/Los_Angeles', '2027-01-01T07:59:59Z', '2026-12-31'],
    ['Pacific/Kiritimati', '2026-12-31T10:00:00Z', '2027-01-01'],
  ])('should be the date in %s at %s', (timeZone, now, day) => {
    vi.stubEnv('TZ', timeZone);

    expect(localDay(new Date(now))).toBe(day);
  });
});

describe('isDay', () => {
  it.each(['2026-12-28', '2028-02-29', '0001-01-01'])('should accept %s', (value) => {
    expect(isDay(value)).toBe(true);
  });

  it.each([
    '2026-02-29',
    '2026-02-30',
    '2026-13-01',
    '2026-00-10',
    '0000-01-01',
    '2026-1-1',
    '2026-12-28T00:00:00Z',
    '12026-01-01',
    '',
    20261228,
    null,
    undefined,
  ])('should refuse %j', (value) => {
    expect(isDay(value)).toBe(false);
  });
});

describe('canBeToday', () => {
  it.each([
    ['2026-12-28T09:59:59Z', ['2026-12-27', '2026-12-28']],
    // The date line's far side starts the next day at 10:00 UTC, and its near side ends the last one at 12:00.
    ['2026-12-28T10:00:00Z', ['2026-12-27', '2026-12-28', '2026-12-29']],
    ['2026-12-28T11:59:59Z', ['2026-12-27', '2026-12-28', '2026-12-29']],
    ['2026-12-28T12:00:00Z', ['2026-12-28', '2026-12-29']],
  ])('should accept only the dates that exist at %s', (now, expected) => {
    const days = ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30'];

    expect(days.filter((day) => canBeToday(day, new Date(now)))).toEqual(expected);
  });
});

describe('canBeLogged', () => {
  it.each([
    // At 12:00 UTC it is still the 28th in the west, and already the 29th in the east.
    ['2026-12-28T12:00:00Z', '2025-12-27', false],
    ['2026-12-28T12:00:00Z', '2025-12-28', true],
    ['2026-12-28T12:00:00Z', '2026-12-28', true],
    ['2026-12-28T12:00:00Z', '2027-12-29', true],
    ['2026-12-28T12:00:00Z', '2027-12-30', false],
    ['2028-02-29T12:00:00Z', '2027-02-28', false],
    ['2028-02-29T12:00:00Z', '2027-03-01', true],
    ['2028-02-29T12:00:00Z', '2029-03-01', true],
    ['2028-02-29T12:00:00Z', '2029-03-02', false],
  ])('should at %s answer for %s with %s', (now, day, accepted) => {
    expect(canBeLogged(day, new Date(now))).toBe(accepted);
  });
});
