import { effect, inject, type ResourceRef, untracked } from '@angular/core';
import { MyFoodsApiService } from './my-foods-api.service';

/**
 * Loads foods again once the form for a food is closed after a save. The food can be stored although
 * the form was closed before the answer, or got none. Call it in an injection context.
 *
 * @param foods - The foods on the page.
 * @param isFormOpen - Whether the form is open, which keeps the foods as they are.
 */
export function reloadAfterSave(foods: ResourceRef<unknown>, isFormOpen: () => boolean): void {
  const { settledSaves } = inject(MyFoodsApiService);
  let seen = settledSaves();
  effect(() => {
    const saves = settledSaves();
    // A load that is running can have started before the food was stored.
    if (saves !== seen && !isFormOpen() && !foods.isLoading()) {
      seen = saves;
      untracked(() => foods.reload());
    }
  });
}
