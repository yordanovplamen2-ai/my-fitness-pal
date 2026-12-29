import { DOCUMENT } from '@angular/common';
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
  cleanName,
  findNameProblem,
  FOOD_LIMITS,
  type FoundFood,
  isMeal,
  isPortions,
  isTooHeavy,
  MAX_PORTIONS,
  MAX_SAVED_MEAL_FOODS,
  MAX_SAVED_MEALS,
  maxAmount,
  type MissingFoodsResponse,
  nutrientsInShare,
  parseDecimal,
  roundNutrient,
  roundTo,
  type SavedMeal,
  type SavedMealFood,
  servingsOfSavedMeal,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Checkbox } from 'primeng/checkbox';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { injectFocusLater } from '../core/inject-focus-later';
import { injectRetry } from '../core/inject-retry';
import { LoadError } from '../core/load-error';
import { Numbers } from '../core/numbers';
import { addAttempt, type SaveAttempt, toRevisions } from '../core/save-attempts';
import { SelectedDay } from '../core/selected-day';
import { FoodFormField } from '../foods/food-form-field';
import { OpenFoodFactsCredit } from '../foods/open-food-facts-credit';
import type { LastChange } from '../my-foods/last-change';
import { SessionService } from '../session/session.service';
import { usesExtra } from './describe-saved-meal';
import { FoodPicker } from './food-picker';
import { FoodRows, readRow, type Row, toRow } from './food-rows';
import { SavedMealsApiService } from './saved-meals-api.service';

/** In the address in place of an ID, for a new saved meal. */
const NEW = 'new';

/** What the form starts with. */
interface Start {
  /** The saved meal to change, or `null` for a new one. */
  readonly savedMeal: SavedMeal | null;
  readonly foods: readonly SavedMealFood[];
}

type Problem = 'failed' | 'changedElsewhere' | 'gone' | 'tooMany' | 'foodsGone';

/**
 * The page to create, change and delete a saved meal. A new one can start with what was logged to a
 * meal.
 */
