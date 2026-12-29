import { afterNextRender, DestroyRef, ElementRef, inject, Injector } from '@angular/core';

/**
 * Lets a component move the focus to an element that is not rendered yet. Call it in an injection
 * context.
 *
 * @returns Focuses the first element in the component that matches a selector, after the next
 *   rendering.
 */
export function injectFocusLater(): (selector: string) => void {
  const destroyRef = inject(DestroyRef);
  const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const injector = inject(Injector);
  return (selector) => {
    // The user can have left the page before an answer came.
    if (!destroyRef.destroyed) {
      afterNextRender(() => element.querySelector<HTMLElement>(selector)?.focus(), { injector });
    }
  };
}
