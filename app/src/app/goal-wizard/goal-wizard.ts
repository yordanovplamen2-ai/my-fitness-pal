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
  ADULT_ACTIVITIES,
  ADULT_AGE,
  type Aim,
  AIMS,
  calculateGoals,
  canLoseWeight,
  effectOfRaise,
  FAT_PERCENTAGE,
  type GoalWizardResponse,
  isWizardAnswers,
  PACES,
  parseWizardNumber,
  type Sex,
  SEXES,
  TEEN_ACTIVITIES,
  TEEN_LIMITS,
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
import { Numbers } from '../core/numbers';
import { signalPerUser } from '../core/signal-per-user';
import { FoodFormField } from '../foods/food-form-field';
import { GoalsApiService } from '../goals/goals-api.service';
import { GoalsForm } from '../goals/goals-form';
import { SessionService } from '../session/session.service';
import { type Choice, WizardChoice } from './wizard-choice';

type Field = keyof WizardAnswers;

interface Step {
  readonly name: string;
  /** The answers that it asks for. */
  readonly fields: readonly Field[];
}

/** The steps in their order. */
const ADULT_STEPS: readonly Step[] = [
  // The age comes first, because the next steps depend on it.
  { name: 'person', fields: ['age', 'sex'] },
  { name: 'body', fields: ['height', 'weight', 'activity'] },
  { name: 'aim', fields: ['aim', 'pace'] },
  { name: 'result', fields: [] },
];

