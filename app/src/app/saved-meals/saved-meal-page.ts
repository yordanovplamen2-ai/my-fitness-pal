import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  amountDecimals,
  amountFromGrams,
  caloriesInFood,
  cleanName,
  findNameProblem,
  FOOD_LIMITS,
  type FoundFood,
  gramsInAmount,
  isMeal,
  isTooHeavy,
  MAX_SAVED_MEAL_FOODS,
  MAX_SAVED_MEALS,
  maxAmount,
  type MissingFoodsResponse,
  nutrientsInSavedMeal,
  parseDecimal,
  type SavedMeal,
  type SavedMealFood,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { injectRetry } from '../core/inject-retry';
import { LoadError } from '../core/load-error';
import { addAttempt, type SaveAttempt, toRevisions } from '../core/save-attempts';
import { SelectedDay } from '../core/selected-day';
import { FoodFormField } from '../foods/food-form-field';
import { OpenFoodFactsCredit } from '../foods/open-food-facts-credit';
import type { LastChange } from '../my-foods/my-foods';
import { SessionService } from '../session/session.service';
import { FoodPicker } from './food-picker';
import { SavedMealsApiService } from './saved-meals-api.service';

/** In the address in place of an ID, for a new saved meal. */
const NEW = 'new';

/** What the form starts with. */
interface Start {
  /** The saved meal to change, or `null` for a new one. */
  readonly savedMeal: SavedMeal | null;
  readonly foods: readonly SavedMealFood[];
}

/** A food in the form, with its amount as it was typed. */
interface Row {
  /** Only for this form. */
  readonly key: number;
  readonly food: SavedMealFood;
  readonly text: string;
  readonly serving: string | null;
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
    Dialog,
    FoodFormField,
    FoodPicker,
    FormsModule,
    InputText,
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
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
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
  };
  protected readonly name = linkedSignal(() => this.savedMeal()?.name ?? '');
  private nextKey = 0;
  private readonly rows = linkedSignal<readonly Row[]>(() =>
    (this.started()?.foods ?? []).map((food) => this.toRow(food)),
  );
  protected readonly shownRows = computed(() => this.rows().map(describe));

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
  /** The foods with a valid amount. */
  private readonly foods = computed(() => this.shownRows().flatMap(({ stored }) => stored ?? []));
  /** What is wrong with the foods together. */
  protected readonly foodsProblem = computed(() => {
    const count = this.rows().length;
    if (count === 0) {
      return this.submitted() ? 'noFoods' : null;
    }
    return count > MAX_SAVED_MEAL_FOODS
      ? 'tooManyFoods'
      : isTooHeavy(this.foods())
        ? 'tooHeavy'
        : null;
  });
  protected readonly calories = computed(() =>
    nutrientsInSavedMeal(this.foods()).calories.toLocaleString(),
  );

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
    const row = this.toRow({
      ...food,
      foodId: food.id,
      amount: serving ? 1 : 100,
      serving: serving?.name ?? null,
      grams: serving?.grams ?? 100,
    });
    this.rows.update((rows) => [...rows, row]);
    this.focusLater(`#amount-${row.key}`);
  }

  protected remove(key: number): void {
    this.rows.update((rows) => rows.filter((row) => row.key !== key));
    this.focusLater('#picker-query');
  }

  protected setText(key: number, text: string): void {
    this.changeRow(key, () => ({ text }));
  }

  /** Switches between servings and grams, and converts the amount. */
  protected setServing(key: number, serving: string | null): void {
    this.changeRow(key, (row) => {
      const grams = weigh(row).grams;
      return {
        serving,
        ...(grams !== null && {
          text: String(amountFromGrams(grams, serving, row.food.servings) || ''),
        }),
      };
    });
  }

  protected async save(): Promise<void> {
    if (this.saving()) {
      return;
    }
    this.submitted.set(true);
    const [user, foods] = [this.session.user.value(), this.foods()];
    if (this.nameProblem() || foods.length !== this.rows().length) {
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
    const values = { name: this.name(), foods };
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

  private toRow(food: SavedMealFood): Row {
    return { key: this.nextKey++, food, text: String(food.amount), serving: food.serving };
  }

  private changeRow(key: number, change: (row: Row) => Partial<Row>): void {
    this.rows.update((rows) =>
      rows.map((row) => (row.key === key ? { ...row, ...change(row) } : row)),
    );
  }

  private focusLater(selector: string): void {
    if (this.destroyRef.destroyed) {
      return;
    }
    afterNextRender(() => this.element.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}

/** Reads a typed amount. The grams are `null` when it is not valid. */
function weigh({ food, text, serving }: Row) {
  const amount = parseDecimal(text, amountDecimals(serving));
  return { amount, grams: gramsInAmount(amount, serving, food.servings) };
}

function describe(row: Row) {
  const { key, food, text, serving } = row;
  const { amount, grams } = weigh(row);
  const { foodId, name, servings } = food;
  const { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt } = food;
  const nutrients = { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt };
  const stored: SavedMealFood | null =
    amount === null || grams === null
      ? null
      : { foodId, name, servings, ...nutrients, amount, serving, grams };
  return {
    key,
    name,
    isGone: foodId === null,
    text,
    serving,
    servings: servings.map((other) => ({ name: other.name, grams: other.grams.toLocaleString() })),
    /** The food to store, or `null` when its amount is not valid. */
    stored,
    calories: grams === null ? null : caloriesInFood(food, grams).toLocaleString(),
    limits: {
      max: maxAmount(serving, servings).toLocaleString(),
      decimals: amountDecimals(serving),
    },
  };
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
