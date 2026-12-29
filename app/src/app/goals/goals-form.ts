import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  caloriesInMacros,
  GOAL_RANGES,
  type Goals,
  gramsToPercentages,
  isCalorieGoal,
  isMacroGoal,
  type Macro,
  type MacroFields,
  MACROS,
  percentagesToGrams,
  totalPercentage,
  type WizardAnswers,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { RadioButton } from 'primeng/radiobutton';
import { injectFocusIfLost } from '../core/inject-focus-if-lost';
import { SessionService } from '../session/session.service';
import { GoalsApiService } from './goals-api.service';

const UNITS = ['grams', 'percentages'] as const;

type Unit = (typeof UNITS)[number];

/** What the macros were before they were converted. */
interface Original {
  readonly macros: MacroFields;
  readonly calories: number | null;
}

const EMPTY: MacroFields = { protein: null, carbs: null, fat: null };

/**
 * The form for the user's daily calories and macros. It saves them from today on.
 */
@Component({
  selector: 'app-goals-form',
  imports: [Button, FormsModule, InputNumber, Message, RadioButton, TranslocoDirective],
  templateUrl: './goals-form.html',
  styleUrl: './goals-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalsForm {
  private readonly api = inject(GoalsApiService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly focusIfLost = injectFocusIfLost();

  /** What the form starts with, or `null` for an empty one. */
  readonly start = input.required<Goals | null>();
  /** The answers in the goal wizard that the goals come from, or `null` for goals by hand. */
  readonly answers = input<WizardAnswers | null>(null);
  /** The goals were saved. */
  readonly saved = output();

  protected readonly units = UNITS;
  protected readonly macroNames = MACROS;
  protected readonly calorieRange = {
    min: GOAL_RANGES.minCalories.toLocaleString(),
    max: GOAL_RANGES.maxCalories.toLocaleString(),
  };
  protected readonly maxCalories = GOAL_RANGES.maxCalories;

  protected readonly calories = linkedSignal(() => this.start()?.calories ?? null);
  protected readonly macros = linkedSignal<MacroFields>(() => this.start() ?? EMPTY);
  protected readonly unit = linkedSignal<Goals | null, Unit>({
    source: this.start,
    computation: () => 'grams',
  });
  private readonly original = linkedSignal<Goals | null, Original | null>({
    source: this.start,
    computation: () => null,
  });

  /** Percentages have none, because grams can convert to more than 100, and the field would cut them. */
  protected readonly maxMacro = computed(() =>
    this.unit() === 'grams' ? GOAL_RANGES.maxGrams : undefined,
  );
  protected readonly total = computed(() =>
    this.unit() === 'grams' ? caloriesInMacros(this.macros()) : totalPercentage(this.macros()),
  );
  /** Converting needs calories, unless there is nothing to convert. */
  protected readonly canSwitchUnit = computed(
    () => isCalorieGoal(this.calories()) || MACROS.every((macro) => this.macros()[macro] === null),
  );
  /** The goals to save, or `null` while the form is not complete. */
  private readonly goals = computed(() => this.readGoals(), {
    equal: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  protected readonly complete = computed(() => this.goals() !== null);

  protected readonly saving = signal(false);
  protected readonly result = linkedSignal<Goals | null, 'saved' | 'failed' | null>({
    source: this.start,
    computation: () => null,
  });

  protected setCalories(calories: number | null): void {
    this.calories.set(calories);
    this.result.set(null);
  }

  protected setMacro(macro: Macro, amount: number | null): void {
    this.macros.update((macros) => ({ ...macros, [macro]: amount }));
    this.original.set(null);
    this.result.set(null);
  }

  /** Converts the macros. Switching back without a change gives back exactly what was entered. */
  protected setUnit(unit: Unit): void {
    if (unit === this.unit()) {
      return;
    }
    const [macros, calories, original] = [this.macros(), this.calories(), this.original()];
    if (original && original.calories === calories) {
      this.macros.set(original.macros);
      this.original.set(null);
    } else {
      if (calories !== null) {
        const convert = unit === 'grams' ? percentagesToGrams : gramsToPercentages;
        this.macros.set(convert(macros, calories));
      }
      this.original.set({ macros, calories });
    }
    this.unit.set(unit);
  }

  protected async save(): Promise<void> {
    const [user, goals] = [this.session.user.value(), this.goals()];
    if (!user || !goals || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.result.set(null);
    try {
      await this.api.saveGoals(user, goals, this.answers());
      // The fields can have changed meanwhile, or the user can have left the page.
      if (this.goals() === goals && !this.destroyRef.destroyed) {
        this.result.set('saved');
        this.saved.emit();
      }
    } catch (error) {
      this.result.set('failed');
      if (!this.destroyRef.destroyed) {
        await this.session.restartIfEnded(error);
      }
    } finally {
      this.saving.set(false);
      // The button loses the focus while it is disabled.
      this.focusIfLost(
        () =>
          this.element.querySelector<HTMLElement>('[data-testid="goals-save"] button') ?? undefined,
      );
    }
  }

  private readGoals(): Goals | null {
    const calories = this.calories();
    if (!isCalorieGoal(calories)) {
      return null;
    }
    const inGrams = this.unit() === 'grams';
    if (!inGrams && this.total() !== 100) {
      return null;
    }
    const { protein, carbs, fat } = inGrams
      ? this.macros()
      : // What was entered in grams is saved as entered, unless something changed since.
        this.readOriginalGrams(calories);
    return isMacroGoal(protein) && isMacroGoal(carbs) && isMacroGoal(fat)
      ? { calories, protein, carbs, fat }
      : null;
  }

  private readOriginalGrams(calories: number): MacroFields {
    const original = this.original();
    return original?.calories === calories
      ? original.macros
      : percentagesToGrams(this.macros(), calories);
  }
}
