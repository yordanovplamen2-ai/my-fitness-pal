import { DOCUMENT } from '@angular/common';
import { afterNextRender, DestroyRef, inject, Injector } from '@angular/core';

/**
 * Lets a component take the focus when the element that had it is gone. Call it in an injection
 * context.
 *
 * @returns Focuses an element after the next rendering, unless the user has moved on.
 */
export function injectFocusIfLost(): (find: () => HTMLElement | undefined) => void {
  const document = inject(DOCUMENT);
  const destroyRef = inject(DestroyRef);
  const injector = inject(Injector);
  return (find) => {
    // The user can have left the page before an answer came.
    if (destroyRef.destroyed) {
      return;
    }
    afterNextRender(
      () => {
        if (document.activeElement === document.body) {
          find()?.focus();
        }
      },
      { injector },
    );
  };
}
