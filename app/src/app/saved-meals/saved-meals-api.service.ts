import { inject, Injectable } from '@angular/core';
import type {
  LoggedFoodsResponse,
  Meal,
  SavedMeal,
  SavedMealFood,
  SavedMealsResponse,
  SaveSavedMealRequest,
  SessionResponse,
} from '@calorie-tracker/shared';
import { RestClient } from '../core/rest-client';

/**
 * Reads and changes the signed-in user's saved meals.
 */
@Injectable({ providedIn: 'root' })
export class SavedMealsApiService {
  private readonly client = inject(RestClient);

  /**
   * Loads the saved meals.
   *
   * @returns New ones first, then the ones that were logged last.
   * @throws HttpErrorResponse when the request fails.
   */
  async getSavedMeals(): Promise<readonly SavedMeal[]> {
    return (await this.client.get<SavedMealsResponse>('saved-meals')).savedMeals;
  }

  /**
   * Loads what was logged to a meal, to start a saved meal with.
   *
   * @param day - The day, as `YYYY-MM-DD`.
   * @param meal - The meal.
   * @returns The foods, also those in a logged saved meal.
   * @throws HttpErrorResponse when the request fails.
   */
  async getLoggedFoods(day: string, meal: Meal): Promise<readonly SavedMealFood[]> {
    const path = `saved-meals/from-diary?day=${day}&meal=${meal}`;
    return (await this.client.get<LoggedFoodsResponse>(path)).foods;
  }

  /**
   * Adds a saved meal, or replaces all of it. Repeating it with the same ID and revision is safe.
   *
   * @param user - The user who entered it.
   * @param id - The ID of the saved meal, a new UUID for a new one.
   * @param savedMeal - What the user entered, and what it replaces.
   * @returns The saved meal as it was stored.
   * @throws HttpErrorResponse when the request fails, or another user has signed in. The other
   *   statuses are in {@link SaveSavedMealRequest}.
   */
  save(
    user: SessionResponse,
    id: string,
    savedMeal: Omit<SaveSavedMealRequest, 'userId'>,
  ): Promise<SavedMeal> {
    const body: SaveSavedMealRequest = { userId: user.userId, ...savedMeal };
    return this.client.put<SavedMeal>(`saved-meals/${id}`, body);
  }

  /**
   * Deletes a saved meal. It succeeds when it is already gone. What was logged stays.
   *
   * @param user - The user whose saved meal it is.
   * @param id - The ID of the saved meal.
   * @throws HttpErrorResponse when the request fails, or another user has signed in.
   */
  async delete(user: SessionResponse, id: string): Promise<void> {
    await this.client.delete(`saved-meals/${id}?userId=${user.userId}`);
  }
}
