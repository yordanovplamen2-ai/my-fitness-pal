import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  Injector,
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
import { SelectedDay } from '../core/selected-day';
import { EntriesApiService } from '../diary/entries-api.service';
import { Additions, isStored } from './additions';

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
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly status = viewChild<ElementRef<HTMLElement>>('status');

  /** The meal to add to, or `null` until the user chooses one. */
  readonly meal = input.required<Meal | null>();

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
    if (this.destroyRef.destroyed) {
      return;
    }
    // The button is gone.
    afterNextRender(
      () => {
        if (this.document.activeElement === this.document.body) {
          this.status()?.nativeElement.focus();
        }
      },
      { injector: this.injector },
    );
  }

  /** Opens the selected day once everything is saved, or stays when something was not. */
  protected async finish(): Promise<void> {
    if (this.leaving()) {
      return;
    }
    this.leaving.set(true);
    const worked = await this.additions.settle();
    this.leaving.set(false);
    if (worked && !this.destroyRef.destroyed) {
      await this.router.navigate(['/'], { queryParams: this.selected.query() });
    }
  }
}
