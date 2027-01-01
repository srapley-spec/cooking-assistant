import { expect, test } from 'vitest';
import { kitchen } from '../../../../tests/fixtures/index.ts';
import type { Recipe, Step } from '../types.ts';
import { FOLLOW_RULES, followProblems } from './followable.ts';

const step = (over: Partial<Step>): Step => ({ id: 'step', text: 'Stir', kind: 'action', ...over });
const source = { title: 'Invented for tests' };
const recipe = (over: Partial<Recipe>): Recipe => ({
  ...{ v: 1, id: 'invented', name: 'Invented', source, serves: 4 },
  ...{ ingredients: [], steps: [step({})] },
  ...over,
});
const broken = (over: Partial<Recipe>) =>
  followProblems(recipe(over), kitchen).map((one) => one.rule);
const oven = { equipment: 'main-oven', setting: { mode: 'fan', temperature: 180 } };
const bake = { ...oven, kind: 'fixed', minutes: 50, endText: 'Take it out.' } as const;

test('a recipe that says everything breaks no rule', () => {
  expect(broken({})).toEqual([]);
});

test('a share given in words is caught, and one given as an amount is not', () => {
  const fold = (text: string) => broken({ steps: [step({ text })] });
  expect(fold('Fold in two thirds of the chocolate')).toEqual(['share-as-amount']);
  expect(fold('Scatter the rest of the chocolate on top')).toEqual(['share-as-amount']);
  expect(fold('Fold in 100g of the chocolate')).toEqual([]);
  expect(fold('Scatter the remaining 50g chocolate on top')).toEqual([]);
});

test('an oven step needs its mode and its temperature, and a hob step does not', () => {
  const heat = (over: Partial<Step>) =>
    broken({ steps: [step({ text: 'Heat the oven', ...over })] });
  expect(heat({ equipment: 'main-oven' })).toEqual(['oven-setting']);
  expect(heat({ equipment: 'main-oven', setting: { mode: 'fan' } })).toEqual(['oven-setting']);
  expect(heat(oven)).toEqual([]);
  expect(heat({ equipment: 'hob' })).toEqual([]);
});

test('a timer says what to do when it ends', () => {
  expect(broken({ steps: [step({ kind: 'fixed', minutes: 5 })] })).toEqual(['timer-says-end']);
});

test('a long cook says how to tell it is done and when to look first', () => {
  const baked = (detail: string[]) => broken({ steps: [step({ ...bake, text: 'Bake', detail })] });
  expect(baked([])).toEqual(['done-sign', 'first-look']);
  expect(baked(['It is done when a skewer comes out clean.'])).toEqual(['first-look']);
  expect(
    baked(['First check at 40 minutes.', 'It is done when a skewer comes out clean.']),
  ).toEqual([]);
});

test('heating an oven needs neither', () => {
  expect(broken({ steps: [step({ ...bake, text: 'Heat the main oven to 180°C fan' })] })).toEqual(
    [],
  );
});

test('an ingredient no step uses is caught, unless it is optional', () => {
  const salt = { id: 'salt', item: 'Salt' };
  expect(broken({ ingredients: [salt] })).toEqual(['every-ingredient-used']);
  expect(broken({ ingredients: [{ ...salt, optional: true }] })).toEqual([]);
  expect(broken({ ingredients: [salt], steps: [step({ uses: ['salt'] })] })).toEqual([]);
});

test('food cooked to a temperature is rested', () => {
  const roast = step({
    ...{ id: 'roast', kind: 'probe', endText: 'Take it out.' },
    probes: [{ place: 'middle', target: 60, safeMinimum: 60 }],
  });
  const rest = step({ id: 'rest', kind: 'hold', minutes: 20, endText: 'Carve.' });
  expect(broken({ steps: [roast] })).toEqual(['rest-after-probe']);
  expect(broken({ steps: [roast, rest] })).toEqual([]);
  const lift = step({ id: 'lift', after: ['roast'] });
  expect(broken({ steps: [roast, lift, { ...rest, after: ['lift'] }] })).toEqual([]);
  expect(broken({ steps: [roast, { ...rest, after: [] }] })).toEqual(['rest-after-probe']);
});

test('a meal for a baby has nothing added, is cooled, and says how to keep it', () => {
  const forBaby = (over: Partial<Recipe>) => broken({ typeOfMeal: ['Baby meals'], ...over });
  const cooled = step({
    text: 'Cool it, then put the rest in the fridge',
    uses: ['salt', 'honey'],
  });
  expect(forBaby({})).toEqual(['baby-cooled', 'baby-kept']);
  expect(forBaby({ steps: [cooled] })).toEqual([]);
  const cold = step({ text: 'Leave to go completely cold, then keep it in the fridge' });
  expect(forBaby({ steps: [cold] })).toEqual([]);
  const added = [
    { id: 'salt', item: 'Fine salt' },
    { id: 'honey', item: 'Honey' },
    { id: 'stock', item: 'Unsalted stock', optional: true },
  ];
  const found = followProblems(
    recipe({ typeOfMeal: ['Baby meals'], ingredients: added, steps: [cooled] }),
    kitchen,
  );
  expect(found.map(({ path }) => path)).toEqual(['ingredients/salt', 'ingredients/honey']);
  expect(found[1]?.message).toContain('nhs.uk');
  expect(broken({ ingredients: added, steps: [cooled] })).toEqual([]);
});

test('every rule is proved here', () => {
  expect(FOLLOW_RULES).toHaveLength(10);
});
