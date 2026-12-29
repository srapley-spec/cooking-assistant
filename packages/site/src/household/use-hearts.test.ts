import { expect, test } from 'vitest';
import { toHeartViews } from './use-hearts.ts';

test('each person’s heart is their own, and only on what they gave it to', () => {
  const soup = { level: 'recipe' as const, id: 'soup' };
  const hearts = [
    { by: 'one', target: soup },
    { by: 'two', target: { ...soup, id: 'stew' } },
    { by: 'two', target: { level: 'menu' as const, id: 'soup' } },
  ];
  const people = [
    { id: 'one', name: 'One', face: 'hooded' as const },
    { id: 'two', name: 'two' },
  ];
  expect(toHeartViews({ people, hearts }, soup)).toEqual([
    { by: 'one', name: 'One', face: 'hooded', initial: 'O', on: true },
    { by: 'two', name: 'two', face: null, initial: 'T', on: false },
  ]);
});
