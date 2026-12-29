import { expect, test } from 'vitest';
import { categories, menu, recipes } from '../../../../tests/fixtures/index.ts';
import { recipe } from '../../../../tests/fixtures/invent.ts';
import settings from '../config/week.json';
import { mealIdeas, type IdeasFrom } from './meal-ideas.ts';

const from: IdeasFrom = {
  catalogue: { v: 1, recipes, menus: { [menu.id]: menu }, cooks: [], categories },
  hearts: [],
  today: '2031-01-04',
};
const names = (...asked: Parameters<typeof mealIdeas>) =>
  mealIdeas(...asked).ideas.map(({ name }) => name);

test('favourites come first, once each, and only of the kind asked for', () => {
  const target = { level: 'recipe' as const, id: 'example-soup' };
  const hearts = [
    { by: 'one', target },
    { by: 'two', target },
    { by: 'one', target: { level: 'recipe' as const, id: 'gone' } },
  ];
  expect(names('dish', '', { ...from, hearts }).filter((name) => name === 'Example soup')).toEqual([
    'Example soup',
  ]);
  expect(names('menu', '', { ...from, hearts })).toEqual([menu.name]);
});

test('searching finds a dish, which is added with no menu, and says when nothing matches', () => {
  const [soup] = mealIdeas('dish', ' soup ', from).ideas;
  expect(soup?.source).toMatchObject({
    name: 'Example soup',
    courses: [{ dishes: ['example-soup'] }],
  });
  expect(soup?.source.id).toBeUndefined();
  expect(mealIdeas('dish', 'zzz', from)).toMatchObject({ ideas: [], note: 'Nothing matches.' });
});

test('with nothing suggested everything is offered, a few at a time', () => {
  const many = Array.from({ length: settings.foundShown + 3 }, (_, n) => recipe(`r${n}`, []));
  const catalogue = {
    ...from.catalogue,
    menus: {},
    recipes: Object.fromEntries(many.map((one) => [one.id, one])),
  };
  const all = mealIdeas('dish', '', { ...from, catalogue });
  expect(all).toMatchObject({
    title: 'Everything',
    note: expect.stringMatching(/^3 more/) as string,
  });
  expect(all.ideas).toHaveLength(settings.foundShown);
});
