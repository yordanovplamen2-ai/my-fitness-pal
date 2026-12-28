import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';

describe('Settings', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  // The dialog is a child of the body.
  const find = (testId: string) => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const click = async (testId: string) => {
    await vi.waitFor(() => expect(find(testId)).not.toBeNull());
    find(testId)?.querySelector('button')?.click();
  };
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));
  const expectDeletion = () => expectRequest('DELETE', '/api/account?userId=ana-id');

  async function open(session: object | null, status = 200): Promise<void> {
    const page = harness.navigateByUrl('/settings');
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush(session, { status, statusText: 'Answer' });
    await page;
  }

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
  });

  it.each([401, 500])('should open the first page when the session answers %s', async (status) => {
    await open(null, status);

    expect(TestBed.inject(Router).url).toBe('/');
    expect(find('settings')).toBeNull();
  });

  describe('Delete account', () => {
    beforeEach(async () => {
      await open({ userId: 'ana-id', email: 'ana@example.com', consented: true });
      await click('delete-account');
      await vi.waitFor(() => expect(find('delete-account-text')).not.toBeNull());
    });

    it('should say whose account is deleted, that it is permanent, and what is removed', () => {
      const text = find('delete-account-text');

      expect(text?.textContent).toContain('ana@example.com');
      expect(text?.textContent).toContain('permanent');
      expect([...(text?.querySelectorAll('li') ?? [])].map((item) => item.textContent)).toEqual([
        'Your email and Google account ID',
        'When you agreed to your data being stored',
        'Your goals, with all earlier ones',
        'Your diary, with all the food you logged',
        'Your sign-ins on all devices',
      ]);
    });

    it('should keep the account when cancelled', async () => {
      await click('delete-account-cancel');

      await vi.waitFor(() => expect(find('delete-account-text')).toBeNull());
      expect(document.activeElement).toBe(find('delete-account')?.querySelector('button'));
      http.expectNone({ method: 'DELETE' });
    });

    it('should delete the account that is shown, and open the first page', async () => {
      await click('delete-account-confirm');
      (await expectDeletion()).flush(null);

      await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());
      expect(TestBed.inject(Router).url).toBe('/');
      expect(find('delete-account-text')).toBeNull();
    });

    it.each([409, 500])('should stay and say so when the API answers %s', async (status) => {
      await click('delete-account-confirm');
      (await expectDeletion()).flush(null, { status, statusText: 'Refused' });

      await vi.waitFor(() => expect(find('delete-account-error')).not.toBeNull());
      expect(find('settings')).not.toBeNull();
    });

    it('should say that it failed when the dialog was closed with Escape meanwhile', async () => {
      await click('delete-account-confirm');
      const request = await expectDeletion();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await vi.waitFor(() => expect(find('delete-account-text')).toBeNull());
      request.flush(null, { status: 500, statusText: 'Refused' });

      await vi.waitFor(() => expect(find('delete-account-error')).not.toBeNull());
    });
  });
});
