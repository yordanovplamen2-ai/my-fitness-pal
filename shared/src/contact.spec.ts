import { describe, expect, it } from 'vitest';
import { CONTACT_EMAIL, isEmail } from './contact';

describe('isEmail', () => {
  it.each(['ana@example.com', 'ana.b+app@mail.example.co.uk'])('should accept %s', (text) => {
    expect(isEmail(text)).toBe(true);
  });

  it.each(['', ' ', 'ana', 'ana@example', 'ana@example.com\r\nX: 1', 'ana@example.com?cc=b@c.de'])(
    'should refuse %j',
    (text) => {
      expect(isEmail(text)).toBe(false);
    },
  );
});

describe('CONTACT_EMAIL', () => {
  it('should be empty or an email address', () => {
    expect(CONTACT_EMAIL === '' || isEmail(CONTACT_EMAIL)).toBe(true);
  });
});
