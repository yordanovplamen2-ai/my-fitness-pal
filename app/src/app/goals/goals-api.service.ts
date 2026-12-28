import { inject, Injectable } from '@angular/core';
import {
  type Goals,
  type GoalsResponse,
  localDay,
  type SaveGoalsRequest,
  type SessionResponse,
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
   * @throws HttpErrorResponse when the request fails, or another user has signed in.
   */
  async saveGoals(user: SessionResponse, goals: Goals): Promise<void> {
    // The date is read now, because the page can have been open since yesterday.
    const body: SaveGoalsRequest = { userId: user.userId, day: localDay(new Date()), ...goals };
    await this.client.put('goals', body);
  }
}
