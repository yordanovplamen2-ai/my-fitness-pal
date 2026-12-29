import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  type ElementRef,
  inject,
  input,
  resource,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { type Meal, totalNutrients } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { DayNames } from '../core/day-names';
import { injectFocusIfLost } from '../core/inject-focus-if-lost';
import { SelectedDay } from '../core/selected-day';
import { EntriesApiService } from '../diary/entries-api.service';
import { Additions, hasFailed, isStored } from './additions';

/**
 * The bar above the bottom bar while the user adds foods: what was added last, the calories of the
 * whole meal and Done.
 */
@Component({
  selector: 'app-log-bar',
  imports: [Button, TranslocoDirective],
  templateUrl: './log-bar.html',
  styleUrl: './log-bar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LogBar {
  private readonly api = inject(EntriesApiService);
  private readonly focusIfLost = injectFocusIfLost();
  private readonly router = inject(Router);
  private readonly status = viewChild<ElementRef<HTMLElement>>('status');

  /** The meal to add to, or `null` until the user chooses one. */
  readonly meal = input.required<Meal | null>();
  /** Whether the page shows the frequent foods, which say themselves when they were not added. */
  readonly listShown = input.required<boolean>();

  protected readonly additions = inject(Additions);
  protected readonly selected = inject(SelectedDay);
  protected readonly names = inject(DayNames);
  /** Whether Done waits for what is still being saved. */
  protected readonly leaving = signal(false);

  protected readonly logged = resource({
    params: this.selected.day,
    loader: ({ params: day }) => this.api.getEntries(day),
  });
  /** The calories of the whole meal, or `null` until they are known. */
  protected readonly calories = computed(() => {
    const [day, meal] = [this.selected.day(), this.meal()];
    if (!this.logged.hasValue()) {
      return null;
    }
    // Their state is newer than what was loaded.
    const known = this.additions.all().filter(({ entry }) => entry !== null);
    const others = this.logged.value().filter(({ id }) => !known.some((own) => own.id === id));
    const added = known
      .filter((addition) => addition.day === day && isStored(addition))
      .flatMap(({ entry }) => entry ?? []);
    const entries = [...others, ...added].filter((entry) => entry.meal === meal);
    return totalNutrients(entries.map(({ nutrients }) => nutrients)).calories.toLocaleString();
  });

  /** What was not added and no row says so. */
  protected readonly notAdded = computed(() =>
    this.additions
      .all()
      .filter(hasFailed)
      .filter(
        ({ day, meal }) => !this.listShown() || day !== this.selected.day() || meal !== this.meal(),
      ),
  );

  constructor() {
    // The API answers again when something was added.
    effect(() => {
      this.additions.last();
      untracked(() => {
        if (this.logged.error()) {
          this.logged.reload();
        }
      });
    });
  }

  protected async undo(): Promise<void> {
    await this.additions.undo();
    // The button is gone.
    this.focusIfLost(() => this.status()?.nativeElement);
  }

  /** Opens the selected day. The page first waits for what is being saved, and stays if that fails. */
  protected async finish(): Promise<void> {
    if (this.leaving()) {
      return;
    }
    this.leaving.set(true);
    try {
      await this.router.navigate(['/'], { queryParams: this.selected.query() });
    } finally {
      this.leaving.set(false);
    }
  }
}
