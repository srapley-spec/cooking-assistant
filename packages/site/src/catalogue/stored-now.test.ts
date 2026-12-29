import { expect, test, vi } from 'vitest';
import { recipes } from '../../../../tests/fixtures/index.ts';
import type { Catalogue } from './catalogue.ts';
import { withSavedSince } from './load-catalogue.ts';
import { recipeLinks, withStoredNow } from './stored-now.ts';

const soup = recipes['example-soup'];
if (!soup) throw new Error('The invented soup is missing');
const builtSoup: Catalogue = {
  v: 1,
  recipes: { [soup.id]: soup },
  menus: {},
  cooks: [],
  categories: { v: 1, typeOfMeal: [], timeOfYear: [] },
};
const fresh = { ...soup, id: 'new-soup', name: 'New soup' };
const stew = { ...soup, id: 'example-stew' };
const built: Catalogue = { ...builtSoup, recipes: { [soup.id]: soup, [stew.id]: stew } };
const changed = { ...soup, serves: 8 };
const now = {
  recipes: { [soup.id]: changed, [stew.id]: { ...stew }, [fresh.id]: fresh },
  menus: {},
};

test('what is stored now is laid over what was built, and wins', () => {
  const both = withStoredNow(built, now);
  expect(Object.keys(both.recipes)).toEqual([soup.id, stew.id, fresh.id]);
  expect(both.recipes[soup.id]?.serves).toBe(8);
  // The one changed and the new one. The one that is as it was built keeps its own page.
  expect(both.unbuilt).toEqual([soup.id, fresh.id]);
  expect(both.categories).toBe(built.categories);
});

test('the lists as stored now win, because a name may have been added to them', () => {
  const categories = { v: 1 as const, typeOfMeal: ['Picnic'], timeOfYear: [] };
  expect(withStoredNow(built, { ...now, categories }).categories).toBe(categories);
});

test('which are not cooked comes only from the server, and says nothing of the page built', () => {
  const marked: Catalogue = {
    ...built,
    recipes: { ...built.recipes, [stew.id]: { ...stew, untested: true } },
  };
  const uncookedIn = ({ recipes: all }: Catalogue) =>
    Object.values(all).flatMap(({ id, untested }) => (untested ? [id] : []));
  const signedIn = withStoredNow(built, { recipes: {}, menus: {}, notCooked: [soup.id] });
  expect([signedIn.knowsCooked, uncookedIn(signedIn)]).toEqual([true, [soup.id]]);
  // Its own page is still the one to open.
  expect(signedIn.unbuilt).toEqual([]);
  // A mark left in a public file from before is not believed.
  const { recipes: all } = marked;
  const cooked = withStoredNow(marked, { recipes: all, menus: {}, notCooked: [] });
  expect(uncookedIn(cooked)).toEqual([]);
  expect(withStoredNow(built, now).knowsCooked).toBe(false);
});

test('a recipe saved or changed since the build opens inside Recipes, the rest on their own pages', () => {
  const linkTo = recipeLinks(withStoredNow(built, now));
  expect(linkTo(fresh.id)).toBe('/recipes/?open=new-soup');
  expect(linkTo(soup.id)).toBe(`/recipes/?open=${soup.id}`);
  expect(linkTo(stew.id)).toBe(`/recipes/${stew.id}`);
  expect(recipeLinks(built)(fresh.id)).toBe('/recipes/new-soup');
});

test('with no sign-in, or no answer, the built catalogue is used as it is', async () => {
  const loadBuilt = () => Promise.resolve(built);
  expect(await withSavedSince(loadBuilt, () => Promise.resolve(null))()).toBe(built);
  expect(await withSavedSince(loadBuilt, () => Promise.reject(new Error('offline')))()).toBe(built);
});

test('it is asked for once, however many screens want it', async () => {
  const storedNow = vi.fn(() => Promise.resolve(now));
  const load = withSavedSince(() => Promise.resolve(built), storedNow);
  const [first, second] = await Promise.all([load(), load()]);
  expect(first).toBe(second);
  expect(first.recipes[fresh.id]?.name).toBe('New soup');
  expect(storedNow).toHaveBeenCalledOnce();
});
