# 35: Privacy page

**What to build:** Anyone can read what the app stores and why, in English and Bulgarian.

**Blocked by:** 09 Today page, 31 Bulgarian interface

**Status:** ready-for-human

- [x] The page can be opened without signing in
- [x] It is linked from sign-in, consent and the menu
- [x] It says what is stored, why, where, for how long, who processes it, and how to export and delete it
- [x] It says that shared foods stay after an account is deleted
- [ ] It gives a way to contact the developer, chosen by them
- [x] It is available in English and Bulgarian
- [x] The app makes no requests to ads, analytics or trackers, and a test checks this

## Comments

From ticket 20:

- Scanned and typed barcodes that we don't have are sent to Open Food Facts, without anything about the user. We keep them for about an hour, without who scanned them.
- Shared products with values from there are under the Open Database License (ADR-0008).
- Open Food Facts asks for a contact in the `User-Agent`. Add the chosen address in `fetchProduct` in `api/src/foods/open-food-facts.ts`.
- The requests to USDA and Google are made with `fetch`, so Cloudflare adds the site's address, which contains the developer's name.

From ticket 34:

- Settings > "Export my data" gives a JSON file with everything stored, except the tokens that keep the user signed in and technical values.
- The page has to mention when each sign-in ends, the lookups counted per hour, the last removed entry and the copies, because they are stored, too.

Decisions:

- **Route:** `/privacy`, above the consent step in `app.routes.ts`, so it opens for everyone. On a closed site it shows "Not open yet" like every other address.
- **Links:** below the sign-in, in the text of the consent step, and in the menu above "Sign out", also without consent.
- **Back:** a button at the end leads to where the reader was. When the address itself was opened, it leads to the first page. Our links mark the browser's history for this, so it also works after a reload.
- **Consent step:** what was chosen there is kept in memory while the reader is on the page, for that user only. A reload clears it. Nothing is ticked in advance.
- **Language:** that of the account, and for visitors that of the device. There is no switch before Settings, so the page has none either.
- **Contact:** one place, `CONTACT_EMAIL` in `shared/src/contact.ts`, for the page and the `User-Agent`. While it is empty, the page has no part "Contact", also on the test site, and the `User-Agent` is as before.
- **Live release:** `deploy.yml` runs `api/src/check-contact.ts` for the live site before it changes anything, and fails without a valid address. This also stops the first release `0.1.0` of ticket 04, although the site is closed. Tried locally: it fails when empty and passes with an address. The workflow was not run.
- **Logs:** Cloudflare's documentation contradicts itself on whether a Worker without the setting `observability` keeps logs of requests, which can have IP addresses, for up to 7 days. It is now off in `api/wrangler.jsonc`, so that "We keep no log of your visits" is true. Errors are only seen live, with `npx wrangler tail`.
- **`Content-Security-Policy`:** the app has none, so none was added. It could enforce what the test checks, but PrimeNG adds styles while it runs.

The test for trackers:

- `app/cypress/support/e2e.ts` watches every browser test and fails it after a request to another host. `no-trackers.cy.ts` opens the main pages, signed out and signed in. The fake Google is on our own host, and the redirect to the real one is not part of the tests.
- A request that is sent after the last step of a test is not seen.
- It also compares the hosts in the built files with a list of known ones. It can't see an address that is put together from parts.
- Tried with an image in `index.html` and with `sendBeacon` in Today, whose address was put together from parts: the test failed and named both. The list named the image's host. All was removed again.
- It can't see Cloudflare's "Network Error Logging", which is only on the deployed sites: Cloudflare adds the headers `NEL` and `Report-To`, and some browsers then report failed connections to `a.nel.cloudflare.com`. It is not a tracker, and the page says it. It can only be turned off for a domain of our own.

Where each statement comes from. The documentation was read on 2026-12-29:

