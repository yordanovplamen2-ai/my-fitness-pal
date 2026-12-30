# 36: Install and updates

**What to build:** A user puts the app on their home screen, and it tells them when they are offline or a new version is ready.

**Blocked by:** 03 Test site, 09 Today page

**Status:** ready-for-human

- [ ] The app can be installed on Android and iPhone, with its own name and icon
- [x] When it opens in a browser and isn't installed, the app offers to install it by itself
- [x] Settings explains how to install it on each
- [x] Without internet the app opens and says that it is offline
- [x] When a new version is available the app offers to refresh, and never refreshes by itself
- [x] An open older version keeps working with the new API
- [x] Settings shows the running version with its date and commit
- [ ] Installing is checked by hand on a real Android phone and iPhone

## Comments

From ticket 34: a service worker must never cache `/api/export`.

The first criterion stays open, too: only desktop Chrome was tried, which finds nothing that prevents installing.

Decisions:

- **Service worker:** Angular's, `@angular/service-worker`, with `app/ngsw-config.json`. It keeps `index.html`, the scripts, the styles and the favicon. Requests to `/api` carry `ngsw-bypass`, so they never reach it. Opening an address under `/api`, such as the sign-in, goes to the network. A list of what is kept, after using all pages and exporting, had only files of the app and Angular's notes on their versions.
- **Large files:** all scripts are fetched ahead, also both languages (1.4 MB, about 350 kB compressed), so an open older version keeps its pages after a deploy. The barcode decoder (959 kB) is fetched at the first scan and then kept. Offline it does not matter, because finding a product needs the API. When it is gone from the server, the scanner offers typing and a refresh.
- **Icons and manifest:** not kept by the service worker, so the browser always reads the current ones.
- **Cache headers:** Cloudflare's default, `public, max-age=0, must-revalidate`. A browser test checks the four files that decide about the version.
- **When it looks for a version:** when it opens, when the user returns after at least a minute, when the connection returns, and every hour. It compares the commit in the app with the one in `/api/site`, so it also works without a service worker.
- **The offer:** a notice on every page, which says that refreshing clears unsaved input. "Later" hides it until there is yet another version, and Settings still has it. Opening the app anew also brings a version that was downloaded before.
- **Second tab:** it keeps its version and its input. Only after a rollback or a repair can it miss pages, and then it offers to refresh.
- **Missing files and broken states:** when a part does not load, a notice offers to refresh. If the service worker does not have the version of the site, "Refresh" removes it with its files first.
- **Rollback:** offered like any version. Angular's service worker skips a version that it still has, and `wrangler rollback` restores an identical one, so "Refresh" does the above. Someone who opens the app right after a rollback can first get the version that was taken back, with the offer.
- **Switching it off:** in the README. Deleting its files would not work, because the site answers with `index.html` for a missing file.
- **Older version with the new API:** an installed app opens the version it has, even after months. So the API may only drop something at least one release after the app stopped using it, as the README says. The job `older-app` runs the app and the browser tests of the version before with the new API. It is not required for a merge, because old tests can also expect old data. It does not cover versions before that one.
- **Offline:** a failed request or an event of the browser only makes the app ask `/api/site`. While there is no answer, it asks every 10 seconds, but not in the background. A server error is not "offline". When the app was opened offline, it finds the user by itself afterwards.
- **Sign-in without a connection:** the app stays, because an installed app can't go back from the browser's error page.
- **"Not open yet":** a closed site gets no service worker, and nothing is kept. The page looks again when the visitor returns to it.
- **Name:** "Calorie tracker" and "Калориен дневник", below the icon "Calories" and "Калории", because phones cut long names. Android takes the language of Chrome, from Chrome 148 on, and older ones show English. An iPhone takes the language of the app.
- **Icon:** drawn for this app: a bowl with three bars. `app/public/favicon.svg` is the source.
- **Status bar and safe areas:** the colour of the header, and `viewport-fit=cover` with the insets at every edge.
- **Install help in Settings:** the steps for both phones, and a button where the browser can ask. Gone in the installed app. A normal tab can't know that the app is installed.
- **Version:** built into the app by `deploy.yml`, with the same time as in `/api/site`.
- **Browser tests:** service workers are hidden in all tests but `cypress/e2e/updates/service-worker.cy.ts`, which deploys, restores and stops a site of its own.

