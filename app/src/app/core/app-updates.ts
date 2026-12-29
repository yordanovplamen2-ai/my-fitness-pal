import { DOCUMENT } from '@angular/common';
import {
  computed,
  effect,
  ErrorHandler,
  inject,
  Injectable,
  Injector,
  signal,
  untracked,
} from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { Connection } from './connection';
import { RUNNING_BUILD } from './running-build';
import { SiteApiService } from './site-api.service';

/** How often an open app looks for another version. */
const CHECK_INTERVAL_MS = 60 * 60 * 1000;
/** How long it waits at least when the user returns to it again and again. */
const MIN_PAUSE_MS = 60 * 1000;

/**
 * Knows when the site has another version than the running one. It can also be an earlier one, after a
 * release was taken back. Only the user refreshes the app.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdates {
  private readonly build = inject(RUNNING_BUILD);
  private readonly connection = inject(Connection);
  private readonly document = inject(DOCUMENT);
  private readonly serviceWorker = inject(SwUpdate, { optional: true });
  private readonly siteApi = inject(SiteApiService);

  /** The commit of the site, once it is known. */
  private readonly siteCommit = signal<string | null>(null);
  private readonly declinedCommit = signal<string | null>(null);

  /** Whether refreshing the app brings another version. */
  readonly ready = computed(
    () =>
      this.siteCommit() !== null &&
      this.build.commit !== null &&
      this.siteCommit() !== this.build.commit,
  );
  /** Whether the user has not yet said "Later" to this version. */
  readonly offered = computed(() => this.ready() && this.siteCommit() !== this.declinedCommit());

  private readonly fileMissing = signal(false);
  /** Whether a part of the app could not be loaded, so that only a refresh helps. */
  readonly broken = this.fileMissing.asReadonly();

  private checking?: Promise<void>;
  private lastCheck = 0;

  /** Looks for another version now, from time to time, and when the user or the connection returns. */
  start(): void {
    this.serviceWorker?.unrecoverable.subscribe(() => this.noteMissingFile());
    effect(() => {
      if (!this.connection.offline()) {
        untracked(() => void this.check());
      }
    });
    setInterval(() => void this.check(), CHECK_INTERVAL_MS);
    this.document.addEventListener('visibilitychange', () => {
      if (
        this.document.visibilityState === 'visible' &&
        Date.now() - this.lastCheck >= MIN_PAUSE_MS
      ) {
        void this.check();
      }
    });
  }

  /** Looks for another version. Without an answer, the app stays as it is. */
  check(): Promise<void> {
    this.checking ??= this.findSiteCommit().finally(() => (this.checking = undefined));
    return this.checking;
  }

  /** Hides the offer until there is yet another version. Settings still has it. */
  decline(): void {
    this.declinedCommit.set(this.siteCommit());
  }

  /** Loads the app again, with the version that is there now. */
  refresh(): void {
    this.document.location.reload();
  }

  /** Notes that a part of the app could not be loaded. */
  noteMissingFile(): void {
    this.fileMissing.set(true);
  }

  private async findSiteCommit(): Promise<void> {
    this.lastCheck = Date.now();
    try {
      // First, so that a refresh finds the new files. Without a controller, it would never answer.
      if (this.serviceWorker?.isEnabled && navigator.serviceWorker.controller) {
        await this.serviceWorker.checkForUpdate();
      }
      this.siteCommit.set((await this.siteApi.reloadSite()).commit);
    } catch {
      // It looks again later.
    }
  }
}

/** What the browsers and Angular's `@defer` say when a file of the app does not load. */
const MISSING_FILE = /imported module|module script|JavaScript MIME type|NG0750/i;

/**
 * Finds errors of files that are gone from the server, because it has another version by now. This only
 * happens before the service worker has all files, or without one.
 */
@Injectable()
export class MissingFileHandler extends ErrorHandler {
  private readonly injector = inject(Injector);

  /**
   * Logs an error, and notes a missing file.
   *
   * @param error - The error.
   */
  override handleError(error: unknown): void {
    super.handleError(error);
    if (MISSING_FILE.test(String(error))) {
      // Not injected at the start, because Angular needs this class first.
      this.injector.get(AppUpdates).noteMissingFile();
    }
  }
}
