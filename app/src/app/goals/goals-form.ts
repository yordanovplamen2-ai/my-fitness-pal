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
  parseDecimal,
  percentagesToGrams,
  totalPercentage,
  type WizardAnswers,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { RadioButton } from 'primeng/radiobutton';
import { injectFocusIfLost } from '../core/inject-focus-if-lost';
import { Numbers } from '../core/numbers';
import { FoodFormField } from '../foods/food-form-field';
import { SessionService } from '../session/session.service';
import { GoalsApiService } from './goals-api.service';

const UNITS = ['grams', 'percentages'] as const;

type Unit = (typeof UNITS)[number];

type MacroTexts = Readonly<Record<Macro, string>>;

/** What the macros were before they were converted. */
interface Original {
  readonly texts: MacroTexts;
  readonly calories: number | null;
}

/** How many decimals a macro can have. */
const DECIMALS = { grams: 1, percentages: 0 } as const;

/**
 * The form for the user's daily calories and macros. It saves them from today on.
 */
@Component({
  selector: 'app-goals-form',
  imports: [Button, FoodFormField, FormsModule, Message, RadioButton, TranslocoDirective],
  templateUrl: './goals-form.html',
  styleUrl: './goals-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalsForm {
  private readonly api = inject(GoalsApiService);
  private readonly numbers = inject(Numbers);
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
    min: GOAL_RANGES.minCalories,
    max: GOAL_RANGES.maxCalories,
  };
  protected readonly maxGrams = GOAL_RANGES.maxGrams;

  /** What was typed. */
  protected readonly caloriesText = linkedSignal(() =>
    this.numbers.writeField(this.start()?.calories),
  );
  protected readonly macroTexts = linkedSignal(() => this.write(this.start()));
  protected readonly unit = linkedSignal<Goals | null, Unit>({
    source: this.start,
    computation: () => 'grams',
  });
  /** What was typed as numbers, or `null` where it is empty or not one. */
  protected readonly calories = computed(() => parseDecimal(this.caloriesText(), 0));
  protected readonly caloriesWrong = computed(
    () => this.caloriesText().trim() !== '' && !isCalorieGoal(this.calories()),
  );
  private readonly macros = computed(() => this.read(this.macroTexts(), this.unit()));
  private readonly original = linkedSignal<Goals | null, Original | null>({
    source: this.start,
    computation: () => null,
  });

  protected readonly total = computed(() =>
    this.unit() === 'grams' ? caloriesInMacros(this.macros()) : totalPercentage(this.macros()),
  );
  /** Converting needs calories, unless there is nothing to convert. */
  protected readonly canSwitchUnit = computed(
    () =>
      isCalorieGoal(this.calories()) || MACROS.every((macro) => !this.macroTexts()[macro].trim()),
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

  /** Finds the name of the text about a problem, if any. A total other than 100% has its own one. */
  protected macroProblem(macro: Macro): 'wholeNumber' | 'gramsRange' | null {
    const amount = this.macros()[macro];
    if (this.unit() === 'percentages') {
      return this.macroTexts()[macro].trim() && amount === null ? 'wholeNumber' : null;
    }
    return this.macroTexts()[macro].trim() && !isMacroGoal(amount) ? 'gramsRange' : null;
  }

  protected setCalories(text: string): void {
    this.caloriesText.set(text);
    this.result.set(null);
  }

  protected setMacro(macro: Macro, text: string): void {
    this.macroTexts.update((texts) => ({ ...texts, [macro]: text }));
    this.original.set(null);
    this.result.set(null);
  }

  /** Converts the macros. Switching back without a change gives back exactly what was entered. */
  protected setUnit(unit: Unit): void {
    if (unit === this.unit()) {
      return;
    }
    const [texts, calories, original] = [this.macroTexts(), this.calories(), this.original()];
    if (original && original.calories === calories) {
      this.macroTexts.set(original.texts);
      this.original.set(null);
    } else {
      if (calories !== null) {
        const convert = unit === 'grams' ? percentagesToGrams : gramsToPercentages;
        this.macroTexts.set(this.write(convert(this.macros(), calories)));
      }
      this.original.set({ texts, calories });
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

  private read(texts: MacroTexts, unit: Unit): MacroFields {
    const read = (macro: Macro) => parseDecimal(texts[macro], DECIMALS[unit]);
    return { protein: read('protein'), carbs: read('carbs'), fat: read('fat') };
  }

  private write(macros: MacroFields | null): MacroTexts {
    const write = (macro: Macro) => this.numbers.writeField(macros?.[macro]);
    return { protein: write('protein'), carbs: write('carbs'), fat: write('fat') };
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
      ? this.read(original.texts, 'grams')
      : percentagesToGrams(this.macros(), calories);
  }
}
