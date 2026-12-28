import {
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
  caloriesInFood,
  type Entry,
  type Food,
  isMeal,
  MAX_FOOD_QUERY_LENGTH,
  type Meal,
  roundNutrient,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Card } from 'primeng/card';
import { InputText } from 'primeng/inputtext';
import { Skeleton } from 'primeng/skeleton';
import { LoadError } from '../core/load-error';
import { SelectedDay } from '../core/selected-day';
import { DayNote } from '../diary/day-note';
import { EntriesApiService } from '../diary/entries-api.service';
import { PreselectedMeal } from '../diary/preselected-meal';
import { UndoNotice } from '../diary/undo-notice';
import { SessionService } from '../session/session.service';
import { AddFood } from './add-food';
import { FoodsApiService } from './foods-api.service';

/** How long the user has to stop typing before the search starts. */
const DEBOUNCE_MS = 250;

interface Results {
  readonly query: string;
  readonly foods: readonly Food[];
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
  imports: [AddFood, Card, DayNote, InputText, LoadError, Skeleton, TranslocoDirective, UndoNotice],
  templateUrl: './food-search.html',
  styleUrls: ['../diary/food-row.css', './food-search.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FoodSearch {
  private readonly api = inject(FoodsApiService);
  private readonly entriesApi = inject(EntriesApiService);
  private readonly session = inject(SessionService);
  private readonly preselected = inject(PreselectedMeal);
  private readonly field = viewChild<ElementRef<HTMLElement>>('field');
  private readonly notice = viewChild(UndoNotice);
  private readonly query = signal('');
  private timer?: ReturnType<typeof setTimeout>;

  /** Whether food can be logged to the selected day. */
  protected readonly loggable = inject(SelectedDay).loggable;
  /** The meal in the address, which a meal's Log button sets. */
  readonly meal = input<string>();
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
  private readonly results = linkedSignal<Results | 'loading' | undefined, Results | undefined>({
    source: () =>
      this.answer.isLoading()
        ? 'loading'
        : this.answer.hasValue()
          ? this.answer.value()
          : undefined,
    computation: (source, previous) => (source === 'loading' ? previous?.value : source),
  });

  /** The last answer, with what each food shows. */
  protected readonly shown = computed(() => {
    const results = this.results();
    return results && { query: results.query, foods: results.foods.map(describe) };
  });

  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;

  constructor() {
    this.preselected.open();
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    // The button or link that opened the page is gone.
    effect(() => this.field()?.nativeElement.focus());
  }

  protected type(event: Event): void {
    const query = (event.target as HTMLInputElement).value.trim();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.query.set(query), query ? DEBOUNCE_MS : 0);
  }

  protected async retry(): Promise<void> {
    if (!(await this.session.restartIfEnded(this.answer.error()))) {
      return;
    }
    // The button is gone when the search succeeds.
    this.field()?.nativeElement.focus();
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

function describe(food: Food) {
  const serving = food.servings.at(0);
  const grams = serving?.grams ?? 100;
  return {
    source: food,
    id: food.id,
    name: food.name,
    serving: serving?.name,
    grams: grams.toLocaleString(),
    calories: caloriesInFood(food, grams).toLocaleString(),
  };
}
