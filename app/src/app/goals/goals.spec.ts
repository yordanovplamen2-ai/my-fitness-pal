import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';

describe('Goals', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const find = (testId: string): HTMLElement | null =>
    (harness.fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);
  const field = (name: string) => find(`goal-${name}`)?.querySelector('input');
  const values = () => ['protein', 'carbs', 'fat'].map((name) => field(name)?.value);
  const saveButton = () => find('goals-save')?.querySelector('button');
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));

  /** Replaces a field's value. */
  async function enter(name: string, value: string): Promise<void> {
    const input = field(name);
    if (!input) {
      throw new Error(`No field for ${name}`);
    }
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
  }

  async function fill(calories: string, protein: string, carbs: string, fat: string) {
    await enter('calories', calories);
    await enter('protein', protein);
    await enter('carbs', carbs);
    await enter('fat', fat);
  }

  async function switchTo(unit: 'grams' | 'percentages'): Promise<void> {
    find(`unit-${unit}`)?.querySelector('input')?.click();
    await harness.fixture.whenStable();
  }

  async function save(): Promise<unknown> {
    await vi.waitFor(() => expect(saveButton()?.disabled).toBe(false));
    saveButton()?.click();
    const { request } = await expectRequest('PUT', '/api/goals');
    return request.body;
  }

  async function open(now = '2026-12-28T12:00:00Z', session: object | null = {}): Promise<void> {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });
    const page = harness.navigateByUrl('/goals');
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush(
      session && { userId: 'ana-id', email: 'ana@example.com', consented: true },
      session ? {} : { status: 401, statusText: 'Refused' },
    );
    await page;
  }

  async function openWith(goals: object | null): Promise<void> {
    await open();
    (await expectRequest('GET', '/api/goals?day=2026-12-28')).flush(goals);
    await vi.waitFor(() => expect(field('calories')).toBeTruthy());
    await harness.fixture.whenStable();
  }

  beforeEach(async () => {
    vi.stubEnv('TZ', 'Europe/Sofia');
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
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('should open the first page for a visitor', async () => {
    await open(undefined, null);

    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('should save new goals in grams from today', async () => {
    await openWith(null);
    expect(saveButton()?.disabled).toBe(true);

    await fill('2000', '150', '200', '66.7');

    expect(find('macros-total')?.textContent).toContain('2,000 kcal');
    expect(await save()).toEqual({
      userId: 'ana-id',
      day: '2026-12-28',
      calories: 2000,
      protein: 150,
      carbs: 200,
      fat: 66.7,
    });
  });

  it("should use the user's date at the time of saving", async () => {
    await openWith({ calories: 2000, protein: 150, carbs: 200, fat: 66.7 });

    // Midnight in Sofia has passed, and in UTC it has not.
    vi.setSystemTime(new Date('2026-12-28T22:00:00Z'));

    expect(await save()).toMatchObject({ day: '2026-12-29' });
  });

  it('should save percentages as grams, only when they add up to 100', async () => {
    await openWith(null);
    await switchTo('percentages');
    await fill('2000', '30', '40', '20');

    expect(find('macros-total')?.textContent).toContain('90%');
    expect(saveButton()?.disabled).toBe(true);

    await enter('fat', '30');

    expect(await save()).toMatchObject({ calories: 2000, protein: 150, carbs: 200, fat: 66.7 });
  });

  it('should convert when switching, and give back exactly what was entered', async () => {
    await openWith({ calories: 2000, protein: 147, carbs: 203.3, fat: 66.5 });

    for (let round = 0; round < 3; round++) {
      await switchTo('percentages');
      expect(values()).toEqual(['29', '41', '30']);
      await switchTo('grams');
      expect(values()).toEqual(['147', '203.3', '66.5']);
    }
    await switchTo('percentages');

    expect(await save()).toMatchObject({ protein: 147, carbs: 203.3, fat: 66.5 });
  });

  it('should give back macros above the calories after leaving a field unchanged', async () => {
    await openWith({ calories: 2000, protein: 150, carbs: 200, fat: 300 });
    await switchTo('percentages');
    expect(values()).toEqual(['30', '40', '135']);
    await enter('fat', '135');

    expect(saveButton()?.disabled).toBe(true);
    await switchTo('grams');
    expect(values()).toEqual(['150', '200', '300']);
  });

  it('should convert what is shown after a change', async () => {
    await openWith({ calories: 2000, protein: 147, carbs: 203.3, fat: 66.5 });
    await switchTo('percentages');
    await enter('protein', '30');
    await enter('carbs', '40');
    await switchTo('grams');

    expect(values()).toEqual(['150', '200', '66.7']);
  });

  it('should keep percentages when the calories change', async () => {
    await openWith({ calories: 2000, protein: 150, carbs: 200, fat: 66.7 });
    await switchTo('percentages');
    await enter('calories', '1800');

    expect(values()).toEqual(['30', '40', '30']);
    expect(await save()).toMatchObject({ calories: 1800, protein: 135, carbs: 180, fat: 60 });
  });

  it('should not convert without calories', async () => {
    await openWith({ calories: 2000, protein: 150, carbs: 200, fat: 66.7 });
    await enter('calories', '');

    expect(find('calories-first')).not.toBeNull();
    expect(find('unit-percentages')?.querySelector('input')?.disabled).toBe(true);
    expect(values()).toEqual(['150', '200', '66.7']);
  });

  it.each([
    [204, 'goals-saved', 'goals-error'],
    [409, 'goals-error', 'goals-saved'],
    [500, 'goals-error', 'goals-saved'],
  ])('should say how saving went when the API answers %s', async (status, shown, hidden) => {
    await openWith({ calories: 2000, protein: 150, carbs: 200, fat: 66.7 });
    await vi.waitFor(() => expect(saveButton()?.disabled).toBe(false));
    saveButton()?.click();
    (await expectRequest('PUT', '/api/goals')).flush(null, { status, statusText: 'Answer' });

    await vi.waitFor(() => expect(find(shown)).not.toBeNull());
    expect(find(hidden)).toBeNull();
    expect(field('calories')?.value).toBe('2000');

    await enter('calories', '1900');
    expect(find(shown)).toBeNull();
  });

  it('should not say that a change made while saving was saved', async () => {
    await openWith({ calories: 2000, protein: 150, carbs: 200, fat: 66.7 });
    await vi.waitFor(() => expect(saveButton()?.disabled).toBe(false));
    saveButton()?.click();
    const request = await expectRequest('PUT', '/api/goals');
    await enter('calories', '1900');
    request.flush(null);
    await vi.waitFor(() => expect(saveButton()?.disabled).toBe(false));

    expect(find('goals-saved')).toBeNull();
  });

  it.each([
    ['calories', '2,000', 'from 500 to 10,000, without a comma'],
    ['calories', '12000', 'from 500 to 10,000'],
    ['fat', '66.75', 'From 0 to 2,500, such as 66.5'],
    ['fat', '2501', 'From 0 to 2,500, such as 66.5'],
  ])('should refuse the %s "%s"', async (name, value, problem) => {
    await openWith({ calories: 2000, protein: 150, carbs: 200, fat: 66.7 });
    await enter(name, value);

    expect(find(`goal-${name}`)?.textContent).toContain(problem);
    expect(field(name)?.getAttribute('aria-invalid')).toBe('true');
    expect(saveButton()?.disabled).toBe(true);
  });

  it('should accept a decimal comma', async () => {
    await openWith({ calories: 2000, protein: 150, carbs: 200, fat: 66.5 });
    await enter('fat', '66,7');

    expect(await save()).toMatchObject({ fat: 66.7 });
  });

  it('should say so when the goals cannot be loaded, without a form', async () => {
    await open();
    (await expectRequest('GET', '/api/goals?day=2026-12-28')).flush(null, {
      status: 500,
      statusText: 'Server Error',
    });

    await vi.waitFor(() => expect(find('goals-load-error')).not.toBeNull());
    expect(find('goals-save')).toBeNull();
  });
});
