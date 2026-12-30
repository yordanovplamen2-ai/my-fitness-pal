import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';

/** What Chrome and Edge send when the app can be installed. TypeScript does not have it. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Remembers on the device that the user does not want to install the app. */
const DECLINED_KEY = 'install-declined';

/**
 * Knows whether the app is installed, and installs it where the browser has a way to do so.
 */
@Injectable({ providedIn: 'root' })
export class Installation {
  private readonly window = inject(DOCUMENT).defaultView as Window & typeof globalThis;

  private readonly isInstalled = signal(
    this.window.matchMedia('(display-mode: standalone)').matches ||
      // Older iPhones only have this.
      ('standalone' in navigator && navigator.standalone === true),
  );
  /** Whether the app runs installed, or was just installed. A browser does not tell when it was before. */
  readonly installed = this.isInstalled.asReadonly();

  private readonly prompt = signal<BeforeInstallPromptEvent | null>(null);
  /** Whether the browser can ask the user to install the app. */
  readonly canAsk = computed(() => this.prompt() !== null);

  private readonly isDeclined = signal(this.wasDeclined());
  /** Whether the user does not want to install the app, on this device. */
  readonly declined = this.isDeclined.asReadonly();

  /** Waits for the browser's question. It comes once, soon after the app has opened. */
  start(): void {
    this.window.addEventListener('beforeinstallprompt', (event) => {
      // The app offers it instead, in its own words.
      event.preventDefault();
      this.prompt.set(event as BeforeInstallPromptEvent);
    });
    this.window.addEventListener('appinstalled', () => {
      this.prompt.set(null);
      this.isInstalled.set(true);
    });
  }

  /**
   * Lets the browser ask the user. It only does so right after a tap, and once for each question that
   * it sent.
   *
   * @returns Whether the user said no.
   */
  async ask(): Promise<boolean> {
    const prompt = this.prompt();
    this.prompt.set(null);
    const answer = await prompt?.prompt();
    return answer?.outcome === 'dismissed';
  }

  /** Stops offering to install the app, for as long as the browser keeps the data of the site. */
  decline(): void {
    this.isDeclined.set(true);
    try {
      this.window.localStorage.setItem(DECLINED_KEY, 'true');
    } catch {
      // The browser keeps nothing, so it is offered again the next time.
    }
  }

  private wasDeclined(): boolean {
    try {
      return this.window.localStorage.getItem(DECLINED_KEY) !== null;
    } catch {
      return false;
    }
  }
}
