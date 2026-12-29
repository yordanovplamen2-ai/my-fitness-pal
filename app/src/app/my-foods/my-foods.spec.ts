import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { MyFood, SaveMyFoodRequest } from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';
import { answerEmptyDiary } from '../foods/answer-empty-diary';

const LIST = '/api/my-foods';
const BANITSA: MyFood = {
  id: 'banitsa-id',
  revision: 'first',
  name: 'Banitsa',
  calories: 290.5,
  protein: 9.25,
  carbs: 27,
  fat: 16,
  fibre: 0,
  sugar: null,
  saturatedFat: 7,
  salt: 1.31,
  servings: [{ name: 'slice', grams: 120 }],
  shared: false,
  copyOf: null,
  barcode: null,
  fromOpenFoodFacts: false,
};

describe('MyFoods', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  // The dialog is a child of the body.
  const find = (testId: string) => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const text = (testId: string) => find(testId)?.textContent.replace(/\s+/g, ' ').trim();
  const field = (id: string) => document.getElementById(id) as HTMLInputElement;
  const serving = (index: number, part: 'name' | 'grams') =>
    document.querySelectorAll('[data-testid="serving-row"]')[index].querySelectorAll('input')[
      part === 'name' ? 0 : 1
    ];
  const settle = () => harness.fixture.whenStable();
  /** Presses a button without waiting for the request that it sends. */
  const click = async (testId: string) => {
    await vi.waitFor(() => expect(find(testId)).not.toBeNull());
    const target = find(testId)?.querySelector('button') ?? find(testId);
    target?.focus();
    target?.click();
  };
  const press = async (testId: string) => {
    await click(testId);
    await settle();
  };
  const type = async (input: HTMLInputElement, value: string) => {
    input.focus();
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    await settle();
  };
  const fill = async (values: Record<string, string>) => {
    for (const [name, value] of Object.entries(values)) {
      await type(field(`food-${name}`), value);
    }
  };
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));
  const expectSave = () =>
    vi.waitFor(() => http.expectOne(({ method, url }) => method === 'PUT' && /my-foods/.test(url)));
  const refuse = (status: number) => [null, { status, statusText: 'Refused' }] as const;
  const answer = (request: Awaited<ReturnType<typeof expectSave>>) => {
    const { name, revision } = request.request.body as SaveMyFoodRequest;
    request.flush({ ...BANITSA, name, revision, id: request.request.url.split('/').at(-1) });
  };

  async function open(url: string, foods: readonly MyFood[] = [BANITSA]): Promise<void> {
    const opened = harness.navigateByUrl(url);
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({
      userId: 'ana-id',
      email: 'ana@example.com',
      consented: true,
    });
    await opened;
    (await expectRequest('GET', LIST)).flush({ foods });
    await vi.waitFor(() => expect(find('my-foods-title')).not.toBeNull());
    await settle();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([answerEmptyDiary])),
        provideHttpClientTesting(),
        provideI18n(),
        provideRouter(routes, withComponentInputBinding()),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  it('should list the foods', async () => {
    await open('/my-foods');
    expect(text('food')).toBe('Banitsaslice (120 g)349 kcal');
  });

  it.each([
    [{}, undefined],
    [{ shared: true }, 'Shared with everyone'],
    [{ copyOf: 'original-id' }, 'Your corrected copy'],
  ])('should show who can see a food with %j', async (changes, note) => {
    await open('/my-foods', [{ ...BANITSA, ...changes }]);

    expect(text('food-note')).toBe(note);
  });

  it('should say that there are no foods yet', async () => {
    await open('/my-foods', []);

    expect(text('my-foods')).toContain('You have not added any foods yet.');
    expect(find('foods')).toBeNull();
  });

  it('should try again when the foods could not be loaded', async () => {
    const opened = harness.navigateByUrl('/my-foods');
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({ userId: 'ana-id', consented: true });
    await opened;
    (await expectRequest('GET', LIST)).flush(...refuse(500));
    await vi.waitFor(() => expect(text('my-foods-error')).toContain('Could not load your foods.'));

    await click('try-again');
    (await expectRequest('GET', LIST)).flush({ foods: [BANITSA] });

    await vi.waitFor(() => expect(find('food')).not.toBeNull());
  });

  it('should add a food although the list could not be loaded', async () => {
    const opened = harness.navigateByUrl('/my-foods?food=new');
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({ userId: 'ana-id', consented: true });
    await opened;
    (await expectRequest('GET', LIST)).flush(...refuse(500));
    await vi.waitFor(() => expect(find('food-form')).not.toBeNull());
    await fill({ name: 'Lyutenitsa', calories: '60', protein: '1', carbs: '9', fat: '2' });

    await press('food-save');
    answer(await expectSave());
    (await expectRequest('GET', LIST)).flush({ foods: [BANITSA] });

    await vi.waitFor(() => expect(text('my-foods-status')).toBe('Saved: Lyutenitsa'));
    await vi.waitFor(() => expect(text('food')).toContain('Banitsa'));
  });

  describe('Adding', () => {
    const FILLED = { name: 'Lyutenitsa', calories: '61,5', protein: '1.2', carbs: '9', fat: '2' };

    beforeEach(async () => {
      await open('/my-foods');
      await press('add-my-food');
      expect(text('my-foods-title')).toBe('Add a food');
    });

    it('should send what was typed, and unknown nutrients apart from 0', async () => {
      await fill({ ...FILLED, name: ' Lyutenitsa ', sugar: '0', salt: '1,25' });
      await press('add-serving');
      await type(serving(0, 'name'), 'spoon');
      await type(serving(0, 'grams'), '15,5');
      await press('add-serving');
      await press('food-save');
      const request = await expectSave();

      expect(request.request.body).toEqual({
        userId: 'ana-id',
        basedOn: null,
        revision: expect.any(String) as string,
        attempts: [],
        name: 'Lyutenitsa',
        calories: 61.5,
        protein: 1.2,
        carbs: 9,
        fat: 2,
        fibre: null,
        sugar: 0,
        saturatedFat: null,
        salt: 1.25,
        servings: [{ name: 'spoon', grams: 15.5 }],
        shared: false,
        copyOf: null,
        fromOpenFoodFacts: false,
        barcode: null,
      });
      answer(request);
      (await expectRequest('GET', LIST)).flush({ foods: [BANITSA] });

      await vi.waitFor(() => expect(text('my-foods-status')).toBe('Saved: Lyutenitsa'));
      expect(find('food-form')).toBeNull();
      expect(document.activeElement).toBe(find('my-foods-title'));
      expect(TestBed.inject(Router).url).toBe('/my-foods');
    });

    it('should show every problem at its field, and move the focus to the first', async () => {
      expect(document.querySelector('[aria-invalid="true"]')).toBeNull();

      await press('food-save');

      http.expectNone(({ method }) => method === 'PUT');
      expect(text('food-name-problem')).toBe('Enter a name.');
      expect(text('food-fat-problem')).toBe('Enter a number. 0 is fine.');
      expect(find('food-fibre-problem')).toBeNull();
      const name = field('food-name');
      expect(name.getAttribute('aria-describedby')).toBe('food-name-problem');
      expect(document.getElementById('food-name-problem')).not.toBeNull();
      await vi.waitFor(() => expect(document.activeElement).toBe(name));
    });

    it.each([
      ['calories', '901', 'Enter a number from 0 to 900, with at most 2 after the decimal point.'],
      ['calories', '1,500', 'Enter a number from 0 to 900'],
      ['protein', '-1', 'Enter a number from 0 to 100'],
      ['salt', 'some', 'Enter a number from 0 to 100'],
      ['name', '...', 'Enter a name with at least one letter or digit'],
    ])('should refuse the %s %s once the field was left', async (name, value, problem) => {
      const input = field(`food-${name}`);
      input.focus();
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await settle();
      expect(find(`food-${name}-problem`)).toBeNull();

      input.dispatchEvent(new Event('blur'));
      await settle();

      expect(text(`food-${name}-problem`)).toContain(problem);
      expect(input.getAttribute('aria-invalid')).toBe('true');
      await fill({ [name]: '5' });
      expect(find(`food-${name}-problem`)).toBeNull();
    });

    it('should refuse more than 100 g of macros, more sugar than carbs, and more saturated fat than fat', async () => {
      await fill({ ...FILLED, protein: '60', carbs: '30', fat: '10,5' });
      expect(text('macros-problem')).toContain("can't be more than 100 g together");
      expect(field('food-carbs').getAttribute('aria-describedby')).toBe('macros-problem');

      await fill({ protein: '1', sugar: '30,5', saturatedFat: '11' });

      expect(find('macros-problem')).toBeNull();
      expect(text('food-sugar-problem')).toContain('Sugar is part of the carbs');
      expect(text('food-saturatedFat-problem')).toContain('Saturated fat is part of the fat');
      await press('food-save');
      http.expectNone(({ method }) => method === 'PUT');
      expect(document.activeElement).toBe(field('food-sugar'));
    });

    it('should warn about calories that do not match, and still save', async () => {
      await fill({ ...FILLED, calories: '615' });
      expect(text('calories-warning')).toContain('fit about 59 kcal, and you entered 615.');

      await press('food-save');

      expect((await expectSave()).request.body).toMatchObject({ calories: 615 });
    });

    it('should not warn before all macros are entered, or when they match', async () => {
      await fill({ name: 'Lyutenitsa', calories: '61.5' });
      expect(find('calories-warning')).toBeNull();
      await fill(FILLED);
      expect(find('calories-warning')).toBeNull();
    });

    it('should check the servings, and remove one', async () => {
      await fill(FILLED);
      await press('add-serving');
      expect(document.activeElement).toBe(serving(0, 'name'));
      await press('add-serving');
      await type(serving(1, 'name'), 'spoon');
      await press('food-save');
      const grams = serving(1, 'grams');
      expect(document.getElementById(`${grams.id}-problem`)?.textContent).toBe('Enter the weight.');
      expect(serving(0, 'name').getAttribute('aria-invalid')).toBe('false');

      await type(grams, '15');
      await type(serving(0, 'name'), 'Spoon');
      await type(serving(0, 'grams'), '16');
      const second = serving(1, 'name');
      expect(document.getElementById(`${second.id}-problem`)?.textContent).toContain('Another');

      document.querySelector<HTMLElement>('[data-testid="remove-serving"]')?.click();
      await settle();
      expect(document.querySelectorAll('[data-testid="serving-row"]')).toHaveLength(1);
      expect(document.activeElement).toBe(find('add-serving')?.querySelector('button'));
      await press('food-save');
      expect((await expectSave()).request.body).toMatchObject({
        servings: [{ name: 'spoon', grams: 15 }],
      });
    });

    it('should keep what was typed when the answer is lost, and send the same food again', async () => {
      await fill(FILLED);
      await press('food-save');
      const lost = await expectSave();
      lost.error(new ProgressEvent('error'));
      await vi.waitFor(() =>
        expect(text('food-form-error')).toBe('Could not save this food. Try again.'),
      );
      expect(field('food-calories').value).toBe('61,5');
      await vi.waitFor(() =>
        expect(document.activeElement).toBe(find('food-save')?.querySelector('button')),
      );

      await press('food-save');
      const repeated = await expectSave();
      expect(repeated.request.url).toBe(lost.request.url);
      expect(repeated.request.body).toEqual(lost.request.body);
      repeated.flush(...refuse(500));
      await vi.waitFor(() => expect(find('food-form-error')).not.toBeNull());

      await fill({ calories: '62' });
      await press('food-save');
      const corrected = await expectSave();
      const { revision } = lost.request.body as SaveMyFoodRequest;
      expect(corrected.request.url).toBe(lost.request.url);
      expect(corrected.request.body).toMatchObject({
        attempts: [revision],
        basedOn: null,
        calories: 62,
      });
      expect(corrected.request.body).not.toMatchObject({ revision });
    });

    it.each(['before the answer', 'after it was lost'])(
      'should load the foods again when the form is closed %s',
      async (moment) => {
        await fill(FILLED);
        await press('food-save');
        const save = await expectSave();
        if (moment === 'after it was lost') {
          save.error(new ProgressEvent('error'));
          await vi.waitFor(() => expect(find('food-form-error')).not.toBeNull());
        }
        await click('food-cancel');
        await vi.waitFor(() => expect(find('food-form')).toBeNull());
        if (moment === 'before the answer') {
          answer(save);
        }

        const added = { ...BANITSA, id: 'new-id', name: 'Lyutenitsa' };
        (await expectRequest('GET', LIST)).flush({ foods: [BANITSA, added] });
        await vi.waitFor(() => expect(text('foods')).toContain('Lyutenitsa'));
      },
    );

    it('should load the foods again when a load was running as the save ended', async () => {
      await fill(FILLED);
      await press('food-save');
      const save = await expectSave();
      await harness.navigateByUrl('/progress');
      const opened = harness.navigateByUrl('/my-foods');
      const early = await expectRequest('GET', LIST);
      answer(save);
      early.flush({ foods: [BANITSA] });
      await opened;

      const added = { ...BANITSA, id: 'new-id', name: 'Lyutenitsa' };
      (await expectRequest('GET', LIST)).flush({ foods: [BANITSA, added] });

      await vi.waitFor(() => expect(text('foods')).toContain('Lyutenitsa'));
    });

    it.each(['works', 'fails'])(
      'should keep what is typed in another food when loading again %s',
      async (result) => {
        await fill(FILLED);
        await press('food-save');
        (await expectSave()).error(new ProgressEvent('error'));
        await vi.waitFor(() => expect(find('food-form-error')).not.toBeNull());
        await click('food-cancel');
        const reload = await expectRequest('GET', LIST);
        await click('food');
        await vi.waitFor(() => expect(field('food-name').value).toBe('Banitsa'));
        const name = field('food-name');
        name.value = 'Pie';
        name.dispatchEvent(new Event('input'));

        if (result === 'works') {
          reload.flush({ foods: [{ ...BANITSA }] });
        } else {
          reload.flush(...refuse(500));
        }
        await settle();

        expect(field('food-name').value).toBe('Pie');
      },
    );

    it('should show the added food when another device changed it', async () => {
      await fill(FILLED);
      await press('food-save');
      const save = await expectSave();
      save.flush(...refuse(412));
      await click('load-changed-food');
      const id = save.request.url.split('/').at(-1);
      const changed = { ...BANITSA, id, name: 'Changed elsewhere' };
      (await expectRequest('GET', LIST)).flush({ foods: [changed] });

      await vi.waitFor(() => expect(field('food-name').value).toBe('Changed elsewhere'));
    });

    it('should send one request for a double tap', async () => {
      await fill(FILLED);
      find('food-form')?.dispatchEvent(new Event('submit'));
      find('food-form')?.dispatchEvent(new Event('submit'));

      answer(await expectSave());
      await vi.waitFor(() => expect(find('food-form')).toBeNull());
    });

    it('should say when the user has too many foods', async () => {
      await fill(FILLED);
      await press('food-save');
      (await expectSave()).flush(...refuse(422));

      await vi.waitFor(() => expect(text('food-form-error')).toContain('You have 500 foods'));
      expect(field('food-name').value).toBe('Lyutenitsa');
    });

    it('should stay on the page that was opened while it was being saved', async () => {
      await fill(FILLED);
      await press('food-save');
      const request = await expectSave();
      await harness.navigateByUrl('/progress');

      answer(request);
      await settle();

      expect(TestBed.inject(Router).url).toBe('/progress');
    });

    it('should add nothing when cancelled', async () => {
      await press('food-cancel');

      await vi.waitFor(() => expect(find('food')).not.toBeNull());
      expect(find('food-form')).toBeNull();
    });
  });

  describe('Sharing', () => {
    const openFood = async (changes: Partial<MyFood>) => {
      await open('/my-foods', [{ ...BANITSA, ...changes }]);
      await press('food');
      await vi.waitFor(() => expect(find('food-form')).not.toBeNull());
    };

    it('should be off for a new food, and say what it means', async () => {
      await open('/my-foods?food=new');
      await vi.waitFor(() => expect(find('food-form')).not.toBeNull());

      expect(field('food-shared').checked).toBe(false);
      expect(field('food-shared').labels?.[0].textContent).toBe('Share with everyone');
      const group = field('food-shared').closest('fieldset');
      const hint = document.getElementById(group?.getAttribute('aria-describedby') ?? '');
      expect(hint?.textContent).toContain('Everyone can then find and log this food');
    });

    it.each([true, false])(
      'should start as stored and save a change when it is %s',
      async (shared) => {
        await openFood({ shared });
        expect(field('food-shared').checked).toBe(shared);

        field('food-shared').click();
        await settle();
        await press('food-save');

        expect((await expectSave()).request.body).toMatchObject({ shared: !shared });
      },
    );

    it('should be another revision when only this changes after a lost answer', async () => {
      await openFood({});
      await press('food-save');
      const lost = await expectSave();
      lost.error(new ProgressEvent('error'));
      await vi.waitFor(() => expect(find('food-form-error')).not.toBeNull());

      field('food-shared').click();
      await settle();
      await press('food-save');

      const { revision } = lost.request.body as SaveMyFoodRequest;
      expect((await expectSave()).request.body).toMatchObject({ attempts: [revision] });
    });

    it('should not be offered for a corrected copy', async () => {
      await openFood({ copyOf: 'original-id' });

      expect(find('food-shared')).toBeNull();
    });

    it.each([
      [{ shared: true }, "Others can't find it anymore either."],
      [{ copyOf: 'original-id' }, 'Your search then shows the original again'],
    ])('should say what deleting a food with %j does', async (changes, expected) => {
      await openFood(changes);
      await press('delete-food');

      await vi.waitFor(() => expect(text('delete-food-text')).toContain(expected));
    });
  });

  describe('Changing', () => {
    beforeEach(async () => {
      await open('/my-foods');
      await press('food');
      await vi.waitFor(() => expect(find('food-form')).not.toBeNull());
    });

    it('should start with the food, and keep what is unknown empty', async () => {
      const names = ['name', 'calories', 'fibre', 'sugar', 'salt'];
      expect(names.map((name) => field(`food-${name}`).value)).toEqual([
        'Banitsa',
        '290.5',
        '0',
        '',
        '1.31',
      ]);
      expect([serving(0, 'name').value, serving(0, 'grams').value]).toEqual(['slice', '120']);
      expect(document.activeElement).toBe(find('my-foods-title'));

      await fill({ fibre: '' });
      await press('food-save');
      const request = await expectSave();

      expect(request.request.url).toBe('/api/my-foods/banitsa-id');
      expect(request.request.body).toMatchObject({ basedOn: 'first', fibre: null, sugar: null });
      expect(request.request.body).not.toMatchObject({ revision: 'first' });
    });

    it('should keep what was typed when another device changed the food, until asked to load it', async () => {
      await fill({ calories: '300' });
      await press('food-save');
      (await expectSave()).flush(...refuse(412));
      await vi.waitFor(() =>
        expect(text('food-form-error')).toContain('changed on another device'),
      );
      expect(field('food-calories').value).toBe('300');

      await click('load-changed-food');
      const changed = { ...BANITSA, revision: 'second', calories: 280 };
      (await expectRequest('GET', LIST)).flush({ foods: [changed] });

      await vi.waitFor(() => expect(field('food-calories').value).toBe('280'));
      expect(find('food-form-error')).toBeNull();
      await press('food-save');
      expect((await expectSave()).request.body).toMatchObject({ basedOn: 'second' });
    });

    it('should say when the food was deleted elsewhere', async () => {
      await press('food-save');
      (await expectSave()).flush(...refuse(404));

      await vi.waitFor(() => expect(text('food-form-error')).toContain('This food was deleted'));
    });

    it('should lead to the sign-in when the session has ended', async () => {
      await press('food-save');
      (await expectSave()).flush(...refuse(401));
      (await expectRequest('GET', '/api/session')).flush(...refuse(401));

      await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());
    });

    it('should delete the food after a confirmation', async () => {
      await press('delete-food');
      await vi.waitFor(() => expect(text('delete-food-text')).toContain('stays in your diary'));
      await press('delete-food-cancel');
      await vi.waitFor(() => expect(find('delete-food-text')).toBeNull());
      expect(document.activeElement).toBe(find('delete-food')?.querySelector('button'));

      await press('delete-food');
      await press('delete-food-confirm');
      const url = '/api/my-foods/banitsa-id?userId=ana-id';
      (await expectRequest('DELETE', url)).flush(...refuse(500));
      await vi.waitFor(() => expect(text('delete-food-error')).toContain('Could not delete'));
      await press('delete-food-confirm');
      (await expectRequest('DELETE', url)).flush(null);

      await vi.waitFor(() => expect(text('my-foods-status')).toBe('Deleted: Banitsa'));
      expect(find('food')).toBeNull();
      expect(find('delete-food-text')).toBeNull();
      expect(document.activeElement).toBe(find('my-foods-title'));
    });
  });

  it('should say when the food in the address does not exist', async () => {
    await open('/my-foods?food=other');

    expect(text('food-missing')).toBe('This food was deleted.');
  });
});
