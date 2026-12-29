import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CALORIES_AND_MACROS,
  effectOfRaise,
  type GoalOffer,
  isSameGoals,
  localDay,
  type SessionResponse,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button, ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { injectFocusIfLost } from '../core/inject-focus-if-lost';
import { signalPerUser } from '../core/signal-per-user';
import { GoalsApiService } from '../goals/goals-api.service';
import { SessionService } from '../session/session.service';

/** What came of the last answer. */
interface Result {
  readonly state: 'accepted' | 'dismissed' | 'outdated' | 'failed';
  readonly offer: GoalOffer;
}

/**
 * Offers new goals after the weight trend has moved, without a comment on the change (ADR-0006).
 */
@Component({
  selector: 'app-goal-offer-card',
  imports: [Button, ButtonDirective, Card, Message, RouterLink, TranslocoDirective],
  templateUrl: './goal-offer-card.html',
  styleUrl: './goal-offer-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalOfferCard {
  private readonly api = inject(GoalsApiService);
  private readonly session = inject(SessionService);
  private readonly focusIfLost = injectFocusIfLost();
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  /** The offer, or `null` when there is none. */
  readonly offer = input.required<GoalOffer | null>();
  /** The user answered the offer, with whether they use the new goals. */
  readonly answered = output<boolean>();
  /** The stored goals or weights are not the ones of the offer anymore. */
  readonly outdated = output();

  protected readonly nutrients = CALORIES_AND_MACROS;
  /** The weights of the offer, and why it has more calories than the answers lead to. */
  protected readonly texts = computed(() => {
    const offer = this.offer();
    if (!offer) {
      return null;
    }
    const { weight, calculationWeight, calculated, aim } = offer;
    return {
      weights: {
        before: calculationWeight.toLocaleString(),
        now: weight.toLocaleString(),
      },
      raised: calculated?.raisedFor && {
        reason: calculated.raisedFor,
        effect: effectOfRaise(calculated, aim),
        calories: {
          wanted: calculated.wanted.toLocaleString(),
          calories: calculated.goals.calories.toLocaleString(),
        },
      },
    };
  });

  protected readonly busy = signal<'accepting' | 'dismissing' | null>(null);
  private readonly lastResult = signalPerUser<Result | null>(null);
  /** The result, unless another offer has replaced the one that it is about. */
  protected readonly result = computed(() => {
    const [offer, result] = [this.offer(), this.lastResult()];
    if (!result || result.state === 'outdated') {
      return result?.state ?? null;
    }
    return offer === (result.state === 'failed' ? result.offer : null) ? result.state : null;
  });

  protected async answer(offer: GoalOffer, accepted: boolean): Promise<void> {
    const user = this.session.user.value();
    if (!user || this.busy()) {
      return;
    }
    this.busy.set(accepted ? 'accepting' : 'dismissing');
    this.lastResult.set(null);
    try {
      await this.send(user, offer, accepted);
      this.lastResult.set({ state: accepted ? 'accepted' : 'dismissed', offer });
      this.answered.emit(accepted);
    } catch (error) {
      const isOutdated = error instanceof HttpErrorResponse && error.status === 412;
      this.lastResult.set({ state: isOutdated ? 'outdated' : 'failed', offer });
      if (isOutdated) {
        this.outdated.emit();
      }
      await this.session.restartIfEnded(error);
    } finally {
      this.busy.set(null);
      // The buttons are gone, or were disabled while they were busy.
      this.focusIfLost(() => this.heading()?.nativeElement);
    }
  }

  /** Also succeeds when only the answer of the API was lost, after the new goals were stored. */
  private async send(user: SessionResponse, offer: GoalOffer, accepted: boolean): Promise<void> {
    try {
      await this.api.answerOffer(user, offer, accepted);
    } catch (error) {
      const isRefused =
        error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500;
      if (!accepted || isRefused) {
        throw error;
      }
      const stored = await this.api.getGoals(localDay(new Date())).catch(() => null);
      if (!stored || !isSameGoals(stored, offer.calculated?.goals ?? null)) {
        throw error;
      }
    }
  }
}
