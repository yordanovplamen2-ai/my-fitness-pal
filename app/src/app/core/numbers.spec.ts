import { TestBed } from '@angular/core/testing';
import { parseDecimal } from '@calorie-tracker/shared';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { DayNames } from './day-names';
import { provideI18n } from './i18n';
import { Numbers } from './numbers';

describe('Numbers and dates', () => {
  let numbers: Numbers;
  let texts: TranslocoService;

  async function use(language: string): Promise<void> {
    await firstValueFrom(texts.load(language));
    texts.setActiveLang(language);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideI18n()] });
    texts = TestBed.inject(TranslocoService);
    numbers = TestBed.inject(Numbers);
  });

  it.each([
    ['en', '12,345.6', '12345.6', '1,000 kcal'],
    ['bg', '12\u00a0345,6', '12345,6', '1000 ккал'],
  ])('should write numbers in %s', async (language, shown, field, text) => {
    await use(language);

    expect(numbers.write(12345.6)).toBe(shown);
    expect(numbers.writeField(12345.6)).toBe(field);
    expect(parseDecimal(field, 1)).toBe(12345.6);
    expect(texts.translate('foods.calories', { calories: 1000 })).toBe(text);
  });

  it('should write an empty field, but a zero as it is', () => {
    expect([null, undefined, 0].map((value) => numbers.writeField(value))).toEqual(['', '', '0']);
  });

  it.each([
    ['en', 1, 'Based on 1 day with'],
    ['en', 2, 'Based on 2 days with'],
    ['bg', 1, 'Въз основа на 1 ден със'],
    ['bg', 2, 'Въз основа на 2 дни със'],
    ['bg', 21, 'Въз основа на 21 дни със'],
  ])('should choose the form in %s for %s', async (language, days, text) => {
    await use(language);

    expect(texts.translate('progress.averages.basis.some', { days })).toContain(text);
  });

  it.each([
    ['en', 'Monday 28 December', 'Monday 28 December', 'December 2026'],
    ['bg', 'понеделник, 28 декември', 'Понеделник, 28 декември', 'декември 2026 г.'],
  ])('should write dates in %s', async (language, long, title, month) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T12:00:00Z') });
    await use(language);
    const names = TestBed.inject(DayNames);
    const day = '2026-12-28';

    expect(names.long(day).replace('Monday,', 'Monday')).toBe(long);
    expect(names.title(day).replace('Monday,', 'Monday')).toBe(title);
    expect(names.month(day)).toBe(month);
    vi.useRealTimers();
  });
});
