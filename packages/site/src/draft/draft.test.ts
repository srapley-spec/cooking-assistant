import type { Draft, DraftContent, Ingredient, Recipe, Step } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { toDraftCard } from './draft-card-view.ts';
import { toDraftSource, toDraftView } from './draft-view.ts';
import { ingredientFields, stepFields } from './draft-fields.ts';
import {
  addIngredient,
  applyTyped,
  idFrom,
  removeIngredient,
  withoutFieldsOf,
  isRead,
} from './edit-draft.ts';

const recipe: Recipe = {
  v: 1,
  id: 'example-soup',
  name: 'Example soup',
  source: { title: 'Invented for tests' },
  serves: 4,
  ingredients: [
    { id: 'leeks', item: 'leeks', quantity: 3 },
    { id: 'stock', item: 'stock', quantity: 800, unit: 'ml' },
  ],
  steps: [
    { id: 'chop', text: 'Slice.', kind: 'action', uses: ['leeks'] },
    { id: 'simmer', text: 'Simmer.', kind: 'fixed', minutes: 20, uses: ['leeks', 'stock'] },
  ],
};
const content: DraftContent = {
  recipe,
  parts: [{ ...structuredClone(recipe), id: 'part', name: 'Part' }],
};

test('typed words, numbers and lines go where they belong, and the draft is left alone', () => {
  const { content: edited, problems } = applyTyped(content, {
    'recipe/name': { kind: 'words', text: ' Leek soup ' },
    'recipe/ingredients/leeks/quantity': { kind: 'number', text: '1,5' },
    'recipe/steps/simmer/detail': { kind: 'lines', text: 'Cover it.\n\nWait.' },
  });
  expect(problems).toEqual({});
  expect(edited.recipe.name).toBe('Leek soup');
  expect(edited.recipe.ingredients[0]?.quantity).toBe(1.5);
  expect(edited.recipe.steps[1]?.detail).toEqual(['Cover it.', 'Wait.']);
  expect(content.recipe.name).toBe('Example soup');
});

test('a number that is not one is reported and the old value kept', () => {
  const path = 'recipe/ingredients/leeks/quantity';
  const { content: edited, problems } = applyTyped(content, {
    [path]: { kind: 'number', text: 'lots' },
  });
  expect(Object.keys(problems)).toEqual([path]);
  expect(edited).toEqual(content);
});

test('an emptied field is taken away', () => {
  const { content: edited } = applyTyped(content, {
    'recipe/ingredients/leeks/quantity': { kind: 'number', text: '' },
  });
  expect(edited.recipe.ingredients[0]).toEqual({ id: 'leeks', item: 'leeks' });
});

test('ids made from names are plain and never repeat', () => {
  expect(idFrom('Crème fraîche', [])).toBe('creme-fraiche');
  expect(idFrom('Salt', ['salt'])).toBe('salt-2');
  expect(idFrom('Salt', ['salt', 'salt-2'])).toBe('salt-3');
  expect(idFrom('塩', [])).toBe('ingredient');
});

test('an ingredient is added to the recipe or part it was typed under', () => {
  const edited = addIngredient(content, 'parts/0', 'Sea salt');
  expect(edited.parts[0]?.ingredients.at(-1)).toEqual({ id: 'sea-salt', item: 'Sea salt' });
  expect(edited.recipe).toEqual(recipe);
});

test('removing an ingredient removes it from the steps that use it', () => {
  const { recipe: edited } = removeIngredient(content, 'recipe', 'leeks');
  expect(edited.ingredients.map(({ id }) => id)).toEqual(['stock']);
  expect(edited.steps.map(({ uses }) => uses)).toEqual([[], ['stock']]);
});

test('a flag lands on its line whether it uses an id or a position, else at the top', () => {
  const view = toDraftView(
    content,
    [{ path: 'steps/chop', text: 'By id' }],
    [
      { path: 'recipe/steps/1/minutes', message: 'by position' },
      { path: 'parts/0/ingredients/0', message: 'in a part' },
      { path: 'recipe/serves', message: 'about the recipe' },
      { path: 'nowhere', message: 'lost' },
    ],
  );
  const [main, part] = view.recipes;
  expect(main?.steps.map(({ notes }) => notes)).toEqual([['By id'], ['By position']]);
  expect(part?.ingredients[0]?.notes).toEqual(['In a part']);
  expect(main?.about.notes).toContain('About the recipe');
  // Nothing sent to be checked may disappear.
  expect([...(main?.about.notes ?? []), ...view.general]).toContain('Lost');
  expect(view.toCheck).toBe('5 things to check, marked below.');
});

test('a draft says how much there is to check, and says so when there is nothing', () => {
  expect(toDraftView(content, [], []).toCheck).toBe(
    'Nothing is marked. Read it through, then save it.',
  );
  expect(toDraftView(content, [{ path: 'steps/chop', text: 'One' }], []).toCheck).toBe(
    '1 thing to check, marked below.',
  );
});

