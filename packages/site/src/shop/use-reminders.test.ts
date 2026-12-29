import { expect, test } from 'vitest';
import { whatCameOfIt } from './use-reminders.ts';

test('how many went is said, or why none did and what to do instead', () => {
  expect(whatCameOfIt({ ok: true, value: { added: 1 } }, 'Shopping')).toBe(
    '1 item added to Shopping.',
  );
  const refused = { ok: false, reason: 'denied', message: 'Reminders is turned off.' } as const;
  expect(whatCameOfIt(refused, 'Shopping')).toBe('Reminders is turned off. Copy the list instead.');
});
