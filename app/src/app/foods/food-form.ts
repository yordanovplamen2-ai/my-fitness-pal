import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  checkFood,
  expectedCalories,
  fitFood,
  FOOD_LIMITS,
  type FoodDetails,
  type FoundFood,
  type IncompleteProduct,
  isShopBarcode,
  MACROS,
  MAX_MY_FOODS,
  MAX_SAVE_ATTEMPTS,
  type MyFood,
  type Nutrients,
  OPTIONAL_NUTRIENTS,
  parseDecimal,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button, ButtonDirective } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Message } from 'primeng/message';
import { SessionService } from '../session/session.service';
import { FoodFormField } from './food-form-field';
import { OpenFoodFactsCredit } from './open-food-facts-credit';
import { MyFoodsApiService } from './my-foods-api.service';

const REQUIRED_NUTRIENTS = ['calories', ...MACROS] as const;
/** What the calories are compared with. */
const COMPARED = [...REQUIRED_NUTRIENTS, 'macros', 'fibre'] as const;
const NUTRIENTS = [...REQUIRED_NUTRIENTS, ...OPTIONAL_NUTRIENTS] as const;

/** A serving as it was typed. */
interface ServingTexts {
  /** Only for this form. */
  readonly key: number;
  readonly name: string;
  readonly grams: string;
}

/** A save that was sent. */
interface Attempt {
  readonly revision: string;
  /** The food as JSON. */
  readonly content: string;
}

/** What the form can start with. */
type Start = Pick<FoodDetails, 'name' | 'servings'> & IncompleteProduct['nutrients'];

type Problem = 'failed' | 'changedElsewhere' | 'gone' | 'tooMany' | 'barcodeTaken';

/**
 * The form for a food that the user adds, changes or corrects.
 */
