import assert from 'node:assert/strict';
import test from 'node:test';
import { isValidSchoolEmail } from './core.js';

test('school verification accepts one valid school mailbox only', () => {
  const previous = process.env.ALLOWED_EMAIL_DOMAINS;
  process.env.ALLOWED_EMAIL_DOMAINS = '@gimb.org';
  try {
    for (const address of ['student@gimb.org', 'student.name+tag@dijaki.gimb.org']) {
      assert.equal(isValidSchoolEmail(address), true, address);
    }
    for (const address of ['outsider@example.com,student@gimb.org', 'student@gimb.org,outsider@example.com', 'student@@gimb.org', '@gimb.org', '.student@gimb.org', 'student..name@gimb.org', 'student@othergimb.org']) {
      assert.equal(isValidSchoolEmail(address), false, address);
    }
  } finally {
    if (previous === undefined) delete process.env.ALLOWED_EMAIL_DOMAINS;
    else process.env.ALLOWED_EMAIL_DOMAINS = previous;
  }
});
