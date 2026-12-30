# 01: Multi-browser support

**What to build:** On any phone or tablet, the app offers to install itself when it opens, whatever the browser.

**Blocked by:** v1 ticket 36 Install and updates

**Status:** ready-for-agent

- [ ] On a phone or tablet, the card appears by itself on opening in every browser, also in one that the app doesn't know
- [ ] It does not appear in the installed app, or after "Not now"
- [ ] Where the browser can ask, the card has the "Install" button
- [ ] Where only the browser's menu can install, the card shows the steps, with labels confirmed in documentation
- [ ] Everywhere else, the card says to open the page in Chrome on Android, or in Safari on an iPhone or iPad
- [ ] In Brave on Android, the card says that Brave only adds a shortcut, and that Chrome installs the app
- [ ] When the browser says late that it can ask, the card changes without moving what the user is about to tap
- [ ] The section in Settings says the same as the card
- [ ] Checked by hand in Chrome, Brave, Firefox and Samsung Internet on Android, and in Safari, Chrome and Brave on an iPhone

## Comments

Decided by the user on 2026-12-30, after opening the test site in Brave on a phone: nothing was offered. v1 stays as it is.

In v1:

- The card waits for `beforeinstallprompt`, or for a browser that `findInstallHint` in `app/src/app/install/find-install-hint.ts` recognises. In all others it shows nothing.
- This ticket turns that around: the card always appears, and the browser only decides what it says.

Known about Brave, read on 2026-12-30:

- Android: users report that "Add to Home screen" only makes a shortcut that opens in Brave with its address bar ([brave-browser 56133](https://github.com/brave/brave-browser/issues/56133), open).
- Android: other developers report that Brave may not send `beforeinstallprompt`. Not tested on a real phone.
- iPhone: the request for "Add to Home Screen" is open ([brave-ios 6962](https://github.com/brave/brave-ios/issues/6962)). Brave can look like Safari there, so the card may show steps that Brave doesn't have.

To settle:

- Whether a button can open the page in Chrome from another browser on Android.
- How to recognise Brave on an iPhone.
- What to show in Chrome on Android without the event, because it also sends none when the app is already installed.
