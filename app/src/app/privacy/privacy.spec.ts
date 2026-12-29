import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Language } from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { AppLanguage } from '../core/app-language';
import { provideI18n } from '../core/i18n';
import { CONTACT } from './privacy';

describe('Privacy', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const find = (testId: string): HTMLElement | null =>
    (harness.fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);
  const click = (testId: string) => find(testId)?.querySelector<HTMLElement>('button, a')?.click();

  /** Opens an address of an open site. */
  async function open(url: string, contact = ''): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        provideRouter(routes, withComponentInputBinding()),
        { provide: CONTACT, useValue: contact },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    // The app does it when it starts. Without it, the router does not notice Back.
    TestBed.inject(Router).setUpLocationChangeListener();
    const page = harness.navigateByUrl(url);
    // Asked for once, because the site is open.
    (await vi.waitFor(() => http.expectOne('/api/site'))).flush({ open: true });
    if (!url.startsWith('/privacy')) {
      (await vi.waitFor(() => http.expectOne('/api/session'))).flush(
        { userId: 'ana-id', email: 'ana@example.com', consented: false },
        {},
      );
    }
    await page;
    await vi.waitFor(() =>
      expect(find(url.startsWith('/privacy') ? 'privacy' : 'consent')).not.toBeNull(),
    );
    await harness.fixture.whenStable();
  }

  it('should have every part in both languages, and the date of the last change', async () => {
    await open('/privacy');
    const expectText = async (language: Language, date: RegExp) => {
      await TestBed.inject(AppLanguage).use(language);
      await harness.fixture.whenStable();
      expect(find('privacy-changed')?.textContent).toMatch(date);
      const parts = [...(find('privacy')?.querySelectorAll('section') ?? [])];
      expect(parts).toHaveLength(9);
      for (const part of parts) {
        expect(part.querySelector('h2')?.textContent).toBeTruthy();
        expect(part.querySelectorAll('li').length).toBeGreaterThan(0);
      }
      // Transloco shows the key of a text that it does not have.
      expect(find('privacy')?.textContent).not.toContain('privacy.');
    };

    await expectText('en', /^Last changed on \d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(find('privacy-shared')?.textContent).toContain(
      'They stay after you delete your account, without a link to you.',
    );
    await expectText('bg', /^Последна промяна: \d{1,2} [а-я]+ \d{4}/);
  });

  it('should have nothing about a contact until there is an address', async () => {
    await open('/privacy');

    expect(find('privacy-contact')).toBeNull();
    expect(find('privacy')?.querySelector('a[href^="mailto:"]')).toBeNull();
  });

  it('should link the address once there is one, but not one from the address bar', async () => {
    await open('/privacy?contact=boris@example.com', 'ana@example.com');

    const link = find('privacy-contact')?.querySelector('a');
    expect(link?.textContent).toBe('ana@example.com');
    expect(link?.getAttribute('href')).toBe('mailto:ana@example.com');
  });

  it('should lead to the first page when its address was opened', async () => {
    await open('/privacy');
    const back = vi.spyOn(TestBed.inject(Location), 'back');

    click('privacy-back');

    expect(back).not.toHaveBeenCalled();
    (await vi.waitFor(() => http.expectOne('/api/session'))).flush(null, {
      status: 401,
      statusText: 'Refused',
    });
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'));
  });

  it('should lead back to the consent step, which keeps what was chosen', async () => {
    await open('/unknown?day=1');
    for (const choice of ['at-least-14', 'agree']) {
      find(choice)?.querySelector('input')?.click();
    }

    find('privacy-link')?.click();
    await vi.waitFor(() => expect(find('privacy')).not.toBeNull());
    expect(find('consent')).toBeNull();
    click('privacy-back');

    await vi.waitFor(() => expect(find('consent')).not.toBeNull());
    expect(TestBed.inject(Router).url).toBe('/unknown?day=1');
    await vi.waitFor(() => {
      const chosen = [...(find('consent')?.querySelectorAll('input:checked') ?? [])];
      expect(chosen.map(({ id }) => id)).toEqual(['at-least-14', 'agree']);
    });
  });
});
