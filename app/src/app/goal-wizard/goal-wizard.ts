import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  type ElementRef,
  inject,
  input,
  linkedSignal,
  resource,
  type Signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  type Activity,
  ACTIVITIES,
  ADULT_AGE,
  type Aim,
  AIMS,
  calculateGoals,
  FAT_PERCENTAGE,
  type GoalWizardResponse,
  isAdultAnswers,
  PACES,
  parseWizardNumber,
  type Sex,
  SEXES,
  WIZARD_LIMITS,
  type WizardAnswers,
  type WizardNumber,
} from '@calorie-tracker/shared';
import { TranslocoDirective, translateObjectSignal } from '@jsverse/transloco';
import { Button, ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { DayNames } from '../core/day-names';
import { injectFocusLater } from '../core/inject-focus-later';
import { injectRetry } from '../core/inject-retry';
import { LoadError } from '../core/load-error';
import { signalPerUser } from '../core/signal-per-user';
import { FoodFormField } from '../foods/food-form-field';
import { GoalsApiService } from '../goals/goals-api.service';
import { GoalsForm } from '../goals/goals-form';
import { SessionService } from '../session/session.service';
import { type Choice, WizardChoice } from './wizard-choice';

type Field = keyof WizardAnswers;

/** The steps in their order, with the answers that each one asks for. */
const STEPS: readonly { readonly name: string; readonly fields: readonly Field[] }[] = [
  // The age comes first, because the wizard asks minors for nothing else.
  { name: 'person', fields: ['age', 'sex'] },
  { name: 'body', fields: ['height', 'weight', 'activity'] },
  { name: 'aim', fields: ['aim', 'pace'] },
  { name: 'result', fields: [] },
];

/** A second tap on Continue within this time is a double tap, and not meant for the next step. */
const DOUBLE_TAP_MS = 500;

/** The answers as they were typed and chosen. */
interface Form {
  readonly sex: Sex | null;
  readonly age: string;
  readonly height: string;
  readonly weight: string;
  readonly activity: Activity | null;
  readonly aim: Aim | null;
  readonly pace: number | null;
}

/**
 * The goal wizard: calculates goals from a few answers, which the user can change before saving.
 *
 * The step is in the address, so that the browser's Back works. The answers are not, because
 * addresses can end up in logs. They stay in this page until the goals are saved.
 */
@Component({
  selector: 'app-goal-wizard',
  imports: [
    Button,
    ButtonDirective,
    Card,
    FoodFormField,
    FormsModule,
    GoalsForm,
    LoadError,
    Message,
    NgTemplateOutlet,
    RouterLink,
    Skeleton,
    TranslocoDirective,
    WizardChoice,
  ],
  templateUrl: './goal-wizard.html',
  styleUrl: './goal-wizard.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalWizard {
  private readonly api = inject(GoalsApiService);
  private readonly document = inject(DOCUMENT);
  private readonly focusLater = injectFocusLater();
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly title = viewChild<ElementRef<HTMLElement>>('heading');

  /** The name of the wanted step, from the address. */
  readonly step = input<string>();

  protected readonly names = inject(DayNames);
  protected readonly fatPercentage = FAT_PERCENTAGE;
  protected readonly limits = WIZARD_LIMITS;
  /** How many steps ask for something. */
  protected readonly questionSteps = STEPS.length - 1;

  protected readonly loaded = resource({
    // Loads again for another user, and not while nobody is signed in.
    params: () => this.session.userId(),
    loader: ({ params: userId }) => this.load(userId),
  });
  protected readonly retry = injectRetry(this.loaded, this.title);
  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;

  protected readonly form = linkedSignal(() =>
    toForm(this.loaded.hasValue() ? this.loaded.value() : null),
  );
  protected readonly sexes = this.createChoices(SEXES, 'person.sexes');
  protected readonly activities = this.createChoices(ACTIVITIES, 'body.activities');
  protected readonly aims = this.createChoices(AIMS, 'aim.aims');
  private readonly losePaces = this.createChoices(PACES.lose, 'aim.losePaces');
  private readonly gainPaces = this.createChoices(PACES.gain, 'aim.gainPaces');
  protected readonly paces = computed(() => {
    const { aim } = this.form();
    return aim === 'lose' ? this.losePaces() : aim === 'gain' ? this.gainPaces() : [];
  });

  /** The fields whose problems are shown. */
  private readonly visited = signalPerUser<ReadonlySet<Field>>(new Set());
  /** The furthest step that the user went on to. After a reload, the wizard starts again. */
  private readonly reached = signalPerUser(0);
  /** The step that Continue just opened, and until when it does nothing there, in milliseconds. */
  private blocked = { index: -1, until: 0 };

  private readonly answers = computed(() => {
    const form = this.form();
    return {
      ...form,
      age: parseWizardNumber('age', form.age),
      height: parseWizardNumber('height', form.height),
      weight: parseWizardNumber('weight', form.weight),
    };
  });
  /** All answers of an adult, or `null` while some are missing. */
  protected readonly completeAnswers = computed(() => {
    const answers = this.answers();
    return isAdultAnswers(answers) ? answers : null;
  });
  /** It stays the same until an answer changes, so that changes to the goals are kept. */
  protected readonly calculated = computed(
    () => {
      const answers = this.completeAnswers();
      return answers && calculateGoals(answers);
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );
  /** Whether the user has seen the result, which then stays in the page during other steps. */
  protected readonly hasResult = computed(() => this.reached() === STEPS.length - 1);

  private readonly isMinor = computed(() => {
    const { age } = this.answers();
    return age !== null && age < ADULT_AGE;
  });
  /** What the raised calories mean for the weight, or `null` when they are as wanted. */
  protected readonly effect = computed(() => {
    const [result, { aim }] = [this.calculated(), this.form()];
    if (!result?.raisedFor) {
      return null;
    }
    const isLess = result.goals.calories < result.maintenance;
    return aim !== 'lose' ? aim : isLess ? 'loseSlower' : 'loseNothing';
  });

  private readonly wantedStep = computed(() =>
    Math.max(
      0,
      STEPS.findIndex(({ name }) => name === this.step()),
    ),
  );
  private readonly stepIndex = computed(() => {
    const incomplete = STEPS.findIndex((_, index) => !this.isComplete(index));
    return Math.min(
      this.wantedStep(),
      this.reached(),
      incomplete < 0 ? STEPS.length - 1 : incomplete,
    );
  });
  protected readonly stepNumber = computed(() => this.stepIndex() + 1);
  /** What is shown. Minors get no further than their age. */
  protected readonly view = computed(() =>
    this.isMinor() && this.stepIndex() > 0 ? 'minor' : STEPS[this.stepIndex()].name,
  );

  constructor() {
    let shown: string | null = null;
    effect(() => {
      if (!this.loaded.hasValue()) {
        return;
      }
      const view = this.view();
      if (shown !== null && shown !== view) {
        this.focusLater('h2');
      }
      shown = view;
    });
    // Corrects the address when it names a step that is not open yet, such as after a reload.
    effect(() => {
      const index = this.stepIndex();
      if (this.loaded.hasValue() && this.wantedStep() > index) {
        untracked(() => void this.openStep(index, true));
      }
    });
  }

  protected kcal(calories: number): string {
    return calories.toLocaleString();
  }

  protected setText(field: WizardNumber, text: string): void {
    this.choose({ [field]: text });
  }

  protected choose(answer: Partial<Form>): void {
    this.blocked.until = 0;
    this.form.update((form) => ({ ...form, ...answer }));
  }

  /** Another aim has other paces, so the pace is asked again. */
  protected chooseAim(aim: Aim | null): void {
    this.choose({ aim, pace: null });
    this.visited.update((visited) => new Set([...visited].filter((field) => field !== 'pace')));
  }

  /** Shows the problem of a field that the user left. An empty one can still be filled in. */
  protected leave(field: WizardNumber): void {
    if (this.form()[field].trim()) {
      this.visit([field]);
    }
  }

  /** Finds the problem to show, if any. */
  protected problem(field: Field): 'missing' | 'invalid' | null {
    if (!this.visited().has(field) || this.isValid(field)) {
      return null;
    }
    const value = this.form()[field];
    return value === null || String(value).trim() === '' ? 'missing' : 'invalid';
  }

  protected async next(): Promise<void> {
    const index = this.stepIndex();
    if (index === this.blocked.index && Date.now() < this.blocked.until) {
      return;
    }
    this.visit(STEPS[index].fields);
    if (!this.isComplete(index)) {
      this.focusLater('input[aria-invalid="true"], [aria-invalid="true"] input');
      return;
    }
    this.blocked = { index: index + 1, until: Date.now() + DOUBLE_TAP_MS };
    this.reached.update((reached) => Math.max(reached, index + 1));
    await this.openStep(index + 1);
  }

  protected async back(): Promise<void> {
    await this.openStep(this.view() === 'minor' ? 0 : this.stepIndex() - 1);
  }

  /** Leaves the wizard, unless the user went back while the goals were being saved. */
  protected async finish(): Promise<void> {
    if (this.view() !== 'result') {
      return;
    }
    await this.router.navigateByUrl('/');
    this.document.querySelector('main')?.focus();
  }

  private async load(userId: string): Promise<GoalWizardResponse> {
    const start = await this.api.getWizardStart();
    if (start.userId !== userId) {
      // Another user has signed in, in another tab. Their answers are not shown here.
      await this.session.restart();
      throw new Error('Another user is signed in');
    }
    return start;
  }

  private async openStep(index: number, replaceUrl = false): Promise<void> {
    await this.router.navigate([], {
      relativeTo: this.route,
      queryParams: index > 0 ? { step: STEPS[index].name } : {},
      replaceUrl,
    });
  }

  /** Lists the answers to choose from, with their texts in the current language. */
  private createChoices<T extends string | number>(values: readonly T[], key: string) {
    const texts = translateObjectSignal(`goalWizard.${key}`) as Signal<Record<string, string>>;
    return computed(() =>
      values.map((value): Choice<T> => ({ value, label: texts()[String(value)] ?? '' })),
    );
  }

  private visit(fields: readonly Field[]): void {
    this.visited.update((visited) => new Set([...visited, ...fields]));
  }

  /** Checks the answers of a step. Minors only need to give their age. */
  private isComplete(index: number): boolean {
    const { fields } = STEPS[index];
    return fields.every((field) => (this.isMinor() && field === 'sex') || this.isValid(field));
  }

  private isValid(field: Field): boolean {
    const { [field]: value, aim } = this.answers();
    if (field === 'pace') {
      return aim !== null && (PACES[aim].length === 0 || value !== null);
    }
    return value !== null;
  }
}

function toForm(start: GoalWizardResponse | null): Form {
  const { profile = null, weight = null } = start ?? {};
  return {
    sex: profile?.sex ?? null,
    age: String(profile?.age ?? ''),
    height: String(profile?.height ?? ''),
    weight: String(weight?.kilograms ?? ''),
    activity: profile?.activity ?? null,
    aim: profile?.aim ?? null,
    pace: profile?.pace ?? null,
  };
}
