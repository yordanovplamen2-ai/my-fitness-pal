import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { Connection } from './connection';
import { RUNNING_BUILD } from './running-build';
import { SiteApiService } from './site-api.service';

/** How often an open app looks for another version. */
const CHECK_INTERVAL_MS = 60 * 60 * 1000;
/** How long it waits at least when the user returns to it again and again. */
const MIN_PAUSE_MS = 60 * 1000;
/** How long the service worker can take to load another version. A stopped one never answers. */
const MAX_WAIT_MS = 30 * 1000;

/**
 * Knows when the site has another version than the running one. It can also be an earlier one, after a
 * release was taken back. Only the user refreshes the app.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdates {
  private readonly build = inject(RUNNING_BUILD);
  private readonly connection = inject(Connection);
  private readonly destroyRef = inject(DestroyRef);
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
  /** Whether the service worker has the files of another version, so that loading the app brings it. */
  private downloaded = false;

  /** Looks for another version now, from time to time, and when the user or the connection returns. */
  start(): void {
    this.serviceWorker?.unrecoverable.subscribe(() => this.noteMissingFile());
    this.serviceWorker?.versionUpdates.subscribe(({ type }) => {
      this.downloaded ||= type === 'VERSION_READY';
    });
    effect(() => {
      if (!this.connection.offline()) {
        untracked(() => void this.check());
      }
    });
    const timer = setInterval(() => void this.check(), CHECK_INTERVAL_MS);
    const comeBack = () => {
      if (
        this.document.visibilityState === 'visible' &&
        Date.now() - this.lastCheck >= MIN_PAUSE_MS
      ) {
        void this.check();
      }
    };
    this.document.addEventListener('visibilitychange', comeBack);
    this.destroyRef.onDestroy(() => {
      clearInterval(timer);
      this.document.removeEventListener('visibilitychange', comeBack);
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
  async refresh(): Promise<void> {
    if (!this.downloaded && !(await this.forgetFiles())) {
      return;
    }
    this.document.location.reload();
  }

  /**
   * Notes that a part of the app could not be loaded.
   *
   * @param missing - `false` when another try worked.
   */
  noteMissingFile(missing = true): void {
    this.fileMissing.set(missing);
  }

  /**
   * Removes the service worker with its files, so that they all come from the site again. It can be
   * broken, or not know a version that was put back: Angular's skips one that it still has.
   *
   * @returns Whether the app can be loaded. Without a connection, it keeps the files.
   */
  private async forgetFiles(): Promise<boolean> {
    if (!this.serviceWorker?.isEnabled) {
      return true;
    }
    if (!(await this.connection.check())) {
      return false;
    }
    try {
      const found = await navigator.serviceWorker.getRegistrations();
      await Promise.all(found.map((registration) => registration.unregister()));
      const names = (await caches.keys()).filter((name) => name.startsWith('ngsw:'));
      await Promise.all(names.map((name) => caches.delete(name)));
    } catch {
      // Loading the app again can still help.
    }
    return true;
  }

  private async findSiteCommit(): Promise<void> {
    this.lastCheck = Date.now();
    try {
      // First, so that a refresh finds the new files. Without a controller, it would never answer.
      if (this.serviceWorker?.isEnabled && navigator.serviceWorker.controller) {
        await Promise.race([
          this.serviceWorker.checkForUpdate(),
          new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS)),
        ]);
      }
      this.siteCommit.set((await this.siteApi.reloadSite()).commit);
    } catch {
      // It looks again later.
    }
  }
}
