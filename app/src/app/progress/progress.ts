import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  firstTrendDay,
  type GoalOffer,
  localDay,
  type Period,
  PERIODS,
  roundWeight,
  trendInPeriod,
  type Weight,
  type WeightsResponse,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Card } from 'primeng/card';
import { RadioButton } from 'primeng/radiobutton';
import { Skeleton } from 'primeng/skeleton';
import { CurrentDay } from '../core/current-day';
import { DayNames } from '../core/day-names';
import { injectRetry } from '../core/inject-retry';
import { LoadError } from '../core/load-error';
import { signalPerUser } from '../core/signal-per-user';
import { GoalsApiService } from '../goals/goals-api.service';
import { SessionService } from '../session/session.service';
import { Averages } from './averages';
import { GoalOfferCard } from './goal-offer-card';
import { TargetForm } from './target-form';
import { WeightChart } from './weight-chart';
import { WeightForm } from './weight-form';
import { type Store, WeightsApiService } from './weights-api.service';

/** How long the page and a saved weight wait for the offer. */
const MAX_OFFER_MS = 3000;

/** The weights, and the offer to recalculate the goals because of them. */
interface Loaded extends WeightsResponse {
  readonly offer: GoalOffer | null;
}

/**
 * Shows the user's weight trend and averages in a period, and logs weights.
 */
@Component({
  selector: 'app-progress',
  imports: [
    Averages,
    Card,
    FormsModule,
    GoalOfferCard,
    LoadError,
    RadioButton,
    Skeleton,
    TargetForm,
    TranslocoDirective,
    WeightChart,
    WeightForm,
  ],
  templateUrl: './progress.html',
  styleUrl: './progress.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Progress {
  private readonly api = inject(WeightsApiService);
  private readonly goalsApi = inject(GoalsApiService);
  private readonly session = inject(SessionService);
  private readonly today = inject(CurrentDay).day;
  private readonly averages = viewChild(Averages);
  private readonly title = viewChild<ElementRef<HTMLElement>>('heading');

  protected readonly names = inject(DayNames);
  protected readonly periods = Object.keys(PERIODS) as Period[];
  protected readonly period = signal<Period>('month');

  /** The weights for every period, so that another period needs no request. */
  protected readonly loaded = resource({
    // Loads again for another user, and not while nobody is signed in.
    params: () => this.session.userId(),
    loader: () => this.load(),
  });
  protected readonly trend = computed(() =>
    this.loaded.hasValue()
      ? trendInPeriod(this.loaded.value().weights, this.period(), this.today())
      : null,
  );
  /** What the trend is at its end, and how it got there. */
  protected readonly summary = computed(() => {
    const { line, change } = this.trend() ?? { line: [], change: null };
    const [start, end] = [line.at(0), line.at(-1)];
    if (!start || !end) {
      return null;
    }
    const direction =
      change === null ? 'single' : change < 0 ? 'less' : change > 0 ? 'more' : 'same';
    return {
      kilograms: roundWeight(end.trend).toLocaleString(),
      day: this.names.long(end.day),
      direction,
      from: {
        change: Math.abs(change ?? 0).toLocaleString(),
        start: roundWeight(start.trend).toLocaleString(),
        day: this.names.long(start.day),
      },
    };
  });

  protected readonly retry = injectRetry(this.loaded, this.title);
  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;

  protected readonly store: Store = async (send, isDone) => {
    await this.sendOrRefresh(send, isDone);
  };

  /** Like {@link store}, and finds out whether there is an offer now, so that both show together. */
  protected readonly storeWeight: Store = async (send, isDone) => {
    const isRefreshed = await this.sendOrRefresh(send, isDone);
    if (!isRefreshed) {
      await this.refreshOffer();
    }
    this.announcesOffer.set(true);
  };

  /** Tells a screen reader about an offer that appeared after a weight was saved. */
  protected readonly announcesOffer = signalPerUser(false);

  protected showSaved(weight: Weight): void {
    this.replaceDay(weight.day, weight);
  }

  protected showRemoved(day: string): void {
    this.replaceDay(day);
  }

  protected showTarget(targetWeight: number | null): void {
    this.loaded.update((loaded) => loaded && { ...loaded, targetWeight });
  }

  protected finishOffer(accepted: boolean): void {
    this.loaded.update((loaded) => loaded && { ...loaded, offer: null });
    this.announcesOffer.set(false);
    if (accepted) {
      this.averages()?.reload();
    }
  }

  /** Sends a change as {@link Store} says. Returns whether everything was loaded again for it. */
  private async sendOrRefresh(...[send, isDone]: Parameters<Store>): Promise<boolean> {
    try {
      await send();
      return false;
    } catch (error) {
      const stored = await this.refresh();
      if (!stored || !isDone(stored)) {
        throw error;
      }
      return true;
    }
  }

  /** Loads what is stored without hiding the page. When that fails, the page stays as it is. */
  protected async refresh(): Promise<Loaded | null> {
    const shown = this.loaded.value();
    const stored = await this.load().catch(() => null);
    // Another user can have signed in meanwhile, here or in another tab.
    if (!stored || stored.userId !== this.session.userId() || !this.loaded.hasValue()) {
      return null;
    }
    if (this.loaded.value() !== shown) {
      // Something was saved meanwhile, which the answer may not have.
      return this.refresh();
    }
    this.loaded.set(stored);
    return stored;
  }

  private async load(): Promise<Loaded> {
    const weights = this.api.getWeights(firstTrendDay(localDay(new Date())));
    const offer = this.loadOffer(weights);
    return { ...(await weights), offer: await offer };
  }

  /**
   * Loads the offer. When that fails or takes long, there is none, because the rest of the page
   * works without it.
   *
   * @param others - What the page waits for anyway. The time counts from then.
   */
  private async loadOffer(others: Promise<unknown> = Promise.resolve()): Promise<GoalOffer | null> {
    const answer = this.goalsApi.getOffer().catch(() => null);
    await others.catch(() => null);
    const response = await Promise.race([
      answer,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), MAX_OFFER_MS)),
    ]);
    return response?.userId === this.session.userId() ? (response?.offer ?? null) : null;
  }

  private async refreshOffer(): Promise<void> {
    const shown = this.loaded.value()?.offer;
    const offer = await this.loadOffer();
    // The user can have answered it meanwhile, or another one can have signed in.
    if (this.loaded.hasValue() && this.loaded.value().offer === shown) {
      this.loaded.set({ ...this.loaded.value(), offer });
    }
  }

  /** Shows the weights without the one of a day, or with another one instead. */
  private replaceDay(day: string, ...added: Weight[]): void {
    this.loaded.update(
      (loaded) =>
        loaded && {
          ...loaded,
          weights: [...loaded.weights.filter((weight) => weight.day !== day), ...added].sort(
            (a, b) => a.day.localeCompare(b.day),
          ),
        },
    );
  }
}
