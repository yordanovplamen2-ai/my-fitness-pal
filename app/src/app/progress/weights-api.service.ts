import { inject, Injectable } from '@angular/core';
import type {
  SaveTargetWeightRequest,
  SaveWeightRequest,
  SessionResponse,
  Weight,
  WeightsResponse,
} from '@calorie-tracker/shared';
import { RestClient } from '../core/rest-client';

/**
 * Sends a change of the weights or the target weight. When the answer is lost, it looks up what is
 * stored, and succeeds when the change is there.
 *
 * @param send - Sends the change.
 * @param isDone - Whether the change is in what is stored.
 * @throws HttpErrorResponse when the change was not stored, or it is not known.
 */
export type Store = (
  send: () => Promise<void>,
  isDone: (stored: WeightsResponse) => boolean,
) => Promise<void>;

/**
 * Reads and changes the signed-in user's weights and target weight.
 */
@Injectable({ providedIn: 'root' })
export class WeightsApiService {
  private readonly client = inject(RestClient);

  /**
   * Loads the weights since a day, and the target weight.
   *
   * @param from - The first day, as `YYYY-MM-DD`.
   * @returns The weights, oldest first, and the target.
   * @throws HttpErrorResponse when the request fails.
   */
  getWeights(from: string): Promise<WeightsResponse> {
    return this.client.get<WeightsResponse>(`weights?from=${from}`);
  }

  /**
   * Logs the weight of a day, and replaces an earlier one of that day.
   *
   * @param user - The user who entered it.
   * @param weight - The weight.
   * @throws HttpErrorResponse when the request fails, or another user has signed in.
   */
  async saveWeight(user: SessionResponse, { day, kilograms }: Weight): Promise<void> {
    const body: SaveWeightRequest = { userId: user.userId, kilograms };
    await this.client.put(`weights/${day}`, body);
  }

  /**
   * Removes the weight of a day.
   *
   * @param user - The user who removes it.
   * @param shown - The weight that the user saw.
   * @throws HttpErrorResponse when the request fails, or another user has signed in. The status is
   *   412 when that day has another weight now.
   */
  async removeWeight(user: SessionResponse, shown: Weight): Promise<void> {
    const body: SaveWeightRequest = {
      userId: user.userId,
      kilograms: null,
      shown: shown.kilograms,
    };
    await this.client.put(`weights/${shown.day}`, body);
  }

  /**
   * Brings a removed weight back.
   *
   * @param user - The user who removed it.
   * @param weight - The weight.
   * @throws HttpErrorResponse when the request fails, or another user has signed in. The status is
   *   412 when that day has another weight now.
   */
  async restoreWeight(user: SessionResponse, { day, kilograms }: Weight): Promise<void> {
    const body: SaveWeightRequest = { userId: user.userId, kilograms, onlyIfMissing: true };
    await this.client.put(`weights/${day}`, body);
  }

  /**
   * Changes the target weight.
   *
   * @param user - The user who entered it.
   * @param kilograms - The target weight, or `null` to remove it.
   * @throws HttpErrorResponse when the request fails, or another user has signed in.
   */
  async saveTarget(user: SessionResponse, kilograms: number | null): Promise<void> {
    const body: SaveTargetWeightRequest = { userId: user.userId, kilograms };
    await this.client.put('target-weight', body);
  }
}