test('a line marked only by its own flag counts as something to check', () => {
  const ingredients = recipe.ingredients.map((ingredient) =>
    ingredient.id === 'leeks' ? { ...ingredient, status: 'not-recorded' as const } : ingredient,
  );
  const unsure: DraftContent = {
    recipe: { ...recipe, ingredients },
    parts: [],
  };
  expect(toDraftView(unsure, [], []).toCheck).toBe('1 thing to check, marked below.');
  // A flag and a note on the same line are one thing, not two.
  const noted = [{ path: 'ingredients/leeks', text: 'How many?' }];
  expect(toDraftView(unsure, noted, []).toCheck).toBe('1 thing to check, marked below.');
});

test('what is doubtful is listed once, each line with why, and nothing else is', () => {
  expect(toDraftView(content, [], []).marked).toEqual([]);
  const notes = [
    { path: 'steps/chop', text: 'One' },
    { path: 'steps/chop', text: 'Two' },
    { path: 'nowhere', text: 'About it all' },
  ];
  const { marked, general } = toDraftView(content, notes, []);
  // A note that fits no line is about the recipe as a whole.
  expect(marked.map(({ path, why }) => ({ path, why }))).toEqual([
    { path: 'recipe', why: ['About it all'] },
    { path: 'recipe/steps/chop', why: ['One', 'Two'] },
  ]);
  expect(marked.every(({ text }) => text.length > 0)).toBe(true);
  expect(general).toEqual([]);
});

test('only a web address is offered as a link, and an example says it is one', () => {
  const draft = { recipe, source: { link: 'javascript:alert(1)' }, example: true } as Draft;
  const source = toDraftSource(draft);
  expect(source.link).toBeUndefined();
  expect(source.notes[0]).toContain('This is an example');
});

test('a made-up recipe is shown against what was asked for, not a source', () => {
  const draft = { recipe: { ...recipe, untested: true }, source: { text: 'A soup.' } } as Draft;
  const { title, notes, maybeCooked } = toDraftSource(draft);
  expect(maybeCooked).toBe(false);
  expect(title).toBe('You asked for');
  expect(notes).toEqual([expect.stringContaining('nobody has cooked it')]);
});

test('what was typed about an ingredient goes when it does, and nothing else', () => {
  const kept = {
    'recipe/ingredients/leeks-2/quantity': { kind: 'number' as const, text: '1' },
    'parts/0/ingredients/leeks/quantity': { kind: 'number' as const, text: '2' },
  };
  const typed = {
    ...kept,
    'recipe/ingredients/leeks/quantity': { kind: 'number' as const, text: 'lots' },
  };
  expect(withoutFieldsOf(typed, 'recipe', 'leeks')).toEqual(kept);
});

test('a range of minutes, and both probe temperatures, can be corrected', () => {
  const step: Step = {
    id: 'roast',
    text: 'Roast.',
    kind: 'probe',
    minutes: { min: 40, max: 60 },
    probes: [{ place: 'thigh', target: 75, safeMinimum: 70 }],
  };
  const fields = stepFields(step, 'recipe/steps/roast');
  const numbers = fields.filter(({ kind }) => kind === 'number');
  expect(
    numbers.map(({ path, value }) => [path.slice('recipe/steps/roast/'.length), value]),
  ).toEqual([
    ['minutes/min', '40'],
    ['minutes/max', '60'],
    ['probes/0/target', '75'],
    ['probes/0/safeMinimum', '70'],
  ]);
});

test('an ingredient’s quantity is a number, and an amount in words is not', () => {
  const kinds = (ingredient: Ingredient) =>
    ingredientFields(ingredient, 'i').map(({ path, kind }) => `${path} ${kind}`);
  expect(kinds({ id: 'a', item: 'a', quantity: 1 })[0]).toBe('i/quantity number');
  expect(kinds({ id: 'a', item: 'a', amount: 'to taste' })[0]).toBe('i/amount words');
});

test('typing anywhere a person reads to check for an allergen undoes the check', () => {
  const read = ['ingredients/leek/item', 'steps/fry/text', 'choices/size/label', 'summary'];
  for (const path of read) {
    expect(isRead(`recipe/${path}`)).toBe(true);
    expect(isRead(`parts/0/${path}`)).toBe(true);
  }
  expect(isRead('recipe/name')).toBe(false);
  expect(isRead('recipe/serves')).toBe(false);
});

test('a draft is drawn with the saved recipes it uses, and not at all when one has gone', () => {
  const butter: Recipe = { ...structuredClone(recipe), id: 'saved-butter', name: 'Saved butter' };
  const uses: DraftContent = {
    recipe: { ...recipe, parts: [{ recipe: 'part' }, { recipe: 'saved-butter' }] },
    parts: content.parts,
  };
  const card = toDraftCard(uses, { 'saved-butter': butter });
  // Its own part has no page yet, so that one is found on this page.
  expect(card?.parts.map(({ name, href }) => ({ name, href }))).toEqual([
    { name: 'Part', href: '#part' },
    { name: 'Saved butter', href: '/recipes/saved-butter' },
  ]);
  expect(toDraftCard(uses, {})).toBeNull();
  // What is in the draft is shown as the draft has it, whatever is saved under the same id.
  expect(toDraftCard(content, { 'example-soup': butter })?.name).toBe('Example soup');
});
