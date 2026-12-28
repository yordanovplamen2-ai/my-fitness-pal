import { effect, type ElementRef, inject, type ResourceRef, type Signal } from '@angular/core';
import { SessionService } from '../session/session.service';

/**
 * Lets a page load its data again after an error. Call it while the page is created.
 *
 * @param data - What the page loads.
 * @param title - The page's title, which gets the focus after a success, because the button is gone.
 * @returns Loads it again, and first checks who is signed in when the session has ended.
 */
export function injectRetry(
  data: ResourceRef<unknown>,
  title: Signal<ElementRef<HTMLElement> | undefined>,
): () => Promise<void> {
  const session = inject(SessionService);
  let retried = false;

  effect(() => {
    if (data.isLoading() || !retried) {
      return;
    }
    retried = false;
    if (data.hasValue()) {
      title()?.nativeElement.focus();
    }
  });

  return async () => {
    if (!(await session.restartIfEnded(data.error()))) {
      return;
    }
    // Also after a restart, because the page stays when a user is signed in again.
    retried = true;
    data.reload();
  };
}
