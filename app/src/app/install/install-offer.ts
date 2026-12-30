import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Installation } from '../core/installation';
import { findInstallHint, type InstallHint } from './find-install-hint';

/** How the app can be installed: the browser asks, or the user follows a hint. */
export type InstallWay = 'ask' | InstallHint;

/** Remembers on the device that the app has offered to install itself. */
const OFFERED_KEY = 'install-offered';

/** What tells that somebody uses the app. A screen reader can click without the other two. */
const TOUCHES = ['pointerdown', 'keydown', 'click'] as const;

/**
 * Knows whether the app can offer to install itself, which it does once on each device.
 */
@Injectable({ providedIn: 'root' })
export class InstallOffer {
  private readonly document = inject(DOCUMENT);
  private readonly installation = inject(Installation);

  private readonly hint = findInstallHint();
  /** The app is made for phones. Settings has the button on a computer, too. */
  private readonly hasTouch = this.document.defaultView?.matchMedia('(pointer: coarse)').matches;

  /** How the app can be installed here, or `null` when it can't or already is. */
  readonly way = computed<InstallWay | null>(() => {
    if (this.installation.installed()) {
      return null;
    }
    return this.installation.canAsk() && this.hasTouch ? 'ask' : this.hint;
  });

  private readonly isTouched = signal(false);
  /** Whether the user has touched or typed anything since the app was opened. */
  readonly touched = this.isTouched.asReadonly();

  /** Whether the dialog is open. The page behind it can't be used then. */
  readonly open = signal(false);

  /** For browsers that keep nothing. */
  private madeNow = false;

  constructor() {
    const note = () => this.isTouched.set(true);
    TOUCHES.forEach((type) => this.document.addEventListener(type, note, { capture: true }));
    inject(DestroyRef).onDestroy(() =>
      TOUCHES.forEach((type) => this.document.removeEventListener(type, note, { capture: true })),
    );
  }

  /** Whether it was offered on this device, also in another tab meanwhile. */
  wasMade(): boolean {
    try {
      return this.madeNow || localStorage.getItem(OFFERED_KEY) !== null;
    } catch {
      return false;
    }
  }

  /** Remembers that it was offered, for as long as the browser keeps the data of the site. */
  noteMade(): void {
    this.madeNow = true;
    try {
      localStorage.setItem(OFFERED_KEY, 'true');
    } catch {
      // The browser keeps nothing, so it is offered again the next time.
    }
  }
}
