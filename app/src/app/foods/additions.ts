import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import {
  type Entry,
  type FrequentFood,
  type Meal,
  PORTION,
  roundNutrient,
  roundTo,
  type SavedMeal,
  type SaveEntryRequest,
  type SessionResponse,
} from '@calorie-tracker/shared';
import { CurrentDay } from '../core/current-day';
import { SelectedDay } from '../core/selected-day';
import { EntriesApiService } from '../diary/entries-api.service';
import { SessionService } from '../session/session.service';

/** What one tap adds: the usual amount of a food, or a portion of a saved meal. */
export type Tappable = FrequentFood | SavedMeal;

/** Why a food was not added. */
const PROBLEMS = ['failed', 'gone', 'changed', 'tooHeavy'] as const;
export type AdditionProblem = (typeof PROBLEMS)[number];

/** One amount of a food or saved meal that the user added since the page was opened. */
export interface Addition {
  /** The ID of the entry. */
  readonly id: string;
  /** The ID of the food or saved meal, or `null` when it was deleted. */
  readonly sourceId: string | null;
  readonly name: string;
  readonly day: string;
  readonly meal: Meal;
  readonly state: 'saving' | 'added' | 'undone' | 'undoFailed' | AdditionProblem;
  /** What was stored. It stays after undo, and is `null` when nothing was stored as far as we know. */
  readonly entry: Entry | null;
}

/** How much of a food was added. */
export interface Tally {
  /** How many times. */
  readonly count: number;
  /** How many servings, or `null` when it is in grams or in different servings. */
  readonly amount: number | null;
  readonly serving: string | null;
  readonly grams: number;
}

/**
 * Adds foods and saved meals to the diary and undoes the last one. Provide it in a page, which it belongs to.
 *
 * Each addition is an entry of its own, with an ID that a repeated request keeps. So several can be
 * saved at once, and none is lost or stored twice.
 */
@Injectable()
export class Additions {
  private readonly api = inject(EntriesApiService);
  private readonly currentDay = inject(CurrentDay);
  private readonly selected = inject(SelectedDay);
  private readonly session = inject(SessionService);

  private readonly list = signal<readonly Addition[]>([]);
  /** Everything that was added, in this order. A failed one that is tried again moves to the end. */
  readonly all = this.list.asReadonly();
  /** The last one that was stored, also after undo. */
  readonly last = computed(
    () =>
      this.list()
        .filter(({ entry }) => entry !== null)
        .at(-1) ?? null,
  );
  /** The ID of what is being undone. */
  private readonly undoingId = signal<string | null>(null);
  readonly undoing = computed(() => this.undoingId() !== null);
  /** What to say about the last one, as the key of a text and its values. The meal is a key, too. */
  readonly message = computed(() => {
    const last = this.last();
    if (!last?.entry) {
      return null;
    }
    const { sourceId, day, meal, state, entry } = last;
    const tally = this.tally(sourceId, day, meal);
    const isRepeated = state === 'added' && tally !== null && tally.count > 1;
    return {
      key: isRepeated
        ? tally.amount !== null && entry.isSavedMeal
          ? 'foods.portionAddedAgain'
          : 'foods.addedAgain'
        : `foods.${state}`,
      name: entry.name,
      meal: `today.meal.${meal}`,
      calories: roundNutrient('calories', entry.nutrients.calories).toLocaleString(),
      // Makes each addition a new text, which screen readers read.
      total: ((entry.isSavedMeal ? tally?.amount : null) ?? tally?.grams)?.toLocaleString(),
      undoable: state !== 'undone',
    };
  });

  /** What is being saved or undone. */
  private readonly running = new Map<string, Promise<void>>();

  /**
   * Adds the usual amount of a food, or a saved meal, to the selected day. When it could not be added
   * to the same meal before, it tries that again, because it can have been stored without an answer.
   *
   * @param source - The food or saved meal.
   * @param meal - The meal.
   * @returns The addition once it is stored or has failed, or `undefined` when nobody is signed in.
   */
  async add(source: Tappable, meal: Meal): Promise<Addition | undefined> {
    const user = this.readUser();
    if (!user) {
      return undefined;
    }
    // Midnight can have passed some seconds ago, and the page has to show the new day then.
    this.currentDay.update();
    const day = this.selected.readForLogging();
    const failed = this.findFailed(source.id, day, meal);
    // Undo removes it soon.
    const id = failed && failed.id !== this.undoingId() ? failed.id : crypto.randomUUID();
    const { id: sourceId, name } = source;
    this.moveToEnd({ id, sourceId, name, day, meal, state: 'saving', entry: null });
    await this.track(id, this.save(user, id, source, day, meal));
    return this.list().find((addition) => addition.id === id);
  }

  /**
   * Notes a food that was logged in another way, so that it can be undone.
   *
   * @param entry - What was stored.
   * @param day - Its day.
   */
  record(entry: Entry, day: string): void {
    const { id, name, meal } = entry;
    const sourceId = entry.foodId ?? entry.savedMealId;
    this.moveToEnd({ id, sourceId, name, day, meal, state: 'added', entry });
  }

  /** Removes what was added last. When it is still being saved, it waits for that. */
  async undo(): Promise<void> {
    const user = this.readUser();
    const target = this.list()
      .filter((addition) => !hasFailed(addition))
      .at(-1);
    if (!user || !target || target.state === 'undone' || this.undoing()) {
      return;
    }
    this.undoingId.set(target.id);
    await this.track('undo', this.remove(user, target.id));
    this.undoingId.set(null);
  }

