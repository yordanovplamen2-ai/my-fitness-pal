import { inject, Injectable } from '@angular/core';
import type {
  ChangeEntryFoodsRequest,
  ChangeEntryRequest,
  CopyRequest,
  EntriesResponse,
  Entry,
  EntryFoodsResponse,
  RestoreEntryRequest,
  SaveEntryRequest,
  SessionResponse,
} from '@calorie-tracker/shared';
import { RestClient } from '../core/rest-client';

/**
 * Reads and changes the signed-in user's diary.
 */
@Injectable({ providedIn: 'root' })
export class EntriesApiService {
  private readonly client = inject(RestClient);

  /**
   * Loads what was logged on a day.
   *
   * @param day - The day, as `YYYY-MM-DD`.
   * @returns The entries of all meals, oldest first.
   * @throws HttpErrorResponse when the request fails.
   */
  async getEntries(day: string): Promise<readonly Entry[]> {
    return (await this.client.get<EntriesResponse>(`entries?day=${day}`)).entries;
  }

  /**
   * Logs a food. Repeating it with the same ID replaces the entry.
   *
   * @param user - The user who logs it.
   * @param id - The ID of the entry, a new UUID for a new one.
   * @param entry - The food, its amount, the meal and the day.
   * @returns The entry as it was stored.
   * @throws HttpErrorResponse when the request fails, or another user has signed in.
   */
  saveEntry(
    user: SessionResponse,
    id: string,
    entry: Omit<SaveEntryRequest, 'userId'>,
  ): Promise<Entry> {
    const body: SaveEntryRequest = { userId: user.userId, ...entry };
    return this.client.put<Entry>(`entries/${id}`, body);
  }

  /**
   * Changes the amount and the meal of an entry. Its food stays as it was when logged.
   *
   * @param user - The user who logged it.
   * @param id - The ID of the entry.
   * @param values - The new amount and meal.
   * @returns The entry as it was stored.
   * @throws HttpErrorResponse when the request fails, or another user has signed in. The status is
   *   404 when the entry is gone.
   */
  changeEntry(
    user: SessionResponse,
    id: string,
    values: Omit<ChangeEntryRequest, 'userId'>,
  ): Promise<Entry> {
    const body: ChangeEntryRequest = { userId: user.userId, ...values };
    return this.client.patch<Entry>(`entries/${id}`, body);
  }

  /**
   * Loads the foods in a logged saved meal.
   *
   * @param id - The ID of the entry.
   * @returns The entry, and its foods in the amount that was logged.
   * @throws HttpErrorResponse when the request fails. The status is 404 when the entry is gone.
   */
  getFoods(id: string): Promise<EntryFoodsResponse> {
    return this.client.get<EntryFoodsResponse>(`entries/${id}/foods`);
  }

  /**
   * Changes the amounts of the foods in a logged saved meal, only for that entry. Repeating it is
   * safe.
   *
   * @param user - The user who logged it.
   * @param id - The ID of the entry.
   * @param change - The foods as they were loaded, and their new amounts.
   * @returns The entry as it was stored.
   * @throws HttpErrorResponse when the request fails, or another user has signed in. The status is
   *   404 when the entry is gone, and 412 when it was changed elsewhere.
   */
  changeFoods(
    user: SessionResponse,
    id: string,
    change: Omit<ChangeEntryFoodsRequest, 'userId'>,
  ): Promise<Entry> {
    const body: ChangeEntryFoodsRequest = { userId: user.userId, ...change };
    return this.client.put<Entry>(`entries/${id}/foods`, body);
  }

  /**
   * Brings back the entry that was removed last. It succeeds when the entry is already back.
   *
   * @param user - The user who logged it.
   * @param id - The ID of the entry.
   * @throws HttpErrorResponse when the request fails, or another user has signed in. The status is
   *   404 when another entry was removed since.
   */
  async restoreEntry(user: SessionResponse, id: string): Promise<void> {
    const body: RestoreEntryRequest = { userId: user.userId };
    await this.client.post(`entries/${id}/restore`, body);
  }

  /**
   * Removes an entry. It succeeds when the entry is already gone.
   *
   * @param user - The user who logged it.
   * @param id - The ID of the entry.
   * @throws HttpErrorResponse when the request fails, or another user has signed in.
   */
  async removeEntry(user: SessionResponse, id: string): Promise<void> {
    await this.client.delete(`entries/${id}?userId=${user.userId}`);
  }

  /**
   * Copies a meal or a day. Repeating it with the same ID does not copy it twice.
   *
   * @param user - The user whose diary it is.
   * @param id - The ID of the copy, a new UUID for a new one.
   * @param copy - What to copy and where to.
   * @throws HttpErrorResponse when the request fails, or another user has signed in. The status is
   *   404 when there is nothing to copy, and 422 when there is too much.
   */
  async copy(user: SessionResponse, id: string, copy: Omit<CopyRequest, 'userId'>): Promise<void> {
    const body: CopyRequest = { userId: user.userId, ...copy };
    await this.client.put(`copies/${id}`, body);
  }

  /**
   * Removes everything that a copy added. It succeeds when that is already gone.
   *
   * @param user - The user whose diary it is.
   * @param id - The ID of the copy.
   * @throws HttpErrorResponse when the request fails, or another user has signed in.
   */
  async undoCopy(user: SessionResponse, id: string): Promise<void> {
    await this.client.delete(`copies/${id}?userId=${user.userId}`);
  }
}
