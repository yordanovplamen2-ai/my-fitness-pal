import { inject, Injectable } from '@angular/core';
import type { Food, SearchFoodsRequest, SearchFoodsResponse } from '@calorie-tracker/shared';
import { RestClient } from '../core/rest-client';

/**
 * Finds foods.
 */
@Injectable({ providedIn: 'root' })
export class FoodsApiService {
  private readonly client = inject(RestClient);

  /**
   * Finds foods by name.
   *
   * @param query - What the user typed.
   * @returns The best matches first.
   * @throws HttpErrorResponse when the request fails.
   */
  async search(query: string): Promise<readonly Food[]> {
    const body: SearchFoodsRequest = { query };
    return (await this.client.post<SearchFoodsResponse>('foods/search', body)).foods;
  }
}