  /**
   * Waits until nothing is being saved or undone.
   *
   * @returns Whether nothing of it is left to try again.
   */
  async settle(): Promise<boolean> {
    const waitedFor = new Set<string | null>();
    while (this.running.size > 0) {
      [...this.running.keys(), this.undoingId()].forEach((id) => waitedFor.add(id));
      await Promise.all(this.running.values());
    }
    return !this.list().some(
      (addition) =>
        waitedFor.has(addition.id) && (hasFailed(addition) || addition.state === 'undoFailed'),
    );
  }

  /**
   * Finds a food or saved meal that could not be added.
   *
   * @param sourceId - Its ID.
   * @param day - The day.
   * @param meal - The meal.
   * @returns The first such addition, or `undefined` when there is none.
   */
  findFailed(sourceId: string, day: string, meal: Meal | null) {
    return this.list()
      .filter(hasFailed)
      .find((other) => other.sourceId === sourceId && other.day === day && other.meal === meal);
  }

  /**
   * Adds up what was added of a food or saved meal, without what was undone.
   *
   * @param sourceId - Its ID.
   * @param day - The day.
   * @param meal - The meal.
   * @returns The amount, or `null` when there is none.
   */
  tally(sourceId: string | null, day: string, meal: Meal | null): Tally | null {
    const entries = this.list().flatMap((addition) =>
      addition.sourceId === sourceId &&
      addition.day === day &&
      addition.meal === meal &&
      isStored(addition)
        ? (addition.entry ?? [])
        : [],
    );
    if (entries.length === 0) {
      return null;
    }
    const sum = (name: 'amount' | 'grams') =>
      roundTo(
        entries.reduce((total, entry) => total + entry[name], 0),
        2,
      );
    const [{ serving }] = entries;
    const inServings = serving !== null && entries.every((entry) => entry.serving === serving);
    return {
      count: entries.length,
      amount: inServings ? sum('amount') : null,
      serving: inServings ? serving : null,
      grams: sum('grams'),
    };
  }

  private async save(
    user: SessionResponse,
    id: string,
    source: Tappable,
    day: string,
    meal: Meal,
  ): Promise<void> {
    try {
      const values = { day, meal, ...describeAmount(source) };
      this.change(id, { state: 'added', entry: await this.api.saveEntry(user, id, values) });
    } catch (error) {
      // The answer can be lost after the food was stored.
      if (!(await this.findStored(id, day))) {
        this.change(id, { state: describeProblem(error) });
        await this.restartIfEnded(error);
        return;
      }
    }
    // Now that the API answers again, it can say what became of the ones without an answer.
    for (const other of this.list().filter(({ state }) => state === 'failed')) {
      void this.findStored(other.id, other.day);
    }
  }

  private async remove(user: SessionResponse, id: string): Promise<void> {
    await this.running.get(id);
    try {
      await this.api.removeEntry(user, id);
      this.list.update((all) =>
        all.flatMap((addition) => {
          if (addition.id !== id) {
            return addition;
          }
          return addition.entry ? { ...addition, state: 'undone' as const } : [];
        }),
      );
    } catch (error) {
      const target = this.list().find((addition) => addition.id === id);
      if (target?.entry) {
        this.moveToEnd({ ...target, state: 'undoFailed' });
      }
      await this.restartIfEnded(error);
    }
  }

  /** Notes an addition as stored when the diary has it. Returns whether it does. */
  private async findStored(id: string, day: string): Promise<boolean> {
    const before = this.list().find((addition) => addition.id === id);
    const entries = await this.api.getEntries(day).catch(() => []);
    const entry = entries.find((stored) => stored.id === id);
    // The user can have tried again meanwhile.
    if (entry && before && this.list().includes(before)) {
      this.change(id, { state: 'added', entry, meal: entry.meal });
    }
    return !!entry;
  }

  private async track(key: string, work: Promise<void>): Promise<void> {
    this.running.set(key, work);
    await work;
    this.running.delete(key);
  }

  private async restartIfEnded(error: unknown): Promise<void> {
    // Several can fail at once.
    if (!this.session.restarting()) {
      await this.session.restartIfEnded(error);
    }
  }

  private readUser(): SessionResponse | null {
    return this.session.user.hasValue() ? this.session.user.value() : null;
  }

  private moveToEnd(addition: Addition): void {
    this.list.update((all) => [...all.filter(({ id }) => id !== addition.id), addition]);
  }

  private change(id: string, changes: Partial<Addition>): void {
    this.list.update((all) =>
      all.map((addition) => (addition.id === id ? { ...addition, ...changes } : addition)),
    );
  }
}

/**
 * Tells whether an addition is in the diary.
 *
 * @param addition - The addition.
 * @returns Whether it was stored and not undone, as far as we know.
 */
export function isStored({ state }: Addition): boolean {
  return state === 'added' || state === 'undoFailed';
}

/**
 * Tells whether a food could not be added.
 *
 * @param addition - The addition.
 * @returns Whether its state is a problem.
 */
export function hasFailed(
  addition: Addition,
): addition is Addition & { readonly state: AdditionProblem } {
  return (PROBLEMS as readonly string[]).includes(addition.state);
}

function describeAmount(
  source: Tappable,
): Pick<SaveEntryRequest, 'foodId' | 'savedMealId' | 'amount' | 'serving'> {
  if ('foods' in source) {
    return { savedMealId: source.id, amount: 1, serving: PORTION };
  }
  const { amount, serving } = source.usual;
  return { foodId: source.id, amount, serving };
}

function describeProblem(error: unknown): AdditionProblem {
  switch (error instanceof HttpErrorResponse && error.status) {
    case 404:
      return 'gone';
    // Its owner removed or changed the serving.
    case 400:
      return 'changed';
    // The foods of a saved meal got heavier.
    case 422:
      return 'tooHeavy';
    default:
      return 'failed';
  }
}
