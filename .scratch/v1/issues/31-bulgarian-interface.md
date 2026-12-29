# 31: Bulgarian interface

**What to build:** A user switches the app to Bulgarian and sees every text, number and date in it.

**Blocked by:** 07 Delete account

**Status:** done

- [x] Settings has a language switch, kept for the account
- [x] The first visit uses the device's language if it is Bulgarian, and English otherwise
- [x] All existing texts are translated, including errors and texts for screen readers
- [x] Dates and numbers follow the language, and decimals can be typed with a comma or a point
- [x] A check fails when a text is missing in either language, so later tickets add both
- [x] No text is cut off on a 360 px wide screen

## Comments

Decisions:

- **Where the language comes from:** `users.language`. It is empty until the user chooses one in Settings, and then the first language of the device counts: Bulgarian if it is Bulgarian, else English. This is so for visitors, new accounts and users from before. Nothing is stored without a choice, also not when Settings already shows the device's language as chosen.
- **Second device:** it shows the account's language from the next load.
- **Sign-out, deleted account:** the device's language again. Nothing is kept on the device, so two accounts there don't affect each other.
- **Failed save, or texts that don't load:** the language stays, and a message says so. The new language is shown once its texts are loaded and the choice is stored.
- **No flash:** until the session is known, there is only the empty header. If the session can't be loaded, or takes longer than 5 seconds, the page is in the device's language.
- **Texts that don't load at the start:** the app takes the other language. If that fails too, a message in both languages offers to try again.
- **Consent page:** it has no switch. It follows the device, like the sign-in.
- **Loading:** only the texts of the shown language are loaded. No locale data of Angular is needed, because `Intl` writes all numbers and dates. The PrimeNG parts in use show no text of their own.
- **Consent:** the language is not stored with it. Both texts mean the same, so nobody has to agree again.
- **Numbers:** a text writes its own numbers, and `{{ days: day | days }}` picks the form after a number. Fields show the decimal sign of the language and no thousands separator.
- **Goal fields:** they are text fields like the others now, because PrimeNG's number field read `1,234.5` as 1234.5. `2,000` is refused as well, and a number out of range is explained instead of changed.
- **Date fields:** a list of months and one of days, because the browser's own field follows the language of the browser.
- **First page:** its text comes from the app, because the one in the database can't be translated. `GET /api/welcome` stays for the previous version and the checks.
- **Food and serving names:** shown as stored. "portion" is translated.
- **Hints on searching and describing:** the Bulgarian ones say that this is in English for now.
- **Terms:** in `GLOSSARY.md`.
- **Checks:** `core/texts.spec.ts` fails for a missing or empty text, or another set of values. ESLint refuses text in templates, and `toLocaleString`.

Checked by hand on 2026-12-29, locally with the fake Google in desktop Chrome:

- Every page in Bulgarian at 360 px, light and dark. The system font covers Cyrillic.
- A first visit with the browser in Bulgarian, English and German, a reload, and two accounts after each other.
- A switch that fails twice and then works, texts that don't load, a session that takes 9 seconds, and one that fails.
- No real phone or screen reader was used.

For later tickets:

- Ticket 32: change `foods.example` in `bg.json`. Serving names need Bulgarian ones, too. Names in another language than the page need a `lang` attribute.
- Ticket 33: change `describe.menuHint` and `describe.hint` in `bg.json`.
- Ticket 34: the export has to include `users.language`.
- Ticket 35: the page needs both languages, also for visitors, who have the language of their device.

Left for the user:

- [ ] Read the Bulgarian texts in `app/src/i18n/bg.json`. The least certain ones:
  - "макроси" for "macros"
  - "мярка" for "serving"
  - "Междинни хранения" for "Snacks"
  - "Калориен дневник" for "Calorie tracker"
  - "Желано тегло" for "Target weight"
  - "ккал" for "kcal"
  - "Пол: Женски, Мъжки" for "Sex: Female, Male"
  - "Опиши с думи" for "Describe it"
