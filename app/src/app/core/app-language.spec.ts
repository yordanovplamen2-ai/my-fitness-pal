import { TestBed } from '@angular/core/testing';
import type { Translation } from '@jsverse/transloco';
import { TRANSLOCO_LOADER, TranslocoService } from '@jsverse/transloco';
import { defer, from, type Observable, of, throwError } from 'rxjs';
import { AppLanguage } from './app-language';
import { provideI18n } from './i18n';

describe('AppLanguage', () => {
  let language: AppLanguage;
  const load = vi.fn<(language: string) => Observable<Translation>>();
  const shown = () => [
    TestBed.inject(TranslocoService).getActiveLang(),
    document.documentElement.lang,
    document.title,
  ];

  beforeEach(() => {
    load.mockReset().mockImplementation((name) => of({ app: { name } }));
    TestBed.configureTestingModule({
      providers: [provideI18n(), { provide: TRANSLOCO_LOADER, useValue: { getTranslation: load } }],
    });
    language = TestBed.inject(AppLanguage);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.lang = 'en';
  });

  it.each([
    ['bg', 'bg'],
    ['bg-BG', 'bg'],
    ['en-US', 'en'],
    ['de', 'en'],
    ['bgx', 'en'],
  ])('should follow a device in %s', async (device, expected) => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue(device);
    await language.use(null);

    expect(shown()).toEqual([expected, expected, expected]);
    expect(load.mock.calls.map(([name]) => name)).toEqual([expected]);
  });

  it('should prefer the language of the user', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('bg');
    await language.use('en');

    expect(shown()).toEqual(['en', 'en', 'en']);
  });

  it('should be ready only once the texts are there', async () => {
    const used = language.use('bg');
    expect(language.ready()).toBe(false);
    await used;

    expect(language.ready()).toBe(true);
  });

  it('should show the language that was asked for last', async () => {
    let finish = (): void => undefined;
    load.mockImplementationOnce(() =>
      from(
        new Promise<Translation>((resolve) => {
          finish = () => resolve({ app: { name: 'bg' } });
        }),
      ),
    );
    const first = language.use('bg');
    await language.use('en');
    finish();
    await first;

    expect(shown()).toEqual(['en', 'en', 'en']);
  });

  it('should keep the shown language when the texts cannot be loaded', async () => {
    await language.use('en');
    load.mockReturnValue(throwError(() => new Error('Offline')));
    await language.use('bg');

    expect(shown()).toEqual(['en', 'en', 'en']);
    await expect(language.load('bg')).rejects.toThrow();
  });

  it('should load the texts when they are asked for again after a failure', async () => {
    await language.use('en');
    let online = false;
    load.mockImplementation((name) =>
      defer(() =>
        online ? Promise.resolve({ app: { name } }) : Promise.reject(new Error('Offline')),
      ),
    );
    await expect(language.load('bg')).rejects.toThrow();
    online = true;
    await language.load('bg');
    expect(shown()).toEqual(['en', 'en', 'en']);
    await language.use('bg');

    expect(shown()).toEqual(['bg', 'bg', 'bg']);
  });

  it('should start in the other language when the texts of the first one do not load', async () => {
    load.mockImplementation((name) =>
      name === 'en' ? of({ app: { name } }) : throwError(() => new Error('Offline')),
    );
    await language.use('bg');

    expect(shown()).toEqual(['en', 'en', 'en']);
    expect([language.ready(), language.failed()]).toEqual([true, false]);
  });

  it('should say so when no texts load at the start', async () => {
    load.mockReturnValue(throwError(() => new Error('Offline')));
    await language.use('bg');

    expect([language.ready(), language.failed()]).toEqual([false, true]);
  });
});
