import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';

describe('Consent', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const find = (testId: string): HTMLElement | null =>
    (harness.fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);
  const choose = (testId: string) => find(testId)?.querySelector('input')?.click();
  const submitButton = () => find('consent-submit')?.querySelector('button');
  const submit = async () => {
    await vi.waitFor(() => expect(submitButton()?.disabled).toBe(false));
    submitButton()?.click();
  };
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));

  beforeEach(async () => {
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
    const page = harness.navigateByUrl('/unknown');
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({
      userId: 'ana-id',
      email: 'ana@example.com',
      consented: false,
    });
    await page;
    await vi.waitFor(() => expect(find('consent')).not.toBeNull());
    // The step is in the page before its fields are complete.
    await harness.fixture.whenStable();
  });

  it('should have nothing chosen in advance', () => {
    const inputs = [...(find('consent')?.querySelectorAll('input') ?? [])];

    expect(inputs.map((input) => input.checked)).toEqual([false, false, false]);
    expect(submitButton()?.disabled).toBe(true);
  });

  it.each(['at-least-14', 'agree'])('should not continue with only %s', async (testId) => {
    choose(testId);
    await harness.fixture.whenStable();

    expect(submitButton()?.disabled).toBe(true);
  });

  it('should send the consent and open the goal wizard', async () => {
    choose('at-least-14');
    choose('agree');
    await submit();

    const request = await expectRequest('POST', '/api/consent');
    expect(request.request.body).toEqual({
      userId: 'ana-id',
      storeHealthData: true,
      atLeast14: true,
    });
    request.flush(null);

    await vi.waitFor(() => expect(find('goal-wizard')).not.toBeNull());
    expect(TestBed.inject(Router).url).toBe('/goal-wizard');
    expect(find('consent')).toBeNull();
  });

  it('should remove the account of a user under 14, without asking for consent', async () => {
    choose('under-14');
    await vi.waitFor(() => expect(find('under-14-text')).not.toBeNull());
    expect(find('agree')).toBeNull();
    await submit();

    (await expectRequest('DELETE', '/api/account?userId=ana-id')).flush(null);

    await vi.waitFor(() => expect(find('sign-in-problem')).not.toBeNull());
    expect(TestBed.inject(Router).url).toBe('/?signInProblem=underAge');
    expect(find('consent')).toBeNull();
  });

  it.each([
    ['POST', '/api/consent', ['at-least-14', 'agree']],
    ['DELETE', '/api/account?userId=ana-id', ['under-14']],
  ])('should stay and say so when %s %s fails', async (method, url, choices) => {
    choices.forEach(choose);
    await submit();

    (await expectRequest(method, url)).flush(null, { status: 500, statusText: 'Server Error' });

    await vi.waitFor(() => expect(find('consent-error')).not.toBeNull());
    expect(find('consent')).not.toBeNull();
  });
});
