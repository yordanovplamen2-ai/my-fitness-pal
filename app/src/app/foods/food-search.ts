import { DOCUMENT } from '@angular/common';
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import {
  type Entry,
  type FoundFood,
  hasEveryWord,
  isFromVolunteers,
  isMeal,
  MAX_FOOD_QUERY_LENGTH,
  type Meal,
  MEALS,
  type MyFood,
  readQueryWords,
  removeAccents,
} from '@calorie-tracker/shared';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { injectFocusIfLost } from '../core/inject-focus-if-lost';
import { LoadError } from '../core/load-error';
import { SelectedDay } from '../core/selected-day';
import { DayNote } from '../diary/day-note';
import { PreselectedMeal } from '../diary/preselected-meal';
import { SavedMealsApiService } from '../saved-meals/saved-meals-api.service';
import { SessionService } from '../session/session.service';
import { AddFood } from './add-food';
import { Additions, type Tappable } from './additions';
import { FoodForm } from './food-form';
import { FoodList } from './food-list';
import { FoodsApiService } from './foods-api.service';
import { LogBar } from './log-bar';
import { MoreFoods } from './more-foods';
import { OpenFoodFactsCredit } from './open-food-facts-credit';
import { reloadAfterSave } from './reload-after-save';
import { TapList } from './tap-list';

/** How long the user has to stop typing before the search starts. */
const DEBOUNCE_MS = 250;

/** How many saved meals are shown at first, so that the frequent foods stay near the top. */
const FIRST_SAVED_MEALS = 5;

interface Results {
  readonly query: string;
  readonly foods: readonly FoundFood[];
}

/**
 * The page to search for foods and saved meals and log them. It shows the saved meals and the frequent
 * foods until the user types, and then searches while they do.
 */
