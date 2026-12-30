import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { AppUpdates } from '../core/app-updates';
import { Connection } from '../core/connection';
import { provideI18n } from '../core/i18n';
import { Installation } from '../core/installation';
import { InstallCard } from './install-card';

const SAFARI = 'Version/18.6 Mobile/15E148 Safari/604.1';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 ';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 ';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K';
const CHROME = ') AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36';

describe('InstallCard', () => {
  const offline = signal(false);
  const broken = signal(false);
  const offered = signal(false);
  let fixture: ComponentFixture<InstallCard>;
  let main: HTMLElement;

  const find = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const button = (testId: string) => {
    const element = find(testId);
    return element?.querySelector('button') ?? element;
  };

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

  async function open(): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideI18n(),
        { provide: AppUpdates, useValue: { broken, offered } },
        { provide: Connection, useValue: { offline } },
      ],
    });
    TestBed.inject(Installation).start();
    fixture = TestBed.createComponent(InstallCard);
    main.append(fixture.nativeElement as HTMLElement);
    await fixture.whenStable();
  }

  /** Lets the browser say that it can ask, as it does some time after opening. */
  async function allowAsking(outcome = 'accepted') {
    const prompt = vi.fn(() => Promise.resolve({ outcome }));
    window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt }));
    await fixture.whenStable();
    return prompt;
  }

  const expectCard = () => vi.waitFor(() => expect(find('install-card')).not.toBeNull());

  beforeEach(() => {
    [offline, broken, offered].forEach((state) => state.set(false));
    localStorage.clear();
    main = document.createElement('main');
    main.tabIndex = -1;
    document.body.append(main);
  });

  afterEach(() => {
    main.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('should appear once the browser can ask, and ask with one tap', async () => {
    useDevice(ANDROID + CHROME);
    useMedia('(pointer: coarse)');
    await open();
    expect(find('install-card')).toBeNull();
    const prompt = await allowAsking();
    await expectCard();

    button('install-now')?.focus();
    button('install-now')?.click();

    expect(prompt).toHaveBeenCalledOnce();
    await fixture.whenStable();
    expect(find('install-card')).toBeNull();
    expect(document.activeElement).toBe(main);
    expect(localStorage).toHaveLength(0);
  });

  it('should not come back after a "no" to the question of the browser', async () => {
    useDevice(ANDROID + CHROME);
    useMedia('(pointer: coarse)');
    await open();
    await allowAsking('dismissed');
    await expectCard();

    button('install-now')?.click();
    await vi.waitFor(() => expect(localStorage).toHaveLength(1));
    await allowAsking();

    expect(find('install-card')).toBeNull();
  });

  it('should not appear on a computer, although its browser can ask', async () => {
    await open();
    await allowAsking();

    expect(find('install-card')).toBeNull();
  });

  it.each([
    ['Safari on an iPhone', IPHONE + SAFARI, {}],
    ['Chrome on an iPhone', `${IPHONE}CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, {}],
    [
      'Safari on an iPad',
      `${MAC}Version/18.6 Safari/605.1.15`,
      { standalone: false, maxTouchPoints: 5 },
    ],
  ])('should show the steps in %s', async (_, userAgent, more) => {
    useDevice(userAgent, more);
    await open();
    await expectCard();
    expect(find('install-now')).toBeNull();
    expect(find('install-steps')).toBeNull();
    expect(button('show-steps')?.getAttribute('aria-expanded')).toBe('false');

    const scroll = vi.fn();
    (fixture.nativeElement as HTMLElement).scrollIntoView = scroll;
    button('show-steps')?.click();
    await fixture.whenStable();

    expect(find('install-steps')?.textContent).toContain('Add to Home Screen');
    expect(scroll).toHaveBeenCalledOnce();
    expect(button('show-steps')?.getAttribute('aria-expanded')).toBe('true');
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
    await expectCard();

    expect(find('open-elsewhere')?.textContent).toContain(`open this page in ${browser}.`);
    expect(find('show-steps')).toBeNull();
  });

  it.each([
    ['Firefox on Android', 'Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0'],
    ['Chrome on Android before it can ask', ANDROID + CHROME],
    ['an unknown browser on an iPhone', `${IPHONE}GSA/400.0 Mobile/15E148 Safari/604.1`],
    ['Safari on a Mac', `${MAC}Version/18.6 Safari/605.1.15`],
  ])('should show nothing in %s', async (_, userAgent) => {
    useDevice(userAgent);
    await open();

    expect(find('install-card')).toBeNull();
  });

  it('should stay away after "Not now", also when the app is opened again', async () => {
    useDevice(IPHONE + SAFARI);
    await open();
    await expectCard();

    button('not-now')?.focus();
    button('not-now')?.click();
    await fixture.whenStable();
    expect(find('install-card')).toBeNull();
    expect(document.activeElement).toBe(main);

    fixture.destroy();
    TestBed.resetTestingModule();
    await open();
    expect(find('install-card')).toBeNull();
  });

  it('should hide after "Not now" when the browser keeps nothing', async () => {
    useDevice(IPHONE + SAFARI);
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Refused', 'SecurityError');
    });
    await open();
    await expectCard();

    button('not-now')?.click();
    await fixture.whenStable();

    expect(find('install-card')).toBeNull();
  });

  it('should not appear in the installed app', async () => {
    useDevice(IPHONE + SAFARI);
    useMedia('(display-mode: standalone)');
    await open();

    expect(find('install-card')).toBeNull();
  });

  it('should be gone once the app is installed', async () => {
    useDevice(IPHONE + SAFARI);
    await open();
    await expectCard();

    window.dispatchEvent(new Event('appinstalled'));
    await fixture.whenStable();

    expect(find('install-card')).toBeNull();
  });

  it.each([
    ['offline', offline],
    ['broken', broken],
    ['a new version', offered],
  ])('should give way to the notice: %s', async (_, state) => {
    useDevice(IPHONE + SAFARI);
    state.set(true);
    await open();
    expect(find('install-card')).toBeNull();

    state.set(false);
    await fixture.whenStable();
    await expectCard();
  });
});
