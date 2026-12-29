import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideI18n } from '../core/i18n';
import { ProductListDownload } from './product-list-download';

const FIRST = '/api/foods/open-food-facts';

describe('ProductListDownload', () => {
  let fixture: ComponentFixture<ProductListDownload>;
  let http: HttpTestingController;
  let saved: { name: string; file: Blob }[];

  const find = <T extends HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`) as T;
  const status = () => find('open-food-facts-list-status').textContent.trim();
  const press = () => find<HTMLButtonElement>('open-food-facts-list').click();
  const expectRequest = (url: string) => vi.waitFor(() => http.expectOne({ method: 'GET', url }));

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    saved = [];
    let file: Blob;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      file = blob as Blob;
      return 'blob:list';
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push({ name: this.download, file });
    });
    fixture = TestBed.createComponent(ProductListDownload);
    await vi.waitFor(() => expect(find('open-food-facts-list')).not.toBeNull());
  });

  afterEach(() => {
    http.expectNone(FIRST);
    vi.restoreAllMocks();
  });

  it('should save all parts as one file, once for a double tap', async () => {
    press();
    press();
    const first = await expectRequest(FIRST);
    await vi.waitFor(() => expect(status()).toBe('Preparing the file…'));
    first.flush({ licence: 'ODbL', products: [{ barcode: '1' }], next: '96385074' });
    (await expectRequest(`${FIRST}?after=96385074`)).flush({
      licence: 'ODbL',
      products: [{ barcode: '2' }],
      next: null,
    });

    await vi.waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].name).toBe('open-food-facts-products.json');
    expect(JSON.parse(await saved[0].file.text())).toEqual({
      licence: 'ODbL',
      products: [{ barcode: '1' }, { barcode: '2' }],
    });
    await vi.waitFor(() => expect(status()).toBe(''));
  });

  it('should work with an earlier version of the API, which sends all at once', async () => {
    press();
    (await expectRequest(FIRST)).flush({ products: [{ barcode: '1' }] });

    await vi.waitFor(() => expect(saved).toHaveLength(1));
  });

  it('should save nothing when a part fails, and work the next time', async () => {
    press();
    (await expectRequest(FIRST)).flush({ products: [], next: '96385074' });
    (await expectRequest(`${FIRST}?after=96385074`)).flush(null, {
      status: 500,
      statusText: 'Error',
    });

    await vi.waitFor(() => expect(status()).toBe('The download did not work. Try again.'));
    expect(saved).toEqual([]);

    press();
    (await expectRequest(FIRST)).flush({ products: [], next: null });
    await vi.waitFor(() => expect(saved).toHaveLength(1));
  });
});
