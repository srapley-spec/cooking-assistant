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
  unpublished: [],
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

test('the last meal can be talked over for two days', () => {
  expect(home({}, 2).private.carryOn).toMatchObject({
    title: menu.name,
    action: { href: `/debrief/?id=${cook.id}` },
  });
  expect(home({}, 3).private.carryOn).toBeNull();
});

test('a meal that has just ended is offered before the last one with a record', () => {
  const ended = (id: string, days: number, name?: string) => ({
    ...{ id, finishedAt: new Date(daysAfterCook(days)).toISOString() },
    ...(name && { name }),
  });
  const unpublished = [ended('new', 1, 'Example lunch'), ended('older', -9)];
  const { carryOn, waiting } = home({ unpublished }, 1).private;
  expect(carryOn).toMatchObject({
    title: 'Example lunch',
    action: { href: '/debrief/?id=new' },
  });
  // It stays reachable after it has left "Carry on".
  expect(home({ unpublished }, 30).private.carryOn).toBeNull();
  expect(waiting).toContainEqual({
    ...{ href: '/debrief/?id=new', title: 'Meals with no record yet', end: '2' },
  });
  const older = home({ unpublished: [ended('older', -9)] }, 1).private.carryOn;
  expect(older?.action.href).toBe(`/debrief/?id=${cook.id}`);
});

test('a meal dated later than today is not offered as if it had been eaten', () => {
  expect(home({}, -1).private.carryOn).toBeNull();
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
