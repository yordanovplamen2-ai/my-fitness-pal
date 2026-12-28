import { inject, Injectable } from '@angular/core';
import type {
  EntriesResponse,
  Entry,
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
   * Removes an entry. It succeeds when the entry is already gone.
   *
   * @param user - The user who logged it.
   * @param id - The ID of the entry.
   * @throws HttpErrorResponse when the request fails, or another user has signed in.
   */
  async removeEntry(user: SessionResponse, id: string): Promise<void> {
    await this.client.delete(`entries/${id}?userId=${user.userId}`);
  }
}
