import { isIphone } from '../core/is-iphone';

/** What to tell the user where the browser can't ask: the steps, or which browser to open. */
export type InstallHint = 'steps' | 'openInSafari' | 'openInChrome';

/**
 * Finds out how the app can be installed where the browser has no question for it. Only browsers that
 * can be told apart for sure get an answer, because a wrong instruction is worse than none.
 *
 * @returns The hint, or `null` when there is nothing sure to say.
 */
export function findInstallHint(): InstallHint | null {
  const { userAgent } = navigator;
  if (!isIphone()) {
    // Android's name for a page inside another app.
    return /Android.*; wv\)/.test(userAgent) ? 'openInChrome' : null;
  }
  // Pages inside other apps have no "Safari", apart from those of Facebook, Messenger and Instagram.
  // The menus of Firefox and Edge differ from the steps.
  if (!userAgent.includes('Safari/') || /FBA[NV]|Instagram|FxiOS|EdgiOS/.test(userAgent)) {
    return 'openInSafari';
  }
  const isSafari = /Version\/[\d.]+ (Mobile\/\w+ )?Safari\/[\d.]+$/.test(userAgent);
  return isSafari || userAgent.includes('CriOS/') ? 'steps' : null;
}