| Statement | Source |
| --- | --- |
| What is stored | `api/src/export/user-data.ts` and `api/src/db/schema.ts` |
| No name or picture | Scope `openid email` in `api/src/auth/google.ts` |
| "Describe it" stores nothing | `api/src/foods/describe.ts` has no write |
| Two cookies, 90 days and 10 minutes | `auth.ts` and `sessions.ts` in `api/src/auth`. The test site sets no others. |
| Nothing else on the device | No use of storage or a service worker in `app/src`. The API answers with `no-store`. |
| Pictures stay on the device | `app/src/app/scan/barcode-decoder.ts` |
| Frankfurt | Tickets 03 and 04 for both sites. The host of the test database is in `eu-central-1`. |
| Cloudflare: servers around the world | [How Workers works](https://developers.cloudflare.com/workers/reference/how-workers-works/) |
| Cloudflare sees IP addresses, and gives no time for them | [Its privacy policy](https://www.cloudflare.com/privacypolicy/) |
| Reports of failed connections | [Network Error Logging](https://developers.cloudflare.com/network-error-logging/), and the headers of the test site |
| What Google gets | `api/src/auth/google.ts` |
| What USDA and Open Food Facts get | `usda.ts` and `open-food-facts.ts` in `api/src/foods`. The site's address: [CF-Worker](https://developers.cloudflare.com/fundamentals/reference/http-headers/) |
| Found foods are saved for everyone | `save-usda-food.ts` and `look-up-product.ts` in `api/src/foods` |
| Shared foods stay | `DELETE /api/account` in `api/src/account/account.ts`, and `account-deletion.spec.ts` |
| Copies of others stay | ADR-0004, and `onDelete: 'set null'` in `schema.ts` |
| Removed entry, copies | `entries.ts` and `copies.ts` in `api/src/entries` |
| Goals and answers stay | `api/src/goals/goals.ts` has no way to delete them |
| Number of lookups | `api/src/foods/count-lookup.ts` |
| Licence and list of shared products | ADR-0008 and `api/src/foods/open-food-facts-list.ts` |
| Expired sign-ins | `startSession` in `api/src/auth/sessions.ts` |
| Looked up barcodes | `startLookup` in `api/src/foods/look-up-product.ts` |
| 6 hours of history | [Neon's restore window](https://neon.com/docs/introduction/restore-window) on the free plan, which both projects are on |
| Export, and what it leaves out | `ABOUT` in `api/src/export/export.ts` |
| Age and consent | `app/src/app/consent` and `requireConsent` in `api/src/account/account.ts` |

Neon also keeps a log of database errors for 30 days. According to [its documentation](https://neon.com/docs/introduction/postgres-logs) it has no queries and no values, so the page does not mention it.

Checked by hand on 2026-12-29, locally with the fake Google in desktop Chrome at 360 px:

- The page in English in light and in Bulgarian in dark, from the sign-in, the consent step and its own address. The menu in Bulgarian. No request went to another host.
- Back from each of them, also after a reload. The consent step kept both choices, and nothing was ticked after a reload.
- With the database stopped, the page still opens.
- No real phone or screen reader was used.

Found while checking:

- Someone who signs in but does not agree has an account with their Google account ID and email, and could only sign out. The consent step now has "Delete account", see below.

"Delete account" in the consent step, approved by the user:

- **Place:** a plain button below "Continue", under a line and a sentence of its own.
- **Confirmation:** the one of Settings, in `app/src/app/account`. Without consent it lists only the email, the Google account ID and the sign-ins. Data that is stored before consent has to be added to `settings.deleteAccount.removedWithoutConsent`, too.
- **"Under 14":** hides the button, because that answer has its own.
- **Users who agreed:** they don't see the step again, because nothing takes back the consent but deleting the account. A tab that still shows it can't delete the account: the app sends whether the user had agreed, and the API answers 409.
- **While deleting:** the rest of the step is locked, because Escape can close the confirmation.
- **Checked by hand** on 2026-12-29, locally with the fake Google in desktop Chrome at 360 px: in English in light and Bulgarian in dark, with Escape and Enter, and with the database stopped, which kept the account and the answers. The first page afterwards is the same as after deleting in Settings.

For later tickets:

- Ticket 04: the first release needs the contact address.
- Ticket 36: a service worker, or anything else that is kept on the device, has to be added to "On your device".
- Ticket 37: check on the live site that the page has the contact, and that the test for trackers passes.
- New user data, another host or another provider: change the page in both languages, and `LAST_CHANGED` in `app/src/app/privacy/privacy.ts`.
- The first load is 433 kB. The page loads when it is opened. Its texts are in the file of each language, which every visitor loads.

Left for the user:

- [ ] Create the contact address of the app. It becomes public: on the page, in this repo, and in the requests to Open Food Facts.
- [ ] Set up the automated replies.
- [ ] Enter the address as `CONTACT_EMAIL` in `shared/src/contact.ts`. Then tick the criterion about the contact.
- [ ] If a service reads or answers the messages, the page has to name it, and say what it gets. Add it under `privacy.processors` in `app/src/i18n/en.json` and `bg.json`. The same goes for the provider of the mailbox.
- [ ] Decide whether the page should name who runs the app. It only says "the developer".
- [x] Decide whether the consent step should get a button that deletes the account. It has one.
- [ ] In the Neon console, check that both projects are still on the free plan, in Frankfurt and without snapshots. The live one was only checked in ticket 04's notes.
- [ ] Read the Bulgarian texts under `privacy` in `app/src/i18n/bg.json`. The least certain ones:
  - "анализи на поведението и проследяване" for "analytics or trackers"
  - "Кога изтича всяко твое влизане и код, по който го разпознаваме."
  - "Една бисквитка те държи в акаунта ти до 90 дни."
  - "Базата данни е при Neon" and "Приложението работи при Cloudflare"
  - "Всяко влизане важи до излизането ти или 90 дни."
  - "Излизането не изтрива акаунта."
