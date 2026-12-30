import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { Connection } from './core/connection';
import { provideI18n } from './core/i18n';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let http: HttpTestingController;

  const find = (testId: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);
  // The menu is a child of the body, and PrimeNG has its own attribute for tests.
  const menuItems = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const menuItem = (id: string) =>
    document.querySelector<HTMLElement>(`a[data-automationid="${id}"]`);

  async function open(session: object | null): Promise<void> {
    fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    http
      .expectOne('/api/session')
      .flush(session, session ? {} : { status: 401, statusText: 'Refused' });
    await fixture.whenStable();
  }

  async function openMenu(): Promise<void> {
    await vi.waitFor(() => expect(find('menu')).not.toBeNull());
    find('menu')?.click();
    await vi.waitFor(() => expect(menuItem('sign-out')).not.toBeNull());
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        provideRouter([{ path: '**', children: [] }]),
      ],
    });
    await TestBed.compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('should have a menu and a bottom bar for a user', async () => {
    await TestBed.inject(Router).navigateByUrl('/');
    await open({ email: 'ana@example.com', consented: true });
    await openMenu();

    expect(menuItems().map((item) => item.textContent.trim())).toEqual([
      'My foods',
      'Goals',
      'Settings',
      'Privacy',
      'Sign out',
    ]);
    expect(menuItem('goals-link')?.getAttribute('href')).toBe('/goals');
    expect(menuItem('settings-link')?.getAttribute('href')).toBe('/settings');
    expect(menuItem('privacy-link')?.getAttribute('href')).toBe('/privacy');
    const links = [...(find('bottom-bar')?.querySelectorAll('a') ?? [])];
    expect(
      links.map((link) => [
        link.getAttribute('aria-label') ?? link.textContent.trim(),
        link.getAttribute('href'),
      ]),
    ).toEqual([
      ['Today', '/'],
      ['Progress', '/progress'],
    ]);
    expect(links.every((link) => link.querySelector('svg'))).toBe(true);
    expect(find('log-open')?.getAttribute('aria-label')).toBe('Log food');
    expect(links[0].getAttribute('aria-current')).toBe('page');
  });

  it('should open a drawer with the ways to log food with "+"', async () => {
    await open({ email: 'ana@example.com', consented: true });
    await vi.waitFor(() => expect(find('log-open')).not.toBeNull());
    const option = () => document.querySelector<HTMLElement>('[data-testid="search-foods"]');
    expect(option()).toBeNull();

    find('log-open')?.click();
    await vi.waitFor(() => expect(option()).not.toBeNull());
    expect(option()?.textContent.trim()).toBe('Search foods');
    expect(option()?.getAttribute('href')).toBe('/log');
    expect(find('log-open')?.getAttribute('aria-expanded')).toBe('true');
    await vi.waitFor(() => expect(document.activeElement).toBe(option()));

    option()?.click();
    await vi.waitFor(() => expect(option()).toBeNull());
    expect(document.activeElement).toBe(find('log-open'));
    expect(find('log-open')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('should keep the selected day with "+", and lead back to today', async () => {
    await TestBed.inject(Router).navigateByUrl('/log?day=2026-12-20');
    await open({ email: 'ana@example.com', consented: true });
    await vi.waitFor(() => expect(find('log-open')).not.toBeNull());

    find('log-open')?.click();

    const option = () => document.querySelector('[data-testid="search-foods"]');
    await vi.waitFor(() => expect(option()?.getAttribute('href')).toBe('/log?day=2026-12-20'));
    const describeIt = document.querySelector('[data-testid="describe-it"]');
    expect(describeIt?.getAttribute('href')).toBe('/describe?day=2026-12-20');
    expect(document.getElementById('describe-hint')?.textContent).toContain('microphone');
    expect(find('today-link')?.getAttribute('href')).toBe('/');
  });

  it('should return the focus to "+" when the drawer is closed with Escape', async () => {
    await open({ email: 'ana@example.com', consented: true });
    await vi.waitFor(() => expect(find('log-open')).not.toBeNull());
    find('log-open')?.click();
    const option = () => document.querySelector('[data-testid="search-foods"]');
    await vi.waitFor(() => expect(document.activeElement).toBe(option()));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', which: 27 }));

    await vi.waitFor(() => expect(option()).toBeNull());
    expect(document.activeElement).toBe(find('log-open'));
  });

  it('should only let a user without consent read about privacy and sign out', async () => {
    await open({ email: 'ana@example.com', consented: false });
    await openMenu();

    expect(menuItems().map((item) => item.textContent.trim())).toEqual(['Privacy', 'Sign out']);
    expect(find('bottom-bar')).toBeNull();
  });

  it('should not stay empty when the session takes long', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(find('app-name')).toBeNull();
    vi.advanceTimersByTime(5000);
    vi.useRealTimers();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(find('app-name')).not.toBeNull();
    });
  });

  it.each(['/', '/log'])(
    'should find out who is signed in once the connection is back, and stay at %s',
    async (url) => {
      const connection = TestBed.inject(Connection);
      const router = TestBed.inject(Router);
      connection.note(false);
      await router.navigateByUrl(url);
      fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      http.expectOne('/api/session').error(new ProgressEvent('error'));
      await vi.waitFor(() => expect(find('offline')).not.toBeNull());

      connection.note(true);
      (await vi.waitFor(() => http.expectOne('/api/session'))).flush({
        email: 'ana@example.com',
        consented: true,
      });

      await vi.waitFor(() => expect(find('bottom-bar')).not.toBeNull());
      expect(find('offline')).toBeNull();
      expect(router.url).toBe(url);
    },
  );

  it.each([
    ['after', '/log'],
    ['before', '/privacy'],
  ])(
    'should offer to install the app and block the page behind, with the user known %s the page',
    async (order, url) => {
      const userAgent = { value: 'iPhone Version/18.6 Safari/604.1' };
      const language = { value: 'en' };
      vi.stubGlobal('navigator', Object.create(navigator, { userAgent, language }));
      const navigate = () => TestBed.inject(Router).navigateByUrl(url);
      if (order === 'after') {
        await navigate();
      }
      await open({ email: 'ana@example.com', consented: false });
      if (order === 'before') {
        await navigate();
      }

      const dialog = () => document.querySelector('[data-testid="install-dialog"]');
      const main = () => (fixture.nativeElement as HTMLElement).querySelector('main');
      await vi.waitFor(() => expect(dialog()).not.toBeNull());
      expect(main()?.hasAttribute('inert')).toBe(true);

      document.querySelector<HTMLElement>('[data-testid="not-now"] button')?.click();
      await vi.waitFor(() => expect(dialog()).toBeNull());
      expect(main()?.hasAttribute('inert')).toBe(false);
      expect(document.activeElement).toBe(main());
    },
  );

  it('should have no menu and no bottom bar for a visitor', async () => {
    await open(null);

    expect(find('app-name')).not.toBeNull();
    expect(find('menu')).toBeNull();
    expect(find('bottom-bar')).toBeNull();
  });

  describe('Sign out', () => {
    beforeEach(async () => {
      await open({ email: 'ana@example.com', consented: true });
      await openMenu();
      menuItem('sign-out')?.click();
    });

    it('should sign out', async () => {
      http.expectOne({ method: 'DELETE', url: '/api/session' }).flush(null);

      await vi.waitFor(() => expect(find('menu')).toBeNull());
      expect(find('sign-out-error')).toBeNull();
    });

    it('should stay signed in and say so when it fails', async () => {
      http
        .expectOne({ method: 'DELETE', url: '/api/session' })
        .flush(null, { status: 500, statusText: 'Server Error' });

      await vi.waitFor(() => expect(find('sign-out-error')).not.toBeNull());
      expect(find('menu')).not.toBeNull();
    });
  });
});
