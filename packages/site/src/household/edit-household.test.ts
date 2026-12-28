import type { Household } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { recipes } from '../../../../tests/fixtures/index.ts';
import people from '../../../../tests/private-examples/household.json';
import {
  addGroup,
  addNeed,
  addPerson,
  removeWho,
  rename,
  setMember,
  setPreference,
} from './edit-household.ts';
import { tastesIn, toPeopleLists, toWhoView } from './people-view.ts';

const household = people as Household;

test('a new person never takes the id of someone else, or of a group', () => {
  expect(addPerson(household, 'Robin').people.at(-1)).toEqual({ id: 'robin-2', name: 'Robin' });
  expect(addPerson(household, 'Book club').people.at(-1)?.id).toBe('book-club-2');
  expect(addGroup(household, 'Été !').groups.at(-1)?.id).toBe('ete');
});

test('a new name keeps the id, so everything said about them still counts', () => {
  const renamed = rename(household, 'robin', 'Rob');
  expect(renamed.people[0]).toEqual({ id: 'robin', name: 'Rob' });
  expect(renamed.needs).toEqual(household.needs);
});

test('taking someone away takes their needs, their tastes and their place in groups', () => {
  const left = removeWho(household, 'kit');
  expect(left.groups.flatMap(({ members }) => members)).not.toContain('kit');
  const without = removeWho(household, 'book-club');
  expect(JSON.stringify(without)).not.toContain('book-club');
});

test('a second answer about the same thing replaces the first', () => {
  const kind = { kind: 'vegetable-doneness' };
  const once = setPreference(household, 'robin', kind, 'soft');
  const twice = setPreference(once, 'robin', kind, 'crunchy');
  expect(twice.preferences.filter(({ who }) => who === 'robin')).toEqual([
    { id: 'robin-vegetable-doneness', who: 'robin', ...kind, option: 'crunchy' },
  ]);
  const other = setPreference(household, 'ash', kind, 'soft');
  expect(other.preferences.filter(({ who }) => who === 'ash')).toHaveLength(2);
});

test('a need says what it is in words and in what recipes are checked for', () => {
  const [avoid, diet] = [
    addNeed(household, 'kit', 'avoid', 'nuts'),
    addNeed(household, 'kit', 'diet', 'vegan'),
  ];
  expect(avoid.needs.at(-1)).toEqual({
    id: 'kit-no-nuts',
    who: 'kit',
    label: 'No nuts',
    avoid: ['nuts'],
  });
  expect(diet.needs.at(-1)).toMatchObject({ label: 'vegan', diet: ['vegan'] });
});

test('someone put in a group twice is in it once', () => {
  const twice = setMember(setMember(household, 'book-club', 'ash', true), 'book-club', 'ash', true);
  expect(twice.groups[1]?.members).toEqual(['kit', 'ash']);
});

test('only choices that are shared out are asked about', () => {
  expect(tastesIn(recipes).map(({ id }) => id)).toEqual(['vegetable-doneness']);
});

test('each person shows what is known, and says when nothing is', () => {
  const { people: rows, groups } = toPeopleLists(household);
  expect(rows.map(({ detail }) => detail)).toEqual([
    'No celery',
    '1 preference',
    'Nothing recorded yet',
  ]);
  expect(groups[0]?.detail).toBe('4 people · 1 preference');
  expect(toWhoView(household, 'hill-walkers', recipes)?.preferences).toEqual([
    { id: 'walkers-soft', text: 'Vegetable doneness: Soft', detail: 'Invented for tests' },
  ]);
  expect(toWhoView(household, 'gone', recipes)).toBeUndefined();
});
