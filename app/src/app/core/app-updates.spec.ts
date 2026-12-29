import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SwUpdate } from '@angular/service-worker';
import { AppUpdates } from './app-updates';
import { MissingFileHandler } from './missing-file-handler';
import { RUNNING_BUILD } from './running-build';

describe('AppUpdates', () => {
  let http: HttpTestingController;
  let updates: AppUpdates;

  async function check(commit: string | null): Promise<void> {
    const checked = updates.check();
    http.expectOne('/api/site').flush({ open: true, commit });
    await checked;
  }

  function create(commit: string | null = 'aaa'): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SwUpdate, useValue: null },
        { provide: ErrorHandler, useClass: MissingFileHandler },
        { provide: RUNNING_BUILD, useValue: { version: 'v1.0.0', commit, builtAt: null } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    updates = TestBed.inject(AppUpdates);
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('should offer another version of the site, also an earlier one, until it is gone', async () => {
    create();
    await check('aaa');
    expect(updates.offered()).toBe(false);

    await check('bbb');
    expect(updates.offered()).toBe(true);

    await check('aaa');
    expect(updates.offered()).toBe(false);
  });

  it('should not offer a declined version again, but the one after it', async () => {
    create();
    await check('bbb');
    updates.decline();
    await check('bbb');
    expect(updates.offered()).toBe(false);
    expect(updates.ready()).toBe(true);

    await check('ccc');
    expect(updates.offered()).toBe(true);
  });

  it('should not wait forever for a service worker that was stopped', async () => {
    vi.useFakeTimers();
    const checkForUpdate = vi.fn(() => new Promise<boolean>(() => undefined));
    TestBed.overrideProvider(SwUpdate, { useValue: { isEnabled: true, checkForUpdate } });
    create();
    vi.stubGlobal('navigator', { serviceWorker: { controller: {} } });
    const checked = updates.check();
    await vi.advanceTimersByTimeAsync(30_000);
    http.expectOne('/api/site').flush({ open: true, commit: 'bbb' });
    await checked;

    expect(checkForUpdate).toHaveBeenCalledOnce();
    expect(updates.offered()).toBe(true);
  });

  it('should keep what it knows when there is no answer', async () => {
    create();
    await check('bbb');
    const checked = updates.check();
    http.expectOne('/api/site').error(new ProgressEvent('error'));
    await checked;

    expect(updates.offered()).toBe(true);
  });

  it.each([
    [null, 'aaa'],
    ['aaa', null],
  ])('should offer nothing locally, with the commits %s and %s', async (running, site) => {
    create(running);
    await check(site);

    expect(updates.ready()).toBe(false);
  });

  it('should look again after an hour, and at most once a minute when the user returns', async () => {
    vi.useFakeTimers();
    create();
    TestBed.runInInjectionContext(() => updates.start());
    TestBed.tick();
    const answer = async () => {
      http.expectOne('/api/site').flush({ open: true, commit: 'aaa' });
      await vi.advanceTimersByTimeAsync(0);
    };
    const comeBack = () => document.dispatchEvent(new Event('visibilitychange'));

    await answer();
    comeBack();
    http.expectNone('/api/site');
    await vi.advanceTimersByTimeAsync(60_000);
    comeBack();
    await answer();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    await answer();
  });

  it.each([
    ['Failed to fetch dynamically imported module: https://calories.test/chunk-A.js', true],
    ['error loading dynamically imported module: https://calories.test/chunk-A.js', true],
    ['Importing a module script failed.', true],
    ["'text/html' is not a valid JavaScript MIME type.", true],
    ['NG0750', true],
    ['Something else', false],
  ])('should tell from "%s" whether a file is missing: %s', (message, missing) => {
    create();
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    TestBed.inject(ErrorHandler).handleError(new TypeError(message));

    expect(updates.broken()).toBe(missing);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
