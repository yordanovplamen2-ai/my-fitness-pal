import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { Consent } from './consent/consent';
import { provideI18n } from './core/i18n';
import { NotFound } from './not-found/not-found';
import { NotOpen } from './not-open/not-open';
import { Today } from './today/today';
import { Welcome } from './welcome/welcome';

describe('routes', () => {
  let http: HttpTestingController;

  const answerSession = async (body: object | null, status = 200) =>
    (await vi.waitFor(() => http.expectOne('/api/session'))).flush(body, {
      status,
      statusText: 'Answer',
    });
  const siteRequest = () => vi.waitFor(() => http.expectOne('/api/site'));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        provideRouter(routes, withComponentInputBinding()),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it.each(['/', '/privacy', '/unknown'])(
    'should show the "not open yet" page at %s when closed',
    async (url) => {
      const harness = await RouterTestingHarness.create();
      const page = harness.navigateByUrl(url);
      (await siteRequest()).flush({ open: false });

      expect(await page).toBeInstanceOf(NotOpen);
    },
  );

  it('should open later at the same address, when the visitor returns and the site is open', async () => {
    const harness = await RouterTestingHarness.create();
    const page = harness.navigateByUrl('/privacy');
    (await siteRequest()).flush({ open: false });
    expect(await page).toBeInstanceOf(NotOpen);

    document.dispatchEvent(new Event('visibilitychange'));
    (await siteRequest()).flush({ open: true });

    await vi.waitFor(() =>
      expect(harness.routeNativeElement?.querySelector('[data-testid="privacy"]')).toBeTruthy(),
    );
  });

  it('should show the first page when the site is open', async () => {
    const harness = await RouterTestingHarness.create();
    const page = harness.navigateByUrl('/');
    (await siteRequest()).flush({ open: true });
    await answerSession(null, 401);

    expect(await page).toBeInstanceOf(Welcome);
  });

  it.each([
    [false, Consent],
    [true, Today],
  ])('should show the right page when consent is %s', async (consented, component) => {
    const harness = await RouterTestingHarness.create();
    const page = harness.navigateByUrl('/');
    (await siteRequest()).flush({ open: true });
    await answerSession({ email: 'ana@example.com', consented });

    expect(await page).toBeInstanceOf(component);
  });

  it.each([
    ['not open', false, null, false],
    ['the consent step', true, { email: 'ana@example.com', consented: false }, false],
    ['the first page of a visitor', true, null, true],
    ['Today', true, { email: 'ana@example.com', consented: true }, true],
  ])('should know where to offer to install the app: %s', async (_, siteOpen, session, offers) => {
    const harness = await RouterTestingHarness.create();
    const page = harness.navigateByUrl('/');
    (await siteRequest()).flush({ open: siteOpen });
    if (siteOpen) {
      await answerSession(session, session ? 200 : 401);
    }
    await page;

    await vi.waitFor(() => expect(harness.routeNativeElement?.querySelector('h1')).toBeTruthy());
    const card = harness.routeNativeElement?.querySelector('app-install-card');
    expect(!!card).toBe(offers);
  });

  it('should open the page of a signed-in user after trying again', async () => {
    const harness = await RouterTestingHarness.create();
    const page = harness.navigateByUrl('/');
    (await siteRequest()).flush({ open: true });
    await answerSession(null, 500);
    expect(await page).toBeInstanceOf(Welcome);
    await vi.waitFor(() =>
      expect(harness.routeNativeElement?.querySelector('[data-testid="try-again"]')).toBeTruthy(),
    );

    harness.routeNativeElement
      ?.querySelector<HTMLElement>('[data-testid="try-again"] button')
      ?.click();
    await answerSession({ email: 'ana@example.com', consented: true });

    await vi.waitFor(() =>
      expect(harness.fixture.nativeElement).toHaveProperty(
        'textContent',
        expect.stringContaining('Breakfast'),
      ),
    );
  });

  it('should show the "page not found" page at an unknown address', async () => {
    const harness = await RouterTestingHarness.create();
    const page = harness.navigateByUrl('/unknown');
    (await siteRequest()).flush({ open: true });
    await answerSession(null, 401);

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
    await answerSession(null, 500);
    expect(await page).toBeInstanceOf(Welcome);

    const nextPage = harness.navigateByUrl('/unknown');
    (await siteRequest()).flush({ open: false });
    expect(await nextPage).toBeInstanceOf(NotOpen);
  });
});
