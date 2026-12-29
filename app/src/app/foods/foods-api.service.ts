import { inject, Injectable } from '@angular/core';
import type {
  FindBarcodeRequest,
  FindBarcodeResponse,
  FoundFood,
  SearchFoodsRequest,
  SearchFoodsResponse,
  SearchMoreFoodsResponse,
  UsdaFood,
} from '@calorie-tracker/shared';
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
  async search(query: string): Promise<readonly FoundFood[]> {
    const body: SearchFoodsRequest = { query };
    return (await this.client.post<SearchFoodsResponse>('foods/search', body)).foods;
  }

  /**
   * Finds the product with a barcode, the user's own before a shared one.
   *
   * @param barcode - The barcode, as `parseBarcode` returns it.
   * @returns The product, or `null` when the user can see none.
   * @throws HttpErrorResponse when the request fails.
   */
  async findByBarcode(barcode: string): Promise<FoundFood | null> {
    const body: FindBarcodeRequest = { barcode };
    return (await this.client.post<FindBarcodeResponse>('foods/find-barcode', body)).food;
  }

  /**
   * Finds foods in USDA's larger database. It saves none of them.
   *
   * @param query - What the user typed.
   * @returns The best matches first.
   * @throws HttpErrorResponse when the request fails. The status is 429 after too many searches, and
   *   503 when that database is not available.
   */
  async searchMore(query: string): Promise<readonly UsdaFood[]> {
    const body: SearchFoodsRequest = { query };
    return (await this.client.post<SearchMoreFoodsResponse>('foods/search-more', body)).foods;
  }
}
