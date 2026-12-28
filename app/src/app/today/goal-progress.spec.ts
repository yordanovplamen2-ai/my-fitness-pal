import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideI18n } from '../core/i18n';
import { GoalProgress } from './goal-progress';

describe('GoalProgress', () => {
  let fixture: ComponentFixture<GoalProgress>;

  const find = (testId: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);
  const text = (testId: string) => find(testId)?.textContent.trim();
  const barWidth = () =>
    find('progress-bar')?.querySelector<HTMLElement>('.p-progressbar-value')?.style.width;

  async function show(
    nutrient: 'calories' | 'protein',
    eaten: number,
    goal: number | null,
  ): Promise<void> {
    fixture = TestBed.createComponent(GoalProgress);
    fixture.componentRef.setInput('nutrient', nutrient);
    fixture.componentRef.setInput('eaten', eaten);
    fixture.componentRef.setInput('goal', goal);
    fixture.detectChanges();
    await vi.waitFor(() => expect(find('amount')).not.toBeNull());
  }

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideI18n()] }));

  it.each([
    [0, 2000, '0 of 2,000 kcal eaten', '2,000 kcal left', '0%'],
    [500, 2000, '500 of 2,000 kcal eaten', '1,500 kcal left', '25%'],
    [1999.6, 2000, '2,000 of 2,000 kcal eaten', '0 kcal left', '100%'],
    [2150, 2000, '2,150 of 2,000 kcal eaten', '150 kcal over', '100%'],
  ])('should show %s of %s kcal', async (eaten, goal, amount, left, width) => {
    await show('calories', eaten, goal);

    expect(text('amount')).toBe(amount);
    expect(text('left')).toBe(left);
    expect(barWidth()).toBe(width);
  });

  it.each([
    [33.35, 66.7, '33.4 of 66.7 g', '50%'],
    [80, 66.7, '80 of 66.7 g', '100%'],
    [0, 0, '0 of 0 g', '0%'],
    [5, 0, '5 of 0 g', '100%'],
  ])('should show %s of %s g, without what is left', async (eaten, goal, amount, width) => {
    await show('protein', eaten, goal);

    expect(text('amount')).toBe(amount);
    expect(find('left')).toBeNull();
    expect(Math.round(parseFloat(barWidth() ?? ''))).toBe(parseFloat(width));
  });

  it.each([
    ['calories', '500 kcal eaten'],
    ['protein', '500 g'],
  ] as const)('should show only what was eaten without a goal for %s', async (nutrient, amount) => {
    await show(nutrient, 500, null);

    expect(text('amount')).toBe(amount);
    expect(find('left')).toBeNull();
    expect(find('progress-bar')).toBeNull();
  });
});
