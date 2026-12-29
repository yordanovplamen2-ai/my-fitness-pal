import { inject, Injectable } from '@angular/core';
import {
  type Goals,
  type GoalsResponse,
  type GoalWizardResponse,
  localDay,
  type SaveGoalsRequest,
  type SessionResponse,
  type WizardAnswers,
} from '@calorie-tracker/shared';
import { RestClient } from '../core/rest-client';

/**
 * Reads and changes the signed-in user's goals.
 */
@Injectable({ providedIn: 'root' })
export class GoalsApiService {
  private readonly client = inject(RestClient);

  /**
   * Loads the goals that apply on a day.
   *
   * @param day - The day, as `YYYY-MM-DD`.
   * @returns The goals, or `null` when there are none.
   * @throws HttpErrorResponse when the request fails.
   */
  getGoals(day: string): Promise<GoalsResponse> {
    return this.client.get<GoalsResponse>(`goals?day=${day}`);
  }

  /**
   * Changes the goals from today on.
   *
   * @param user - The user who entered them.
   * @param goals - The goals.
   * @param answers - The answers in the goal wizard that they come from, or `null` for goals by hand.
   * @throws HttpErrorResponse when the request fails, or another user has signed in.
   */
  async saveGoals(
    user: SessionResponse,
    goals: Goals,
    answers: WizardAnswers | null,
  ): Promise<void> {
    // The date is read now, because the page can have been open since yesterday.
    const body: SaveGoalsRequest = {
      userId: user.userId,
      day: localDay(new Date()),
      ...goals,
      ...(answers && { answers }),
    };
    await this.client.put('goals', body);
  }

  /**
   * Loads what the goal wizard can start with.
   *
   * @returns The answers from the last time and the latest weight.
   * @throws HttpErrorResponse when the request fails.
   */
  getWizardStart(): Promise<GoalWizardResponse> {
    return this.client.get<GoalWizardResponse>('goal-wizard');
  }
}
