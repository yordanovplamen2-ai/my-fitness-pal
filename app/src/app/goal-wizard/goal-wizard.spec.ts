import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { GoalWizardResponse } from '@calorie-tracker/shared';
import { filter, firstValueFrom, skip } from 'rxjs';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';

const PROFILE = {
  sex: 'male',
  age: 30,
  height: 180,
  activity: 'moderate',
  aim: 'lose',
  pace: 20,
} as const;
const TEEN_PROFILE = {
  sex: 'male',
  age: 16,
  height: 173.3,
  activity: 'teenLowActive',
  aim: 'maintain',
  pace: null,
} as const;
const NEW_USER = { userId: 'ana-id', profile: null, weight: null };
const RETURNING: GoalWizardResponse = {
  userId: 'ana-id',
  profile: PROFILE,
  weight: { kilograms: 80, day: '2026-12-20' },
};
const RETURNING_TEEN: GoalWizardResponse = {
  userId: 'ana-id',
  profile: TEEN_PROFILE,
  weight: { kilograms: 49.1, day: '2026-12-20' },
};

describe('GoalWizard', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const find = (testId: string): HTMLElement | null =>
    (harness.fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);
  const text = (testId: string) => find(testId)?.textContent.replace(/\s+/g, ' ').trim();
  const field = (testId: string) => find(testId) as HTMLInputElement;
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));
  const expectStep = (title: string) =>
    vi.waitFor(() => expect(text('wizard-step')).toContain(title));

  async function enter(testId: string, value: string): Promise<void> {
    const input = field(testId);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
  }

  async function choose(testId: string): Promise<void> {
    find(testId)?.querySelector('input')?.click();
    await harness.fixture.whenStable();
  }

  /** Presses a button, long enough after the last one not to be a double tap. */
  async function press(testId: string): Promise<void> {
    vi.setSystemTime(Date.now() + 1000);
    find(testId)?.querySelector('button')?.click();
    await harness.fixture.whenStable();
  }

  async function open(start: GoalWizardResponse | null, url = '/goal-wizard'): Promise<void> {
    const page = harness.navigateByUrl(url);
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({
      userId: 'ana-id',
      email: 'ana@example.com',
      consented: true,
    });
    await page;
    const request = await expectRequest('GET', '/api/goal-wizard');
    if (!start) {
      request.flush(null, { status: 500, statusText: 'Server Error' });
      return;
    }
    request.flush(start);
    await expectStep('Step 1 of');
    await harness.fixture.whenStable();
  }

  /** Goes to the aim with the answers from the last time, which are to lose weight. */
  async function openAim(changes: Partial<typeof PROFILE> | object = {}, kilograms = 80) {
    await open({
      ...RETURNING,
      profile: { ...PROFILE, ...changes },
      weight: { kilograms, day: '2026-12-20' },
    });
    await press('wizard-next');
    await expectStep('Step 2 of 3');
    await press('wizard-next');
    await expectStep('Step 3 of 3');
    await harness.fixture.whenStable();
  }

  /** Goes to the result with the answers from the last time. */
  async function openResult(changes: Partial<typeof PROFILE> | object = {}, kilograms = 80) {
    await openAim(changes, kilograms);
    await press('wizard-next');
    await expectStep('Your goals to start with');
    await harness.fixture.whenStable();
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T12:00:00Z') });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        provideRouter(routes, withComponentInputBinding()),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    // Lets the router follow the browser's Back.
    TestBed.inject(Router).setUpLocationChangeListener();
  });

  afterEach(() => vi.useRealTimers());

  it('should have nothing chosen in advance for a new user', async () => {
    await open(NEW_USER);

    expect(field('age').value).toBe('');
    const radios = [...(find('sex')?.querySelectorAll('input') ?? [])];
    expect(radios.map((radio) => radio.checked)).toEqual([false, false]);
    expect(find('wizard-skip')?.getAttribute('href')).toBe('/goals');
  });

  it('should say what is missing, and move the focus to the first problem', async () => {
    await open(NEW_USER);

    await press('wizard-next');

    expect(text('wizard-step')).toContain('Step 1 of 3');
    expect(text('age-problem')).toContain('from 14 to 100');
    expect(field('age').getAttribute('aria-describedby')).toBe('age-problem');
    expect(find('sex')?.getAttribute('aria-describedby')).toBe('sex-problem sex-hint');
    expect(document.activeElement).toBe(field('age'));

    await enter('age', '30');
    await press('wizard-next');

    expect(find('age-problem')).toBeNull();
    expect(document.activeElement).toBe(find('sex')?.querySelector('input'));
  });

  it.each(['13', '101', '30.5', '-30', 'thirty', '1e2'])(
    'should not go on with the age "%s"',
    async (age) => {
      await open(RETURNING);
      await enter('age', age);
      await press('wizard-next');

      expect(find('age-problem')).not.toBeNull();
      expect(text('wizard-step')).toContain('Step 1 of 3');
    },
  );

  it.each([
    ['height', '1.8'],
    ['height', '180.55'],
    ['wizard-weight', '0'],
    ['wizard-weight', '-80'],
    ['wizard-weight', '800'],
  ])('should not go on with %s "%s"', async (name, value) => {
    await open(RETURNING);
    await press('wizard-next');
    await expectStep('Step 2 of 3');
    await enter(name, value);
    await press('wizard-next');

    expect(find(`${name}-problem`)).not.toBeNull();
    expect(text('wizard-step')).toContain('Step 2 of 3');
  });

  it('should say in the later steps what is missing', async () => {
    await open(NEW_USER);
    await enter('age', '30');
    await choose('sex-male');
    await press('wizard-next');
    await expectStep('Step 2 of 3');
    await enter('height', '180');
    await enter('wizard-weight', '80');
    await press('wizard-next');
    expect(find('activity')?.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(find('activity')?.querySelector('input'));

    await choose('activity-light');
    await press('wizard-next');
    await expectStep('Step 3 of 3');
    await press('wizard-next');
    expect(find('aim-problem')).not.toBeNull();
  });

  const isChosen = (testId: string) => find(testId)?.querySelector('input')?.checked;

  it('should calculate maintenance calories at 14 to 17, and explain why there is no aim', async () => {
    await open(NEW_USER);
    await enter('age', '16');
    await choose('sex-male');
    await press('wizard-next');

    await expectStep('Step 2 of 2');
    expect(text('wizard-growing')).toContain('still growing');
    expect(text('wizard-growing')).toContain('doctor or dietitian');
    expect(find('wizard-skip')?.getAttribute('href')).toBe('/goals');
    expect(find('activity')?.querySelectorAll('input')).toHaveLength(4);

    await enter('height', '173,3');
    await enter('wizard-weight', '49,1');
    await choose('activity-teenLowActive');
    await press('wizard-next');

    await expectStep('Your goals to start with');
    expect(text('wizard-explanation')).toContain('2,588 kcal');
    expect(text('wizard-explanation')).toContain('growing');
    expect(text('wizard-disclaimer')).toContain('not medical advice');
    await press('goals-save');
    const { request } = await expectRequest('PUT', '/api/goals');
    expect(request.body).toMatchObject({
      calories: 2588,
      answers: { ...TEEN_PROFILE, weight: 49.1 },
    });
  });

  it('should start with the last answers of a teenager', async () => {
    await open(RETURNING_TEEN);
    expect(text('wizard-step')).toContain('Step 1 of 2');
    await press('wizard-next');
    await expectStep('Step 2 of 2');
    await harness.fixture.whenStable();

    expect(isChosen('activity-teenLowActive')).toBe(true);
    await press('wizard-next');
    await expectStep('Your goals to start with');
  });

  it('should ask for the activity and the aim again when a teenager has turned 18 since', async () => {
    await open({ ...RETURNING_TEEN, profile: { ...TEEN_PROFILE, age: 18 } });

    expect(field('age').value).toBe('18');
    expect(text('wizard-step')).toContain('of 3');
    await press('wizard-next');
    await expectStep('Step 2 of 3');
    await press('wizard-next');
    expect(text('activity-problem')).toBe('Choose one.');
    await choose('activity-light');
    await press('wizard-next');
    await expectStep('Step 3 of 3');
    await press('wizard-next');
    expect(text('aim-problem')).toBe('Choose one.');
  });

  it('should drop the activity, aim, pace and result of an adult under 18', async () => {
    await openResult();
    for (const step of ['Step 3 of 3', 'Step 2 of 3', 'Step 1 of 3']) {
      await press('wizard-back');
      await expectStep(step);
    }
    await enter('age', '');
    await enter('age', '1');
    await enter('age', '17');
    expect(find('wizard-explanation')).toBeNull();
    await press('wizard-next');

    await expectStep('Step 2 of 2');
    expect(find('activity')?.querySelector('input:checked')).toBeNull();
    expect(find('activity-problem')).toBeNull();
    await press('wizard-next');
    expect(find('activity-problem')).not.toBeNull();
    await choose('activity-teenInactive');
    await press('wizard-next');

    await expectStep('Your goals to start with');
    await press('goals-save');
    const { request } = await expectRequest('PUT', '/api/goals');
    expect(request.body).toMatchObject({
      answers: { age: 17, activity: 'teenInactive', aim: 'maintain', pace: null },
    });
  });

  it('should ask a teenager who turned 18 for the activity and the aim', async () => {
    await open(RETURNING_TEEN);
    await press('wizard-next');
    await expectStep('Step 2 of 2');
    await press('wizard-next');
    await expectStep('Your goals to start with');
    await press('wizard-back');
    await expectStep('Step 2 of 2');
    await press('wizard-back');
    await expectStep('Step 1 of 2');
    await enter('age', '18');
    expect(find('wizard-explanation')).toBeNull();
    await press('wizard-next');

    await expectStep('Step 2 of 3');
    expect(find('wizard-growing')).toBeNull();
    expect(find('activity')?.querySelectorAll('input')).toHaveLength(5);
    expect(find('activity')?.querySelector('input:checked')).toBeNull();
    await choose('activity-light');
    await press('wizard-next');

    await expectStep('Step 3 of 3');
    expect(find('aim')?.querySelector('input:checked')).toBeNull();
    expect(find('aim-problem')).toBeNull();
  });

  it('should keep the answers when the age stays on the same side of 18', async () => {
    await open(RETURNING);
    await enter('age', '');
    await enter('age', '3');
    await enter('age', '31');
    await press('wizard-next');
    await expectStep('Step 2 of 3');
    await harness.fixture.whenStable();

    expect(isChosen('activity-moderate')).toBe(true);
    await press('wizard-next');
    await expectStep('Step 3 of 3');
    await harness.fixture.whenStable();
    expect(isChosen('pace-20')).toBe(true);
  });

  it('should have a lower limit for the weight at 14 to 17', async () => {
    await open(RETURNING_TEEN);
    await press('wizard-next');
    await expectStep('Step 2 of 2');
    await enter('wizard-weight', '250.1');
    await press('wizard-next');

    expect(text('wizard-weight-problem')).toContain('30 to 250');
  });

  it('should correct the address when it names a step that a teenager does not have', async () => {
    await open(RETURNING);
    await press('wizard-next');
    await expectStep('Step 2 of 3');
    await press('wizard-next');
    await expectStep('Step 3 of 3');
    TestBed.inject(Location).historyGo(-2);
    await expectStep('Step 1 of 3');
    await enter('age', '16');

    TestBed.inject(Location).historyGo(2);

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/goal-wizard'));
    expect(text('wizard-step')).toContain('Step 1 of 2');
  });

  it.each([
    [200, 74],
    [173, 55.4],
  ])('should offer losing weight at %s cm and %s kg', async (height, kilograms) => {
    await openAim({ height }, kilograms);

    expect(find('wizard-no-losing')).toBeNull();
    expect(isChosen('aim-lose')).toBe(true);
    expect(isChosen('pace-20')).toBe(true);
  });

  it.each([
    [200, 73.9],
    [173, 55.3],
  ])('should not offer losing weight at %s cm and %s kg', async (height, kilograms) => {
    await openAim({ height }, kilograms);

    expect(text('wizard-no-losing')).toContain('doctor or dietitian');
    expect(text('wizard-no-losing')).toContain('by hand');
    expect(find('aim-lose')).toBeNull();
    expect(find('aim')?.querySelectorAll('input')).toHaveLength(2);
    expect(find('aim')?.querySelector('input:checked')).toBeNull();
    expect(find('pace')).toBeNull();
    expect(find('aim-problem')).toBeNull();
    await press('wizard-next');
    expect(find('aim-problem')).not.toBeNull();

    await choose('aim-maintain');
    await press('wizard-next');
    await expectStep('Your goals to start with');
  });

  it.each([
    ['wizard-weight', '73.9'],
    ['height', '208.1'],
  ])('should drop losing weight and its result after %s "%s"', async (name, value) => {
    await openResult({ height: 200 });
    TestBed.inject(Location).historyGo(-2);
    await expectStep('Step 2 of 3');
    await harness.fixture.whenStable();
    await enter(name, value);
    expect(find('wizard-explanation')).toBeNull();

    // The browser's Forward, to the result.
    TestBed.inject(Location).historyGo(2);
    await expectStep('Step 3 of 3');
    await harness.fixture.whenStable();

    expect(find('wizard-no-losing')).not.toBeNull();
    expect(find('aim')?.querySelector('input:checked')).toBeNull();
    expect(find('aim-problem')).toBeNull();
    expect(find('pace')).toBeNull();
  });

  it('should offer losing weight again above the limit, without choosing it', async () => {
    await openAim({ height: 200 }, 73.9);
    await press('wizard-back');
    await expectStep('Step 2 of 3');
    await enter('wizard-weight', '74');
    await press('wizard-next');
    await expectStep('Step 3 of 3');
    await harness.fixture.whenStable();

    expect(find('wizard-no-losing')).toBeNull();
    expect(isChosen('aim-lose')).toBe(false);
    expect(find('pace')).toBeNull();
  });

  it('should keep a stored aim to lose weight when the user corrects a low weight', async () => {
    await open({
      ...RETURNING,
      profile: { ...PROFILE, height: 200 },
      weight: { kilograms: 73.9, day: '2026-12-20' },
    });
    await press('wizard-next');
    await expectStep('Step 2 of 3');
    await enter('wizard-weight', '74');
    await press('wizard-next');
    await expectStep('Step 3 of 3');
    await harness.fixture.whenStable();

    expect(isChosen('aim-lose')).toBe(true);
    expect(isChosen('pace-20')).toBe(true);
  });

  it('should keep the aim to lose weight while a weight above the limit is typed', async () => {
    await openAim({ height: 173 }, 80);
    await press('wizard-back');
    await expectStep('Step 2 of 3');
    await enter('wizard-weight', '55');
    await enter('wizard-weight', '55.5');
    await press('wizard-next');
    await expectStep('Step 3 of 3');
    await harness.fixture.whenStable();

    expect(isChosen('aim-lose')).toBe(true);
    expect(isChosen('pace-20')).toBe(true);
  });

  it('should ignore a double tap when it drops the aim to lose weight', async () => {
    await openAim({ height: 200 }, 80);
    await press('wizard-back');
    await expectStep('Step 2 of 3');
    await enter('wizard-weight', '73.9');
    await press('wizard-next');
    await expectStep('Step 3 of 3');
    find('wizard-next')?.querySelector('button')?.click();
    await harness.fixture.whenStable();

    expect(find('aim-problem')).toBeNull();
  });

  it('should start with the last answers and weight, and say where the weight is from', async () => {
    await open(RETURNING);
    expect(field('age').value).toBe('30');
    await press('wizard-next');
    await expectStep('Step 2 of 3');
    await harness.fixture.whenStable();

    expect(field('wizard-weight').value).toBe('80');
    expect(text('weight-from')).toContain('80 kg, from Sunday 20 December');
  });

  it('should ask for the pace only when losing or gaining, and again after a change', async () => {
    await open(RETURNING);
    await press('wizard-next');
    await expectStep('Step 2 of 3');
    await press('wizard-next');
    await expectStep('Step 3 of 3');
    expect(find('pace')?.querySelectorAll('input')).toHaveLength(3);

    await choose('aim-gain');
    expect(find('pace')?.querySelectorAll('input')).toHaveLength(2);
    expect(find('pace-problem')).toBeNull();
    await press('wizard-next');
    expect(find('pace-problem')).not.toBeNull();

    await choose('aim-maintain');
    expect(find('pace')).toBeNull();
    await press('wizard-next');
    await expectStep('Your goals to start with');
  });

  it('should move the focus with the step, and keep the answers when going back', async () => {
    await open(NEW_USER);
    await enter('age', '30');
    await choose('sex-male');
    await press('wizard-next');
    await expectStep('Step 2 of 3');
    expect(document.activeElement).toBe(find('wizard-step'));
    await enter('height', '180,5');

    TestBed.inject(Location).back();
    await expectStep('Step 1 of 3');
    await vi.waitFor(() => expect(document.activeElement).toBe(find('wizard-step')));
    await vi.waitFor(() => expect(field('age').value).toBe('30'));

    await press('wizard-next');
    await expectStep('Step 2 of 3');
    await vi.waitFor(() => expect(field('height').value).toBe('180,5'));
  });

  it('should not go on twice with a double tap', async () => {
    await open(RETURNING);
    await press('wizard-next');
    await expectStep('Step 2 of 3');

    find('wizard-next')?.querySelector('button')?.click();
    await harness.fixture.whenStable();

    expect(text('wizard-step')).toContain('Step 2 of 3');
  });

  it('should not show the answers of another user, who has signed in in another tab', async () => {
    const page = harness.navigateByUrl('/goal-wizard');
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({ userId: 'ana-id', consented: true });
    await page;
    (await expectRequest('GET', '/api/goal-wizard')).flush({ ...RETURNING, userId: 'boris-id' });

    (await expectRequest('GET', '/api/session')).flush({ userId: 'boris-id', consented: true });

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'));
    expect(find('age')).toBeNull();
  });

  it('should keep changes to the goals when going back, until an answer changes', async () => {
    const calories = () => find('goal-calories')?.querySelector('input') as HTMLInputElement;
    await openResult();
    calories().focus();
    calories().value = '2300';
    calories().dispatchEvent(new Event('blur'));
    await press('wizard-back');
    await expectStep('Step 3 of 3');
    await press('wizard-next');
    await expectStep('Your goals to start with');
    expect(calories().value).toBe('2,300');

    await press('wizard-back');
    await expectStep('Step 3 of 3');
    await choose('pace-10');
    await press('wizard-next');
    await expectStep('Your goals to start with');
    await vi.waitFor(() => expect(calories().value).toBe('2,483'));
  });

  it('should go on right after going back', async () => {
    await open(RETURNING);
    await press('wizard-next');
    await expectStep('Step 2 of 3');
    await press('wizard-next');
    await expectStep('Step 3 of 3');
    TestBed.inject(Location).back();
    await expectStep('Step 2 of 3');

    find('wizard-next')?.querySelector('button')?.click();

    await expectStep('Step 3 of 3');
  });

  it('should show new goals in grams and without the error of the last ones', async () => {
    const protein = () => find('goal-protein')?.querySelector('input') as HTMLInputElement;
    await openResult();
    find('unit-percentages')?.querySelector('input')?.click();
    await harness.fixture.whenStable();
    expect(protein().value).toBe('26');
    find('goals-save')?.querySelector('button')?.click();
    (await expectRequest('PUT', '/api/goals')).flush(null, { status: 500, statusText: 'Error' });
    await vi.waitFor(() => expect(find('goals-error')).not.toBeNull());

    await press('wizard-back');
    await expectStep('Step 3 of 3');
    await choose('pace-10');
    await press('wizard-next');
    await expectStep('Your goals to start with');

    await vi.waitFor(() => expect(protein().value).toBe('144'));
    expect(find('unit-grams')?.querySelector('input')?.checked).toBe(true);
    expect(find('goals-error')).toBeNull();
  });

  it('should stay when the goals are saved after going back', async () => {
    await openResult();
    find('goals-save')?.querySelector('button')?.click();
    const request = await expectRequest('PUT', '/api/goals');
    find('wizard-back')?.querySelector('button')?.click();
    await expectStep('Step 3 of 3');

    request.flush(null);
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/goal-wizard?step=aim');
  });

  it('should go to the step before, also after the browser went back and on', async () => {
    await open(RETURNING);
    await press('wizard-next');
    await expectStep('Step 2 of 3');
    await press('wizard-next');
    await expectStep('Step 3 of 3');
    TestBed.inject(Location).back();
    await expectStep('Step 2 of 3');
    await enter('height', '');
    // To the step that is not open anymore, and from there to the one that is.
    const corrected = firstValueFrom(
      TestBed.inject(Router).events.pipe(
        filter((event) => event instanceof NavigationEnd),
        skip(1),
      ),
    );
    TestBed.inject(Location).forward();
    expect((await corrected).urlAfterRedirects).toBe('/goal-wizard?step=body');
    await harness.fixture.whenStable();

    await press('wizard-back');

    await expectStep('Step 1 of 3');
  });

  it('should start again at the first step after a reload', async () => {
    await open(RETURNING, '/goal-wizard?step=result');

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/goal-wizard'));
    expect(find('goals-save')).toBeNull();
  });

  it('should not cancel a tap on a link when it corrects the address', async () => {
    const page = harness.navigateByUrl('/goal-wizard?step=result');
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({ userId: 'ana-id', consented: true });
    await page;
    const request = await expectRequest('GET', '/api/goal-wizard');

    const left = TestBed.inject(Router).navigateByUrl('/settings');
    request.flush(RETURNING);
    harness.fixture.detectChanges();
    await Promise.resolve();
    harness.fixture.detectChanges();

    expect(await left).toBe(true);
    expect(TestBed.inject(Router).url).toBe('/settings');
  });

  it('should have only the step in the address', async () => {
    await openResult();

    expect(TestBed.inject(Router).url).toBe('/goal-wizard?step=result');
  });

  it.each([
    [{}, 80, ['2,759 kcal', '20% less', '1.8 g']],
    [{ aim: 'maintain', pace: null }, 80, ['2,759 kcal', '1.4 g', 'fat is 30%']],
    [{ aim: 'gain', pace: 5 }, 80, ['2,759 kcal', '5% more']],
    [
      { age: 60, height: 170, activity: 'sedentary' },
      65,
      ['1,361 kcal', 'never suggests less than 1,500 kcal', 'more slowly'],
    ],
    [
      { sex: 'female', age: 85, height: 145, activity: 'sedentary' },
      42,
      ['less than 1,200 kcal', 'may not go down'],
    ],
    [
      { sex: 'female', age: 85, height: 145, activity: 'sedentary', aim: 'maintain', pace: null },
      42,
      ['888 kcal', 'less than 1,200 kcal', 'may go up'],
    ],
    [
      { sex: 'female', age: 100, height: 100, activity: 'sedentary' },
      130,
      ['protein and fat need 1,338 kcal', 'more slowly'],
    ],
  ])('should explain the result for %j and %s kg', async (changes, kilograms, parts) => {
    await openResult(changes, kilograms);

    for (const part of parts) {
      expect(text('wizard-explanation')).toContain(part);
    }
    expect(text('wizard-disclaimer')).toContain('not medical advice');
  });

  it('should save the changed goals with the answers, and only then', async () => {
    await openResult();
    http.verify();
    const calories = find('goal-calories')?.querySelector('input') as HTMLInputElement;
    expect(calories.value).toBe('2,207');
    calories.focus();
    calories.value = '2300';
    calories.dispatchEvent(new Event('blur'));
    await harness.fixture.whenStable();

    await press('goals-save');
    const { request, flush } = await expectRequest('PUT', '/api/goals').then((sent) => ({
      request: sent.request,
      flush: () => sent.flush(null),
    }));
    expect(request.body).toEqual({
      userId: 'ana-id',
      day: '2026-12-28',
      calories: 2300,
      protein: 144,
      carbs: 242.2,
      fat: 73.6,
      answers: { ...PROFILE, weight: 80 },
    });
    // A second tap sends nothing.
    await press('goals-save');
    http.verify();
    flush();

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'));
  });

  it('should keep the result when saving fails, and save it at the next attempt', async () => {
    await openResult();
    await press('goals-save');
    (await expectRequest('PUT', '/api/goals')).flush(null, {
      status: 500,
      statusText: 'Server Error',
    });
    await vi.waitFor(() => expect(find('goals-error')).not.toBeNull());
    expect(TestBed.inject(Router).url).toBe('/goal-wizard?step=result');

    await press('goals-save');
    (await expectRequest('PUT', '/api/goals')).flush(null);

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'));
  });

  it('should offer to try again, or goals by hand, when it cannot be loaded', async () => {
    await open(null);
    await vi.waitFor(() => expect(find('try-again')).not.toBeNull());
    expect(find('wizard-skip')?.getAttribute('href')).toBe('/goals');

    find('try-again')?.querySelector('button')?.click();
    (await expectRequest('GET', '/api/goal-wizard')).flush(NEW_USER);

    await expectStep('Step 1 of 3');
  });
});
