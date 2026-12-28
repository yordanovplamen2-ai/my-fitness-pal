# 07: Delete account

**What to build:** A user deletes their account and everything that belongs to it.

**Blocked by:** 06 Consent and age check

**Status:** done

- [x] A simple Settings page has a Delete account button
- [x] A confirmation says that this is permanent and what will be removed
- [x] All of the user's data is removed from the database, and they are signed out
- [x] Signing in again with the same Google account starts a new, empty account
- [x] A test fails if a table with user data isn't covered by deletion

## Comments

Checked by hand on 2026-12-28, locally with the fake Google:

- Settings and the confirmation in light and dark at a phone's width, with the keyboard, and closed with Escape and Cancel.
- With the database stopped, the confirmation says that it did not work, and the account stays.
- A tab that still shows another user can't delete the account that has signed in since.
- The coverage test fails with a temporary table in the test database.

For later tickets:

- `api/test/account-deletion.spec.ts` reads the tables from the database. A new table passes when it references the user, or a table that does, with `onDelete: 'cascade'`. Every `uuid` column needs a reference, except the table's own ID. A table without user data goes on its list.
- Ticket 18: keep the cascade on the owner of a food, and empty the owner of shared foods in `DELETE /api/account` before the user is deleted, in one transaction. Private foods then go and shared ones stay.
- What the confirmation lists is in `settings.deleteAccount.removed` in `app/src/i18n/en.json`. Add new data there, and say there that shared foods stay.
