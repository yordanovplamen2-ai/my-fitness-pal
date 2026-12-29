import { computed, inject, Injectable, signal } from '@angular/core';
import {
  type FoundFood,
  type Meal,
  roundNutrient,
  type SessionResponse,
} from '@calorie-tracker/shared';
import { CurrentDay } from '../core/current-day';
import { Numbers } from '../core/numbers';
import { SelectedDay } from '../core/selected-day';
import { EntriesApiService } from '../diary/entries-api.service';
import { describeProblem } from '../diary/entry-problem';
import { FoodsApiService } from '../foods/foods-api.service';
import { SessionService } from '../session/session.service';
import { changeUnit, type DraftRow, matchFood, readAmount, toEntry, toRow } from './draft-row';

/** The foods that were added together. */
interface Batch {
  readonly ids: readonly string[];
  readonly meal: Meal;
  readonly calories: number;
  readonly state: 'added' | 'undone' | 'undoFailed';
}

/**
 * The foods in a description, which the user checks before they are logged. Provide it in a page,
 * which it belongs to. The description itself is never stored.
 *
 * Every row has the ID of its entry from the start. So a repeated request changes the entry that is
 * there, and logs nothing twice.
 */
@Injectable()
export class Draft {
  private readonly currentDay = inject(CurrentDay);
  private readonly entriesApi = inject(EntriesApiService);
  private readonly foodsApi = inject(FoodsApiService);
  private readonly numbers = inject(Numbers);
  private readonly selected = inject(SelectedDay);
  private readonly session = inject(SessionService);

  /** What the user typed. Parts that were added or removed are not in it anymore. */
  readonly text = signal('');
  private readonly list = signal<readonly DraftRow[] | null>(null);
  /** The parts, or `null` until the text was read. */
  readonly rows = this.list.asReadonly();
  readonly ready = computed(() => (this.list() ?? []).filter((row) => readAmount(row) !== null));
  readonly calories = computed(() => addUp(this.ready()));

  /** What is being done. Only one thing at a time, so a second tap does nothing. */
  readonly busy = signal<'reading' | 'adding' | 'removing' | 'undoing' | null>(null);
  readonly problem = signal<'empty' | 'readFailed' | 'removeFailed' | null>(null);
  /** How many ready rows could not be added the last time. */
  readonly notAdded = signal(0);
  readonly batch = signal<Batch | null>(null);

  private running: Promise<unknown> = Promise.resolve();

  /**
   * Changes the text.
   *
   * @param text - What the field has now.
   */
  type(text: string): void {
    this.text.set(text);
    this.problem.set(null);
  }

  /** Finds the foods in the text. Nothing is logged. */
  read(): Promise<void> {
    return this.run('reading', async () => {
      if (!this.text().trim()) {
        this.problem.set('empty');
        return;
      }
      try {
        const parts = await this.foodsApi.describe(this.text());
        if (parts.length === 0) {
          this.problem.set('empty');
        } else {
          this.list.set(parts.map((part) => toRow(part, this.numbers)));
        }
      } catch (error) {
        this.problem.set('readFailed');
        await this.session.restartIfEnded(error);
      }
    });
  }

  /** Goes back to the text. */
  discard(): Promise<void> {
    return this.run('removing', async (user) => {
      if (await this.removeStored(user, this.list() ?? [])) {
        this.list.set(null);
      }
    });
  }

  /**
   * Leaves out a part.
   *
   * @param id - The ID of its row.
   */
  remove(id: string): Promise<void> {
    return this.run('removing', async (user) => {
      const rows = this.list() ?? [];
      if (
        await this.removeStored(
          user,
          rows.filter((row) => row.id === id),
        )
      ) {
        this.leaveOut([id]);
      }
    });
  }

  /**
   * Gives a part another food.
   *
   * @param id - The ID of its row.
   * @param food - The food that the user chose.
   */
  async choose(id: string, food: FoundFood): Promise<void> {
    this.change(id, (row) => matchFood(row, food, this.numbers));
    const chosen = this.find(id);
    if (!chosen || chosen.described) {
      return;
    }
    // Without it, 100 g stay, and the row says so.
    const last = await this.foodsApi.getLastAmount(food.id).catch(() => null);
    // The user can have changed the row meanwhile.
    if (last && this.find(id) === chosen && this.busy() !== 'adding') {
      this.change(id, (row) => matchFood(row, food, this.numbers, last));
    }
  }

  /**
   * Changes the amount of a part.
   *
   * @param id - The ID of its row.
   * @param amountText - What the user typed.
   */
  setAmount(id: string, amountText: string): void {
    this.change(id, (row) => ({ ...row, amountText, note: null }));
  }

  /**
   * Switches between servings and grams, and converts the amount.
   *
   * @param id - The ID of its row.
   * @param serving - The name of a serving, or `null` for grams.
   */
  setUnit(id: string, serving: string | null): void {
    this.change(id, (row) => changeUnit(row, serving, this.numbers));
  }

