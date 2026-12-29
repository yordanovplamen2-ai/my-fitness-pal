import { inject, Injectable } from '@angular/core';
import type {
  DescribeFoodsRequest,
  DescribeFoodsResponse,
  FindBarcodeRequest,
  FindBarcodeResponse,
  FoundFood,
  FrequentFood,
  FrequentFoodsResponse,
  LastAmountResponse,
  MatchedPart,
  ProductListResponse,
  SearchFoodsRequest,
  SearchFoodsResponse,
  SearchMoreFoodsResponse,
  UsdaFood,
  WeighedAmount,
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
   * Reads a description of foods and finds each of them. Nothing of it is stored.
   *
   * @param text - What the user typed or dictated, in English, Bulgarian or both.
   * @returns Every part of it, also the ones without a match.
   * @throws HttpErrorResponse when the request fails.
   */
  async describe(text: string): Promise<readonly MatchedPart[]> {
    const body: DescribeFoodsRequest = { text };
    return (await this.client.post<DescribeFoodsResponse>('foods/describe', body)).parts;
  }

  /**
   * Finds the amount of a food that the user logged last.
   *
   * @param id - The ID of the food.
   * @returns The amount, or `null` when the user never logged it.
   * @throws HttpErrorResponse when the request fails.
   */
  async getLastAmount(id: string): Promise<WeighedAmount | null> {
    return (await this.client.get<LastAmountResponse>(`foods/${id}/last-amount`)).lastAmount;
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
