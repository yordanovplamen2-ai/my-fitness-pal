import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type {
  Entry,
  FindBarcodeResponse,
  FoundFood,
  SaveEntryRequest,
  SaveMyFoodRequest,
} from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { AppUpdates } from '../core/app-updates';
import { provideI18n } from '../core/i18n';
import { BarcodeCamera, CameraError } from './barcode-camera';

const URL = '/api/foods/find-barcode';
const BARCODE = '3800123456787';
const LYUTENITSA: FoundFood = {
  id: 'lyutenitsa-id',
  addedBy: 'other',
  barcode: BARCODE,
  fromOpenFoodFacts: false,
  name: 'Lyutenitsa',
  calories: 80,
  protein: 2,
  carbs: 12,
  fat: 2.5,
  fibre: null,
  sugar: null,
  saturatedFat: null,
  salt: null,
  servings: [],
};

const KNOWN: FindBarcodeResponse = { food: LYUTENITSA, incomplete: null, lookupFailed: false };
const UNKNOWN: FindBarcodeResponse = { food: null, incomplete: null, lookupFailed: false };

/** A scan that the page started. */
interface Scan {
  readonly signal: AbortSignal;
  readonly started: () => void;
  readonly read: (barcode: string) => void;
  readonly fail: (error: unknown) => void;
}

