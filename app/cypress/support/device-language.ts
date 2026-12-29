/**
 * Makes a page see another language as the first one of the device.
 *
 * @param win - The window of the page, before it loads.
 * @param value - The language, such as "bg-BG".
 */
export function setLanguage(win: Window, value: string): void {
  Object.defineProperty(win.navigator, 'language', { value, configurable: true });
}
