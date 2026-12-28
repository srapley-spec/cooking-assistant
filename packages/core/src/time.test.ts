import { expect, test } from 'vitest';
import { addMinutes, offsetOf } from './time.ts';

test('a time keeps its own offset, east or west, when it moves', () => {
  expect(offsetOf('2031-01-05T12:00:00-03:30')).toBe(-210);
  expect(addMinutes('2031-01-05T12:00:00-03:30', 30)).toBe('2031-01-05T12:30:00-03:30');
  expect(addMinutes('2031-01-05T23:45:00+01:00', 30)).toBe('2031-01-06T00:15:00+01:00');
  expect(offsetOf('2031-01-05T12:00:00Z')).toBe(0);
});
