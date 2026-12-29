import { CONTACT_EMAIL, isEmail } from '@calorie-tracker/shared';

// Runs before a deploy of the live site, whose privacy page needs a contact.
if (isEmail(CONTACT_EMAIL)) {
  console.log('The privacy page has a contact address.');
} else {
  console.error(
    '::error::The live site needs a contact address. Set CONTACT_EMAIL in shared/src/contact.ts to an email address. It becomes public.',
  );
  process.exitCode = 1;
}
