import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  type ElementRef,
  inject,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAX_DESCRIPTION_LENGTH, type Meal, MEALS } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { injectFocusIfLost } from '../core/inject-focus-if-lost';
import { injectFocusLater } from '../core/inject-focus-later';
import { SelectedDay } from '../core/selected-day';
import { DayNote } from '../diary/day-note';
import { PreselectedMeal } from '../diary/preselected-meal';
import { UndoNotice } from '../diary/undo-notice';
import { OpenFoodFactsCredit } from '../foods/open-food-facts-credit';
import { SessionService } from '../session/session.service';
import { Draft } from './draft';
import { DraftRows } from './draft-rows';

/**
 * The page to log several foods by describing them in words. It shows what it understood as a draft,
 * and logs only what the user confirms.
 */
@Component({
  selector: 'app-describe-page',
  imports: [
    Button,
    Card,
    DayNote,
    DraftRows,
    FormsModule,
    InputText,
    Message,
    OpenFoodFactsCredit,
    TranslocoDirective,
    UndoNotice,
  ],
  providers: [Draft],
  templateUrl: './describe-page.html',
  styleUrls: ['../foods/food-search.css', './describe-page.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DescribePage {
  protected readonly draft = inject(Draft);
  private readonly focusIfLost = injectFocusIfLost();
  private readonly focusLater = injectFocusLater();
  private readonly preselected = inject(PreselectedMeal);
  private readonly session = inject(SessionService);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly mealSelect = viewChild<ElementRef<HTMLElement>>('mealSelect');
  private readonly notice = viewChild(UndoNotice);

  /** Whether food can be logged to the selected day. */
  protected readonly loggable = inject(SelectedDay).loggable;
  protected readonly meals = MEALS;
  protected readonly maxLength = MAX_DESCRIPTION_LENGTH;
  protected readonly isTooLong = computed(() => this.draft.text().length > MAX_DESCRIPTION_LENGTH);

  /** The meal that the user picked. The next "+" forgets it. */
  protected readonly pickedMeal = linkedSignal<unknown, Meal | null>({
    source: this.preselected.opening,
    computation: () => null,
  });
  /** The meal to add to, or `null` until the user chooses one. */
  protected readonly chosenMeal = computed(() => this.pickedMeal() ?? this.preselected.meal());
  /** Whether the user wanted to add the foods before choosing a meal. */
  protected readonly mealMissing = linkedSignal<unknown, boolean>({
    source: this.chosenMeal,
    computation: () => false,
  });

  /** How many parts have a food or saved meal, and how many have none. */
  protected readonly summary = computed(() => {
    const rows = this.draft.rows() ?? [];
    const found = rows.filter(({ match }) => match).length;
    return { found, unknown: rows.length - found };
  });

  constructor() {
    this.preselected.open();
    // Not the field, because it would open the keyboard of a phone over the hint.
    effect(() => this.heading()?.nativeElement.focus());
  }

  protected async read(): Promise<void> {
    if (this.isTooLong()) {
      this.focusLater('#description');
      return;
    }
    await this.draft.read();
    this.focusLater(this.draft.rows() ? '#draft-title' : '#description');
  }

  protected async discard(): Promise<void> {
    await this.draft.discard();
    this.focusStart();
  }

  protected async add(): Promise<void> {
    const meal = this.chosenMeal();
    if (!meal) {
      this.mealMissing.set(true);
      this.mealSelect()?.nativeElement.focus();
      return;
    }
    // It stays for the parts that are left, also after midnight.
    this.pickedMeal.set(meal);
    await this.draft.add(meal);
    if (this.draft.notAdded() > 0) {
      this.focusLater('#draft-title');
    } else {
      this.focusIfLost(() => this.notice()?.element);
    }
  }

  protected async undo(): Promise<void> {
    await this.draft.undo();
    this.notice()?.focusIfLost();
  }

  /** Moves the focus to where the user goes on. */
  protected focusStart(): void {
    this.focusLater(this.draft.rows() ? '#draft-title' : '#description');
  }

  /** Waits for what is being saved, and tells whether the page can be left without losing a food. */
  async canLeave(): Promise<boolean> {
    // After signing out, the page must not stay.
    return this.session.restarting() || (await this.draft.settle()) || !this.session.userId();
  }
}