/** The steps at ages 14 to 17, when the only aim is to maintain the weight. */
const TEEN_STEPS = ADULT_STEPS.filter(({ name }) => name !== 'aim');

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
  private readonly numbers = inject(Numbers);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly title = viewChild<ElementRef<HTMLElement>>('heading');

  /** The name of the wanted step, from the address. */
  readonly step = input<string>();

  protected readonly names = inject(DayNames);
  protected readonly fatPercentage = FAT_PERCENTAGE;
  protected readonly loaded = resource({
    // Loads again for another user, and not while nobody is signed in.
    params: () => this.session.userId(),
    loader: ({ params: userId }) => this.load(userId),
  });
  protected readonly retry = injectRetry(this.loaded, this.title);
  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;

  protected readonly form = linkedSignal(() =>
    toForm(this.loaded.hasValue() ? this.loaded.value() : null, this.numbers),
  );
  /** Whether the last age that could be read is below 18. It is kept while another one is typed. */
  protected readonly isTeen = linkedSignal(() => {
    const profile = this.loaded.hasValue() ? this.loaded.value().profile : null;
    return profile !== null && profile.age < ADULT_AGE;
  });
  protected readonly limits = computed(() => (this.isTeen() ? TEEN_LIMITS : WIZARD_LIMITS));
  private readonly steps = computed(() => (this.isTeen() ? TEEN_STEPS : ADULT_STEPS));
  /** How many steps ask for something. */
  protected readonly questionSteps = computed(() => this.steps().length - 1);

  protected readonly sexes = this.createChoices(SEXES, 'person.sexes');
  private readonly adultActivities = this.createChoices(ADULT_ACTIVITIES, 'body.activities');
  private readonly teenActivities = this.createChoices(TEEN_ACTIVITIES, 'body.teenActivities');
  protected readonly activities = computed<readonly Choice<Activity>[]>(() =>
    this.isTeen() ? this.teenActivities() : this.adultActivities(),
  );
  private readonly allAims = this.createChoices(AIMS, 'aim.aims');
  protected readonly aims = computed(() =>
    this.allAims().filter(({ value }) => this.isOffered(value)),
  );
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
    const [form, limits] = [this.form(), this.limits()];
    return {
      ...form,
      age: parseWizardNumber('age', form.age, limits),
      height: parseWizardNumber('height', form.height, limits),
      weight: parseWizardNumber('weight', form.weight, limits),
    };
  });
  /** Whether losing weight is offered. It is while the height or weight can't be read. */
  protected readonly offersLosing = computed(() => {
    const { height, weight } = this.answers();
    return height === null || weight === null || canLoseWeight(height, weight);
  });
  /** All answers, or `null` while some are missing. */
  protected readonly completeAnswers = computed(() => {
    const answers = this.answers();
    return isWizardAnswers(answers) ? answers : null;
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
  protected readonly hasResult = computed(() => this.reached() === this.steps().length - 1);

  /** What the raised calories mean for the weight, or `null` when they are as wanted. */
  protected readonly effect = computed(() => {
    const [result, { aim }] = [this.calculated(), this.form()];
    return result && aim && effectOfRaise(result, aim);
  });

  private readonly wantedStep = computed(() =>
    Math.max(
      0,
      this.steps().findIndex(({ name }) => name === this.step()),
    ),
  );
  private readonly stepIndex = computed(() => {
    const steps = this.steps();
    const incomplete = steps.findIndex((step) => !this.isComplete(step));
    return Math.min(
      this.wantedStep(),
      this.reached(),
      incomplete < 0 ? steps.length - 1 : incomplete,
    );
  });
  protected readonly stepNumber = computed(() => this.stepIndex() + 1);
  /** The name of the step that is shown. */
  protected readonly view = computed(() => this.steps()[this.stepIndex()].name);

  constructor() {
    // Drops an aim that is not offered. It waits for the step with the aim, because the height and
    // weight can still change before it: "55" can be on the way to "55.5".
    effect(() => {
      if (this.view() === 'aim' && !this.isOffered(this.form().aim)) {
        // Not with `choose`, which would let a double tap on Continue through.
        this.form.update((form) => ({ ...form, aim: null, pace: null }));
        this.unvisit(['aim', 'pace']);
      }
    });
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
    // Corrects the address when it names a step that is not open yet, such as after a reload, or
    // that does not exist at this age. It waits for a navigation that is still going on.
    effect(() => {
      const index = this.stepIndex();
      const name = index > 0 ? this.steps()[index].name : undefined;
      const isNavigating = this.router.currentNavigation() !== null;
      if (this.loaded.hasValue() && !isNavigating && this.step() !== name) {
        untracked(() => void this.openStep(index, true));
      }
    });
  }

  protected setText(field: 'height' | 'weight', text: string): void {
    this.choose({ [field]: text });
  }

  /** Asks again for the answers that depend on it when the user is now on the other side of 18. */
  protected setAge(text: string): void {
    this.choose({ age: text });
    const { age } = this.answers();
    const isTeen = age === null ? this.isTeen() : age < ADULT_AGE;
    if (isTeen === this.isTeen()) {
      return;
    }
    this.isTeen.set(isTeen);
    this.choose({ activity: null, aim: isTeen ? 'maintain' : null, pace: null });
    this.unvisit(['activity', 'aim', 'pace']);
    this.reached.set(0);
  }

  protected choose(answer: Partial<Form>): void {
    this.blocked.until = 0;
    this.form.update((form) => ({ ...form, ...answer }));
  }

  /** Another aim has other paces, so the pace is asked again. */
  protected chooseAim(aim: Aim | null): void {
    this.choose({ aim, pace: null });
    this.unvisit(['pace']);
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
    const step = this.steps()[index];
    this.visit(step.fields);
    if (!this.isComplete(step)) {
      this.focusLater('input[aria-invalid="true"], [aria-invalid="true"] input');
      return;
    }
    this.blocked = { index: index + 1, until: Date.now() + DOUBLE_TAP_MS };
    this.reached.update((reached) => Math.max(reached, index + 1));
    await this.openStep(index + 1);
  }

  protected async back(): Promise<void> {
    await this.openStep(this.stepIndex() - 1);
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
      queryParams: index > 0 ? { step: this.steps()[index].name } : {},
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

  /** Hides the problems of fields until they are visited again. */
  private unvisit(fields: readonly Field[]): void {
    this.visited.update((visited) => new Set([...visited].filter((it) => !fields.includes(it))));
  }

  private isComplete({ fields }: Step): boolean {
    return fields.every((field) => this.isValid(field));
  }

  private isOffered(aim: Aim | null): boolean {
    return aim !== 'lose' || this.offersLosing();
  }

  private isValid(field: Field): boolean {
    const { [field]: value, aim } = this.answers();
    if (field === 'aim') {
      return aim !== null && this.isOffered(aim);
    }
    if (field === 'pace') {
      return aim !== null && (PACES[aim].length === 0 || value !== null);
    }
    return value !== null;
  }
}

function toForm(start: GoalWizardResponse | null, numbers: Numbers): Form {
  const { profile = null, weight = null } = start ?? {};
  // A user who has turned 18 since then is asked for the activity and aim again.
  const activities: readonly Activity[] =
    profile && profile.age < ADULT_AGE ? TEEN_ACTIVITIES : ADULT_ACTIVITIES;
  const fits = profile !== null && activities.includes(profile.activity);
  return {
    sex: profile?.sex ?? null,
    age: numbers.writeField(profile?.age),
    height: numbers.writeField(profile?.height),
    weight: numbers.writeField(weight?.kilograms),
    activity: fits ? profile.activity : null,
    aim: fits ? profile.aim : null,
    pace: fits ? profile.pace : null,
  };
}
