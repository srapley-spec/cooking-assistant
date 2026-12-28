import { expect, test } from 'vitest';
import { toHeartViews } from './use-hearts.ts';

test('each person’s heart is their own, and only on what they gave it to', () => {
  const soup = { level: 'recipe' as const, id: 'soup' };
  const hearts = [
    { by: 'one', target: soup },
    { by: 'two', target: { ...soup, id: 'stew' } },
    { by: 'two', target: { level: 'menu' as const, id: 'soup' } },
  ];
  const on = toHeartViews({ people: ['one', 'two'], hearts }, soup).map((heart) => heart.on);
  expect(on).toEqual([true, false]);
});
