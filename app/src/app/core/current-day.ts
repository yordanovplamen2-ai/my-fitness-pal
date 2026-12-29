import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { localDay } from '@calorie-tracker/shared';

const CHECK_INTERVAL_MS = 10_000;

/**
 * Knows the user's date, also after midnight or a change of time zone while the app is open.
 */
@Injectable({ providedIn: 'root' })
export class CurrentDay {
  private readonly current = signal(localDay(new Date()));

  /** The date, as `YYYY-MM-DD`. */
  readonly day = this.current.asReadonly();

  constructor() {
    const document = inject(DOCUMENT);
    const update = () => this.update();
    // A timer set for midnight would be late after the device slept.
    const timer = setInterval(update, CHECK_INTERVAL_MS);
    // Timers are paused in the background.
    document.addEventListener('visibilitychange', update);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    });
  }

  /** Reads the date now. Without it, the date can be some seconds late after midnight. */
  update(): void {
    this.current.set(localDay(new Date()));
  }
}
