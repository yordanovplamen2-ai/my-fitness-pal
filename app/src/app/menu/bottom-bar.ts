import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Drawer } from 'primeng/drawer';

/**
 * The bar at the bottom of a user's pages: Today, "+" with the ways to log food, and Progress.
 */
@Component({
  selector: 'app-bottom-bar',
  imports: [Drawer, RouterLink, RouterLinkActive, TranslocoDirective],
  templateUrl: './bottom-bar.html',
  styleUrl: './bottom-bar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BottomBar {
  private readonly document = inject(DOCUMENT);
  private readonly opener = viewChild<ElementRef<HTMLElement>>('opener');

  protected readonly open = signal(false);

  /** Returns the focus to "+", because PrimeNG does not. An opened page can have taken it. */
  protected focusOpener(): void {
    if (this.document.activeElement === this.document.body) {
      this.opener()?.nativeElement.focus();
    }
  }
}
