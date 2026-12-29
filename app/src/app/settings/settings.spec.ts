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

  describe('Preselect the meal', () => {
    const toggle = () => find('preselect-meal')?.querySelector('input') as HTMLInputElement;
    const expectSave = (preselectMeal: boolean) =>
      vi.waitFor(() => {
        const request = http.expectOne({ method: 'PUT', url: '/api/settings' });
        expect(request.request.body).toEqual({ userId: 'ana-id', preselectMeal });
        return request;
      });
    const answer = (preselectMeal: boolean) => ({
      userId: 'ana-id',
      email: 'ana@example.com',
      consented: true,
      preselectMeal,
    });
    const openSwitch = async (stored: boolean) => {
      await open(answer(stored));
      await vi.waitFor(() => expect(toggle().checked).toBe(stored));
    };
    const lose = { status: 500, statusText: 'Failed' };

    it.each([true, false])('should be a labelled switch that shows %s', async (stored) => {
      await openSwitch(stored);

      expect(toggle().getAttribute('role')).toBe('switch');
      expect(toggle().labels?.[0].textContent).toContain('time of day');
    });

    it('should save a change', async () => {
      await openSwitch(true);
      toggle().click();
      (await expectSave(false)).flush(null);
      await harness.fixture.whenStable();

      expect(toggle().checked).toBe(false);
      expect(find('preselect-meal-error')).toBeNull();
    });

    it('should go back and say so when it was not stored, and try again', async () => {
      await openSwitch(true);
      toggle().click();
      const request = await expectSave(false);
      await harness.fixture.whenStable();
      request.flush(null, lose);
      (await expectRequest('GET', '/api/session')).flush(answer(true));

      await vi.waitFor(() => expect(find('preselect-meal-error')).not.toBeNull());
      await vi.waitFor(() => expect(toggle().checked).toBe(true));

      toggle().click();
      (await expectSave(false)).flush(null);
      await vi.waitFor(() => expect(find('preselect-meal-error')).toBeNull());
      expect(toggle().checked).toBe(false);
    });

    it('should show what is stored when only the answer was lost', async () => {
      await openSwitch(true);
      toggle().click();
      (await expectSave(false)).error(new ProgressEvent('error'));
      (await expectRequest('GET', '/api/session')).flush(answer(false));
      await harness.fixture.whenStable();

      expect(toggle().checked).toBe(false);
      expect(find('preselect-meal-error')).toBeNull();
    });

    it('should store the last of several quick changes', async () => {
      await openSwitch(true);
      toggle().click();
      const first = await expectSave(false);
      await harness.fixture.whenStable();
      toggle().click();
      await harness.fixture.whenStable();
      http.expectNone('/api/settings');

      first.flush(null);
      (await expectSave(true)).flush(null);
      await harness.fixture.whenStable();

      expect(toggle().checked).toBe(true);
    });

    it('should say so when it is not known what was stored after quick changes', async () => {
      await openSwitch(true);
      toggle().click();
      const request = await expectSave(false);
      await harness.fixture.whenStable();
      toggle().click();
      request.error(new ProgressEvent('error'));
      (await expectRequest('GET', '/api/session')).error(new ProgressEvent('error'));

      await vi.waitFor(() => expect(find('preselect-meal-error')).not.toBeNull());
      expect(toggle().checked).toBe(true);
    });

    it('should lead to the sign-in when the session has ended', async () => {
      await openSwitch(true);
      toggle().click();
      (await expectSave(false)).flush(null, { status: 401, statusText: 'Refused' });
      for (let i = 0; i < 2; i++) {
        (await expectRequest('GET', '/api/session')).flush(null, {
          status: 401,
          statusText: 'Refused',
        });
      }

      await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());
    });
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
        'Your goals, with all earlier ones, and which offer of new goals you dismissed',
        'What you entered to calculate your goals, such as your sex, age, height and activity',
        'Your diary, with all the food you logged',
        'Your weights and your target weight',
        'The foods you added and did not share, with your corrected copies',
        'Your saved meals',
        'Your settings',
        'How often you looked something up in other food databases within an hour',
        'Your sign-ins on all devices',
      ]);
      expect(text?.textContent).toContain('Foods that you shared with everyone stay for others');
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
