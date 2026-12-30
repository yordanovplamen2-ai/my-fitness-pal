import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideI18n } from '../core/i18n';
import { Installation } from '../core/installation';
import { InstallHelp } from './install-help';

describe('InstallHelp', () => {
  let fixture: ComponentFixture<InstallHelp>;

  const find = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function open(): Promise<void> {
    TestBed.configureTestingModule({ providers: [provideI18n()] });
    TestBed.inject(Installation).start();
    fixture = TestBed.createComponent(InstallHelp);
    await fixture.whenStable();
  }

  afterEach(() => vi.restoreAllMocks());

  it('should explain it for both phones, without a button when the browser has none', async () => {
    await open();
    await vi.waitFor(() => expect(find('install-help')).not.toBeNull());

    expect(find('install-android')?.textContent).toContain('Install and create shortcut');
    expect(find('install-iphone')?.textContent).toContain('Add to Home Screen');
    expect(find('install')).toBeNull();
  });

  it('should ask with a button where the browser can, and be gone once it is installed', async () => {
    await open();
    const prompt = vi.fn(() => Promise.resolve({ outcome: 'dismissed' }));
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
    window.dispatchEvent(event);
    await fixture.whenStable();
    expect(event.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(find('install')).not.toBeNull());

    find('install')?.querySelector('button')?.click();
    await fixture.whenStable();
    expect(prompt).toHaveBeenCalledOnce();
    // The first page still offers it.
    expect(TestBed.inject(Installation).declined()).toBe(false);
    expect(find('install')).toBeNull();

    window.dispatchEvent(new Event('appinstalled'));
    await fixture.whenStable();
    expect(find('install-help')).toBeNull();
  });

  it('should not be there in the installed app', async () => {
    const matchMedia = window.matchMedia.bind(window);
    vi.spyOn(window, 'matchMedia').mockImplementation((media) =>
      Object.assign(matchMedia(media), { matches: media === '(display-mode: standalone)' }),
    );
    await open();

    expect(find('install-help')).toBeNull();
  });
});
