import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { CopyRequest, Entry } from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';
import { CopyToDay } from './copy-to-day';

const EGG: Entry = {
  id: 'egg',
  meal: 'breakfast',
  foodId: null,
  savedMealId: null,
  isSavedMeal: false,
  whole: null,
  name: 'Egg',
  amount: 50,
  serving: null,
  grams: 50,
  servings: [],
  nutrients: {
    calories: 72,
    protein: 6,
    carbs: 0,
    fat: 5,
    fibre: null,
    sugar: null,
    saturatedFat: null,
    salt: null,
  },
};
const TODAY = '2026-12-28';
const REFUSED = { statusText: 'Refused' };

describe('CopyToDay', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  // The dialog is a child of the body.
  const find = (testId: string) => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  /** Reads the text, with a space between elements and without a comma after the weekday. */
  const text = (testId: string) =>
    find(testId)
      ?.innerHTML.replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/(day),(?= \d)/, '$1')
      .trim();
  const date = () => find('copy-date-day') as HTMLSelectElement;
  const press = (testId: string) => {
    const element = find(testId);
    const button = element?.querySelector('button') ?? element;
    button?.focus();
    button?.click();
  };
  const expectRequest = (method: string, url: string | RegExp) =>
    vi.waitFor(() =>
      http.expectOne((request) => request.method === method && !!request.url.match(url)),
    );
  const answerEntries = async (day: string, entries: readonly Entry[]) =>
    (await expectRequest('GET', `/api/entries\\?day=${day}`)).flush({ entries });
  const answerGoals = async (day: string) =>
    (await expectRequest('GET', `/api/goals\\?day=${day}`)).flush(null);
  const expectCopy = async () => {
    const sent = await expectRequest('PUT', /^\/api\/copies\//);
    const id = sent.request.url.split('/')[3];
    return { id, body: sent.request.body as CopyRequest, flush: sent.flush.bind(sent) };
  };

  async function openPage(url: string): Promise<void> {
    const opened = harness.navigateByUrl(url);
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({
      userId: 'ana-id',
      email: 'ana@example.com',
      consented: true,
    });
    await opened;
  }

  async function openBreakfast(day = TODAY, entries: readonly Entry[] = [EGG]): Promise<void> {
    await openPage(`/meals/breakfast?day=${day}`);
    await answerEntries(day, entries);
    await vi.waitFor(() => expect(find('meal-total')).not.toBeNull());
  }

  async function openDialog(button: 'copy-meal' | 'copy-day'): Promise<void> {
    await vi.waitFor(() => expect(find(button)).not.toBeNull());
    press(button);
    await vi.waitFor(() => expect(find('copy-dialog')).not.toBeNull());
    await harness.fixture.whenStable();
  }

  async function chooseDate(value: string): Promise<void> {
    for (const [part, chosen] of [
      ['month', value.slice(0, 7)],
      ['day', value],
    ]) {
      const list = find(`copy-date-${part}`) as HTMLSelectElement;
      list.value = chosen;
      list.dispatchEvent(new Event('change'));
      await harness.fixture.whenStable();
    }
  }

  async function chooseMeal(meal: string): Promise<void> {
    find(`meal-${meal}`)?.querySelector('input')?.click();
    await harness.fixture.whenStable();
  }

  /** Copies breakfast to tomorrow, and returns the ID of the copy. */
  async function copyBreakfast(): Promise<string> {
    await openDialog('copy-meal');
    press('copy-submit');
    const { id, flush } = await expectCopy();
    flush(null);
    await answerEntries(TODAY, [EGG]);
    await vi.waitFor(() => expect(find('undo')).not.toBeNull());
    return id;
  }

  beforeEach(async () => {
    vi.stubEnv('TZ', 'Europe/Sofia');
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T12:00:00Z`) });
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

  it('should copy a meal to another date and meal, and undo it', async () => {
    await openBreakfast();
    await openDialog('copy-meal');
    expect(document.querySelector('.p-dialog-title')?.textContent).toBe('Copy Breakfast');
    expect(date().value).toBe('2026-12-29');
    await chooseDate('2027-01-02');
    expect(text('copy-day-name')).toBe('Saturday 2 January 2027');
    await chooseMeal('lunch');

    press('copy-submit');
    press('copy-submit');
    const { id, body, flush } = await expectCopy();
    expect(body).toEqual({
      userId: 'ana-id',
      from: { day: TODAY, meal: 'breakfast' },
      to: { day: '2027-01-02', meal: 'lunch' },
    });
    flush(null);

    await vi.waitFor(() =>
      expect(text('notice')).toBe('Copied to Lunch, Saturday 2 January 2027 Undo'),
    );
    await vi.waitFor(() => expect(find('copy-dialog')).toBeNull());
    expect(document.activeElement).toBe(find('copy-meal'));
    await answerEntries(TODAY, [EGG]);

    press('undo');
    (await expectRequest('DELETE', `/api/copies/${id}\\?userId=ana-id`)).flush(null);
    await answerEntries(TODAY, [EGG]);

    await vi.waitFor(() =>
      expect(text('notice')).toBe('Copy removed from Lunch, Saturday 2 January 2027'),
    );
    expect(document.activeElement).toBe(find('notice')?.closest('[role="status"]'));
  });

  it('should copy a day, and show what it added to the shown day', async () => {
    await openPage('/');
    await answerGoals(TODAY);
    await answerEntries(TODAY, [EGG]);
    await openDialog('copy-day');
    expect(find('meal-lunch')).toBeNull();
    await chooseDate(TODAY);

    press('copy-submit');
    const { body, flush } = await expectCopy();
    expect([body.from, body.to]).toEqual([
      { day: TODAY, meal: null },
      { day: TODAY, meal: null },
    ]);
    flush(null);
    await answerGoals(TODAY);
    await answerEntries(TODAY, [EGG, { ...EGG, id: 'copy' }]);

    await vi.waitFor(() => expect(text('calories')).toContain('144 kcal'));
    expect(text('notice')).toBe('Copied to Monday 28 December Undo');
  });

  it('should suggest today for another day, also when that is too far away to log to', async () => {
    await openBreakfast('2024-05-01');
    expect(find('log-meal')).toBeNull();
    await openDialog('copy-meal');

    expect(date().value).toBe(TODAY);
  });

  it('should offer only the days that food can be logged to', async () => {
    const offered = (part: string) =>
      [...(find(`copy-date-${part}`) as HTMLSelectElement).options].map(({ value }) => value);
    await openBreakfast();
    await openDialog('copy-meal');

    expect(offered('month')).toHaveLength(25);
    await chooseDate('2025-12-28');
    expect(offered('day')).toEqual(['2025-12-28', '2025-12-29', '2025-12-30', '2025-12-31']);
    await chooseDate('2027-12-28');
    expect(offered('day')).toHaveLength(28);
  });

  it('should not offer to copy an empty meal or day', async () => {
    await openBreakfast(TODAY, [{ ...EGG, meal: 'lunch' }]);
    expect(find('copy-meal')).toBeNull();

    await harness.navigateByUrl('/');
    await answerGoals(TODAY);
    await answerEntries(TODAY, []);
    await vi.waitFor(() => expect(text('calories')).toContain('0 kcal'));
    expect(find('copy-day')).toBeNull();
  });

  it('should repeat the same copy after a lost answer, and offer to undo it when closed', async () => {
    await openBreakfast();
    await openDialog('copy-meal');
    press('copy-submit');
    const first = await expectCopy();
    first.flush(null, { status: 500, ...REFUSED });
    await vi.waitFor(() => expect(text('copy-error')).toBe('Could not copy. Try again.'));

    press('copy-submit');
    const second = await expectCopy();
    await vi.waitFor(() => expect(find('copy-error')).toBeNull());
    second.flush(null, { status: 500, ...REFUSED });
    await vi.waitFor(() => expect(find('copy-error')).not.toBeNull());
    expect(second.id).toBe(first.id);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await vi.waitFor(() => expect(find('copy-dialog')).toBeNull());
    await answerEntries(TODAY, [EGG]);
    expect(text('notice')).toBe('May have been copied to Breakfast, Tuesday 29 December Undo');
    press('undo');
    (await expectRequest('DELETE', `/api/copies/${first.id}`)).flush(null);
    await answerEntries(TODAY, [EGG]);
    await vi.waitFor(() => expect(text('notice')).toContain('Copy removed from'));

    expect(await copyBreakfast()).not.toBe(first.id);
  });

  it('should offer to undo an earlier attempt that was refused later', async () => {
    await openBreakfast();
    await openDialog('copy-meal');
    press('copy-submit');
    const { id, flush } = await expectCopy();
    flush(null, { status: 0, ...REFUSED });
    await vi.waitFor(() => expect(find('copy-error')).not.toBeNull());
    await chooseDate('2026-12-31');
    press('copy-submit');
    (await expectCopy()).flush(null, { status: 422, ...REFUSED });
    await vi.waitFor(() => expect(text('copy-error')).toContain('too much'));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await answerEntries(TODAY, [EGG]);
    await vi.waitFor(() => expect(text('notice')).toContain('Tuesday 29 December Undo'));
    press('undo');
    await expectRequest('DELETE', `/api/copies/${id}`);
  });

  it.each([
    [404, 'There is nothing to copy anymore.'],
    [422, 'This is too much. At most 200 foods can be copied at once.'],
  ])('should say why it was refused with %s', async (status, message) => {
    await openBreakfast();
    await openDialog('copy-meal');
    press('copy-submit');
    (await expectCopy()).flush(null, { status, ...REFUSED });

    await vi.waitFor(() => expect(text('copy-error')).toBe(message));
  });

  it('should say when undo failed, and try again', async () => {
    await openBreakfast();
    const id = await copyBreakfast();
    press('undo');
    (await expectRequest('DELETE', `/api/copies/${id}`)).flush(null, { status: 500, ...REFUSED });
    await vi.waitFor(() =>
      expect(text('notice')).toBe(
        'Could not remove the copy from Breakfast, Tuesday 29 December. Try again. Undo',
      ),
    );

    press('undo');
    (await expectRequest('DELETE', `/api/copies/${id}`)).flush(null);
    await vi.waitFor(() => expect(text('notice')).toContain('Copy removed from'));
  });

  it('should offer to undo only what happened last', async () => {
    await openBreakfast();
    await copyBreakfast();
    const notices = () => document.querySelectorAll('[data-testid="notice"]').length;

    press('remove-entry');
    (await expectRequest('DELETE', '/api/entries/egg')).flush(null);
    await vi.waitFor(() => expect(text('notice')).toBe('Removed from Breakfast: Egg Undo'));
    expect(notices()).toBe(1);
    await answerEntries(TODAY, [EGG]);

    await copyBreakfast();
    expect(text('notice')).toBe('Copied to Breakfast, Tuesday 29 December Undo');
    expect(notices()).toBe(1);
  });

  it('should show nothing of the first user when another one has signed in', async () => {
    const conflict = { status: 409, ...REFUSED };
    const switchTo = async (userId: string, entries: readonly Entry[]) => {
      const user = { userId, email: 'other@example.com', consented: true };
      (await expectRequest('GET', '/api/session')).flush(user);
      await answerGoals(TODAY);
      await answerEntries(TODAY, entries);
    };
    await openPage('/');
    await answerGoals(TODAY);
    await answerEntries(TODAY, [EGG]);
    await openDialog('copy-day');
    press('copy-submit');
    (await expectCopy()).flush(null, conflict);
    await switchTo('boris-id', [EGG, { ...EGG, id: 'other' }]);

    await vi.waitFor(() => expect(find('copy-dialog')).toBeNull());
    await vi.waitFor(() => expect(text('calories')).toContain('144 kcal'));

    await openDialog('copy-day');
    press('copy-submit');
    (await expectCopy()).flush(null);
    await answerGoals(TODAY);
    await answerEntries(TODAY, [EGG]);
    await vi.waitFor(() => expect(find('undo')).not.toBeNull());
    press('undo');
    (await expectRequest('DELETE', '/api/copies/')).flush(null, conflict);
    await switchTo('ana-id', []);

    await vi.waitFor(() => expect(find('notice')).toBeNull());
    await vi.waitFor(() => expect(text('calories')).toContain('0 kcal'));
  });

  it('should lead to the sign-in when the session has ended', async () => {
    await openBreakfast();
    await openDialog('copy-meal');
    press('copy-submit');
    (await expectCopy()).flush(null, { status: 401, ...REFUSED });
    (await expectRequest('GET', '/api/session')).flush(null, { status: 401, ...REFUSED });

    await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());
  });
});

describe('CopyToDay without its dialog', () => {
  it('should say that it could not be loaded', async () => {
    await TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Manual,
      imports: [CopyToDay],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        provideRouter([]),
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(CopyToDay);
    fixture.componentInstance.open({ day: TODAY, meal: null });
    const page = fixture.nativeElement as HTMLElement;
    const [dialog] = await vi.waitFor(async () => {
      const blocks = await fixture.getDeferBlocks();
      expect(blocks).toHaveLength(1);
      return blocks;
    });

    await dialog.render(DeferBlockState.Error);

    expect(page.textContent).toContain('Could not open this. Reload the page and try again.');
  });
});
