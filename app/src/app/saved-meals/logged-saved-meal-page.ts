import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  addUpFoods,
  type Amount,
  type Entry,
  type EntryFoodsResponse,
  isMeal,
  isTooHeavy,
  MAX_SAVE_ATTEMPTS,
  roundNutrient,
  type SavedMealFood,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { injectFocusLater } from '../core/inject-focus-later';
import { injectRetry } from '../core/inject-retry';
import { LoadError } from '../core/load-error';
import { Numbers } from '../core/numbers';
import { SelectedDay } from '../core/selected-day';
import { DayNote } from '../diary/day-note';
import { EntriesApiService } from '../diary/entries-api.service';
import type { LastChange } from '../diary/last-change';
import { NotFound } from '../not-found/not-found';
import { SessionService } from '../session/session.service';
import { FoodRows, readRow, type Row, toRow } from './food-rows';

type Problem = 'failed' | 'changedElsewhere';

/**
 * The page to change the foods of a saved meal in the diary, only for that entry.
 */
@Component({
  selector: 'app-logged-saved-meal-page',
  imports: [
    Button,
    Card,
    DayNote,
    FoodRows,
    FormsModule,
    LoadError,
    Message,
    NotFound,
    RouterLink,
    Skeleton,
    TranslocoDirective,
  ],
  templateUrl: './logged-saved-meal-page.html',
  styleUrl: './saved-meal-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoggedSavedMealPage {
  private readonly api = inject(EntriesApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly focusLater = injectFocusLater();
  private readonly numbers = inject(Numbers);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  protected readonly selected = inject(SelectedDay);
  // PrimeNG's card reads "#title" as a template.
  private readonly heading = viewChild<string, ElementRef<HTMLElement>>('heading', {
    read: ElementRef,
  });

  /** The meal in the address, to go back to. */
  readonly meal = input.required<string>();
  /** The ID of the entry in the address. */
  readonly id = input.required<string>();
  protected readonly knownMeal = computed(() => {
    const meal = this.meal();
    return isMeal(meal) ? meal : null;
  });

  /** The entry with its foods, or `null` when it is gone. */
  protected readonly loaded = resource({
    params: () => {
      const userId = this.session.userId();
      return userId ? { userId, id: this.id() } : undefined;
    },
    loader: ({ params: { id } }): Promise<EntryFoodsResponse | null> =>
      this.api.getFoods(id).catch((error: unknown) => {
        if (isRefused(error, 404)) {
          return null;
        }
        throw error;
      }),
  });
  protected readonly started = computed(() =>
    this.loaded.hasValue() ? this.loaded.value() : undefined,
  );
  protected readonly retry = injectRetry(this.loaded, this.heading);
  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;

  /** The rows have the place of their food as key. */
  protected readonly rows = linkedSignal<readonly Row[]>(() =>
    (this.started()?.foods ?? []).map((food, key) => toRow(food, key, this.numbers)),
  );
  /** The foods with a valid amount, by their place. */
  private readonly foods = computed(
    () =>
      new Map(
        this.rows().flatMap((row) => {
          const food = readRow(row);
          return food ? [[row.key, food] as const] : [];
        }),
      ),
  );
  private readonly isChanged = computed(() => {
    const before = this.started()?.foods ?? [];
    return before.some((food, key) => !isSame(food, this.foods().get(key)));
  });
  protected readonly foodsProblem = computed(() =>
    this.rows().length === 0
      ? 'noFoods'
      : isTooHeavy(addUpFoods([...this.foods().values()]))
        ? 'tooHeavy'
        : null,
  );
  /**
   * The calories that the entry gets. Without a change they are the ones that it has, because a part
   * of a saved meal is rounded as a whole.
   */
  protected readonly calories = computed(() => {
    const entry = this.started()?.entry;
    const nutrients =
      entry && !this.isChanged()
        ? entry.nutrients
        : addUpFoods([...this.foods().values()]).nutrients;
    return roundNutrient('calories', nutrients.calories);
  });

  /** What was sent before without success. It can be stored already. */
  private readonly attempts = linkedSignal<unknown, readonly (readonly (Amount | null)[])[]>({
    source: this.started,
    computation: () => [],
  });

  protected readonly saving = signal(false);
  protected readonly problem = linkedSignal<unknown, Problem | null>({
    source: this.started,
    computation: () => null,
  });

  constructor() {
    // The link that opened the page is gone.
    effect(() => this.heading()?.nativeElement.focus());
  }

  /** Moves the focus from the button of a food that was removed. */
  protected focusFoods(): void {
    this.focusLater('h2');
  }

  protected async save(): Promise<void> {
    const [user, before, foods] = [this.session.user.value(), this.started(), this.foods()];
    if (!user || !before || this.saving()) {
      return;
    }
    if (foods.size !== this.rows().length) {
      this.focusLater('[aria-invalid="true"]');
      return;
    }
    if (this.foodsProblem()) {
      this.focusFoods();
      return;
    }
    this.saving.set(true);
    this.problem.set(null);
    const amounts = before.foods.map((_, key) => {
      const food = foods.get(key);
      return food ? { amount: food.amount, serving: food.serving } : null;
    });
    const attempts = this.attempts();
    this.attempts.set([...attempts, amounts].slice(-MAX_SAVE_ATTEMPTS));
    try {
      const entry = await this.api.changeFoods(user, before.entry.id, {
        basedOn: before.foods.map(({ name, amount, serving }) => ({ name, amount, serving })),
        amounts,
        attempts,
      });
      await this.leave(entry);
    } catch (error) {
      if (isRefused(error, 404)) {
        this.loaded.set(null);
        this.heading()?.nativeElement.focus();
        return;
      }
      this.problem.set(isRefused(error, 412) ? 'changedElsewhere' : 'failed');
      this.focusLater('[data-testid="logged-saved-meal-save"] button');
      if (!this.destroyRef.destroyed) {
        await this.session.restartIfEnded(error);
      }
    } finally {
      this.saving.set(false);
    }
  }

  protected cancel(): void {
    void this.router.navigate(['/meals', this.meal()], { queryParams: this.selected.query() });
  }

  protected reload(): void {
    this.loaded.reload();
    // The button is gone when it is loaded.
    this.heading()?.nativeElement.focus();
  }

  /** Opens the meal, which says what happened. The user can have left the page meanwhile. */
  private async leave(entry: Entry): Promise<void> {
    if (!this.destroyRef.destroyed) {
      const info: LastChange = { entry, state: 'changed' };
      await this.router.navigate(['/meals', entry.meal], {
        queryParams: this.selected.query(),
        info,
      });
    }
  }
}

function isSame(food: SavedMealFood, other: SavedMealFood | undefined): boolean {
  return food.amount === other?.amount && food.serving === other.serving;
}

function isRefused(error: unknown, status: number): boolean {
  return error instanceof HttpErrorResponse && error.status === status;
}
