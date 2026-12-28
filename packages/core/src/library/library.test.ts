import { describe, expect, test } from 'vitest';
import { categories, menu, plan, recipes } from '../../../../tests/fixtures/index.ts';
import { recipe, timer } from '../../../../tests/fixtures/invent.ts';
import type { Menu, Plan, Recipe } from '../types.ts';
import { browse } from './browse.ts';
import { usedIn, type Library } from './library.ts';
import { upNext, type Heart } from './up-next.ts';

const ids = (items: { id: string }[]) => items.map(({ id }) => id);
const loose = (id: string, more: Partial<Recipe> = {}) => recipe(id, [timer('cook', 5)], more);
const libraryOf = (extra: Recipe[] = [], menus: Menu[] = [menu]): Library => ({
  recipes: { ...recipes, ...Object.fromEntries(extra.map((item) => [item.id, item])) },
  menus: Object.fromEntries(menus.map((item) => [item.id, item])),
});
const library = libraryOf([loose('toast', { name: 'Crème toast', typeOfMeal: ['Breakfast'] })]);

test('used in is worked out from the menus and the recipes', () => {
  const uses = usedIn(library);
  expect(uses['example-butter']).toEqual({ menus: [], recipes: ['example-roast'] });
  expect(uses['example-roast']).toEqual({ menus: ['example-lunch'], recipes: [] });
  expect(uses['toast']).toEqual({ menus: [], recipes: [] });
});

describe('browse', () => {
  test('with no filter, everything is listed, dishes nested in their menu in its order', () => {
    const { menus, looseDishes, parts, dishes } = browse(library);
    expect(menus[0]?.courses.map((course) => ids(course.dishes))).toEqual(
      menu.courses.map((course) => course.dishes),
    );
    expect(ids(looseDishes)).toEqual(['toast']);
    expect(ids(parts)).toEqual(['example-butter', 'example-steamed-carrots']);
    expect(dishes).toHaveLength(5);
  });

  test('a recipe that is a part and on a menu is both', () => {
    const both = { ...menu, courses: [{ id: 'c', name: 'C', dishes: ['example-butter', 'gone'] }] };
    const listing = browse(libraryOf([], [both]));
    expect(ids(listing.parts)).toContain('example-butter');
    expect(ids(listing.dishes)).toContain('example-butter');
    expect(listing.menus[0]?.courses[0]?.dishes).toHaveLength(1);
  });

  test('text finds names and ingredients, in parts too, ignoring case and accents', () => {
    expect(ids(browse(library, { text: ' CREME ' }).dishes)).toEqual(['toast']);
    expect(ids(browse(library, { text: 'chopped herbs' }).dishes)).toEqual(['example-roast']);
    expect(ids(browse(library, { text: 'herbs toast' }).dishes)).toEqual([]);
    expect(browse(library, { text: '   ' }).dishes).toHaveLength(5);
  });

  test('a menu that does not match keeps only the dishes that do; one that does keeps all', () => {
    const [found] = browse(library, { text: 'leeks' }).menus;
    expect(found?.courses.map((course) => ids(course.dishes))).toEqual([['example-soup']]);
    expect(browse(library, { text: 'example lunch' }).menus[0]?.courses[1]?.dishes).toHaveLength(3);
    expect(browse(library, { text: 'nothing like it' }).menus).toEqual([]);
  });

  test('a menu with nothing on it yet is still listed, and an empty course kept', () => {
    const empty = { ...menu, courses: [{ id: 'c', name: 'C', dishes: [] }] };
    expect(browse(libraryOf([], [empty])).menus[0]?.courses).toHaveLength(1);
  });

  test('recipes saved as parts of each other can still be searched', () => {
    const one = loose('one', { parts: [{ recipe: 'two' }] });
    const two = loose('two', { parts: [{ recipe: 'one' }] });
    expect(ids(browse(libraryOf([one, two]), { text: 'two' }).parts)).toEqual(['one', 'two']);
  });

  test('a dish on a menu counts as being for its kind of meal and time of year', () => {
    const [found] = browse(library, { text: 'leeks', timeOfYear: 'Winter' }).menus;
    expect(found?.courses).toHaveLength(1);
    expect(ids(browse(library, { typeOfMeal: 'Breakfast' }).dishes)).toEqual(['toast']);
    expect(browse(library, { typeOfMeal: 'Breakfast' }).menus).toEqual([]);
  });
});

describe('up next', () => {
  const winter = (id: string) => loose(id, { timeOfYear: ['Winter'] });
  const heart = (id: string, by = 'one'): Heart => ({ by, target: { level: 'recipe', id } });
  const planOn = (id: string, date: string, at = '12:00'): Plan => ({
    ...plan,
    id,
    date,
    courses: [{ id: 'c', name: 'C', serveAt: `${date}T${at}:00+00:00`, dishes: [] }],
  });
  const on = (today: string, more: { plans?: Plan[]; hearts?: Heart[]; library?: Library } = {}) =>
    upNext({
      plans: [],
      hearts: [],
      categories,
      today,
      library: libraryOf([winter('b'), winter('a'), loose('c')]),
      ...more,
    });
  const names = ({ ideas }: ReturnType<typeof on>) =>
    ideas.map((idea) => (idea.kind === 'menu' ? idea.menu.id : idea.recipe.id));

  test('planned meals come soonest first, today included, and none from the past', () => {
    const plans = [
      planOn('later', '2031-02-01'),
      planOn('evening', '2031-01-05', '19:00'),
      planOn('past', '2031-01-04'),
      planOn('noon', '2031-01-05'),
    ];
    expect(ids(on('2031-01-05', { plans }).planned)).toEqual(['noon', 'evening', 'later']);
  });

  test('ideas are for the time of year, which may run over new year, and not a menu’s own dishes', () => {
    expect(names(on('2031-01-05'))).toEqual(['a', 'b', 'example-lunch']);
    expect(names(on('2030-12-01'))).toHaveLength(3);
    expect(names(on('2031-03-01'))).toEqual([]);
    const courses = [{ id: 'c', name: 'C', dishes: ['a'] }];
    const both = libraryOf([winter('a'), winter('b')], [{ ...menu, courses }]);
    expect(names(on('2031-01-05', { library: both }))).toEqual(['b', 'example-lunch']);
  });

  test('favourites come first, and a heart from each person counts for more', () => {
    const hearts = [heart('b'), heart('a'), heart('b', 'two'), heart('a')];
    expect(names(on('2031-01-05', { hearts }))).toEqual(['b', 'a', 'example-lunch']);
  });
});