  /**
   * Logs the parts that are ready, one after the other. The rest stays in the draft.
   *
   * @param meal - The meal to log to.
   */
  add(meal: Meal): Promise<void> {
    return this.run('adding', async (user) => {
      // Midnight can have passed some seconds ago, and the page has to show the new day then.
      this.currentDay.update();
      const day = this.selected.readForLogging();
      const ready = this.ready();
      const added: DraftRow[] = [];
      for (const row of ready) {
        const outcome = await this.save(user, row, day, meal);
        if (outcome === 'added') {
          added.push(row);
        } else if (outcome === 'noAnswer') {
          // The others would wait for an answer, too.
          break;
        }
      }
      if (added.length > 0) {
        const ids = added.map(({ id }) => id);
        this.batch.set({ ids, meal, calories: addUp(added), state: 'added' });
        this.leaveOut(ids);
      }
      this.notAdded.set(ready.length - added.length);
    });
  }

  /** Removes from the diary what was added last. */
  undo(): Promise<void> {
    return this.run('undoing', async (user) => {
      const batch = this.batch();
      if (!batch || batch.state === 'undone') {
        return;
      }
      try {
        for (const id of batch.ids) {
          await this.entriesApi.removeEntry(user, id);
        }
        this.batch.set({ ...batch, state: 'undone' });
      } catch (error) {
        this.batch.set({ ...batch, state: 'undoFailed' });
        await this.session.restartIfEnded(error);
      }
    });
  }

  /**
   * Waits until nothing is being saved.
   *
   * @returns Whether nothing went wrong meanwhile that the user has to see.
   */
  async settle(): Promise<boolean> {
    if (this.busy() === null || this.busy() === 'reading') {
      return true;
    }
    await this.running;
    return this.notAdded() === 0 && this.problem() === null && this.batch()?.state !== 'undoFailed';
  }

  private async save(
    user: SessionResponse,
    row: DraftRow,
    day: string,
    meal: Meal,
  ): Promise<'added' | 'refused' | 'noAnswer'> {
    const entry = toEntry(row);
    if (!entry) {
      return 'refused';
    }
    try {
      await this.entriesApi.saveEntry(user, row.id, { day, meal, ...entry });
      return 'added';
    } catch (error) {
      const problem = describeProblem(error);
      if (problem === 'failed' && (await this.isStored(row, day, meal, entry))) {
        return 'added';
      }
      this.change(row.id, (current) => ({
        ...current,
        problem,
        maybeStored: current.maybeStored || problem === 'failed',
      }));
      if (problem === 'failed') {
        await this.session.restartIfEnded(error);
        return 'noAnswer';
      }
      return 'refused';
    }
  }

  /** Looks in the diary for a row whose answer was lost, as it is now. */
  private async isStored(
    { id }: DraftRow,
    day: string,
    meal: Meal,
    { foodId, savedMealId, amount, serving }: NonNullable<ReturnType<typeof toEntry>>,
  ): Promise<boolean> {
    const entries = await this.entriesApi.getEntries(day).catch(() => []);
    return entries.some(
      (stored) =>
        stored.id === id &&
        stored.meal === meal &&
        stored.foodId === (foodId ?? null) &&
        stored.savedMealId === (savedMealId ?? null) &&
        stored.amount === amount &&
        stored.serving === serving,
    );
  }

  /** Removes the entries of rows that leave the draft, when they can be in the diary. */
  private async removeStored(user: SessionResponse, rows: readonly DraftRow[]): Promise<boolean> {
    try {
      for (const { id } of rows.filter(({ maybeStored }) => maybeStored)) {
        await this.entriesApi.removeEntry(user, id);
      }
      return true;
    } catch (error) {
      this.problem.set('removeFailed');
      await this.session.restartIfEnded(error);
      return false;
    }
  }

  private async run(
    what: 'reading' | 'adding' | 'removing' | 'undoing',
    work: (user: SessionResponse) => Promise<void>,
  ): Promise<void> {
    const user = this.session.user.hasValue() ? this.session.user.value() : null;
    if (this.busy() !== null || !user) {
      return;
    }
    this.busy.set(what);
    this.problem.set(null);
    this.notAdded.set(0);
    // It says nothing about what comes now.
    this.batch.update((batch) => (batch?.state === 'undone' ? null : batch));
    this.running = work(user).finally(() => this.busy.set(null));
    await this.running;
  }

  /** Takes rows out of the draft and their words out of the text. */
  private leaveOut(ids: readonly string[]): void {
    const rows = (this.list() ?? []).filter(({ id }) => !ids.includes(id));
    this.list.set(rows.length > 0 ? rows : null);
    this.text.set(rows.map(({ text }) => text).join('\n'));
  }

  private find(id: string): DraftRow | undefined {
    return this.list()?.find((row) => row.id === id);
  }

  private change(id: string, change: (row: DraftRow) => DraftRow): void {
    this.list.update((rows) => rows && rows.map((row) => (row.id === id ? change(row) : row)));
  }
}

function addUp(rows: readonly DraftRow[]): number {
  return roundNutrient(
    'calories',
    rows.reduce((sum, row) => sum + (readAmount(row)?.calories ?? 0), 0),
  );
}
