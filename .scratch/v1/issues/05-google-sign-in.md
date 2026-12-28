# 05: Sign in with Google

**What to build:** A visitor signs in with Google, sees that they are signed in, and can sign out.

The developer creates the Google sign-in credentials.

**Blocked by:** 02 Checks pipeline

**Status:** ready-for-human

- [ ] Anyone with a Google account can sign in, without approval
- [x] Signing in again opens the same account
- [x] Only the Google account ID and email are stored, no name or picture
- [x] The user stays signed in after closing the app, and can sign out
- [x] API endpoints for user data refuse requests without a valid session
- [x] Cancelled or failed sign-in shows a clear message
- [x] A test-only sign-in replaces Google in tests, and a test proves that it can't be enabled on the live site
- [x] An unknown address in the app shows a "page not found" message with a link to the first page
- [x] API errors are JSON in one format
- [x] A failed database query is logged without its values, so no user data reaches the logs

## Comments

Checked by hand on 2026-12-28, locally with the fake Google:

- Signing in, cancelling, signing out, a failed sign-out and an unknown address, in light and dark.
- With the database stopped, the API answers with a JSON error, and the log has the query without its values.
- The bundles of the test and the live site don't contain the fake Google.

Sessions last 90 days from the sign-in and are not extended.

Checked by the user on 2026-12-28: signing in with their own Google account on the test site, on a phone, reaches the consent step.

Left for the user:

- [x] Create the Google credentials for the test site, as in the README under "Sign-in".
- [x] Add the repo secrets `TEST_GOOGLE_CLIENT_ID` and `TEST_GOOGLE_CLIENT_SECRET`, and run the last deploy of `main` again.
- [ ] On the test site, sign in with a Google account that has nothing to do with the project. While the Google app is in "Testing", add it as a test user first.
- [ ] Close the browser on a phone and open the site again: you are still signed in. Sign out.
- [ ] Cancel at Google: the site says that the sign-in was cancelled.
- [ ] After ticket 35, before the live site opens: the consent screen is "External" and published, so that anyone can sign in.
- [ ] Before the live site opens: the same with a second pair of credentials, `LIVE_GOOGLE_CLIENT_ID` and `LIVE_GOOGLE_CLIENT_SECRET`.
