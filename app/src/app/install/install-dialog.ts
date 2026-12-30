import { DOCUMENT, SlicePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { AppLanguage } from '../core/app-language';
import { AppUpdates } from '../core/app-updates';
import { Connection } from '../core/connection';
import { Installation } from '../core/installation';
import { InstallOffer, type InstallWay } from './install-offer';

/**
 * Offers to install the app. It opens by itself, once on each device.
 */
@Component({
  selector: 'app-install-dialog',
  imports: [Button, Dialog, SlicePipe, TranslocoDirective],
  templateUrl: './install-dialog.html',
  styleUrl: './install-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InstallDialog {
  private readonly document = inject(DOCUMENT);
  private readonly installation = inject(Installation);
  private readonly language = inject(AppLanguage);
  private readonly offer = inject(InstallOffer);
  private readonly offline = inject(Connection).offline;
  private readonly router = inject(Router);
  private readonly updates = inject(AppUpdates);

  /** A browser can load a page before anybody sees it. */
  private readonly inView = signal(this.isInView());
  private readonly pageShown = computed(
    () =>
      this.inView() &&
      this.language.ready() &&
      this.router.lastSuccessfulNavigation() !== null &&
      !this.router.routerState.snapshot.root.firstChild?.data['notOpen'],
  );
  private readonly noticeShown = computed(
    () => this.offline() || this.updates.broken() || this.updates.offered(),
  );
  private opener: Element | null = null;

  protected readonly visible = signal(false);
  /** Stays the same while the dialog closes. */
  protected readonly way = signal<InstallWay>('ask');

  constructor() {
    const look = () => this.inView.set(this.isInView());
    this.document.addEventListener('visibilitychange', look);
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('visibilitychange', look);
      this.blockPage(false);
    });

    let late = false;
    effect(() => {
      const way = this.offer.way();
      if (!way) {
        this.visible.set(false);
        return;
      }
      if (!this.pageShown()) {
        return;
      }
      if (this.noticeShown()) {
        late = true;
        return;
      }
      // Never in the middle of something. It waits until the app is opened again.
      if ((late || way === 'ask') && this.offer.touched()) {
        return;
      }
      if (!this.offer.wasMade()) {
        untracked(() => this.open(way));
      }
    });
  }

  protected async install(): Promise<void> {
    this.visible.set(false);
    await this.installation.ask();
  }

  protected finish(): void {
    this.blockPage(false);
    // PrimeNG does not return the focus.
    if (this.opener instanceof HTMLElement && this.opener !== this.document.body) {
      this.opener.focus({ preventScroll: true });
    } else {
      this.main?.focus({ preventScroll: true });
    }
  }

  private open(way: InstallWay): void {
    this.opener = this.document.activeElement;
    this.way.set(way);
    this.visible.set(true);
    this.blockPage(true);
    this.offer.noteMade();
  }

  /** Some pages take the focus once they have loaded, which would be behind the dialog. */
  private blockPage(blocked: boolean): void {
    this.main?.toggleAttribute('inert', blocked);
  }

  private get main(): HTMLElement | null {
    return this.document.querySelector('main');
  }

  private isInView(): boolean {
    return this.document.visibilityState === 'visible';
  }
}
