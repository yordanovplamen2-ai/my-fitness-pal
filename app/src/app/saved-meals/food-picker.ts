import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  inject,
  output,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { type FoundFood, MAX_FOOD_QUERY_LENGTH } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { InputText } from 'primeng/inputtext';
import { Skeleton } from 'primeng/skeleton';
import { LoadError } from '../core/load-error';
import { FoodList, type LoggableFood } from '../foods/food-list';
import { FoodsApiService } from '../foods/foods-api.service';
import { SessionService } from '../session/session.service';

/** How long the user has to stop typing before the search starts. */
const DEBOUNCE_MS = 250;

/**
 * Searches for a food to add to a saved meal.
 */
@Component({
  selector: 'app-food-picker',
  imports: [FoodList, InputText, LoadError, Skeleton, TranslocoDirective],
  templateUrl: './food-picker.html',
  styleUrl: './food-picker.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FoodPicker {
  private readonly api = inject(FoodsApiService);
  private readonly session = inject(SessionService);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private timer?: ReturnType<typeof setTimeout>;

  readonly chosen = output<FoundFood>();

  protected readonly query = signal('');
  protected readonly maxLength = MAX_FOOD_QUERY_LENGTH;
  protected readonly answer = resource({
    params: () => this.query() || undefined,
    loader: ({ params: query }) => this.api.search(query),
  });
  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected type(event: Event): void {
    this.search((event.target as HTMLInputElement).value.trim(), DEBOUNCE_MS);
  }

  protected choose(food: LoggableFood): void {
    // The search finds only such foods.
    this.chosen.emit(food as FoundFood);
    const field = this.field()?.nativeElement;
    if (field) {
      field.value = '';
    }
    this.search('', 0);
  }

  protected async retry(): Promise<void> {
    if (await this.session.restartIfEnded(this.answer.error())) {
      this.field()?.nativeElement.focus();
      this.answer.reload();
    }
  }

  private search(query: string, delay: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.query.set(query), query ? delay : 0);
  }
}