@Component({
  selector: 'app-saved-meal-page',
  imports: [
    Button,
    Card,
    Checkbox,
    Dialog,
    FoodFormField,
    FoodPicker,
    FoodRows,
    FormsModule,
    LoadError,
    Message,
    OpenFoodFactsCredit,
    RouterLink,
    Skeleton,
    TranslocoDirective,
  ],
  templateUrl: './saved-meal-page.html',
  styleUrl: './saved-meal-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SavedMealPage {
  private readonly api = inject(SavedMealsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly focusLater = injectFocusLater();
  private readonly numbers = inject(Numbers);
  private readonly router = inject(Router);
  private readonly selected = inject(SelectedDay);
  private readonly session = inject(SessionService);
  // PrimeNG's card reads "#title" as a template.
  private readonly heading = viewChild<string, ElementRef<HTMLElement>>('heading', {
    read: ElementRef,
  });

  /** The ID in the address, or {@link NEW}. */
  readonly id = input.required<string>();
  /** The meal of the selected day whose foods a new saved meal starts with. */
  readonly from = input<string>();

  protected readonly isNew = computed(() => this.id() === NEW);
  private readonly source = computed(() => {
    const meal = this.from();
    return this.isNew() && isMeal(meal) ? { day: this.selected.day(), meal } : null;
  });
  protected readonly start = resource({
    params: () => {
      const userId = this.session.userId();
      return userId
        ? { userId, id: this.id(), isNew: this.isNew(), source: this.source() }
        : undefined;
    },
    loader: async ({ params: { id, isNew, source } }): Promise<Start> => {
      if (isNew) {
        const foods = source ? await this.api.getLoggedFoods(source.day, source.meal) : [];
        return { savedMeal: null, foods };
      }
      const savedMeal = (await this.api.getSavedMeals()).find((other) => other.id === id) ?? null;
      return { savedMeal, foods: savedMeal?.foods ?? [] };
    },
  });
  /** What was loaded last. Another one fills in the form again. */
  protected readonly started = computed(() =>
    this.start.hasValue() ? this.start.value() : undefined,
  );
  protected readonly savedMeal = computed(() => this.started()?.savedMeal ?? null);
  protected readonly retry = injectRetry(this.start, this.heading);
  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;

  /** Where it is stored. It stays the same until then, so that several attempts add one. */
  private readonly savedMealId = linkedSignal({
    source: this.started,
    computation: () => (this.isNew() ? crypto.randomUUID() : this.id()),
  });
  private readonly attempts = linkedSignal<unknown, readonly SaveAttempt[]>({
    source: this.started,
    computation: () => [],
  });

  protected readonly limits = {
    name: FOOD_LIMITS.nameLength,
    foods: MAX_SAVED_MEAL_FOODS,
    savedMeals: MAX_SAVED_MEALS,
    portions: MAX_PORTIONS,
    /** In one portion, as for every amount. */
    cookedGrams: maxAmount(null, []),
  };
  protected readonly name = linkedSignal(() => this.savedMeal()?.name ?? '');
  private nextKey = 0;
  protected readonly rows = linkedSignal<readonly Row[]>(() =>
    (this.started()?.foods ?? []).map((food) => toRow(food, this.nextKey++, this.numbers)),
  );

  /** Whether the user opened the extra for the portions and the cooked weight. */
  protected readonly severalPortions = linkedSignal(() => usesExtra(this.savedMeal()));
  protected readonly portionsText = linkedSignal(() =>
    usesExtra(this.savedMeal()) ? this.numbers.writeField(this.savedMeal()?.portions) : '',
  );
  protected readonly cookedText = linkedSignal(() =>
    this.numbers.writeField(this.savedMeal()?.cookedGrams),
  );

  /** Whether the user left the field for the name. */
  protected readonly nameVisited = linkedSignal<unknown, boolean>({
    source: this.started,
    computation: () => false,
  });
  /** Whether the user tried to save, which shows all problems. */
  protected readonly submitted = linkedSignal<unknown, boolean>({
    source: this.started,
    computation: () => false,
  });
  private readonly nameProblem = computed(() =>
    findNameProblem(cleanName(this.name()), FOOD_LIMITS.nameLength),
  );
  protected readonly shownNameProblem = computed(() =>
    this.nameVisited() || this.submitted() ? this.nameProblem() : null,
  );
  /** The number of portions, or `null` when it is not valid. */
  private readonly portions = computed(() => {
    const portions = this.severalPortions() ? parseDecimal(this.portionsText(), 0) : 1;
    return isPortions(portions) ? portions : null;
  });
  protected readonly portionsVisited = linkedSignal<unknown, boolean>({
    source: this.started,
    computation: () => false,
  });
  protected readonly shownPortionsProblem = computed(
    () => this.portions() === null && (this.portionsVisited() || this.submitted()),
  );
  /** The cooked weight, or `null` when it is empty or not valid. */
  private readonly cookedGrams = computed(() =>
    this.severalPortions() ? parseDecimal(this.cookedText(), 1) || null : null,
  );
  protected readonly cookedProblem = computed(
    () =>
      this.severalPortions() &&
      this.cookedText().trim() !== '' &&
      (this.cookedGrams() === null ||
        Number(this.cookedGrams()) / (this.portions() ?? 1) > this.limits.cookedGrams),
  );

  /** How many portions the foods can be for, while their number is not valid, too. */
  protected readonly mostPortions = computed(() => this.portions() ?? MAX_PORTIONS);
  /** The foods with a valid amount. */
  private readonly foods = computed(() =>
    this.rows().flatMap((row) => readRow(row, this.mostPortions()) ?? []),
  );
  private readonly whole = computed(() =>
    addUpFoods(this.foods(), {
      portions: this.portions() ?? 1,
      cookedGrams: this.cookedProblem() ? null : this.cookedGrams(),
    }),
  );
  /** What is wrong with the foods together. */
  protected readonly foodsProblem = computed(() => {
    const count = this.rows().length;
    if (count === 0) {
      return this.submitted() ? 'noFoods' : null;
    }
    return count > MAX_SAVED_MEAL_FOODS
      ? 'tooManyFoods'
      : this.portions() !== null && isTooHeavy(this.whole())
        ? this.severalPortions()
          ? 'portionTooHeavy'
          : 'tooHeavy'
        : null;
  });
  protected readonly calories = computed(() => this.whole().nutrients.calories);
  /** What to say about one portion, with its weight when it is known. */
  protected readonly portion = computed(() => {
    const whole = this.whole();
    if (whole.grams === 0 || this.portions() === null) {
      return null;
    }
    const [{ grams }] = servingsOfSavedMeal(whole);
    return {
      calories: roundNutrient('calories', nutrientsInShare(whole).calories),
      grams: whole.cookedGrams === null ? null : roundTo(grams, 1),
    };
  });

  protected readonly saving = signal(false);
  protected readonly problem = linkedSignal<unknown, Problem | null>({
    source: this.started,
    computation: () => null,
  });
  protected readonly confirming = linkedSignal<unknown, boolean>({
    source: this.started,
    computation: () => false,
  });
  protected readonly deleting = signal(false);
  protected readonly deleteFailed = signal(false);

  constructor() {
    // The link that opened the page is gone.
    effect(() => this.heading()?.nativeElement.focus());
  }

  protected add(food: FoundFood): void {
    const serving = food.servings.at(0);
    const amount = {
      amount: serving ? 1 : 100,
      serving: serving?.name ?? null,
      grams: serving?.grams ?? 100,
    };
    const row = toRow({ ...food, foodId: food.id, ...amount }, this.nextKey++, this.numbers);
    this.rows.update((rows) => [...rows, row]);
    this.focusLater(`#amount-${row.key}`);
  }

  /** What had the focus is gone. */
  protected focusPicker(): void {
    this.focusLater('#picker-query');
  }

  protected async save(): Promise<void> {
    if (this.saving()) {
      return;
    }
    this.submitted.set(true);
    const [user, foods] = [this.session.user.value(), this.foods()];
    const portions = this.portions();
    if (
      this.nameProblem() ||
      foods.length !== this.rows().length ||
      portions === null ||
      this.cookedProblem()
    ) {
      this.focusLater('[aria-invalid="true"]');
      return;
    }
    if (this.foodsProblem()) {
      this.focusLater('#picker-query');
      return;
    }
    if (!user) {
      return;
    }
    this.saving.set(true);
    this.problem.set(null);
    const values = { name: this.name(), portions, cookedGrams: this.cookedGrams(), foods };
    this.attempts.update((attempts) => addAttempt(attempts, values));
    const revisions = toRevisions(this.savedMeal()?.revision ?? null, this.attempts());
    try {
      const { name } = await this.api.save(user, this.savedMealId(), { ...revisions, ...values });
      await this.leave({ name, state: 'saved' });
    } catch (error) {
      this.problem.set(describeProblem(error));
      this.keepMissing(error);
      if (!this.destroyRef.destroyed) {
        await this.session.restartIfEnded(error);
      }
    } finally {
      this.saving.set(false);
      // The button loses the focus while it is disabled, or right after a quick answer.
      if (this.problem() && this.document.activeElement?.matches('body, :disabled')) {
        this.focusLater('[data-testid="saved-meal-save"] button');
      }
    }
  }

  /** Goes back to where the user came from. */
  protected cancel(): void {
    const source = this.source();
    void (source
      ? this.router.navigate(['/meals', source.meal], {
          queryParams: this.selected.queryFor(source.day),
        })
      : this.router.navigate(['/my-foods']));
  }

  protected askToDelete(): void {
    this.deleteFailed.set(false);
    this.confirming.set(true);
  }

  /** Returns the focus to the button that opened the dialog, because PrimeNG does not. */
  protected focusDeleteOpener(): void {
    this.focusLater('[data-testid="delete-saved-meal"] button');
  }

  protected async delete({ id, name }: SavedMeal): Promise<void> {
    const user = this.session.user.value();
    if (!user || this.deleting()) {
      return;
    }
    this.deleting.set(true);
    this.deleteFailed.set(false);
    try {
      await this.api.delete(user, id);
      this.confirming.set(false);
      await this.leave({ name, state: 'deleted' });
    } catch (error) {
      this.deleteFailed.set(true);
      // Escape can have closed the dialog, which shows the problem.
      this.confirming.set(true);
      await this.session.restartIfEnded(error);
    } finally {
      this.deleting.set(false);
    }
  }

  protected reload(): void {
    this.start.reload();
    // The button is gone when it is loaded.
    this.heading()?.nativeElement.focus();
  }

  /** Opens My foods, which says what happened. The user can have left the page meanwhile. */
  private async leave(change: LastChange): Promise<void> {
    if (!this.destroyRef.destroyed) {
      await this.router.navigate(['/my-foods'], { info: change });
    }
  }

  /** Keeps the foods that are gone as they are shown, so that they can be saved without their ID. */
  private keepMissing(error: unknown): void {
    if (!(error instanceof HttpErrorResponse && error.status === 424)) {
      return;
    }
    const { missing } = error.error as MissingFoodsResponse;
    this.rows.update((rows) =>
      rows.map((row) =>
        row.food.foodId !== null && missing.includes(row.food.foodId)
          ? { ...row, food: { ...row.food, foodId: null } }
          : row,
      ),
    );
  }
}

function describeProblem(error: unknown): Problem {
  switch (error instanceof HttpErrorResponse && error.status) {
    case 404:
      return 'gone';
    case 412:
      return 'changedElsewhere';
    case 422:
      return 'tooMany';
    case 424:
      return 'foodsGone';
    default:
      return 'failed';
  }
}
