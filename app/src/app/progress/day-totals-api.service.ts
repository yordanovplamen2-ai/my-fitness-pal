import { inject, Injectable } from '@angular/core';
import type { DayTotals, DayTotalsResponse } from '@calorie-tracker/shared';
import { RestClient } from '../core/rest-client';

/**
 * Reads what the signed-in user ate on each day.
 */
@Injectable({ providedIn: 'root' })
export class DayTotalsApiService {
  private readonly client = inject(RestClient);

  /**
   * Loads the totals and goals of some days.
   *
   * @param from - The first day, as `YYYY-MM-DD`.
   * @param to - The last day, at most `MAX_TOTAL_DAYS` with the first one.
   * @returns Every day from the first to the last, in order.
   * @throws HttpErrorResponse when the request fails.
   */
  async getDays(from: string, to: string): Promise<readonly DayTotals[]> {
    return (await this.client.get<DayTotalsResponse>(`day-totals?from=${from}&to=${to}`)).days;
  }
}