The offer to install, decided on 2026-12-30: a dialog. It replaces the card of pull request 51, and the decision before that, where only Settings had the button.

- **When:** by itself, the first time someone opens the app in a browser, signed in or not, on any page but "Not open yet". That includes the consent step and the goal wizard.
- **How often:** once per device, whatever the user does with it. The browser keeps `install-offered` in its local storage from the moment the dialog opens, and the privacy page says so. The key is new, so people who declined the card see the dialog once. Safari deletes it after 7 days of use without a visit ([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)), and then it is offered again. Afterwards, "Install the app" in Settings is the only way.
- **Android:** it opens when the browser says that it can install the app, unless the user has touched or typed anything since opening it. Then it waits until the app is opened again. "Install" opens the browser's question with one tap. A site can't open it without a tap: `prompt()` needs one ([Chrome](https://developer.chrome.com/blog/a2hs-updates), [MDN](https://developer.mozilla.org/en-US/docs/Web/API/BeforeInstallPromptEvent/prompt)).
- **iPhone and iPad:** it opens at once, with the first three steps of Settings, in Safari and Chrome. The fourth is for after installing. Other browsers can add to the home screen since iOS 16.4 ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)), and Chrome has the same steps ([Google](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DiOS)). Firefox and Edge have other menus, so there it says to open the page in Safari.
- **Inside other apps:** it names Safari or Chrome where the user agent shows such an app: no "Safari", or Facebook, Messenger or Instagram on an iPhone, and [`wv`](https://android-developers.googleblog.com/2024/12/user-agent-reduction-on-android-webview.html) on Android. An app that opens the page in Safari's or Chrome's own view looks like that browser.
- **Nothing is shown** in other browsers without the event, such as Firefox on Android, and in unknown ones on an iPhone.
- **Computer:** no offer, because the app is made for phones. Settings has the button. What counts is a touch screen as the main input.
- **Notices:** one that is already at the top goes first. The dialog opens once it is gone, unless the user has touched or typed anything. The same goes for a dialog that loads later than the page. On an iPhone, too, it then waits until the app is opened again.
- **Page in the background:** a browser can load a page before anybody sees it. The dialog waits until it is in view.
- **Focus:** the page behind can't take it while the dialog is open.
- **Small screens:** the text scrolls above the buttons, with a shadow while there is more.
- **iPhone detection:** shared with the export, which now also accepts the user agent.

Checked by hand on 2026-12-30, locally with the fake Google, in desktop Chrome with a phone's screen size:

- With Chrome's own event, the dialog opens by itself, and one tap on "Install" calls Chrome's question. Enter works, too.
- After a tap before the event it stays closed, and opens when the app is opened again.
- It opens once: not after "Not now", Escape or leaving the page. With the key of the old card, it opens.
- Signed out, on the consent step, in the goal wizard, on Today and on eight other pages. The focus is in the dialog, and Tab stays there.
- Not on a computer or in the installed app, which was emulated. With the server unreachable, the notice comes first, and the dialog after it.
- Both languages, light and dark, 320 x 568 and 568 x 320 for the steps, 640 x 360 for Android: nothing is cut off, and the longer texts scroll.
- After it was shown, Settings still has "Install the app" with the button.
- No real phone or screen reader was used. The first load is 450 kB.

From the documentation, read on 2026-12-29:

- Installed web apps on an iPhone keep their data apart from Safari. Cookies are copied once when the app is added, since iOS 17.2 ([WebKit](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/)).
- Addresses outside the app, such as Google's sign-in, open in a browser inside the app ([notes on iOS](https://firt.dev/notes/pwa-ios/)). Nothing official says how signing in with Google behaves there.
- An installed app can ask for the camera again each time it opens ([WebKit bug 215884](https://bugs.webkit.org/show_bug.cgi?id=215884)).
- The labels of the steps are from [Google](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid) and [Apple](https://support.apple.com/bg-bg/guide/iphone/iphea86e5236/ios), in both languages.

Checked by hand on 2026-12-29, locally with the production build and the fake Google, in desktop Chrome at 360 px:

- Installing: Chrome reports no problem with the manifest, and offers to install.
- Two tabs, one with input: the first got the new version, the second kept its version, its input and its pages.
- Opening offline at three addresses, signed in and out, and the return of the connection.
- The closed site and `npm start` have no service worker.
- As an installed app, emulated with `navigator.standalone` and the insets of a phone.
- Settings and the notices in both languages, light and dark. The icons at 16 to 192 px, and cropped to a circle.
- With a tracker added to the service worker, the browser tests failed and named it.
- No request went to another host.

Checked on the test site on 2026-12-29, after the merge of pull request 48 (2c34b05), without signing in:

- `/`, `/ngsw-worker.js`, `/ngsw.json`, `/manifest.webmanifest` and `/safety-worker.js` all have `Cache-Control: public, max-age=0, must-revalidate`.
- Chrome finds nothing that prevents installing. The service worker keeps 95 files, none from `/api`.
- The privacy page opened offline with the notice, and the notice went away with the connection.
- `/api/auth/google` leads to Google. The commit is in the app. The log of the run shows no address of the database.

The spelling dictionary, which made a browser test fail once in `older-app`:

- Electron, the browser of the tests, downloads it from `gvt1.com` a few seconds after it starts with a new profile, also without any typing.
- `spellcheck: false` in Cypress's launch options, another locale and `--disable-spell-checking` did not stop it. So the check for foreign requests overlooks exactly this file, and still blocks it. The server's name changes, so any one of `gvt1.com` counts.
- Tried: another address of `gvt1.com`, and the same path on another host, still fail the check.
- A new version of the dictionary fails the check again. Its name is in `app/cypress/support/foreign-requests.ts`.

With the app open and the database stopped, Today and Progress say that they could not be loaded, and nothing says "You're offline", also after 13 seconds and after opening the app again. "Try again" works once the database is back. Checked locally on 2026-12-29.

For ticket 37:

- Never put back a version from before this ticket: it has no service worker file, so installed apps would stay on their version.
- `older-app` can fail on the first pull requests into `release`, because the version there is much older.
- After the first release, check that an installed app of the live site gets the next one.
- The first load is 450 kB.

Left for the user, on https://calorie-tracker-test.pyordanov.workers.dev. Getting an update needs a merge into `main` in between.

The dialog opens once per device. Whoever has seen it must clear the site's data in the browser to see it again.

Android, in Chrome:

- [ ] Open the site, without signing in, and touch nothing. Within a few seconds, the dialog "Install the app" opens.
- [ ] Tap "Not now" and open the site again. The dialog doesn't come back, and Settings still has "Install the app".
- [ ] Clear the site's data and open the site again. In the dialog, tap "Install". Chrome asks, and the app is on the home screen with the bowl icon and "Calories" or "Калории".
- [ ] Open it from the home screen. It has no address bar, the status bar is blue, and Settings has no "Install the app" anymore.
- [ ] Sign in there, then sign out and in again. Google opens, and afterwards you are in the installed app, signed in.
- [ ] "+" > Scan barcode. Chrome asks for the camera once, and a product is read.
- [ ] Turn on airplane mode and open the app. It opens and says "You're offline". Turn it off: within 10 seconds, Today is there without a tap.
- [ ] After a merge into `main`, return to the app after more than a minute. "Another version of the app is ready" appears within about 30 seconds. "Later" hides it. Settings > Version still has "Refresh", and after it the commit there is the new one.

iPhone, in Safari:

- [ ] Open the site, without signing in. The dialog "Install the app" opens, with three steps.
- [ ] Tap "Not now" and open the site again. The dialog doesn't come back, and Settings still has "Install the app".
- [ ] Follow the steps in Settings with the Share menu. The app is on the home screen with the bowl icon and "Calories" or "Калории".
- [ ] Open it from the home screen. It has no address bar, nothing is below the clock or the line at the bottom, also in landscape, and Settings has no "Install the app".
- [ ] Sign in there, if it asks. Google opens, and afterwards you are in the installed app, signed in. Close the app and open it again: you still are.
- [ ] "+" > Scan barcode. The iPhone asks for the camera, maybe each time the app opens, and a product is read.
- [ ] Airplane mode, as on Android.
- [ ] An update, as on Android.
- [ ] The labels in the steps match your iPhone, also in Bulgarian.

Also:

- [ ] Read the Bulgarian texts under `install`, `notices`, `settings.install` and `privacy.device` in `app/src/i18n/bg.json`.
