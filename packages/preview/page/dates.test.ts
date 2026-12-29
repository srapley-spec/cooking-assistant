import { expect, test } from 'vitest';
import { eatenIn } from './dates.ts';

const NOW = Date.parse('2031-03-02T00:15:30Z');

test('a meal moved to now keeps the time between its courses, even over midnight', () => {
  const courses = ['12:30', '13:30'].map((at) => ({ serveAt: `2031-01-05T${at}:00+00:00` }));
  expect(eatenIn({ date: '2031-01-05', courses }, 40, NOW)).toEqual({
    date: '2031-03-01',
    courses: [{ serveAt: '2031-03-01T23:55:00+00:00' }, { serveAt: '2031-03-02T00:55:00+00:00' }],
  });
});
