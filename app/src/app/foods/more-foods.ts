import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  resource,
  viewChild,
} from '@angular/core';
import { isCyrillicWord, type UsdaFood } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Skeleton } from 'primeng/skeleton';
import { LoadError } from '../core/load-error';
import { SessionService } from '../session/session.service';
import { FoodList, type LoggableFood } from './food-list';
import { FoodsApiService } from './foods-api.service';

/**
 * Looks in USDA's larger database when the user asks for it.
 */
@Component({
  selector: 'app-more-foods',
  imports: [Button, FoodList, LoadError, Skeleton, TranslocoDirective],
  templateUrl: './more-foods.html',
  styleUrl: './more-foods.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MoreFoods {
  private readonly api = inject(FoodsApiService);
  private readonly document = inject(DOCUMENT);
  private readonly session = inject(SessionService);
  private readonly title = viewChild<ElementRef<HTMLElement>>('title');

  /** What the user typed. */
  readonly query = input.required<string>();
  /** The user chose a food. */
  readonly chosen = output<LoggableFood>();

  /** Whether the query can't match, because the names there are in English. */
  protected readonly isCyrillic = computed(() => isCyrillicWord(this.query()));

  /** What to look for. It is empty until the user asks, and again when the query changes. */
  private readonly wanted = linkedSignal<string, string | undefined>({
    source: this.query,
    computation: () => undefined,
  });

  protected readonly answer = resource({
    params: () => this.wanted(),
    loader: ({ params: query }): Promise<readonly UsdaFood[]> => this.api.searchMore(query),
  });

  protected readonly foods = computed(() =>
    this.answer.hasValue() ? this.answer.value() : undefined,
  );

  /** The key of the text that says why it failed. */
  protected readonly problem = computed(() => {
    const error = this.answer.error();
    if (!error) {
      return null;
    }
    switch (error instanceof HttpErrorResponse && error.status) {
      case 429:
        return 'moreFoods.tooMany';
      case 503:
        return 'moreFoods.unavailable';
      default:
        return 'moreFoods.failed';
    }
  });

  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;

  constructor() {
    // The button is gone once there is an answer.
    afterRenderEffect(() => {
      const title = this.title()?.nativeElement;
      if (title && !this.answer.isLoading() && this.document.activeElement === this.document.body) {
        title.focus();
      }
    });
  }

  protected search(): void {
    this.wanted.set(this.query());
  }

  protected async retry(): Promise<void> {
    if (await this.session.restartIfEnded(this.answer.error())) {
      this.answer.reload();
    }
  }
}
