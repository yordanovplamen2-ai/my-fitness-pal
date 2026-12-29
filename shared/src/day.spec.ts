import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addDays,
  canBeLogged,
  canBeToday,
  daysBetween,
  isDay,
  isWithinYear,
  localDay,
  weekOf,
  yearAround,
  yearsBetween,
} from './index';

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

describe('isWithinYear', () => {
  it.each([
    ['2025-12-27', '2026-12-28', false],
    ['2025-12-28', '2026-12-28', true],
    ['2027-12-28', '2026-12-28', true],
    ['2027-12-29', '2026-12-28', false],
    ['2027-03-01', '2028-02-29', true],
    ['2027-02-28', '2028-02-29', false],
  ])('should compare %s with %s', (day, today, within) => {
    expect(isWithinYear(day, today)).toBe(within);
  });

  it.each(['2026-12-28T09:59:59Z', '2026-12-28T11:00:00Z', '2026-12-28T23:00:00Z'])(
    'should only accept days that can be logged, wherever the user is, at %s',
    (now) => {
      for (const today of ['2026-12-27', '2026-12-28', '2026-12-29']) {
        if (canBeToday(today, new Date(now))) {
          const [year, rest] = [Number(today.slice(0, 4)), today.slice(4)];
          expect(canBeLogged(`${year - 1}${rest}`, new Date(now))).toBe(true);
          expect(canBeLogged(`${year + 1}${rest}`, new Date(now))).toBe(true);
        }
      }
    },
  );
});

describe('yearAround', () => {
  it.each([
    ['2026-12-28', '2025-12-28', '2027-12-28'],
    ['2028-02-29', '2027-03-01', '2029-02-28'],
    ['2027-02-28', '2026-02-28', '2028-02-28'],
  ])('should go around %s from %s to %s', (today, first, last) => {
    expect(yearAround(today)).toEqual({ first, last });
  });
});

describe('yearsBetween', () => {
  it.each([
    ['2026-12-28', '2026-12-28', 0],
    ['2026-12-28', '2027-12-27', 0],
    ['2026-12-28', '2027-12-28', 1],
    ['2026-12-28', '2029-01-01', 2],
    ['2028-02-29', '2029-02-28', 0],
    ['2028-02-29', '2029-03-01', 1],
  ])('should count from %s to %s', (from, to, years) => {
    expect(yearsBetween(from, to)).toBe(years);
  });
});

// Midnight does not exist in Santiago when summer time starts there.
describe.each(['Europe/Sofia', 'America/Santiago', 'Pacific/Kiritimati', 'Pacific/Pago_Pago'])(
  'dates in %s',
  (timeZone) => {
    beforeEach(() => vi.stubEnv('TZ', timeZone));
    afterEach(() => vi.unstubAllEnvs());

    it.each([
      ['2026-12-31', 1, '2027-01-01'],
      ['2027-01-01', -1, '2026-12-31'],
      ['2026-03-28', 1, '2026-03-29'],
      ['2026-03-29', 1, '2026-03-30'],
      ['2026-10-24', 1, '2026-10-25'],
      ['2026-10-25', 1, '2026-10-26'],
      ['2026-10-26', -1, '2026-10-25'],
      ['2026-09-05', 1, '2026-09-06'],
      ['2026-09-06', 1, '2026-09-07'],
      ['2028-02-28', 1, '2028-02-29'],
      ['2026-02-28', 1, '2026-03-01'],
      ['2026-12-28', -7, '2026-12-21'],
      ['0050-01-01', 7, '0050-01-08'],
    ])('should count from %s by %s to %s', (day, days, expected) => {
      expect(addDays(day, days)).toBe(expected);
      expect(daysBetween(day, expected)).toBe(days);
    });

    it.each([
      // Has the end of summer time in Sofia.
      ['2026-10-19', '2026-10-19', '2026-10-25'],
      ['2026-10-25', '2026-10-19', '2026-10-25'],
      ['2026-10-26', '2026-10-26', '2026-11-01'],
      ['2026-03-29', '2026-03-23', '2026-03-29'],
      ['2026-09-06', '2026-08-31', '2026-09-06'],
      ['2027-01-01', '2026-12-28', '2027-01-03'],
    ])('should put %s in the week from %s to %s', (day, monday, sunday) => {
      const week = weekOf(day);

      expect([week.length, new Set(week).size]).toEqual([7, 7]);
      expect([week[0], week[6]]).toEqual([monday, sunday]);
      expect(week).toContain(day);
    });
  },
);

describe('weekOf', () => {
  it('should leave out dates that cannot be written', () => {
    expect(weekOf('0001-01-01')).toHaveLength(7);
    expect(weekOf('9999-12-31')).toEqual([
      '9999-12-27',
      '9999-12-28',
      '9999-12-29',
      '9999-12-30',
      '9999-12-31',
    ]);
  });
});
