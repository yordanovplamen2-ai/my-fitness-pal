/**
 * Tells an iPhone or iPad from other devices. An iPad says that it is a Mac, but no Mac has a touch
 * screen.
 *
 * @returns Whether the app runs on an iPhone or iPad, in any browser.
 */
export function isIphone(): boolean {
  return (
    ('standalone' in navigator && navigator.maxTouchPoints > 1) ||
    /iPhone|iPad/.test(navigator.userAgent)
  );
}
