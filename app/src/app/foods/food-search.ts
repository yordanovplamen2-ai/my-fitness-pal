import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { type Food, MAX_FOOD_QUERY_LENGTH, nutrientForAmount } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Card } from 'primeng/card';
import { InputText } from 'primeng/inputtext';
import { Skeleton } from 'primeng/skeleton';
import { LoadError } from '../core/load-error';
import { SessionService } from '../session/session.service';
import { FoodsApiService } from './foods-api.service';

/** How long the user has to stop typing before the search starts. */
const DEBOUNCE_MS = 250;

interface Results {
  readonly query: string;
  readonly foods: readonly Food[];
}

/**
 * The page to search for foods, which searches while the user types.
 */
@Component({
  selector: 'app-food-search',
  imports: [Card, InputText, LoadError, Skeleton, TranslocoDirective],
  templateUrl: './food-search.html',
  styleUrl: './food-search.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FoodSearch {
  private readonly api = inject(FoodsApiService);
  private readonly session = inject(SessionService);
  private readonly field = viewChild<ElementRef<HTMLElement>>('field');
  private readonly query = signal('');
  private timer?: ReturnType<typeof setTimeout>;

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
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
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
}

function describe({ id, name, calories, servings }: Food) {
  const serving = servings.at(0);
  const grams = serving?.grams ?? 100;
  return {
    id,
    name,
    serving: serving?.name,
    grams: grams.toLocaleString(),
    calories: Math.round(nutrientForAmount(calories, grams)).toLocaleString(),
  };
}
