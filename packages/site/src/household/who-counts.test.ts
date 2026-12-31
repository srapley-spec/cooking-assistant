/** Nobody's needs are left out of a meal without the screen saying so. */
import type { Household } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import householdJson from '../../../../tests/private-examples/household.json' with { type: 'json' };
import { setEatsHere } from './edit-household.ts';
import { toWhoView } from './people-view.ts';
import { tableOf, whoCountsText } from './who-counts.ts';

const visitors = householdJson as Household;
const household = setEatsHere(visitors, 'kit', true);
const picked = (...ids: string[]) => ({ ids, others: 0 });

test('with nobody picked it is for whoever usually eats here, and says who was left out', () => {
  expect(tableOf(household, null).ids).toEqual(['kit']);
  expect(tableOf(household, picked()).ids).toEqual(['kit']);
  expect(whoCountsText(household, null)).toBe(
    'With nobody picked, it is checked for Kit. Not counted: Robin (No celery). Pick them if they’re eating.',
  );
  expect(whoCountsText(visitors, null)).toContain('nobody’s needs count');
});

test('whoever is picked counts, and nothing is said once everybody with a need is', () => {
  expect(whoCountsText(household, picked('robin'))).toBe(
    'Not counted: Book club (Vegetarian). Pick them if they’re eating.',
  );
  expect(whoCountsText(household, picked('robin', 'kit'))).toBe('');
});

test('whether somebody usually eats here can be changed, but not for whoever signs in', () => {
  expect(toWhoView(household, 'kit', {})).toMatchObject({ eatsHere: true, canRemove: true });
  expect(toWhoView(household, 'ash', {})).toMatchObject({ eatsHere: false });
  expect(toWhoView(household, 'kit', {}, ['kit'])).toMatchObject({
    ...{ eatsHere: null, canRemove: false },
  });
  expect(toWhoView(household, 'book-club', {})).toMatchObject({ eatsHere: null, canRemove: true });
});
