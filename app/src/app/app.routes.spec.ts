import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { provideI18n } from './core/i18n';
import { NotFound } from './not-found/not-found';
import { NotOpen } from './not-open/not-open';
import { Welcome } from './welcome/welcome';

describe('routes', () => {
  let http: HttpTestingController;

  const siteRequest = () => vi.waitFor(() => http.expectOne('/api/site'));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        provideRouter(routes),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it.each(['/', '/unknown'])(
    'should show the "not open yet" page at %s when closed',
    async (url) => {
      const harness = await RouterTestingHarness.create();
      const page = harness.navigateByUrl(url);
      (await siteRequest()).flush({ open: false });

      expect(await page).toBeInstanceOf(NotOpen);
    },
  );

  it('should show the first page when the site is open', async () => {
    const harness = await RouterTestingHarness.create();
    const page = harness.navigateByUrl('/');
    (await siteRequest()).flush({ open: true });

    expect(await page).toBeInstanceOf(Welcome);
  });

  it('should show the "page not found" page at an unknown address', async () => {
    const harness = await RouterTestingHarness.create();
    const page = harness.navigateByUrl('/unknown');
    (await siteRequest()).flush({ open: true });

    expect(await page).toBeInstanceOf(NotFound);
    await vi.waitFor(() => {
      const link = harness.routeNativeElement?.querySelector('[data-testid="not-found-link"]');
      expect(link?.getAttribute('href')).toBe('/');
    });
  });

  it('should show the first page when the API fails, and ask again on the next page', async () => {
    const harness = await RouterTestingHarness.create();
    const page = harness.navigateByUrl('/');
    (await siteRequest()).flush(null, { status: 500, statusText: 'Server Error' });
    expect(await page).toBeInstanceOf(Welcome);

    const nextPage = harness.navigateByUrl('/unknown');
    (await siteRequest()).flush({ open: false });
    expect(await nextPage).toBeInstanceOf(NotOpen);
  });
});
