import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

const BASE_URL = '/api';

/**
 * Sends requests to our API and returns promises, so its callers need no RxJS.
 */
@Injectable({ providedIn: 'root' })
export class RestClient {
  private readonly http = inject(HttpClient);

  /**
   * Sends a GET request.
   *
   * @param path - The path below `/api`, without a leading slash.
   * @returns The response body.
   * @throws HttpErrorResponse when the request fails.
   */
  get<T>(path: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(`${BASE_URL}/${path}`));
  }

  /**
   * Sends a POST request.
   *
   * @param path - The path below `/api`, without a leading slash.
   * @param body - The request body, sent as JSON.
   * @returns The response body.
   * @throws HttpErrorResponse when the request fails.
   */
  post<T = void>(path: string, body: object): Promise<T> {
    return firstValueFrom(this.http.post<T>(`${BASE_URL}/${path}`, body));
  }

  /**
   * Sends a PUT request.
   *
   * @param path - The path below `/api`, without a leading slash.
   * @param body - The request body, sent as JSON.
   * @returns The response body.
   * @throws HttpErrorResponse when the request fails.
   */
  put<T = void>(path: string, body: object): Promise<T> {
    return firstValueFrom(this.http.put<T>(`${BASE_URL}/${path}`, body));
  }

  /**
   * Sends a PATCH request.
   *
   * @param path - The path below `/api`, without a leading slash.
   * @param body - The request body, sent as JSON.
   * @returns The response body.
   * @throws HttpErrorResponse when the request fails.
   */
  patch<T = void>(path: string, body: object): Promise<T> {
    return firstValueFrom(this.http.patch<T>(`${BASE_URL}/${path}`, body));
  }

  /**
   * Sends a DELETE request.
   *
   * @param path - The path below `/api`, without a leading slash.
   * @throws HttpErrorResponse when the request fails.
   */
  async delete(path: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${BASE_URL}/${path}`));
  }
}
