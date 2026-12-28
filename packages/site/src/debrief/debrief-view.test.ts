import type { Debrief } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { menu, recipes } from '../../../../tests/fixtures/index.ts';
import { nameOf, toDebriefView } from './debrief-view.ts';

const [soup] = Object.values(recipes);
if (!soup) throw new Error('The fixtures hold no recipes');
const library = {
  recipes: { [soup.id]: soup },
  menus: { [menu.id]: menu },
};

const debrief = (cook: Partial<Debrief['cook']> = {}): Debrief => ({
  v: 1,
  cook: {
    id: 'one',
    name: 'Example lunch',
    date: '2027-01-03',
    menu: menu.id,
    dishes: [soup.id, soup.id, 'long-gone'],
    finished: true,
    published: false,
    ...cook,
  },
  feedback: [],
  photos: [],
  gaps: [{ text: 'Nobody knows.' }, { about: `${soup.id}/stir`, text: 'When?' }],
});

test('things are said about the whole meal first, then each dish once', () => {
  expect(toDebriefView(debrief(), library).subjects.map(({ name }) => name)).toEqual([
    'The whole meal',
    soup.name,
    'Long gone',
  ]);
});

test('a cook with no menu is still about its dishes', () => {
  const { cook, ...rest } = debrief();
  delete cook.menu;
  const { subjects } = toDebriefView({ ...rest, cook }, library);
  expect(subjects[0]?.name).toBe(soup.name);
});

test('a cook without a name is still called something', () => {
  expect(toDebriefView(debrief({ name: '' }), library).title).toBe('Your meal');
});

test('a step is named by the dish or part it belongs to', () => {
  expect(nameOf({ level: 'step', id: `outer-dish/${soup.id}/stir` }, library)).toBe(soup.name);
  expect(toDebriefView(debrief(), library).gaps.map(({ about }) => about)).toEqual([
    null,
    soup.name,
  ]);
});

test('a note that names nothing is about the whole meal', () => {
  const note = {
    id: 'n',
    by: 'sam',
    cook: 'one',
    target: null,
    text: 'Started late.',
    verdict: 'note' as const,
    at: '2027-01-03T12:00:00Z',
  };
  const { said } = toDebriefView({ ...debrief(), feedback: [note] }, library);
  expect(said[0]).toMatchObject({ about: 'The whole meal', verdict: 'Note', by: 'Sam' });
});
