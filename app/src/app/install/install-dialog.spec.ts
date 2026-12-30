import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AppLanguage } from '../core/app-language';
import { AppUpdates } from '../core/app-updates';
import { Connection } from '../core/connection';
import { provideI18n } from '../core/i18n';
import { Installation } from '../core/installation';
import { InstallDialog } from './install-dialog';
import { InstallOffer } from './install-offer';

const SAFARI = 'Version/18.6 Mobile/15E148 Safari/604.1';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 ';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 ';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K';
const CHROME = ') AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36';

describe('InstallDialog', () => {
  const offline = signal(false);
  const broken = signal(false);
  const offered = signal(false);
  let fixture: ComponentFixture<InstallDialog>;
  let main: HTMLElement;

  // The dialog is a child of the body.
  const find = (testId: string) => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const button = (testId: string) => find(testId)?.querySelector('button');
  const texts = () =>
    [...(find('install-dialog')?.querySelectorAll('p, li') ?? [])].map((element) =>
      element.textContent.trim(),
    );
  const touch = () => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));

  function useDevice(userAgent: string, more: object = {}): void {
    const properties = Object.entries({ userAgent, ...more });
    vi.stubGlobal(
      'navigator',
      Object.create(
        navigator,
        Object.fromEntries(properties.map(([name, value]) => [name, { value }])),
      ),
    );
  }

  /** Makes media queries match. */
  function useMedia(...matching: string[]): void {
    const matchMedia = window.matchMedia.bind(window);
    vi.spyOn(window, 'matchMedia').mockImplementation((media) =>
      Object.assign(matchMedia(media), { matches: matching.includes(media) }),
    );
  }

  function useAndroid(): void {
    useDevice(ANDROID + CHROME);
    useMedia('(pointer: coarse)');
  }

  function configure(): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideI18n(),
        provideRouter([
          { path: 'closed', data: { notOpen: true }, children: [] },
          { path: '**', children: [] },
        ]),
        { provide: AppUpdates, useValue: { broken, offered } },
        { provide: Connection, useValue: { offline } },
      ],
    });
  }

  /** Starts the app without a page yet. */
  async function start(): Promise<void> {
    configure();
    TestBed.inject(Installation).start();
    TestBed.inject(InstallOffer);
    await TestBed.inject(AppLanguage).use('en');
    fixture = TestBed.createComponent(InstallDialog);
    await fixture.whenStable();
  }

  async function open(url = '/'): Promise<void> {
    await start();
    await TestBed.inject(Router).navigateByUrl(url);
    await fixture.whenStable();
  }

  async function openAgain(): Promise<void> {
    fixture.destroy();
    TestBed.resetTestingModule();
    await open();
  }

  /** Lets the browser say that it can ask, as it does some time after opening. */
  async function allowAsking() {
    const prompt = vi.fn(() => Promise.resolve({ outcome: 'accepted' }));
    window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt }));
    await fixture.whenStable();
    return prompt;
  }

  const expectDialog = () => vi.waitFor(() => expect(find('install-dialog')).not.toBeNull());
  const expectClosed = () => vi.waitFor(() => expect(find('install-dialog')).toBeNull());

  beforeEach(() => {
    [offline, broken, offered].forEach((state) => state.set(false));
    localStorage.clear();
    main = document.createElement('main');
    main.tabIndex = -1;
    document.body.append(main);
  });

  afterEach(() => {
    fixture.destroy();
    main.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('should open once the browser can ask, and ask with one tap', async () => {
    useAndroid();
    await open();
    expect(find('install-dialog')).toBeNull();
    expect(localStorage).toHaveLength(0);
    const prompt = await allowAsking();
    await expectDialog();
    expect(texts()).toEqual([
      expect.stringContaining('This is a web app (PWA).'),
      expect.stringContaining("It can't see your contacts"),
      'You can also do this later in Settings.',
    ]);
    expect(button('not-now')).toBeTruthy();

    button('install-now')?.click();

    expect(prompt).toHaveBeenCalledOnce();
    await expectClosed();
    await allowAsking();
    expect(find('install-dialog')).toBeNull();
  });

  it.each(['pointerdown', 'keydown', 'click'])(
    'should wait until the app is opened again after a "%s" before the browser can ask',
    async (type) => {
      useAndroid();
      await open();
      document.body.dispatchEvent(new Event(type, { bubbles: true }));
      await allowAsking();
      expect(find('install-dialog')).toBeNull();
      expect(localStorage).toHaveLength(0);

      await openAgain();
      await allowAsking();
      await expectDialog();
    },
  );

  it('should not open on a computer, although its browser can ask', async () => {
    await open();
    await allowAsking();

    expect(find('install-dialog')).toBeNull();
  });

  it.each([
    ['Safari on an iPhone', IPHONE + SAFARI, {}],
    ['Chrome on an iPhone', `${IPHONE}CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, {}],
    [
      'Safari on an iPad',
      `${MAC}Version/18.6 Safari/605.1.15`,
      { standalone: false, maxTouchPoints: 5 },
    ],
  ])('should show the steps in %s, also after a touch', async (_, userAgent, more) => {
    useDevice(userAgent, more);
    await start();
    touch();
    await TestBed.inject(Router).navigateByUrl('/');
    await expectDialog();

    expect(texts()).toEqual([
      expect.stringContaining('This is a web app (PWA).'),
      expect.stringContaining('such as the camera.'),
      expect.stringContaining('Share'),
      expect.stringContaining('Add to Home Screen'),
      expect.stringContaining('Open as Web App'),
      'You can also do this later in Settings.',
    ]);
    expect(find('install-now')).toBeNull();
    expect(button('not-now')).toBeTruthy();
  });

  it.each([
    ['Safari', 'an app on an iPhone', `${IPHONE}Mobile/15E148`],
    ['Safari', 'Messenger on an iPhone', `${IPHONE}${SAFARI} [FBAN/MessengerForiOS;FBAV/500.0]`],
    ['Safari', 'Firefox on an iPhone', `${IPHONE}FxiOS/145.0 Mobile/15E148 Safari/604.1`],
    [
      'Safari',
      'Edge on an iPhone',
      `${IPHONE}Version/18.0 EdgiOS/143.0 Mobile/15E148 Safari/604.1`,
    ],
    ['Chrome', 'an app on Android', `${ANDROID}; wv${CHROME}`],
  ])('should name %s in %s', async (browser, _, userAgent) => {
    useDevice(userAgent);
    await open();
    await expectDialog();

    expect(texts()).toEqual([`To install the app, open this page in ${browser}.`]);
    expect(find('install-now')).toBeNull();
    expect(button('not-now')).toBeTruthy();
  });

  it.each([
    ['Firefox on Android', 'Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0'],
    ['Chrome on Android before it can ask', ANDROID + CHROME],
    ['an unknown browser on an iPhone', `${IPHONE}GSA/400.0 Mobile/15E148 Safari/604.1`],
    ['Safari on a Mac', `${MAC}Version/18.6 Safari/605.1.15`],
  ])('should not open in %s', async (_, userAgent) => {
    useDevice(userAgent);
    await open();

    expect(find('install-dialog')).toBeNull();
  });

  it('should open once, also when it is ignored', async () => {
    useDevice(IPHONE + SAFARI);
    await open();
    await expectDialog();

    await openAgain();

    expect(find('install-dialog')).toBeNull();
  });

  it.each([
    ['"Not now"', () => button('not-now')?.click()],
    [
      'Escape',
      () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', which: 27 })),
    ],
  ])('should close with %s and stay away when the browser keeps nothing', async (_, close) => {
    useDevice(IPHONE + SAFARI);
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Refused', 'SecurityError');
    });
    await open();
    await expectDialog();

    close();
    await expectClosed();
    await TestBed.inject(Router).navigateByUrl('/privacy');
    await fixture.whenStable();

    expect(find('install-dialog')).toBeNull();
  });

  it('should return the focus', async () => {
    useDevice(IPHONE + SAFARI);
    const field = document.createElement('input');
    main.append(field);
    field.focus();
    await open();
    await expectDialog();

    button('not-now')?.click();

    await expectClosed();
    expect(document.activeElement).toBe(field);
  });

  it('should not open when the app was used before the dialog had loaded', async () => {
    useDevice(IPHONE + SAFARI);
    configure();
    TestBed.inject(InstallOffer);
    await TestBed.inject(AppLanguage).use('en');
    await TestBed.inject(Router).navigateByUrl('/');
    touch();
    fixture = TestBed.createComponent(InstallDialog);
    await fixture.whenStable();

    expect(find('install-dialog')).toBeNull();
    expect(localStorage).toHaveLength(0);
  });

  it('should focus the page when nothing had the focus', async () => {
    useDevice(IPHONE + SAFARI);
    await open();
    await expectDialog();

    button('not-now')?.click();

    await vi.waitFor(() => expect(document.activeElement).toBe(main));
  });

  it('should not open in the installed app', async () => {
    useDevice(IPHONE + SAFARI);
    useMedia('(display-mode: standalone)');
    await open();

    expect(find('install-dialog')).toBeNull();
  });

  it('should close once the app is installed', async () => {
    useAndroid();
    await open();
    await allowAsking();
    await expectDialog();

    window.dispatchEvent(new Event('appinstalled'));

    await expectClosed();
  });

  it('should not open while the site is closed, but afterwards', async () => {
    useDevice(IPHONE + SAFARI);
    await open('/closed');
    expect(find('install-dialog')).toBeNull();

    await TestBed.inject(Router).navigateByUrl('/');
    await expectDialog();
  });

  it('should wait until the page is in view', async () => {
    useDevice(IPHONE + SAFARI);
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await open();
    expect(find('install-dialog')).toBeNull();
    expect(localStorage).toHaveLength(0);

    state.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await expectDialog();
  });

  it.each([
    ['offline', offline],
    ['broken', broken],
    ['a new version', offered],
  ])('should give way to the notice: %s', async (_, state) => {
    useDevice(IPHONE + SAFARI);
    state.set(true);
    await open();
    expect(find('install-dialog')).toBeNull();

    state.set(false);
    await expectDialog();
  });

  it('should not open after a notice when the app was used meanwhile', async () => {
    useDevice(IPHONE + SAFARI);
    offline.set(true);
    await open();
    touch();
    offline.set(false);
    await fixture.whenStable();

    expect(find('install-dialog')).toBeNull();
    expect(localStorage).toHaveLength(0);
  });
});
