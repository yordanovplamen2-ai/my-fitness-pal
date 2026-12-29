import { TestBed } from '@angular/core/testing';
import type { Serving } from '@calorie-tracker/shared';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { FoodTexts } from './food-texts';
import { provideI18n } from './i18n';

const SLICE: Serving = { name: 'slice', grams: 30, bg: { one: 'филия', many: 'филии' } };
const CUP: Serving = { name: 'cup', grams: 150 };
const TWO: Serving = { name: '2 pieces', grams: 20, bg: { one: '2 парчета', many: '2 парчета' } };

describe('FoodTexts', () => {
  let foods: FoodTexts;
  let texts: TranslocoService;

  async function use(language: string): Promise<void> {
    await firstValueFrom(texts.load(language));
    texts.setActiveLang(language);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideI18n()] });
    texts = TestBed.inject(TranslocoService);
    foods = TestBed.inject(FoodTexts);
  });

  it.each([
    ['bg', { name: 'Bread', nameBg: 'Хляб' }, 'Хляб', null],
    ['bg', { name: 'Bread', nameBg: null }, 'Bread', 'en'],
  ])('should name a food in %s', async (language, food, text, lang) => {
    await use(language);

    expect(foods.name(food)).toEqual({ text, lang });
  });

  it.each([
    ['en', 2, SLICE, '2 × slice (60 g)', null],
    ['bg', 1, SLICE, '1 филия (30 г)', null],
    ['bg', 1.5, SLICE, '1,5 филии (45 г)', null],
    ['bg', 2, CUP, '2 × cup (300 г)', 'en'],
    ['bg', 1, TWO, '1 × 2 парчета (20 г)', null],
  ])('should count servings in %s: %d', async (language, amount, serving, text, lang) => {
    await use(language);

    const shown = foods.count(amount, serving.name, amount * serving.grams, [SLICE, CUP, TWO]);

    expect(texts.translate(shown.key, shown)).toBe(text);
    expect(shown.lang).toBe(lang);
  });

  it('should count a serving that the food does not have anymore', async () => {
    await use('bg');

    expect(foods.count(2, 'piece', 80, [])).toMatchObject({ key: 'foods.times', name: 'piece' });
  });
});
