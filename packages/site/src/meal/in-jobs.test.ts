import type { Jobbed } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { inJobs } from './in-jobs.ts';

const step = (id: string, minute: number, more: Partial<Jobbed> = {}): Jobbed => ({
  ...{ id, recipeId: 'curry', kind: 'fixed' },
  ...{ start: `2031-01-05T12:0${minute}:00Z`, end: `2031-01-05T12:0${minute + 1}:00Z` },
  ...more,
});
const nameOf = ({ recipeId }: Jobbed) => recipeId ?? 'Also';
const headings = (steps: Jobbed[], isListed?: (one: Jobbed) => boolean) =>
  inJobs(steps, { nameOf, ...(isListed && { isListed }) }).map(({ heading }) => heading.heading);

const rice = { topic: 'Rice' };
const sauce = { topic: 'Sauce' };

test('the first step of each job says what the job is for', () => {
  const steps = [step('a', 0, rice), step('b', 1, rice), step('c', 2, sauce), step('d', 3)];
  expect(headings(steps)).toEqual(['Rice', undefined, 'Sauce', 'curry']);
});

test('with several dishes it says which dish too', () => {
  const table = step('c', 2, { recipeId: null });
  expect(headings([step('a', 0, rice), step('b', 1, { recipeId: 'pie' }), table])).toEqual([
    'curry · Rice',
    'pie',
    'Also',
  ]);
});

test('a meal about one thing has no headings, and keeps those it has to the end', () => {
  expect(headings([step('a', 0), step('b', 1)])).toEqual([undefined, undefined]);
  const steps = [step('a', 0, rice), step('b', 1, sauce)];
  expect(headings(steps, ({ id }) => id === 'b')).toEqual(['Sauce']);
});
