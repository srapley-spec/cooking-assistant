import { expect, test } from 'vitest';
import { plan } from '../../../../tests/fixtures/index.ts';
import { timeOf } from '../format/time.ts';
import { movePlanTo } from './move-plan.ts';

test('a meal moved to another day keeps its times of day, and what else is said about it', () => {
  // The clocks change in between, in every place that changes them.
  const moved = movePlanTo(plan, '2031-07-05');
  expect(moved).toMatchObject({ id: plan.id, date: '2031-07-05', headCount: plan.headCount });
  const times = (one: typeof plan) => one.courses.map(({ serveAt }) => timeOf(serveAt));
  expect(times(moved)).toEqual(times(plan));
  expect(moved.courses.every(({ serveAt }) => serveAt.startsWith('2031-07-05'))).toBe(true);
});

test('a course after midnight stays after midnight, and rows with a time move too', () => {
  const [first] = plan.courses;
  if (!first) throw new Error('the invented plan has courses');
  const late = { ...first, id: 'late', serveAt: '2031-01-06T00:15:00Z' };
  const row = { id: 'lay', text: 'Lay the table.', minutes: 5, at: '2031-01-05T10:00:00Z' };
  const moved = movePlanTo({ ...plan, courses: [first, late], extraRows: [row] }, '2031-01-08');
  expect(moved.courses[1]?.serveAt).toContain('2031-01-09T00:15');
  expect(moved.extraRows?.[0]?.at).toContain('2031-01-08T10:00');
});
