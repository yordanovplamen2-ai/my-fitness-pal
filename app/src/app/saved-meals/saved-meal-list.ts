import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  resource,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { ButtonDirective } from 'primeng/button';
import { Skeleton } from 'primeng/skeleton';
import { FoodTexts } from '../core/food-texts';
import { injectRetry } from '../core/inject-retry';
import { LoadError } from '../core/load-error';
import { OpenFoodFactsCredit } from '../foods/open-food-facts-credit';
import { SessionService } from '../session/session.service';
import { describeSavedMeal } from './describe-saved-meal';
import { SavedMealFoods } from './saved-meal-foods';
import { SavedMealsApiService } from './saved-meals-api.service';

/**
 * Lists the user's saved meals, with links to add and change them.
 */
@Component({
  selector: 'app-saved-meal-list',
  imports: [
    ButtonDirective,
    LoadError,
    OpenFoodFactsCredit,
    RouterLink,
    SavedMealFoods,
    Skeleton,
    TranslocoDirective,
  ],
  templateUrl: './saved-meal-list.html',
  styleUrls: ['../diary/food-row.css', './saved-meal-list.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SavedMealList {
  private readonly api = inject(SavedMealsApiService);
  private readonly session = inject(SessionService);
  private readonly texts = inject(FoodTexts);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  /** Whether the page credits Open Food Facts already. */
  readonly credited = input.required<boolean>();

  protected readonly loaded = resource({
    params: this.session.userId,
    loader: () => this.api.getSavedMeals(),
  });
  protected readonly rows = computed(() =>
    this.loaded.hasValue()
      ? this.loaded.value().map((savedMeal) => describeSavedMeal(savedMeal, this.texts))
      : null,
  );
  protected readonly retry = injectRetry(this.loaded, this.heading);
  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;
}
