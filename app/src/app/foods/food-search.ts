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
  type Food,
  type FoundFood,
  isMeal,
  MAX_FOOD_QUERY_LENGTH,
  type Meal,
  type MyFood,
  roundNutrient,
} from '@calorie-tracker/shared';
import { Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { LoadError } from '../core/load-error';
import { SelectedDay } from '../core/selected-day';
import { DayNote } from '../diary/day-note';
import { EntriesApiService } from '../diary/entries-api.service';
import { PreselectedMeal } from '../diary/preselected-meal';
import { UndoNotice } from '../diary/undo-notice';
import { SessionService } from '../session/session.service';
import { AddFood } from './add-food';
import { FoodForm } from './food-form';
import { FoodList } from './food-list';
import { FoodsApiService } from './foods-api.service';
import { MoreFoods } from './more-foods';
import { reloadAfterSave } from './reload-after-save';

/** How long the user has to stop typing before the search starts. */
const DEBOUNCE_MS = 250;

interface Results {
  readonly query: string;
  readonly foods: readonly FoundFood[];
}

/** The entry that was added last, which can be removed again. */
interface LastAdded {
  readonly entry: Entry;
  readonly calories: string;
  readonly state: 'added' | 'undone' | 'undoFailed';
}

/**
 * The page to search for foods and log them. It searches while the user types.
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
    InputText,
    LoadError,
    Message,
    MoreFoods,
    Skeleton,
    TranslocoDirective,
    UndoNotice,
  ],
  templateUrl: './food-search.html',
  styleUrl: './food-search.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FoodSearch {
  private readonly api = inject(FoodsApiService);
  private readonly entriesApi = inject(EntriesApiService);
  private readonly session = inject(SessionService);
  private readonly preselected = inject(PreselectedMeal);
  private readonly router = inject(Router);
  private readonly addFood = viewChild(AddFood);
  protected readonly field = viewChild<ElementRef<HTMLElement>>('field');
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly notice = viewChild(UndoNotice);
  protected readonly query = signal('');
  /** What the search field starts with when it is shown again. */
  protected readonly startText = signal('');
  /** A food that the user just added, until it can be logged. */
  private readonly newFood = signal<MyFood | null>(null);
  /** The food that the form corrects, or `null` when it adds a missing one. */
  protected readonly original = signal<Food | null>(null);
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
  protected readonly lastAdded = signal<LastAdded | null>(null);
  protected readonly undoing = signal(false);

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
   * Whether to offer more than what was found. Foods that other users shared don't count, because
   * they can have any name.
   */
  protected readonly mayBeMissing = computed(
    () => this.results()?.foods.every(({ addedBy }) => addedBy === 'other') ?? false,
  );

  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;

  constructor() {
    this.preselected.open();
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    // The button or link that opened the page is gone.
    effect(() => this.field()?.nativeElement.focus());
    effect(() => {
      if (this.adding()) {
        this.heading()?.nativeElement.focus();
      }
    });
    reloadAfterSave(this.answer, () => this.adding());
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

  /**
   * Lets the user add the food that was not found, or correct one. The meal and the day stay.
   *
   * @param original - The food to correct.
   */
  protected openForm(original: Food | null = null): void {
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

  /** Searches again, because a food was changed or is gone. */
  protected refresh(): void {
    this.answer.reload();
  }

  protected showAdded(entry: Entry): void {
    this.show(entry, 'added');
  }

  protected async undo(entry: Entry): Promise<void> {
    const user = this.session.user.value();
    if (!user || this.undoing()) {
      return;
    }
    this.undoing.set(true);
    try {
      await this.entriesApi.removeEntry(user, entry.id);
      // Another food can have been added meanwhile.
      if (this.lastAdded()?.entry === entry) {
        this.show(entry, 'undone');
        this.notice()?.focusIfLost();
      }
    } catch (error) {
      this.show(entry, 'undoFailed');
      await this.session.restartIfEnded(error);
    } finally {
      this.undoing.set(false);
    }
  }

  private show(entry: Entry, state: LastAdded['state']): void {
    const calories = roundNutrient('calories', entry.nutrients.calories).toLocaleString();
    this.lastAdded.set({ entry, calories, state });
  }
}
