import type { CookState } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import running from '../../../../tests/contracts/i2/states/running.json' with { type: 'json' };
import { alertsKey, toSchedule } from './use-alerts.ts';

const cook = running as CookState;

test('the app is given every alert still to come, and none already due', () => {
  const [past, ...ahead] = cook.alerts;
  expect(Date.parse(past?.due ?? '')).toBeLessThan(Date.parse(cook.now));
  expect(toSchedule(cook)).toEqual(
    ahead.map(({ id, text, due }) => {
      return { alertId: id, at: due, title: 'Time to act', body: text, speak: text };
    }),
  );
});

test('the list is given again when what is in it changes, and not as time passes', () => {
  const [first, ...others] = cook.alerts;
  if (!first) throw new Error('The example needs an alert');
  const key = alertsKey(cook);
  expect(alertsKey({ ...cook, now: '2027-01-03T12:20:00.000Z' } as CookState)).toBe(key);
  expect(alertsKey({ alerts: [{ ...first, spokenBy: 'phone' }, ...others] })).toBe(key);
  expect(alertsKey({ alerts: others })).not.toBe(key);
  // One of two said together was marked, so the same alert now has fewer words.
  expect(alertsKey({ alerts: [{ ...first, text: 'Less' }, ...others] })).not.toBe(key);
});
