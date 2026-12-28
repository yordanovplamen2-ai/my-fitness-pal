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
import { SelectedDay } from '../core/selected-day';
import { SuggestedMeal } from '../diary/suggested-meal';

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
  private readonly opener = viewChild<ElementRef<HTMLElement>>('opener');

  private readonly suggested = inject(SuggestedMeal);

  protected readonly selected = inject(SelectedDay);
  protected readonly open = signal(false);

  /** Closes the drawer after a choice. The page that opens can take the focus. */
  protected close(): void {
    // The search can be open since an earlier meal, and then stays.
    this.suggested.update();
    this.open.set(false);
    this.focusOpener();
  }

  /** Returns the focus to "+", because PrimeNG does not. */
  protected focusOpener(): void {
    this.opener()?.nativeElement.focus();
  }
}
