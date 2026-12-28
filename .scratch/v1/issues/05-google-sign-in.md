# 05: Sign in with Google

**What to build:** A visitor signs in with Google, sees that they are signed in, and can sign out.

The developer creates the Google sign-in credentials.

**Blocked by:** 02 Checks pipeline

**Status:** ready-for-agent

- [ ] Anyone with a Google account can sign in, without approval
- [ ] Signing in again opens the same account
- [ ] Only the Google account ID and email are stored, no name or picture
- [ ] The user stays signed in after closing the app, and can sign out
- [ ] API endpoints for user data refuse requests without a valid session
- [ ] Cancelled or failed sign-in shows a clear message
- [ ] A test-only sign-in replaces Google in tests, and a test proves that it can't be enabled on the live site
- [ ] An unknown address in the app shows a "page not found" message with a link to the first page
- [ ] API errors are JSON in one format
- [ ] A failed database query is logged without its values, so no user data reaches the logs
