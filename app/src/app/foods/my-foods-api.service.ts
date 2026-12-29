import { inject, Injectable, signal } from '@angular/core';
import type {
  MyFood,
  MyFoodsResponse,
  SaveMyFoodRequest,
  SessionResponse,
} from '@calorie-tracker/shared';
import { RestClient } from '../core/rest-client';

/**
 * Reads and changes the foods that the signed-in user added.
 */
@Injectable({ providedIn: 'root' })
export class MyFoodsApiService {
  private readonly client = inject(RestClient);
  private readonly settled = signal(0);

  /**
   * Counts the saves that ended, also without an answer. A food can be stored then, although the form
   * was closed.
   */
  readonly settledSaves = this.settled.asReadonly();

  /**
   * Loads the foods.
   *
   * @returns The foods, by name.
   * @throws HttpErrorResponse when the request fails.
   */
  async getFoods(): Promise<readonly MyFood[]> {
    return (await this.client.get<MyFoodsResponse>('my-foods')).foods;
  }

  /**
   * Adds a food, or replaces all of it. Repeating it with the same ID and revision is safe.
   *
   * @param user - The user who entered it.
   * @param id - The ID of the food, a new UUID for a new one.
   * @param revisions - What was edited and what it becomes, as in {@link SaveMyFoodRequest}.
   * @param food - What the user entered, whether it is shared, its barcode, and the food that a new
   *   one corrects.
   * @returns The food as it was stored.
   * @throws HttpErrorResponse when the request fails, or another user has signed in. The status is
   *   412 when the food was changed elsewhere, 404 when it is gone, 422 when the user has too many
   *   foods, and 423 when another product with its barcode is already shared.
   */
  async saveFood(
    user: SessionResponse,
    id: string,
    revisions: Pick<SaveMyFoodRequest, 'basedOn' | 'revision' | 'attempts'>,
    food: Omit<SaveMyFoodRequest, 'userId' | 'basedOn' | 'revision' | 'attempts'>,
  ): Promise<MyFood> {
    const body: SaveMyFoodRequest = { userId: user.userId, ...revisions, ...food };
    try {
      return await this.client.put<MyFood>(`my-foods/${id}`, body);
    } finally {
      this.settled.update((count) => count + 1);
    }
  }

  /**
   * Deletes a food. It succeeds when the food is already gone. What was logged stays.
   *
   * @param user - The user who added it.
   * @param id - The ID of the food.
   * @throws HttpErrorResponse when the request fails, or another user has signed in.
   */
  async deleteFood(user: SessionResponse, id: string): Promise<void> {
    await this.client.delete(`my-foods/${id}?userId=${user.userId}`);
  }
}