@Component({
  selector: 'app-food-search',
  imports: [
    AddFood,
    Button,
    Card,
    DayNote,
    FoodForm,
    FoodList,
    FormsModule,
    InputText,
    LoadError,
    LogBar,
    Message,
    MoreFoods,
    OpenFoodFactsCredit,
    Skeleton,
    TapList,
    TranslocoDirective,
  ],
  providers: [Additions],
  templateUrl: './food-search.html',
  styleUrl: './food-search.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FoodSearch {
  private readonly additions = inject(Additions);
  private readonly api = inject(FoodsApiService);
  private readonly document = inject(DOCUMENT);
  private readonly focusIfLost = injectFocusIfLost();
  private readonly savedMealsApi = inject(SavedMealsApiService);
  private readonly session = inject(SessionService);
  private readonly preselected = inject(PreselectedMeal);
  private readonly router = inject(Router);
  private readonly addFood = viewChild(AddFood);
  protected readonly field = viewChild<ElementRef<HTMLElement>>('field');
  private readonly mealSelect = viewChild<ElementRef<HTMLElement>>('mealSelect');
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  protected readonly query = signal('');
  /** What the search field starts with when it is shown again. */
  protected readonly startText = signal('');
  /** A food that the user just added, until it can be logged. */
  private readonly newFood = signal<MyFood | null>(null);
  /** The food that the form corrects, or `null` when it adds a missing one. */
  protected readonly original = signal<FoundFood | null>(null);
  /** The name of a corrected copy whose original was gone when it was saved. */
  protected readonly withoutOriginal = signal<string | null>(null);
  private timer?: ReturnType<typeof setTimeout>;

  /** Whether food can be logged to the selected day. */
  protected readonly loggable = inject(SelectedDay).loggable;
  /** The meal in the address, which a meal's Log button sets. */
  readonly meal = input<string>();
  /**
   * Whether the user adds a missing food. It is in the address, so that the browser's Back returns to
   * the search.
   */
  readonly adding = input(false, { transform: booleanAttribute });
  /** The meal that the user picked, with a Log button or in the dialog. The next "+" forgets it. */
  protected readonly pickedMeal = linkedSignal<Meal | null>(() => {
    this.preselected.opening();
    const meal = this.meal();
    return isMeal(meal) ? meal : null;
  });
  /** The meal to add to, or `null` until the user chooses one. */
  protected readonly chosenMeal = computed(() => this.pickedMeal() ?? this.preselected.meal());

  protected readonly meals = MEALS;
  /** Whether the user tapped a food before choosing a meal. */
  protected readonly mealMissing = linkedSignal<unknown, boolean>({
    source: this.chosenMeal,
    computation: () => false,
  });

  /** The frequent foods. They keep their order while the user adds some. */
  protected readonly frequent = resource({
    // Loads again for another user, and not while nobody is signed in.
    params: () => (this.loggable() ? this.session.userId() : undefined),
    loader: () => this.api.getFrequent(),
  });

  /** The user's saved meals. They keep their order while the user adds some. */
  protected readonly savedMeals = resource({
    params: () => (this.loggable() ? this.session.userId() : undefined),
    loader: () => this.savedMealsApi.getSavedMeals(),
  });
  /** The ones that match what the user typed, or all. */
  private readonly matchingSavedMeals = computed(() => {
    const words = readQueryWords(this.query());
    const all = this.savedMeals.hasValue() ? this.savedMeals.value() : [];
    if (words.length === 0) {
      // Something like "%" finds nothing.
      return this.query() ? [] : all;
    }
    const find = (allowTypos: boolean) =>
      all.filter(({ name }) => hasEveryWord(removeAccents(name.toLowerCase()), words, allowTypos));
    const exact = find(false);
    if (exact.length > 0 || this.results()?.query !== this.query()) {
      return exact;
    }
    // As for foods, similar names only count when nothing has the words themselves.
    const foods = this.results()?.foods ?? [];
    const isFound = foods.some(({ name, nameBg }) =>
      [name, nameBg ?? ''].some((own) => hasEveryWord(removeAccents(own.toLowerCase()), words)),
    );
    return isFound ? [] : find(true);
  });
  /** Whether the user wants to see more than the first ones. */
  protected readonly allSavedMealsWanted = signal(false);
  protected readonly shownSavedMeals = computed(() =>
    this.query() || this.allSavedMealsWanted()
      ? this.matchingSavedMeals()
      : this.matchingSavedMeals().slice(0, FIRST_SAVED_MEALS),
  );
  protected readonly hiddenSavedMeals = computed(
    () => this.matchingSavedMeals().length - this.shownSavedMeals().length,
  );

  protected readonly maxLength = MAX_FOOD_QUERY_LENGTH;

  /** The answer for the current query. A late answer for an earlier one is ignored. */
  protected readonly answer = resource({
    params: () => this.query() || undefined,
    loader: async ({ params: query }): Promise<Results> => ({
      query,
      foods: await this.api.search(query),
    }),
  });

  /** The last answer, which stays while the next one loads. */
  protected readonly results = linkedSignal<Results | 'loading' | undefined, Results | undefined>({
    source: () =>
      this.answer.isLoading()
        ? 'loading'
        : this.answer.hasValue()
          ? this.answer.value()
          : undefined,
    computation: (source, previous) => (source === 'loading' ? previous?.value : source),
  });

  /**
   * Whether to offer more than what was found. Foods from other users and Open Food Facts don't
   * count, because they can have any name.
   */
  protected readonly mayBeMissing = computed(
    () => this.results()?.foods.every(isFromVolunteers) ?? false,
  );

  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;

  constructor() {
    this.preselected.open();
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    // The button or link that opened the page is gone. On a phone, the field would open the keyboard
    // over the frequent foods.
    const hasTouch = this.document.defaultView?.matchMedia?.('(pointer: coarse)').matches;
    effect(() => {
      const field = this.field();
      (field && hasTouch ? this.heading() : field)?.nativeElement.focus();
    });
    effect(() => {
      if (this.adding()) {
        this.heading()?.nativeElement.focus();
      }
    });
    reloadAfterSave(this.answer, () => this.adding());
    reloadAfterSave(this.frequent, () => this.adding());
    // A corrected copy can take the place of a food in them.
    reloadAfterSave(this.savedMeals, () => this.adding());
    // Stays after the effect that moves the focus to the field, where the dialog returns it to.
    effect(() => {
      const [food, dialog] = [this.newFood(), this.addFood()];
      if (food && dialog && this.field()) {
        this.newFood.set(null);
        dialog.open(food);
      }
    });
  }

  protected type(event: Event): void {
    const query = (event.target as HTMLInputElement).value.trim();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.query.set(query), query ? DEBOUNCE_MS : 0);
  }

  /** Adds the usual amount of a frequent food, or a saved meal. */
  protected async addOnce(source: Tappable): Promise<void> {
    const meal = this.chosenMeal();
    if (!meal) {
      this.mealMissing.set(true);
      this.mealSelect()?.nativeElement.focus();
      return;
    }
    // It stays while the user adds several foods, also after midnight.
    this.pickedMeal.set(meal);
    const addition = await this.additions.add(source, meal);
    if (addition?.state === 'changed' || addition?.state === 'tooHeavy') {
      ('foods' in source ? this.savedMeals : this.frequent).reload();
    }
  }

  /** Waits for what is being saved, and tells whether the page can be left without losing a food. */
  async canLeave(): Promise<boolean> {
    // After signing out, the page must not stay.
    return this.restarting() || (await this.additions.settle()) || !this.session.userId();
  }

  /** Notes a food that was logged with the dialog. */
  protected noteAdded({ entry, day }: { readonly entry: Entry; readonly day: string }): void {
    this.additions.record(entry, day);
    this.frequent.reload();
  }

  protected async retryFrequent(): Promise<void> {
    if (await this.session.restartIfEnded(this.frequent.error())) {
      this.frequent.reload();
    }
  }

  protected async retrySavedMeals(): Promise<void> {
    if (await this.session.restartIfEnded(this.savedMeals.error())) {
      this.savedMeals.reload();
    }
  }

  protected showAllSavedMeals(): void {
    const [next] = this.matchingSavedMeals().slice(FIRST_SAVED_MEALS);
    this.allSavedMealsWanted.set(true);
    // The button is gone.
    this.focusIfLost(() => this.document.getElementById(`add-${next.id}`) ?? undefined);
  }

  /**
   * Lets the user add the food that was not found, or correct one. The meal and the day stay.
   *
   * @param original - The food to correct.
   */
  protected openForm(original: FoundFood | null = null): void {
    this.original.set(original);
    this.withoutOriginal.set(null);
    this.startText.set(this.query());
    void this.router.navigate([], {
      queryParams: { adding: true },
      queryParamsHandling: 'merge',
    });
  }

  protected closeForm(): Promise<boolean> {
    return this.router.navigate([], {
      queryParams: { adding: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Searches for a food that was just added, and asks for its amount. */
  protected async showNewFood(food: MyFood): Promise<void> {
    this.withoutOriginal.set(this.original() && !food.copyOf ? food.name : null);
    this.startText.set(food.name);
    this.query.set(food.name);
    this.newFood.set(food);
    await this.closeForm();
  }

  /** Shows an added food that another device changed. */
  protected showChanged(id: string): void {
    void this.router.navigate(['/my-foods'], { queryParams: { food: id } });
  }

  protected async retry(): Promise<void> {
    if (!(await this.session.restartIfEnded(this.answer.error()))) {
      return;
    }
    // The button is gone when the search succeeds.
    this.field()?.nativeElement.focus();
    this.answer.reload();
  }

  /** Loads again what is listed, because a food or saved meal was changed or is gone. */
  protected refresh(): void {
    this.answer.reload();
    this.savedMeals.reload();
  }
}
