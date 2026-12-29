import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  type Entry,
  isMeal,
  type Meal,
  nutrientsPer100g,
  roundNutrient,
  type SessionResponse,
  totalNutrients,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { Skeleton } from 'primeng/skeleton';
import { FoodTexts } from '../core/food-texts';
import { injectRetry } from '../core/inject-retry';
import { LoadError } from '../core/load-error';
import { SelectedDay } from '../core/selected-day';
import { CopyToDay } from '../diary/copy-to-day';
import { DayNote } from '../diary/day-note';
import { EntriesApiService } from '../diary/entries-api.service';
import { type DialogFood, EntryDialog, type EntryValues } from '../diary/entry-dialog';
import type { LastChange } from '../diary/last-change';
import { UndoNotice } from '../diary/undo-notice';
import { OpenFoodFactsCredit } from '../foods/open-food-facts-credit';
import { NotFound } from '../not-found/not-found';
import { SessionService } from '../session/session.service';

/** An entry in the dialog. */
type EditedEntry = DialogFood & { readonly entry: Entry };

/**
 * The page of one meal of the selected day, to change and remove what was logged.
 */
@Component({
  selector: 'app-meal-page',
  imports: [
    ButtonDirective,
    Card,
    CopyToDay,
    DayNote,
    EntryDialog,
    LoadError,
    OpenFoodFactsCredit,
    NotFound,
    RouterLink,
    Skeleton,
    TranslocoDirective,
    UndoNotice,
  ],
  templateUrl: './meal-page.html',
  styleUrls: ['../diary/food-row.css', './meal-page.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MealPage {
  private readonly api = inject(EntriesApiService);
  private readonly session = inject(SessionService);
  protected readonly texts = inject(FoodTexts);
  // PrimeNG's card reads "#title" as a template.
  private readonly heading = viewChild<string, ElementRef<HTMLElement>>('heading', {
    read: ElementRef,
  });
  private readonly dialog = viewChild<EntryDialog<EditedEntry>>(EntryDialog);
  private readonly notice = viewChild<UndoNotice>('notice');
  private readonly copying = viewChild(CopyToDay);

  /** The meal in the address. */
  readonly meal = input.required<string>();
  protected readonly knownMeal = computed(() => {
    const meal = this.meal();
    return isMeal(meal) ? meal : null;
  });

  protected readonly selected = inject(SelectedDay);
  /** What was logged that day, to all meals. */
  protected readonly day = resource({
    params: this.selected.day,
    loader: ({ params: day }) => this.api.getEntries(day),
  });
  protected readonly shown = computed(() => {
    if (!this.day.hasValue()) {
      return null;
    }
    const entries = this.day.value().filter(({ meal }) => meal === this.meal());
    const total = totalNutrients(entries.map(({ nutrients }) => nutrients));
    return {
      entries: entries.map((entry) => describe(entry, this.texts)),
      calories: total.calories,
    };
  });
  protected readonly retry = injectRetry(this.day, this.heading);
  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;

  /** The meal chosen in the dialog. */
  protected readonly editedMeal = signal<Meal | null>(null);
  /** The saved meal in the dialog, or `null` for a food. */
  protected readonly editedSavedMeal = computed(() => {
    const entry = this.dialog()?.food()?.entry;
    return entry?.isSavedMeal ? entry : null;
  });
  /** Also what the page for the foods of an entry did before it opened this one. */
  protected readonly lastChange = signal<LastChange | null>(
    (inject(Router).currentNavigation()?.extras.info as LastChange | undefined) ?? null,
  );
  protected readonly undoable = computed(() => {
    const state = this.lastChange()?.state;
    return state === 'removed' || state === 'restoreFailed';
  });
  /** The ID of the entry that is being removed or restored. */
  protected readonly busy = signal<string | null>(null);

  constructor() {
    if (this.lastChange()) {
      // The button that opened the page is gone. Later changes keep the focus where it is.
      const opened = effect(() => {
        const heading = this.heading();
        if (heading) {
          heading.nativeElement.focus();
          opened.destroy();
        }
      });
    }
  }

  protected edit(entry: Entry): void {
    const { name, nameBg, servings, whole, amount, serving, meal, nutrients, grams } = entry;
    const food = whole ? { whole } : nutrientsPer100g(nutrients, grams);
    this.dialog()?.open({ entry, name, nameBg, servings, ...food }, { amount, serving, meal });
  }

  protected readonly change = async (
    user: SessionResponse,
    { entry }: EditedEntry,
    values: EntryValues,
  ): Promise<Entry | null> => {
    try {
      return await this.api.changeEntry(user, entry.id, values);
    } catch (error) {
      if (!isMissing(error)) {
        throw error;
      }
      this.leaveOut(entry, 'gone');
      return null;
    }
  };

  protected reload(): void {
    this.day.reload();
  }

  protected showChanged(changed: Entry): void {
    this.refresh((entries) => entries.map((entry) => (entry.id === changed.id ? changed : entry)));
    const state = changed.meal === this.meal() ? 'changed' : 'moved';
    this.say({ entry: changed, state });
  }

  protected remove(entry: Entry): Promise<void> {
    return this.run(entry, 'removeFailed', async (user) => {
      await this.api.removeEntry(user, entry.id);
      this.leaveOut(entry, 'removed');
    });
  }

  protected restore(): Promise<void> | undefined {
    const entry = this.lastChange()?.entry;
    return (
      entry &&
      this.run(entry, 'restoreFailed', async (user) => {
        await this.api.restoreEntry(user, entry.id);
        this.say({ entry, state: 'restored' });
        this.refresh((entries) => entries);
      })
    );
  }

  /** Runs one removal or undo at a time, because only the last removal can be undone. */
  private async run(
    entry: Entry,
    failed: LastChange['state'],
    action: (user: SessionResponse) => Promise<void>,
  ): Promise<void> {
    const user = this.session.user.value();
    if (!user || this.busy()) {
      return;
    }
    this.busy.set(entry.id);
    try {
      await action(user);
    } catch (error) {
      if (isMissing(error)) {
        this.leaveOut(entry, 'gone');
        return;
      }
      this.say({ entry, state: failed });
      await this.session.restartIfEnded(error);
    } finally {
      this.busy.set(null);
      this.notice()?.focusIfLost();
    }
  }

  /** Says what happened last, instead of a copy. */
  private say(change: LastChange): void {
    this.copying()?.dismiss();
    this.lastChange.set(change);
  }

  private leaveOut(entry: Entry, state: LastChange['state']): void {
    this.refresh((entries) => entries.filter(({ id }) => id !== entry.id));
    this.say({ entry, state });
  }

  /** Shows a change right away, and loads the day again for changes from elsewhere. */
  private refresh(change: (entries: readonly Entry[]) => readonly Entry[]): void {
    if (this.day.hasValue()) {
      this.day.set(change(this.day.value()));
    }
    this.day.reload();
  }
}

function describe(entry: Entry, texts: FoodTexts) {
  const { amount, serving, grams, servings } = entry;
  return {
    source: entry,
    id: entry.id,
    name: texts.name(entry),
    amount,
    isSavedMeal: entry.isSavedMeal,
    servings: serving === null ? null : texts.count(amount, serving, grams, servings),
    grams,
    calories: roundNutrient('calories', entry.nutrients.calories),
  };
}

function isMissing(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 404;
}
