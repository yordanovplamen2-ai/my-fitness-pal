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

    (await expectRequest('DELETE', '/api/account?userId=ana-id&consented=false')).flush(null);

    await vi.waitFor(() => expect(find('sign-in-problem')).not.toBeNull());
    expect(TestBed.inject(Router).url).toBe('/?signInProblem=underAge');
    expect(find('consent')).toBeNull();
  });

  it.each([
    ['POST', '/api/consent', ['at-least-14', 'agree']],
    ['DELETE', '/api/account?userId=ana-id&consented=false', ['under-14']],
  ])('should stay and say so when %s %s fails', async (method, url, choices) => {
    choices.forEach(choose);
    await submit();

    (await expectRequest(method, url)).flush(null, { status: 500, statusText: 'Server Error' });

    await vi.waitFor(() => expect(find('consent-error')).not.toBeNull());
    expect(find('consent')).not.toBeNull();
  });

  describe('Delete account', () => {
    // The dialog is a child of the body.
    const findInDialog = (testId: string) =>
      document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    const confirmDeletion = async () => {
      findInDialog('delete-account-confirm')?.querySelector('button')?.click();
      return expectRequest('DELETE', '/api/account?userId=ana-id&consented=false');
    };

    beforeEach(async () => {
      // The address that the deletion leads to.
      await harness.navigateByUrl('/');
      choose('at-least-14');
      await harness.fixture.whenStable();
      find('delete-account')?.querySelector('button')?.click();
      await vi.waitFor(() => expect(findInDialog('delete-account-text')).not.toBeNull());
    });

    it('should only name what a user without consent can have', () => {
      const text = findInDialog('delete-account-text');

      expect(text?.textContent).toContain('ana@example.com');
      expect([...(text?.querySelectorAll('li') ?? [])].map((item) => item.textContent)).toEqual([
        'Your email and Google account ID',
        'Your sign-ins on all devices',
      ]);
      expect(text?.textContent).not.toContain('shared');
    });

    it('should delete the account and open the first page', async () => {
      (await confirmDeletion()).flush(null);

      await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());
      expect(TestBed.inject(Router).url).toBe('/');
      expect(find('sign-in-problem')).toBeNull();
      expect(find('consent')).toBeNull();
      expect(findInDialog('delete-account-text')).toBeNull();
    });

    it('should stay, keep the answers and say so when it fails', async () => {
      (await confirmDeletion()).flush(null, { status: 500, statusText: 'Server Error' });

      await vi.waitFor(() => expect(findInDialog('delete-account-error')).not.toBeNull());
      expect(find('at-least-14')?.querySelector('input')?.checked).toBe(true);
    });

    it('should lock the step while deleting, also when the dialog was closed with Escape', async () => {
      const form = () => find('consent')?.querySelector('form');
      const request = await confirmDeletion();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await vi.waitFor(() => expect(findInDialog('delete-account-text')).toBeNull());
      expect(form()?.inert).toBe(true);
      request.flush(null, { status: 500, statusText: 'Server Error' });

      await vi.waitFor(() => expect(findInDialog('delete-account-error')).not.toBeNull());
      expect(form()?.inert).toBe(false);
    });

    it('should leave only one button that removes the account under 14', async () => {
      findInDialog('delete-account-cancel')?.querySelector('button')?.click();
      await vi.waitFor(() => expect(findInDialog('delete-account-text')).toBeNull());
      choose('under-14');

      await vi.waitFor(() => expect(find('delete-account')).toBeNull());
      expect(submitButton()?.textContent).toContain('Remove my account');
    });
  });
});