describe('ScanBarcode', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let scans: Scan[];

  // The dialog is a child of the body.
  const find = (testId: string) => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const text = (testId: string) => find(testId)?.textContent.replace(/\s+/g, ' ').trim();
  const settle = () => harness.fixture.whenStable();
  const show = (testId: string) => vi.waitFor(() => expect(find(testId)).not.toBeNull());
  const click = (testId: string) => {
    const target = find(testId);
    (target?.querySelector('button') ?? target)?.click();
  };
  const type = async (id: string, value: string) => {
    const field = document.getElementById(id) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await settle();
  };
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));
  const expectSave = (path: RegExp) =>
    vi.waitFor(() => http.expectOne(({ method, url }) => method === 'PUT' && path.test(url)));
  const refuse = (status: number) => [null, { status, statusText: 'Refused' }] as const;
  const expectLookup = async (barcode: string) => {
    const request = await expectRequest('POST', URL);
    expect(request.request.body).toEqual({ barcode });
    return request;
  };
  const setHidden = async (hidden: boolean) => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
  };
  const fillForm = async () => {
    await show('food-form');
    const values = { name: 'Lyutenitsa', calories: '80', protein: '2', carbs: '12', fat: '2.5' };
    for (const [name, value] of Object.entries(values)) {
      await type(`food-${name}`, value);
    }
  };

  beforeEach(async () => {
    scans = [];
    const camera: BarcodeCamera = {
      scan: (_, signal, started) =>
        new Promise((read, fail) => scans.push({ signal, started, read, fail })),
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        provideRouter(routes, withComponentInputBinding()),
        { provide: BarcodeCamera, useValue: camera },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    const opened = harness.navigateByUrl('/scan');
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({
      userId: 'ana-id',
      email: 'ana@example.com',
      consented: true,
    });
    await opened;
    await vi.waitFor(() => expect(scans).toHaveLength(1));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    http.expectNone(URL);
  });

  it('should open a known product, ready to log', async () => {
    scans[0].started();
    await settle();
    expect(text('camera-status')).toContain('Hold the barcode in front of the camera');

    scans[0].read(BARCODE);
    const request = await expectLookup(BARCODE);
    await settle();
    expect(find('scan-status')?.closest('[role="status"]')).not.toBeNull();
    expect(text('scan-status')).toBe(
      `Barcode read: ${BARCODE}. Looking for the product. This can take a few seconds.`,
    );
    expect(find('camera')).toBeNull();
    request.flush(KNOWN);

    await show('entry-dialog');
    expect(text('amount-calories')).toBe('80 kcal');
    expect(text('scan-status')).toBe(`Barcode ${BARCODE}: Lyutenitsa`);
    find('meal-lunch')?.querySelector('input')?.click();
    await settle();
    click('entry-submit');
    const save = await expectSave(/entries/);
    expect(save.request.body as SaveEntryRequest).toMatchObject({
      foodId: 'lyutenitsa-id',
      meal: 'lunch',
      amount: 100,
      serving: null,
    });
    const { name, ...nutrients } = LYUTENITSA;
    const entry: Entry = {
      id: 'entry-id',
      meal: 'lunch',
      foodId: LYUTENITSA.id,
      savedMealId: null,
      isSavedMeal: false,
      whole: null,
      name,
      amount: 100,
      serving: null,
      grams: 100,
      servings: [],
      nutrients,
    };
    save.flush(entry);
    await vi.waitFor(() => expect(text('notice')).toContain('Added to Lunch: Lyutenitsa, 80 kcal'));
    expect(find('scan-status')).toBeNull();
    expect(scans).toHaveLength(1);
  });

  it('should open the form for an unknown barcode, shared unless the user unticks it', async () => {
    scans[0].read(BARCODE);
    (await expectLookup(BARCODE)).flush(UNKNOWN);

    await fillForm();
    expect(TestBed.inject(Router).url).toBe('/scan?adding=true');
    expect(text('scan-title')).toBe('Add a product');
    expect(document.activeElement).toBe(find('scan-title'));
    expect(text('food-barcode')).toBe(`Barcode: ${BARCODE}`);
    expect(find('food-shared')?.querySelector('input')?.checked).toBe(true);
    expect(text('food-form')).toContain('Everyone can then find and log this food');

    click('food-save');
    const save = await expectSave(/my-foods/);
    const body = save.request.body as SaveMyFoodRequest;
    expect(body).toMatchObject({ barcode: BARCODE, shared: true, copyOf: null });
    save.flush({
      ...LYUTENITSA,
      id: 'new-id',
      revision: body.revision,
      shared: true,
      copyOf: null,
    });

    await show('entry-dialog');
    expect(find('food-form')).toBeNull();
    expect(text('amount-calories')).toBe('80 kcal');
  });

  it('should keep what was typed when another user shared the product first', async () => {
    scans[0].read(BARCODE);
    (await expectLookup(BARCODE)).flush(UNKNOWN);
    await fillForm();
    click('food-save');
    const first = await expectSave(/my-foods/);
    first.flush(...refuse(423));

    await vi.waitFor(() => expect(text('food-form-error')).toContain('already shared'));
    expect((document.getElementById('food-name') as HTMLInputElement).value).toBe('Lyutenitsa');
    click('save-for-me');
    const second = await expectSave(/my-foods/);
    expect(second.request.url).toBe(first.request.url);
    expect(second.request.body).toMatchObject({ barcode: BARCODE, shared: false });
    second.flush(...refuse(423));

    await show('use-shared');
    click('use-shared');
    (await expectLookup(BARCODE)).flush(KNOWN);
    await show('entry-dialog');
  });

  it('should start the form with what Open Food Facts knows', async () => {
    const [protein, salt] = [14.5, 3];
    const unknown = { calories: null, carbs: null, fat: null, fibre: null, sugar: null };
    scans[0].read(BARCODE);
    (await expectLookup(BARCODE)).flush({
      ...UNKNOWN,
      incomplete: {
        name: 'Sirene',
        nutrients: { ...unknown, protein, saturatedFat: null, salt },
        servings: [{ name: 'slice', grams: 50 }],
      },
    } satisfies FindBarcodeResponse);
    await show('food-form');

    const value = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
    expect(text('scan-status')).toContain('Open Food Facts knows barcode');
    expect(find('open-food-facts')?.querySelector('a')?.href).toBe(
      `https://world.openfoodfacts.org/product/${BARCODE}`,
    );
    expect(value('food-name')).toBe('Sirene');
    expect(value('food-protein')).toBe('14.5');
    expect(value('food-salt')).toBe('3');
    expect(value('food-calories')).toBe('');
    expect(value('food-fibre')).toBe('');
    expect(text('shared-licence')).toContain('Open Database License');

    for (const [name, typed] of Object.entries({ calories: '270', carbs: '2', fat: '22' })) {
      await type(`food-${name}`, typed);
    }
    click('food-save');
    expect((await expectSave(/my-foods/)).request.body).toMatchObject({
      name: 'Sirene',
      calories: 270,
      fibre: null,
      salt: 3,
      servings: [{ name: 'slice', grams: 50 }],
      barcode: BARCODE,
      shared: true,
      fromOpenFoodFacts: true,
    });
  });

  it('should open the empty form when Open Food Facts did not answer', async () => {
    scans[0].read(BARCODE);
    (await expectLookup(BARCODE)).flush({ ...UNKNOWN, lookupFailed: true });
    await show('food-form');

    expect(text('scan-status')).toContain("Open Food Facts can't be asked right now");
    expect(text('food-barcode')).toBe(`Barcode: ${BARCODE}`);
    expect(find('open-food-facts')).toBeNull();
    expect(find('shared-licence')).toBeNull();
  });

  it('should credit Open Food Facts for a product from there, also when correcting it', async () => {
    expect(text('open-food-facts')).toBe(
      'This app has products from Open Food Facts, which are made available here under the Open Database License (ODbL).',
    );
    scans[0].read(BARCODE);
    const food = { ...LYUTENITSA, addedBy: null, fromOpenFoodFacts: true };
    (await expectLookup(BARCODE)).flush({ ...KNOWN, food });
    await show('entry-dialog');

    const credit = document.querySelector('app-entry-dialog [data-testid="open-food-facts"] a');
    expect((credit as HTMLAnchorElement).href).toContain(`/product/${BARCODE}`);
    click('correct-food');
    await show('food-form');
    expect(find('open-food-facts')).not.toBeNull();
    click('food-save');
    expect((await expectSave(/my-foods/)).request.body).toMatchObject({
      copyOf: LYUTENITSA.id,
      fromOpenFoodFacts: true,
    });
  });

  it("should not offer to share a product with a shop's own barcode", async () => {
    scans[0].read('20123451');
    (await expectLookup('20123451')).flush(UNKNOWN);
    await fillForm();

    expect(find('food-shared')).toBeNull();
    expect(text('shop-barcode')).toContain("can't be shared");
    click('food-save');
    expect((await expectSave(/my-foods/)).request.body).toMatchObject({
      barcode: '20123451',
      shared: false,
    });
  });

  it('should start a corrected copy with the barcode of the original', async () => {
    scans[0].read(BARCODE);
    (await expectLookup(BARCODE)).flush(KNOWN);
    await show('correct-food');
    click('correct-food');

    await show('food-form');
    expect(text('scan-title')).toBe('Correct a food');
    expect(find('food-shared')).toBeNull();
    click('food-save');
    expect((await expectSave(/my-foods/)).request.body).toMatchObject({
      barcode: BARCODE,
      copyOf: LYUTENITSA.id,
      shared: false,
    });
  });

  it.each([
    ['denied', 'may not use the camera'],
    ['missing', 'No camera was found'],
    ['busy', "can't be used right now"],
    ['failed', 'does not work here'],
    ['decoder', 'could not be loaded'],
  ] as const)('should explain a camera that is %s, and let the user type', async (problem, why) => {
    scans[0].fail(new CameraError(problem));

    await vi.waitFor(() => expect(text('camera-problem')).toContain(why));
    expect(text('camera-problem')).toContain('the barcode below');
    expect(TestBed.inject(AppUpdates).broken()).toBe(problem === 'decoder');
    click('camera-button');
    await vi.waitFor(() => expect(scans).toHaveLength(2));
    scans[1].started();
    expect(TestBed.inject(AppUpdates).broken()).toBe(false);
    await type('typed-barcode', ' 036000 291452 ');
    click('find-barcode');
    (await expectLookup('0036000291452')).flush(UNKNOWN);
    await show('food-form');
    expect(scans[1].signal.aborted).toBe(true);
  });

  it.each([
    ['380012345678', 'Check the digits'],
    ['3800123456788', 'Check the digits'],
    ['12345', 'has 8, 12 or 13 digits'],
    ['', 'has 8, 12 or 13 digits'],
  ])('should refuse %j as a typed barcode', async (typed, why) => {
    await type('typed-barcode', typed);
    click('find-barcode');
    await settle();

    expect(text('typed-problem')).toContain(why);
    expect(find('typed-barcode')?.getAttribute('aria-invalid')).toBe('true');
    http.expectNone(URL);
  });

  it('should turn the camera off with Escape, its button and on leaving', async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle();
    expect(scans[0].signal.aborted).toBe(true);

    click('start-camera');
    await vi.waitFor(() => expect(scans).toHaveLength(2));
    click('camera-button');
    await settle();
    expect(scans[1].signal.aborted).toBe(true);

    click('start-camera');
    await vi.waitFor(() => expect(scans).toHaveLength(3));
    expect(scans[2].signal.aborted).toBe(false);
    harness.fixture.destroy();
    expect(scans[2].signal.aborted).toBe(true);
  });

  it('should turn the camera off while the page is hidden', async () => {
    await setHidden(true);
    expect(scans[0].signal.aborted).toBe(true);
    expect(scans).toHaveLength(1);
    // The user allowed the camera too late.
    scans[0].read(BARCODE);
    await settle();
    http.expectNone(URL);

    await setHidden(false);

    expect(scans).toHaveLength(2);
    expect(scans[1].signal.aborted).toBe(false);
  });

  it('should say when it could not look for the barcode, and try again', async () => {
    scans[0].read(BARCODE);
    (await expectLookup(BARCODE)).flush(...refuse(500));
    await show('scan-error');
    expect(text('scan-error')).toContain(`Could not look for barcode ${BARCODE}`);

    click('try-again');

    (await expectLookup(BARCODE)).flush(KNOWN);
    await show('entry-dialog');
  });

  it('should ignore a late answer when the camera is on again', async () => {
    scans[0].read(BARCODE);
    const late = await expectLookup(BARCODE);
    click('start-camera');
    await vi.waitFor(() => expect(scans).toHaveLength(2));

    late.flush(KNOWN);
    await settle();

    expect(find('entry-dialog')).toBeNull();
    expect(scans[1].signal.aborted).toBe(false);
  });

  it('should ignore a late answer after another barcode was typed', async () => {
    scans[0].read(BARCODE);
    const late = await expectLookup(BARCODE);
    await type('typed-barcode', '96385074');
    click('find-barcode');
    const current = await expectLookup('96385074');

    late.flush(KNOWN);
    await settle();
    expect(find('entry-dialog')).toBeNull();

    current.flush(UNKNOWN);
    await show('food-form');
    expect(text('food-barcode')).toBe('Barcode: 96385074');
  });
});
