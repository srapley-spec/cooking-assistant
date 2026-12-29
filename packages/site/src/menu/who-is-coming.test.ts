import type { Household } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { menu, recipes } from '../../../../tests/fixtures/index.ts';
import people from '../../../../tests/private-examples/household.json';
import { newDraft } from './meal-draft.ts';
import { countNamed, onlyListed, withComing, withOthers } from './who-is-coming.ts';

const household = people as Household;
const fresh = newDraft(menu, Date.parse('2031-01-03T10:00:00Z'));
const counted = (draft = fresh) => countNamed({ menu, draft, recipes, household });

test('until somebody is named the head count is only a number', () => {
  expect(counted()).toBeNull();
  expect(counted(withOthers(fresh, 3))).toBeNull();
});

test('naming people counts them and what they like, and says who is not known', () => {
  const both = withComing(withComing(fresh, 'robin', true), 'hill-walkers', true);
  const result = counted(withOthers(both, 1));
  expect(result?.headCount).toBe(6);
  expect(result?.lines).toEqual(['Example steamed carrots, how cooked: Crunchy 4, Soft 2']);
  expect(result?.undecided[0]).toBe(
    'Example steamed carrots, how cooked: 2 people with no preference recorded, counted as Crunchy.',
  );
});

test('picking someone twice names them once, and someone no longer listed is left out', () => {
  const draft = withComing(withComing(fresh, 'robin', true), 'robin', true);
  expect(draft.coming?.ids).toEqual(['robin']);
  expect(withComing(draft, 'robin', false).coming?.ids).toEqual([]);
  expect(onlyListed(withComing(draft, 'gone', true), household).coming?.ids).toEqual(['robin']);
});
