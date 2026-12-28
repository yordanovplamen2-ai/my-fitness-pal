# 06: Consent and age check

**What to build:** A new user agrees to their diet and weight data being stored and confirms that they are at least 14, before using the app.

**Blocked by:** 05 Sign in with Google

**Status:** ready-for-agent

- [ ] The step appears after the first sign-in and can't be skipped
- [ ] The consent text says what is stored and why, and the box isn't ticked in advance
- [ ] The time of consent is stored
- [ ] A user who says they are under 14 is told they can't sign up, and their account is removed
- [ ] The API refuses to store health data for a user without consent
- [ ] A returning user who agreed doesn't see the step again
