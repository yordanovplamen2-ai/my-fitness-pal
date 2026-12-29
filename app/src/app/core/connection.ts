import { DOCUMENT } from '@angular/common';
import { type HttpErrorResponse, type HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { tap } from 'rxjs';

const RETRY_MS = 10_000;
const MAX_WAIT_MS = 8_000;

/**
 * Knows whether our server can be reached. The browser's own answer, `navigator.onLine`, is often
 * wrong, so it is only a reason to ask the server.
 */
@Injectable({ providedIn: 'root' })
export class Connection {
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);

  private readonly lost = signal(false);
  /** Whether the last request did not reach our server. */
  readonly offline = this.lost.asReadonly();

  private checking?: Promise<boolean>;
  /** How many requests were answered. */
  private answers = 0;
  private retry?: ReturnType<typeof setTimeout>;

  /** Starts to watch for a connection that is lost or returns. */
  start(): void {
    const window = this.document.defaultView;
    const check = () => void this.check();
    const checkAgain = () => this.checkAgain();
    window?.addEventListener('offline', check);
    window?.addEventListener('online', check);
    this.document.addEventListener('visibilitychange', checkAgain);
    this.destroyRef.onDestroy(() => {
      clearTimeout(this.retry);
      window?.removeEventListener('offline', check);
      window?.removeEventListener('online', check);
      this.document.removeEventListener('visibilitychange', checkAgain);
    });
  }

  /**
   * Asks the server for a sign of life. While there is none, it asks again and again.
   *
   * @returns Whether it answered.
   */
  check(): Promise<boolean> {
    this.checking ??= this.isReachable()
      .then((reachable) => {
        this.note(reachable);
        return reachable;
      })
      .finally(() => (this.checking = undefined));
    return this.checking;
  }

  /**
   * Notes whether the server answered.
   *
   * @param reachable - Whether it did, also with an error.
   */
  note(reachable: boolean): void {
    this.lost.set(!reachable);
    clearTimeout(this.retry);
    if (reachable) {
      this.answers++;
    } else {
      this.retry = setTimeout(() => this.checkAgain(), RETRY_MS);
    }
  }

  /** Not in the background, to save the battery. */
  private checkAgain(): void {
    if (this.offline() && this.document.visibilityState === 'visible') {
      void this.check();
    }
  }

  private async isReachable(): Promise<boolean> {
    const { answers } = this;
    try {
      await fetch('/api/site?ngsw-bypass', {
        cache: 'no-store',
        signal: AbortSignal.timeout(MAX_WAIT_MS),
      });
      return true;
    } catch {
      // Another request can have been answered meanwhile.
      return this.answers > answers;
    }
  }
}

/**
 * Keeps our API's requests away from the service worker, and notes whether they reach the server.
 *
 * @param request - The request. The app sends none to other sites.
 * @param next - Sends it.
 * @returns The answer.
 */
export const watchConnection: HttpInterceptorFn = (request, next) => {
  const connection = inject(Connection);
  return next(request.clone({ setHeaders: { 'ngsw-bypass': 'true' } })).pipe(
    tap({
      next: (event) => {
        if (event instanceof HttpResponse) {
          connection.note(true);
        }
      },
      error: ({ status }: HttpErrorResponse) => {
        if (status) {
          connection.note(true);
        } else {
          void connection.check();
        }
      },
    }),
  );
};