@Component({
  selector: 'app-food-form',
  imports: [
    Button,
    ButtonDirective,
    Checkbox,
    FoodFormField,
    FormsModule,
    Message,
    OpenFoodFactsCredit,
    TranslocoDirective,
  ],
  templateUrl: './food-form.html',
  styleUrl: './food-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FoodForm {
  private readonly api = inject(MyFoodsApiService);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly session = inject(SessionService);

  /** The food to change, or `null` for a new one. Another one fills in the form again. */
  readonly food = input<MyFood | null>(null);
  /**
   * The food of someone else that a new one corrects, which starts with its values. It stays the same
   * while the form is open.
   */
  readonly original = input<FoundFood | null>(null);
  /** The name to start a new food with. */
  readonly startName = input('');
  /** The barcode of a new product, which is shared unless the user unticks it. */
  readonly barcode = input<string | null>(null);
  /** What Open Food Facts knows of the new product with {@link barcode}, to start with. */
  readonly product = input<IncompleteProduct | null>(null);

  readonly saved = output<MyFood>();
  readonly cancelled = output();
  /** The user wants to see the food with this ID as it was changed elsewhere. */
  readonly reload = output<string>();
  /** The user wants the shared product with {@link barcode} in place of the new one. */
  readonly useShared = output();

  protected readonly required = REQUIRED_NUTRIENTS;
  protected readonly optional = OPTIONAL_NUTRIENTS;
  protected readonly limits = FOOD_LIMITS;
  protected readonly maxFoods = MAX_MY_FOODS;

  /** Where the food is stored. It stays the same until then, so that several attempts add one. */
  protected readonly foodId = computed(() => this.food()?.id ?? crypto.randomUUID());
  /** The saves without an answer so far. Each can be stored already. */
  private readonly attempts = linkedSignal<unknown, readonly Attempt[]>({
    source: this.food,
    computation: () => [],
  });

  /** What the form starts with, or `null` for an empty one. */
  private readonly start = computed<Start | null>(() => {
    const [original, product] = [this.original(), this.product()];
    return (
      this.food() ??
      (original && fitFood(original)) ??
      (product && { name: product.name, servings: product.servings, ...product.nutrients })
    );
  });
  protected readonly name = linkedSignal(() => this.start()?.name ?? this.startName());
  /** What was typed for each nutrient. */
  protected readonly nutrients = linkedSignal(() => {
    const start = this.start();
    return mapNutrients((name) => String(start?.[name] ?? ''));
  });
  private nextKey = 0;
  protected readonly servings = linkedSignal<readonly ServingTexts[]>(() =>
    (this.start()?.servings ?? []).map(({ name, grams }) => ({
      key: this.nextKey++,
      name,
      grams: String(grams),
    })),
  );

  /** Whether it is a corrected copy, which can't be shared. */
  protected readonly isCopy = computed(() => !!(this.original() ?? this.food()?.copyOf));
  /** The barcode of the food in the form. It can't be changed. */
  protected readonly foodBarcode = computed(() => {
    const known = this.food() ?? this.original();
    return known ? known.barcode : this.barcode();
  });
  /** Whether it is a shop barcode, which can mean something else in another shop. */
  protected readonly hasShopBarcode = computed(() => {
    const barcode = this.foodBarcode();
    return barcode !== null && isShopBarcode(barcode);
  });
  /** Whether some values come from Open Food Facts, also when the user changed them. */
  protected readonly fromOpenFoodFacts = computed(() => {
    const known = this.food() ?? this.original();
    return known ? known.fromOpenFoodFacts : this.product() !== null;
  });
  protected readonly shared = linkedSignal(
    () =>
      this.food()?.shared ?? (this.barcode() !== null && !this.isCopy() && !this.hasShopBarcode()),
  );

  /** The fields that the user left, whose problems are shown. */
  private readonly visited = linkedSignal<unknown, ReadonlySet<string>>({
    source: this.food,
    computation: () => new Set(),
  });
  /** Whether the user tried to save, which shows all problems. */
  private readonly submitted = linkedSignal({ source: this.food, computation: () => false });
  protected readonly saving = signal(false);
  protected readonly problem = linkedSignal<unknown, Problem | null>({
    source: this.food,
    computation: () => null,
  });

  /** The servings without the rows that were left empty. */
  private readonly filledServings = computed(() =>
    this.servings().filter(({ name, grams }) => name.trim() || grams.trim()),
  );
  private readonly values = computed(() =>
    mapNutrients((name) => readNumber(this.nutrients()[name], FOOD_LIMITS.nutrientDecimals)),
  );
  private readonly checked = computed(() =>
    checkFood({
      name: this.name(),
      ...this.values(),
      servings: this.filledServings().map(({ name, grams }) => ({
        name,
        grams: readNumber(grams, FOOD_LIMITS.servingDecimals),
      })),
    }),
  );

  /** The problems to show, by field. */
  protected readonly problems = computed(() => {
    const { problems } = this.checked();
    const shown = Object.entries(problems).filter(([field]) =>
      this.isVisited(...(field === 'macros' ? MACROS : [field])),
    );
    return Object.fromEntries(shown) as typeof problems;
  });

  /** The calories that would match the macros, when those that were entered don't. */
  protected readonly mismatch = computed(() => {
    const { problems } = this.checked();
    const isReadable = !COMPARED.some((field) => problems[field]);
    if (!isReadable || !(this.start() || this.isVisited(...REQUIRED_NUTRIENTS))) {
      return null;
    }
    // Calories and macros are never empty here.
    const values = this.values() as Nutrients;
    const expected = expectedCalories(values);
    return expected === null
      ? null
      : { calories: values.calories.toLocaleString(), expected: expected.toLocaleString() };
  });

  protected setNutrient(name: keyof Nutrients, text: string): void {
    this.nutrients.update((texts) => ({ ...texts, [name]: text }));
  }

  protected visit(field: string): void {
    this.visited.update((fields) => new Set(fields).add(field));
  }

  /** Finds the problem to show, if any. {@link checkFood} counts only the servings that it got. */
  protected servingProblem(serving: ServingTexts, part: 'name' | 'grams') {
    const index = this.filledServings().indexOf(serving);
    const problem = this.checked().problems[`serving-${index}-${part}`];
    return this.isVisited(`serving-${serving.key}-${part}`) ? problem : undefined;
  }

  protected changeServing(key: number, change: Partial<ServingTexts>): void {
    this.servings.update((servings) =>
      servings.map((serving) => (serving.key === key ? { ...serving, ...change } : serving)),
    );
  }

  protected addServing(): void {
    const key = this.nextKey++;
    this.servings.update((servings) => [...servings, { key, name: '', grams: '' }]);
    this.focusLater(`#serving-${key}-name`);
  }

  protected removeServing(key: number): void {
    this.servings.update((servings) => servings.filter((serving) => serving.key !== key));
    this.focusLater('[data-testid="add-serving"] button');
  }

  protected async save(): Promise<void> {
    if (this.saving()) {
      return;
    }
    this.submitted.set(true);
    const [user, { food }] = [this.session.user.value(), this.checked()];
    if (!food) {
      this.focusLater('[aria-invalid="true"]');
      return;
    }
    if (!user) {
      return;
    }
    this.saving.set(true);
    this.problem.set(null);
    try {
      const values = {
        ...food,
        shared: this.shared(),
        copyOf: this.original()?.id ?? null,
        barcode: this.foodBarcode(),
        fromOpenFoodFacts: this.fromOpenFoodFacts(),
      };
      const stored = await this.api.saveFood(
        user,
        this.foodId(),
        this.nextRevisions(values),
        values,
      );
      // The user can have left the page meanwhile.
      if (!this.destroyRef.destroyed) {
        this.saved.emit(stored);
      }
    } catch (error) {
      this.problem.set(describeProblem(error));
      if (!this.destroyRef.destroyed) {
        await this.session.restartIfEnded(error);
      }
    } finally {
      this.saving.set(false);
      // The button loses the focus while it is disabled, or right after a quick answer.
      if (this.problem() && this.document.activeElement?.matches('body, :disabled')) {
        this.focusLater('[data-testid="food-save"] button');
      }
    }
  }

  /** Saves without sharing, because another product with the barcode is shared. */
  protected saveForMe(): Promise<void> {
    this.shared.set(false);
    return this.save();
  }

  /** Names the next save. The same food keeps its revision, and a changed one gets another. */
  private nextRevisions(food: object) {
    const content = JSON.stringify(food);
    if (this.attempts().at(-1)?.content !== content) {
      const attempt = { revision: crypto.randomUUID(), content };
      this.attempts.update((attempts) => [...attempts, attempt].slice(-MAX_SAVE_ATTEMPTS));
    }
    const revisions = this.attempts().map(({ revision }) => revision);
    return {
      basedOn: this.food()?.revision ?? null,
      revision: revisions[revisions.length - 1],
      attempts: revisions.slice(0, -1),
    };
  }

  private isVisited(...fields: readonly string[]): boolean {
    return this.submitted() || fields.every((field) => this.visited().has(field));
  }

  private focusLater(selector: string): void {
    if (this.destroyRef.destroyed) {
      return;
    }
    afterNextRender(() => this.element.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}

function mapNutrients<T>(read: (name: keyof Nutrients) => T): Record<keyof Nutrients, T> {
  return Object.fromEntries(NUTRIENTS.map((name) => [name, read(name)])) as Record<
    keyof Nutrients,
    T
  >;
}

/** Reads a typed number. An empty text is `null`, and one that is not a number is `NaN`. */
function readNumber(text: string, decimals: number): number | null {
  return text.trim() === '' ? null : (parseDecimal(text, decimals) ?? NaN);
}

function describeProblem(error: unknown): Problem {
  switch (error instanceof HttpErrorResponse && error.status) {
    case 404:
      return 'gone';
    case 412:
      return 'changedElsewhere';
    case 422:
      return 'tooMany';
    case 423:
      return 'barcodeTaken';
    default:
      return 'failed';
  }
}
