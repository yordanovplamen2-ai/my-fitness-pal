import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button, ButtonDirective } from 'primeng/button';
import { AppUpdates } from '../core/app-updates';
import { Connection } from '../core/connection';
import { Installation } from '../core/installation';
import { findInstallHint } from './find-install-hint';

/**
 * Offers to install the app, on the pages that it opens with. It stays at the bottom of the screen,
 * because the browser can say late that it is possible, and nothing may move then.
 */
@Component({
  selector: 'app-install-card',
  imports: [Button, ButtonDirective, TranslocoDirective],
  templateUrl: './install-card.html',
  styleUrl: './install-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Not atomic, so that opening the steps does not read all of it again.
  host: { role: 'status', 'aria-atomic': 'false', '[class.with-steps]': 'showsSteps()' },
})
export class InstallCard {
  private readonly document = inject(DOCUMENT);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly installation = inject(Installation);
  private readonly offline = inject(Connection).offline;
  private readonly updates = inject(AppUpdates);

  private readonly hint = findInstallHint();
  /** The app is made for phones. Settings has the button on a computer, too. */
  private readonly hasTouch = this.document.defaultView?.matchMedia('(pointer: coarse)').matches;

  /** How the app can be installed here, or `null` to show nothing. The notices at the top go first. */
  protected readonly way = computed(() => {
    if (
      this.installation.installed() ||
      this.installation.declined() ||
      this.offline() ||
      this.updates.broken() ||
      this.updates.offered()
    ) {
      return null;
    }
    return this.installation.canAsk() && this.hasTouch ? 'ask' : this.hint;
  });
  protected readonly showsSteps = signal(false);

  protected async install(): Promise<void> {
    const answer = this.installation.ask();
    this.focusPage();
    if (await answer) {
      this.installation.decline();
    }
  }

  /** Shows or hides the steps. With them, the card is at the end of the page, so that it covers nothing. */
  protected toggleSteps(): void {
    this.showsSteps.update((shown) => !shown);
    if (this.showsSteps()) {
      afterNextRender(() => this.element.scrollIntoView({ block: 'end' }), {
        injector: this.injector,
      });
    }
  }

  protected decline(): void {
    this.installation.decline();
    this.focusPage();
  }

  /** The button that had the focus is gone. */
  private focusPage(): void {
    this.document.querySelector('main')?.focus({ preventScroll: true });
  }
}
