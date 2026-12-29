import { inject, Injectable } from '@angular/core';
import type {
  FindBarcodeRequest,
  FindBarcodeResponse,
  FoundFood,
  FrequentFood,
  FrequentFoodsResponse,
  ProductListResponse,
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
   * Loads the foods that the user logs often, with the usual amount of each.
   *
   * @returns The most frequent foods first, or none for a new user.
   * @throws HttpErrorResponse when the request fails.
   */
  async getFrequent(): Promise<readonly FrequentFood[]> {
    return (await this.client.get<FrequentFoodsResponse>('foods/frequent')).foods;
  }

  /**
   * Finds the product with a barcode, the user's own before a shared one. One that we don't have is
   * looked up at Open Food Facts, which can take a few seconds.
   *
   * @param barcode - The barcode, as `parseBarcode` returns it.
   * @returns The product, or what is known of it.
   * @throws HttpErrorResponse when the request fails.
   */
  findByBarcode(barcode: string): Promise<FindBarcodeResponse> {
    const body: FindBarcodeRequest = { barcode };
    return this.client.post<FindBarcodeResponse>('foods/find-barcode', body);
  }

  /**
   * Reads all products that we have from Open Food Facts, one part after the other.
   *
   * @returns The products, with the credit and the licence.
   * @throws HttpErrorResponse when a request fails.
   */
  async listOpenFoodFactsProducts(): Promise<Omit<ProductListResponse, 'next'>> {
    const products: object[] = [];
    let after = '';
    for (;;) {
      const { next, ...part } = await this.client.get<ProductListResponse>(
        `foods/open-food-facts${after}`,
      );
      products.push(...part.products);
      // An earlier version of the API sends all at once, and no `next`.
      if (!next) {
        return { ...part, products };
      }
      after = `?after=${next}`;
    }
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
