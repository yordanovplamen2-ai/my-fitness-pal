import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  type BarcodeProblem,
  type Entry,
  type FoundFood,
  type IncompleteProduct,
  type Meal,
  type MyFood,
  parseBarcode,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button, ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { FoodTexts } from '../core/food-texts';
import { LoadError } from '../core/load-error';
import { SelectedDay } from '../core/selected-day';
import { DayNote } from '../diary/day-note';
import { PreselectedMeal } from '../diary/preselected-meal';
import { AddedNotice } from '../foods/added-notice';
import { Additions } from '../foods/additions';
import { AddFood } from '../foods/add-food';
import { FoodForm } from '../foods/food-form';
import type { LoggableFood } from '../foods/food-list';
import { FoodsApiService } from '../foods/foods-api.service';
import { OpenFoodFactsCredit } from '../foods/open-food-facts-credit';
import { SessionService } from '../session/session.service';
import { BarcodeScanner } from './barcode-scanner';

/** A barcode that was scanned or typed, and what is known about it. */
type Lookup =
  | { readonly barcode: string; readonly state: 'read' | 'failed' | 'unknown' | 'notLookedUp' }
  /** Open Food Facts knows a part of it. */
  | {
      readonly barcode: string;
      readonly state: 'incomplete';
      readonly product: IncompleteProduct;
    }
  /** With the name of the product. */
  | { readonly barcode: string; readonly state: 'known'; readonly name: string };

/** The states in which the user adds the product. */
const MISSING: readonly (Lookup['state'] | undefined)[] = ['unknown', 'notLookedUp', 'incomplete'];

/**
 * The page to scan or type the barcode of a product, and to log it. A product that is not known yet
 * can be added from its label.
 */
