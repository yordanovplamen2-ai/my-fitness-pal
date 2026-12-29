import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { MyFood } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button, ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { injectRetry } from '../core/inject-retry';
import { LoadError } from '../core/load-error';
import { FoodForm } from '../foods/food-form';
import { FoodList, type LoggableFood } from '../foods/food-list';
import { MyFoodsApiService } from '../foods/my-foods-api.service';
import { OpenFoodFactsCredit } from '../foods/open-food-facts-credit';
import { reloadAfterSave } from '../foods/reload-after-save';
import { SavedMealList } from '../saved-meals/saved-meal-list';
import { SessionService } from '../session/session.service';

/** In the address in place of a food's ID, for a new food. */
const NEW = 'new';

/** What happened last to a food or a saved meal. */
export interface LastChange {
  readonly name: string;
  readonly state: 'saved' | 'deleted';
}

interface UserFoods {
  readonly userId: string | undefined;
  readonly foods: readonly MyFood[] | undefined;
}

/**
 * The page with the foods that the user added, to add, change and delete them, and with the saved
 * meals.
 */
@Component({
  selector: 'app-my-foods',
  imports: [
    Button,
    ButtonDirective,
    Card,
    Dialog,
    FoodForm,
    FoodList,
    LoadError,
    Message,
    OpenFoodFactsCredit,
    RouterLink,
    SavedMealList,
    Skeleton,
    TranslocoDirective,
  ],
  templateUrl: './my-foods.html',
  styleUrl: './my-foods.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyFoods {
  private readonly api = inject(MyFoodsApiService);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly heading = viewChild<string, ElementRef<HTMLElement>>('heading', {
    read: ElementRef,
  });
  private readonly deleteOpener = viewChild<string, ElementRef<HTMLElement>>('deleteOpener', {
    read: ElementRef,
  });

  /** The ID of the open food in the address, or {@link NEW}, so that the browser's Back closes it. */
  readonly food = input<string>();
  protected readonly newFood = NEW;

  protected readonly loaded = resource({
    params: this.session.userId,
    loader: () => this.api.getFoods(),
  });
  /** The last list, which stays when loading it again fails, so that an open form does too. */
  protected readonly foods = linkedSignal<UserFoods, readonly MyFood[] | undefined>({
    source: () => ({
      userId: this.session.userId(),
      foods: this.loaded.hasValue() ? this.loaded.value() : undefined,
    }),
    computation: ({ userId, foods }, previous) =>
      foods ?? (previous?.source.userId === userId ? previous?.value : undefined),
  });
  /** Whether Open Food Facts has to be credited for a food in the list. */
  protected readonly hasOpenFoodFacts = computed(
    () => this.foods()?.some(({ fromOpenFoodFacts }) => fromOpenFoodFacts) ?? false,
  );
  protected readonly adding = computed(() => this.food() === NEW);
  /**
   * The food to change. It is `undefined` when it does not exist. Loading it again without a change
   * keeps what was typed.
   */
  protected readonly edited = computed(() => this.foods()?.find(({ id }) => id === this.food()), {
    equal: (one, other) => one?.id === other?.id && one?.revision === other?.revision,
  });
  protected readonly retry = injectRetry(this.loaded, this.heading);
  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;

  /** Also what the page of a saved meal did before it opened this one. */
  protected readonly lastChange = signal(
    (this.router.currentNavigation()?.extras.info as LastChange | undefined) ?? null,
  );
  /** Closes when another food is opened. */
  protected readonly confirming = linkedSignal({ source: this.food, computation: () => false });
  protected readonly deleting = signal(false);
  protected readonly deleteFailed = signal(false);

  constructor() {
    // What had the focus is gone when a food is opened or closed.
    effect(() => {
      this.food();
      this.heading()?.nativeElement.focus();
    });
    reloadAfterSave(this.loaded, () => !!this.food());
  }

  protected open(food: LoggableFood): void {
    if ('id' in food) {
      this.lastChange.set(null);
      void this.router.navigate([], { queryParams: { food: food.id } });
    }
  }

  protected close(): Promise<boolean> {
    // Replaces it, because the food can be gone.
    return this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }

  protected async showSaved(food: MyFood): Promise<void> {
    this.lastChange.set({ name: food.name, state: 'saved' });
    // Until the list is loaded again, which also sorts it.
    this.loaded.set([...(this.foods() ?? []).filter(({ id }) => id !== food.id), food]);
    await this.close();
  }

  protected reload(id: string): void {
    this.loaded.reload();
    void this.router.navigate([], { queryParams: { food: id }, replaceUrl: true });
    // The button is gone when the food is loaded.
    this.heading()?.nativeElement.focus();
  }

  protected askToDelete(): void {
    this.deleteFailed.set(false);
    this.confirming.set(true);
  }

  /** Returns the focus to the button that opened the dialog, because PrimeNG does not. */
  protected focusDeleteOpener(): void {
    this.deleteOpener()?.nativeElement.querySelector('button')?.focus();
  }

  protected async deleteFood({ id, name }: MyFood): Promise<void> {
    const user = this.session.user.value();
    if (!user || this.deleting()) {
      return;
    }
    this.deleting.set(true);
    this.deleteFailed.set(false);
    try {
      await this.api.deleteFood(user, id);
      this.lastChange.set({ name, state: 'deleted' });
      this.confirming.set(false);
      if (this.food() === id) {
        await this.close();
      }
      this.loaded.set((this.foods() ?? []).filter((food) => food.id !== id));
    } catch (error) {
      this.deleteFailed.set(true);
      // Escape can have closed the dialog, which shows the problem.
      this.confirming.set(this.food() === id);
      await this.session.restartIfEnded(error);
    } finally {
      this.deleting.set(false);
    }
  }
}
