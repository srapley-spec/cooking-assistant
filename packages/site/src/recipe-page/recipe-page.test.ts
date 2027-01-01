import { fileURLToPath } from 'node:url';
import { MADE_UP, type Recipe } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { recipeDocument } from '../../build/recipe-document.ts';
import { readSiteData } from '../../build/site-data.ts';
import { toRecipeView } from '../recipe/recipe-view-model.ts';
import { renderRecipe } from './render.tsx';
import { toMarkup, type RecipeMarkup } from './structured-data.ts';

const built = readSiteData(fileURLToPath(new URL('../../../../tests/fixtures', import.meta.url)));
const { recipes } = built;

const example = (id: string): Recipe => {
  const recipe = recipes[id];
  if (!recipe) throw new Error(`no example ${id}`);
  return recipe;
};
const viewOf = (recipe: Recipe) => toRecipeView(recipe, recipes);

const roast = example('example-roast');

test('a dish shows the ingredients and steps of its parts as well as its own', () => {
  const view = viewOf(roast);
  expect(view.kind).toBe('Recipe · 1 part');
  expect(view.parts.map(({ id }) => id)).toEqual(['example-butter']);
  const markup = toMarkup(roast, view);
  expect(markup.recipeIngredient).toEqual(
    expect.arrayContaining(['100g butter', '2.5kg bird', 'salt, to taste']),
  );
  expect(markup.recipeInstructions[0]).toMatchObject({ '@type': 'HowToSection' });
});

test('a step says how long, on what, at which setting, and what the probes must reach', () => {
  const steps = viewOf(roast).stages.flatMap((stage) => stage.steps);
  expect(steps.find(({ id }) => id === 'roast')?.facts).toEqual([
    '1 hr 40 min to 2 hr 10 min',
    'Main oven',
    '160°C fan',
    '75°C in the thickest part of the thigh',
    '72°C in the thickest part of the breast',
  ]);
});

test('what to cook it with is listed once each, with every setting, in the page and the text', () => {
  const oven = { equipment: 'main-oven', kind: 'fixed', minutes: 10 } as const;
  const baked: Recipe = {
    ...roast,
    equipment: ['main-oven', 'cake-tin'],
    parts: [],
    steps: [
      { id: 'a', text: 'Bake.', ...oven, setting: { mode: 'fan', temperature: 180 } },
      { id: 'b', text: 'Bake more.', ...oven, setting: { mode: 'fan', temperature: 160 } },
      { id: 'c', text: 'Again.', ...oven, setting: { mode: 'fan', temperature: 160 } },
      { id: 'd', text: 'Warm.', kind: 'action', equipment: 'hob', setting: { note: 'low' } },
    ],
  };
  expect(viewOf(baked).equipment).toEqual([
    'Main oven: 180°C fan, then 160°C fan',
    'Hob: low',
    'Cake tin',
  ]);
  const { body, text } = renderRecipe(baked, built);
  for (const page of [body, text]) expect(page).toContain('Main oven: 180°C fan, then 160°C fan');
  const nothing = { ...baked, equipment: [], steps: [] };
  expect(renderRecipe(nothing, built).body).not.toContain('What to cook it with');
});

test('anything planned or not recorded is flagged, in the page and in the text', () => {
  const steps = viewOf(roast).stages.flatMap((stage) => stage.steps);
  expect(steps.find(({ id }) => id === 'crisp')?.flag).toEqual({
    tone: 'planned',
    text: 'Planned',
  });
  expect(renderRecipe(roast, built).text).toContain('[planned]');
});

test('the page everybody can open does not say whether a recipe has been cooked', () => {
  const says = (recipe: Recipe) => {
    const { text, body } = renderRecipe(recipe, built);
    return [text, body].map((copy) => /cooked yet/i.test(copy));
  };
  // As a recipe saved before this was kept private still can be.
  expect(says({ ...roast, untested: true })).toEqual([false, false]);
  expect(says(roast)).toEqual([false, false]);
});

test('a recipe the assistant wrote says so, cooked or not', () => {
  const written = { ...roast, source: { title: MADE_UP }, untested: true } as const;
  expect(renderRecipe(written, built).body).toContain('Claude made this up');
  expect(renderRecipe({ ...roast, untested: true }, built).body).not.toContain('made this up');
});

test('steps are grouped by stage in method order, and a stage can come back', () => {
  const [first, ...rest] = roast.steps;
  if (!first) throw new Error('the example has steps');
  const staged: Recipe = {
    ...roast,
    stages: [{ id: 'ahead', label: 'Ahead', when: 'the day before' }],
    steps: [{ ...first, stage: 'ahead' }, ...rest.slice(0, 2)],
  };
  expect(viewOf(staged).stages.map(({ name, when, steps }) => [name, when, steps.length])).toEqual([
    ['Ahead', 'the day before', 1],
    [null, null, 2],
  ]);
});

test('an option says which choice it belongs to', () => {
  const carrots = viewOf(example('example-steamed-carrots'));
  const facts = carrots.stages.flatMap(({ steps }) => steps.flatMap((step) => step.facts));
  expect(facts.some((fact) => /^.+: .+$/.test(fact))).toBe(true);
});

test('text in a recipe cannot become markup or close the script element', () => {
  const hostile: Recipe = { ...roast, name: '</script><img src=x onerror=alert(1)>' };
  const { body, markup } = renderRecipe(hostile, built);
  expect(body).not.toContain('<img');
  expect(markup).not.toContain('<');
  expect((JSON.parse(markup) as RecipeMarkup).name).toBe(hostile.name);
});

test.each(Object.values(recipes))('$id has markup with every field a reader needs', (recipe) => {
  const markup = JSON.parse(renderRecipe(recipe, built).markup) as RecipeMarkup;
  expect(markup).toMatchObject({ '@type': 'Recipe', name: recipe.name });
  expect(markup.recipeIngredient.length).toBeGreaterThan(0);
  expect(markup.recipeInstructions.length).toBeGreaterThan(0);
});

test('a dish warns of, asks about and admits to everything in its parts, at every depth', () => {
  const inner: Recipe = {
    ...example('example-butter'),
    id: 'inner',
    name: 'Inner',
    parts: [],
    contains: ['nuts'],
    choices: [{ id: 'c', label: 'Finish', options: [{ id: 'plain', label: 'Plain' }] }],
    gaps: [{ text: 'how long it kept' }],
  };
  const middle: Recipe = { ...example('example-butter'), parts: [{ recipe: 'inner' }] };
  const all = { ...recipes, inner, [middle.id]: middle };
  const { body, text } = renderRecipe(roast, { ...built, recipes: all });
  for (const page of [body, text]) {
    expect(page).toContain('nuts');
    expect(page).toContain('Inner: Finish');
    expect(page).toContain('Inner: How long it kept');
  }
});

test('a part that does not exist is an error, never left out', () => {
  expect(() => renderRecipe({ ...roast, parts: [{ recipe: 'missing' }] }, built)).toThrow(
    'missing',
  );
});

test('only a web address becomes a link', () => {
  const source = { title: 'Example', url: 'javascript:alert(1)' };
  const { body, markup, text } = renderRecipe({ ...roast, source }, built);
  for (const page of [body, markup, text]) expect(page).not.toContain('javascript:');
});

test('the title is escaped in the document', () => {
  const rendered = renderRecipe({ ...roast, name: '</title><script>x</script>' }, built);
  const html = recipeDocument(rendered, 'Example site', { stylesheets: [], script: '/x.js' });
  expect(html).not.toContain('<script>x');
  expect(html).toContain('<title>&lt;/title&gt;');
});
