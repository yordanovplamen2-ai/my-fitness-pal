# 06: Consent and age check

**What to build:** A new user agrees to their diet and weight data being stored and confirms that they are at least 14, before using the app.

**Blocked by:** 05 Sign in with Google

**Status:** done

- [x] The step appears after the first sign-in and can't be skipped
- [x] The consent text says what is stored and why, and the box isn't ticked in advance
- [x] The time of consent is stored
- [x] A user who says they are under 14 is told they can't sign up, and their account is removed
- [x] The API refuses to store health data for a user without consent
- [x] A returning user who agreed doesn't see the step again

## Comments

Checked by hand on 2026-12-28, locally with the fake Google:

- The step in light and dark at a phone's width, agreeing, saying under 14, and an unknown address.
- With the database stopped, the step says that it did not work, and works again afterwards.
- A tab that still shows the step for another user can't remove the account that has signed in since.

For later tickets:

- API endpoints with health data belong below `requireConsent` in `api/src/app.ts`. A test fails when an endpoint answers without consent and isn't on its list.
- Tables with user data need `onDelete: 'cascade'` to the user. `DELETE /api/account` then removes them.
- The consent text says that deleting the account takes the consent back. Ticket 07 adds the button.
