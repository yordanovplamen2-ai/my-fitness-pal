import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';

/** What Chrome and Edge send when the app can be installed. TypeScript does not have it. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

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
   */
  async ask(): Promise<void> {
    const prompt = this.prompt();
    this.prompt.set(null);
    await prompt?.prompt();
  }
}