@Component({
  selector: 'app-scan-barcode',
  imports: [
    AddedNotice,
    AddFood,
    BarcodeScanner,
    Button,
    ButtonDirective,
    Card,
    DayNote,
    FoodForm,
    FormsModule,
    InputText,
    LoadError,
    Message,
    OpenFoodFactsCredit,
    Skeleton,
    TranslocoDirective,
  ],
  providers: [Additions],
  templateUrl: './scan-barcode.html',
  styleUrl: './scan-barcode.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScanBarcode {
  private readonly additions = inject(Additions);
  private readonly api = inject(FoodsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly preselected = inject(PreselectedMeal);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly texts = inject(FoodTexts);
  private readonly addFood = viewChild(AddFood);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  protected readonly startButton = viewChild<ElementRef<HTMLElement>>('startButton');

  /** Whether food can be logged to the selected day. */
  protected readonly loggable = inject(SelectedDay).loggable;
  /**
   * Whether the user adds or corrects a product. It is in the address, so that the browser's Back
   * returns to the scanner.
   */
  readonly adding = input(false, { transform: booleanAttribute });
  /** The meal that the user picked in the dialog. The next "+" forgets it. */
  protected readonly pickedMeal = linkedSignal<unknown, Meal | null>({
    source: this.preselected.opening,
    computation: () => null,
  });
  /** The meal to add to, or `null` until the user chooses one. */
  protected readonly chosenMeal = computed(() => this.pickedMeal() ?? this.preselected.meal());

  /** Whether the user wants the camera. The next "+" turns it on again. */
  protected readonly cameraOn = linkedSignal<unknown, boolean>({
    source: this.preselected.opening,
    computation: () => true,
  });
  /** The last barcode. The next "+" forgets it, so that a late answer opens nothing. */
  protected readonly lookup = linkedSignal<unknown, Lookup | null>({
    source: this.preselected.opening,
    computation: () => null,
  });
  /** The product that the form corrects, or `null` when it adds one. */
  protected readonly original = signal<FoundFood | null>(null);
  /** The name of a corrected copy whose original was gone when it was saved. */
  protected readonly withoutOriginal = signal<string | null>(null);
  /** Whether the last barcode belongs to no product that the user can log. */
  protected readonly isMissing = computed(() => MISSING.includes(this.lookup()?.state));
  /** After a reload, the address says that a product is being added, but not which one. */
  protected readonly formOpen = computed(
    () => this.adding() && (this.original() !== null || this.isMissing()),
  );
  /** What is known of the product that the form adds. */
  protected readonly incomplete = computed(() => {
    const lookup = this.lookup();
    return lookup?.state === 'incomplete' ? lookup.product : null;
  });
  /** A product to log once the form is gone. */
  private readonly toLog = signal<LoggableFood | null>(null);

  protected readonly typed = signal('');
  protected readonly typedProblem = signal<BarcodeProblem | null>(null);

  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;

  constructor() {
    this.preselected.open();
    // Not the field, because it would open the keyboard of a phone.
    effect(() => {
      this.formOpen();
      this.heading()?.nativeElement.focus();
    });
    // Stays after the effect that moves the focus to the title, where the dialog returns it to.
    effect(() => {
      const [food, dialog] = [this.toLog(), this.addFood()];
      if (food && dialog && !this.formOpen()) {
        this.toLog.set(null);
        dialog.open(food);
      }
    });
  }

  protected openCamera(): void {
    this.lookup.set(null);
    this.cameraOn.set(true);
  }

  protected closeCamera(): void {
    this.cameraOn.set(false);
    this.focusStartIfLost();
  }

  protected type(text: string): void {
    this.typed.set(text);
    this.typedProblem.set(null);
  }

  protected findTyped(): void {
    const { barcode, problem } = parseBarcode(this.typed());
    this.typedProblem.set(problem);
    if (barcode !== null) {
      void this.find(barcode);
    }
  }

  /** Looks for the product with a barcode, and opens it or the form for a new one. */
  protected async find(barcode: string): Promise<void> {
    this.closeCamera();
    this.withoutOriginal.set(null);
    this.original.set(null);
    const lookup: Lookup = { barcode, state: 'read' };
    this.lookup.set(lookup);
    // The user can have scanned something else or left the page before the answer.
    const isCurrent = () => this.lookup() === lookup && !this.destroyRef.destroyed;
    try {
      const { food, incomplete, lookupFailed } = await this.api.findByBarcode(barcode);
      if (!isCurrent()) {
        return;
      }
      if (food) {
        this.lookup.set({ barcode, state: 'known', name: this.texts.name(food).text });
        this.toLog.set(food);
      } else {
        this.lookup.set(
          incomplete
            ? { barcode, state: 'incomplete', product: incomplete }
            : { barcode, state: lookupFailed ? 'notLookedUp' : 'unknown' },
        );
        await this.openForm();
      }
    } catch (error) {
      if (isCurrent()) {
        this.lookup.set({ barcode, state: 'failed' });
        await this.session.restartIfEnded(error);
      }
    }
  }

  protected correct(original: FoundFood): Promise<boolean> {
    this.original.set(original);
    this.withoutOriginal.set(null);
    return this.openForm();
  }

  protected async cancel(): Promise<void> {
    this.lookup.set(null);
    await this.closeForm();
  }

  protected async logNewFood(food: MyFood): Promise<void> {
    this.withoutOriginal.set(this.original() && !food.copyOf ? food.name : null);
    this.lookup.update(
      (lookup) => lookup && { barcode: lookup.barcode, state: 'known', name: food.name },
    );
    this.toLog.set(food);
    await this.closeForm();
  }

  /** Opens the product that another user shared first. */
  protected async useShared(barcode: string): Promise<void> {
    await this.closeForm();
    await this.find(barcode);
  }

  /** Shows an added food that another device changed. */
  protected showChanged(id: string): void {
    void this.router.navigate(['/my-foods'], { queryParams: { food: id } });
  }

  protected finish(entry: Entry, day: string): void {
    this.additions.record(entry, day);
    this.lookup.set(null);
    this.typed.set('');
  }

  private openForm(): Promise<boolean> {
    return this.router.navigate([], {
      queryParams: { adding: true },
      queryParamsHandling: 'merge',
    });
  }

  private closeForm(): Promise<boolean> {
    return this.router.navigate([], {
      queryParams: { adding: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Moves the focus from the scanner, which is gone, to the button that opens it again. */
  private focusStartIfLost(): void {
    afterNextRender(
      () => {
        if (this.document.activeElement === this.document.body) {
          this.startButton()?.nativeElement.focus();
        }
      },
      { injector: this.injector },
    );
  }
}
