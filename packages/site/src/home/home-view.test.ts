import type { CookRecord, Plan } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { categories, cook, menu, plan, recipes } from '../../../../tests/fixtures/index.ts';
import { recipe } from '../../../../tests/fixtures/invent.ts';
import type { Household } from '../api/household.ts';
import type { Catalogue } from '../catalogue/catalogue.ts';
import { NO_HEARTS } from '../household/heart-views.ts';
import { toHomeView } from './home-view.ts';

const catalogue: Catalogue = {
  v: 1,
  recipes,
  menus: { [menu.id]: menu },
  cooks: [cook],
  categories,
};
const household: Household = {
  person: 'sam',
  face: null,
  cook: null,
  plans: [],
  draftsToCheck: 0,
  beingMade: 0,
  notMade: 0,
  proposedChanges: 0,
  hearts: NO_HEARTS,
  saved: [],
  incomplete: false,
};
/** A moment on a day counted from the example cook. */
const daysAfterCook = (days: number): number =>
  Date.parse(`${cook.date}T12:00:00Z`) + days * 86_400_000;

const home = (over: Partial<Household>, days = 30, all = catalogue) => {
  const view = toHomeView(all, { ...household, ...over }, daysAfterCook(days));
  if (!view.private) throw new Error('a household is signed in');
  return { ...view, private: view.private };
};

test('it shows who the device is signed in as, with the face they chose', () => {
  const { me } = home({ person: 'robin', face: 'hooded' }).private;
  expect(me).toMatchObject({ signedInAs: 'Signed in as Robin', face: 'hooded' });
});

test('nothing in progress is nothing, and a cook under way comes before a finished one', () => {
  expect(home({}).private.carryOn).toBeNull();
  expect(home({ cook: 'x' }, 1).private.carryOn?.title).toBe('A meal is under way');
});

test('a meal that has ended is never offered as something to carry on with', () => {
  const saved = [{ id: 'new', date: cook.date, finishedAt: `${cook.date}T13:00:00.000Z` }];
  for (const days of [0, 1, 2]) expect(home({ saved }, days).private.carryOn).toBeNull();
  const titles = home({ saved }, 1).private.waiting.map(({ title }) => title);
  expect(titles).not.toContain('Meals with no record yet');
});

test('a saved meal is among those cooked recently, newest first, and one with a record is there once', () => {
  const on = (id: string, date: string, name?: string) => ({
    ...{ id, date, finishedAt: `${date}T13:00:00.000Z` },
    ...(name && { name }),
  });
  const after = new Date(daysAfterCook(1)).toISOString().slice(0, 10);
  const before = new Date(daysAfterCook(-9)).toISOString().slice(0, 10);
  const saved = [on('new', after, 'Example supper'), on(cook.id, cook.date), on('older', before)];
  const { recent } = home({ saved });
  expect(recent.map(({ href }) => href)).toEqual([
    '/debrief/?id=new',
    `/debrief/?id=${cook.id}`,
    '/debrief/?id=older',
  ]);
  expect(recent[0]).toMatchObject({ title: 'Example supper', detail: 'Saved' });
  expect(recent[1]?.detail).not.toBe('Saved');
  expect(recent[2]?.title).toBe('A meal');
});

test('a device that is not signed in sees only the meals with a public record', () => {
  const view = toHomeView(catalogue, null, daysAfterCook(1));
  expect(view.recent.map(({ href }) => href)).toEqual([`/debrief/?id=${cook.id}`]);
});

test('a plan is named by itself, then its menu, then what is in it', () => {
  const without: Plan = { ...plan };
  delete without.menu;
  const titles = [{ ...plan, name: 'Its own name' }, plan, without].map(
    (one) => home({ plans: [one] }, -1).private.planned[0]?.title,
  );
  expect(titles[0]).toBe('Its own name');
  expect(titles[1]).toBe(menu.name);
  expect(titles[2]).toContain(recipes['example-soup']?.name);
});

test('something two people love is shown once with both of them, and what is gone is left out', () => {
  const target = { level: 'recipe' as const, id: 'example-soup' };
  const { favourites } = home({
    hearts: {
      people: [
        { id: 'one', name: 'One', face: 'hooded' },
        { id: 'two', name: 'Two' },
      ],
      hearts: [
        { by: 'two', target },
        { by: 'one', target },
        { by: 'one', target: { level: 'recipe', id: 'gone' } },
        { by: 'one', target: { level: 'menu', id: menu.id } },
      ],
    },
  }).private;
  expect(favourites.map(({ title }) => title)).toEqual([recipes['example-soup']?.name, menu.name]);
  expect(favourites.map(({ lovers }) => lovers?.map(({ name }) => name))).toEqual([
    ['One', 'Two'],
    ['One'],
  ]);
  expect(favourites[0]?.lovers?.map(({ face }) => face)).toEqual(['hooded', null]);
});

test('however much there is, Home shows a few of each', () => {
  const many = Array.from({ length: 50 }, (_, n) => n);
  const all: Catalogue = {
    ...catalogue,
    recipes: Object.fromEntries(
      many.map((n) => [`r${n}`, recipe(`r${n}`, [], { timeOfYear: ['Winter'] })]),
    ),
    menus: {},
    cooks: many.map((n): CookRecord => ({ ...cook, id: `c${n}` })),
  };
  const view = home({ plans: many.map((n) => ({ ...plan, id: `p${n}` })) }, -1, all);
  expect([view.ideas, view.recent, view.private.planned].map(({ length }) => length)).toEqual([
    6, 6, 2,
  ]);
});

test('a device that is not signed in is shown nothing private', () => {
  expect(toHomeView(catalogue, null, daysAfterCook(0)).private).toBeNull();
});

test('a recipe still being made is the first thing waiting, and is not listed when there is none', () => {
  const titles = (beingMade: number) =>
    home({ beingMade }, 1).private.waiting.map(({ title, end }) => `${title}: ${end}`);
  expect(titles(2)[0]).toBe('Being made now: 2');
  expect(titles(0)).not.toContainEqual(expect.stringContaining('Being made'));
  const failed = home({ notMade: 1 }, 1).private.waiting.map(
    ({ title, end }) => `${title}: ${end}`,
  );
  expect(failed[0]).toBe('Could not be made: 1');
  expect(titles(0)).not.toContainEqual(expect.stringContaining('Could not'));
});
