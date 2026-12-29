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

describe('cooked or not', () => {
  test("finds only what has been cooked, or only what has not, a menu's dishes included", () => {
    const recipes = Object.fromEntries(
      Object.values(library.recipes).map((recipe) => [
        recipe.id,
        recipe.id === 'toast' ? { ...recipe, untested: true as const } : recipe,
      ]),
    );
    const marked = { ...library, recipes };
    const dishesOn = ({ menus }: ReturnType<typeof browse>) =>
      menus.flatMap(({ courses }) => courses.flatMap(({ dishes }) => ids(dishes)));
    const [cooked, not] = [browse(marked, { cooked: true }), browse(marked, { cooked: false })];
    expect(ids(not.recipes)).toEqual(['toast']);
    expect(ids(cooked.recipes)).toHaveLength(Object.keys(recipes).length - 1);
    expect(ids(cooked.recipes)).not.toContain('toast');
    expect(dishesOn(not).filter((id) => id !== 'toast')).toEqual([]);
    expect(dishesOn(cooked)).not.toContain('toast');
  });

  test('a menu looked for by name keeps only the dishes asked for, and goes with none', () => {
    const named = { text: menu.name };
    expect(browse(library, { ...named, cooked: true }).menus[0]?.courses).toEqual(
      browse(library, named).menus[0]?.courses.filter(({ dishes }) => dishes.length > 0),
    );
    expect(browse(library, { ...named, cooked: false }).menus).toEqual([]);
  });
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

describe('finding a recipe by where it is from or how it is filed', () => {
  const pie = loose('pie', {
    name: 'Plain pie',
    typeOfMeal: ['Supper'],
    timeOfYear: ['Winter'],
    source: {
      title: 'A shelf of pies',
      publisher: 'Example Press',
      url: 'https://www.pie-pages.example/baking/crusty?from=list',
      note: 'Kept in our words.',
    },
  });

  test.each([
    ['its source', 'shelf of pies'],
    ['its publisher', 'example press'],
    ['the website it is from', 'pie-pages'],
    ['its type of meal', 'supper'],
    ['its time of year', 'winter'],
    ['words from several of these', 'winter pie press'],
  ])('text finds a recipe by %s', (_, text) => {
    expect(ids(browse(libraryOf([pie], []), { text }).recipes)).toEqual(['pie']);
  });

  test('the rest of a web address and the note on a source are not searched', () => {
    for (const text of ['www', 'https', 'crusty', 'kept in our words']) {
      expect(browse(libraryOf([pie], []), { text }).recipes).toEqual([]);
    }
  });

  test('where a part is from, and how it is filed, does not find the dish it is in', () => {
    const plate = loose('plate', { parts: [{ recipe: 'pie' }] });
    const found = (text: string) => ids(browse(libraryOf([pie, plate], []), { text }).recipes);
    expect(found('supper')).toEqual(['pie']);
    expect(found('press')).toEqual(['pie']);
    expect(found('plain pie')).toEqual(['pie', 'plate']);
  });

  test('text finds a menu by how it is filed, and says it was the menu that matched', () => {
    const feast = { ...menu, typeOfMeal: ['Feast'] };
    expect(browse(libraryOf([], [feast]), { text: 'feast' }).menus[0]?.isMatch).toBe(true);
    expect(browse(library, { text: 'leeks' }).menus[0]?.isMatch).toBe(false);
  });
});

test('every recipe is listed once, newest first, then by name, with undated ones last', () => {
  const from = (id: string, captured?: string) =>
    loose(id, { source: { title: 'T', ...(captured && { captured }) } });
  const some = [from('undated'), from('b', '2031-01-02'), from('old', '2030-12-31')];
  const all = Object.fromEntries(
    [...some, from('a', '2031-01-02'), from('new', '2031-01-10')].map((item) => [item.id, item]),
  );
  const courses = [{ id: 'c', name: 'C', dishes: ['b'] }];
  const listing = browse({ recipes: all, menus: { m: { ...menu, id: 'm', courses } } });
  expect(ids(listing.recipes)).toEqual(['new', 'a', 'b', 'old', 'undated']);
  expect(ids(browse(library).recipes)).toContain('example-butter');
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
