import type { CookState, CookStep } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import ownPace from '../../../../tests/contracts/i2/states/own-pace.json' with { type: 'json' };
import { recipe, served, timer } from '../../../../tests/fixtures/invent.ts';
import running from '../../../../tests/contracts/i2/states/running.json' with { type: 'json' };
import { toPaceView } from './pace-view.ts';

const own = ownPace as CookState;
const SIMMER = 'example-soup/simmer';
const COOL = 'example-soup/cool';

function look(change: (step: CookStep) => Partial<CookStep> = () => ({}), now = own.now) {
  const steps = own.steps.map((step) => ({ ...step, ...change(step) }));
  const view = toPaceView({ ...own, now, steps });
  if (!view) throw new Error('The example is at its own pace');
  return view;
}
const stepOf = (view: ReturnType<typeof look>, id: string) =>
  view.steps.find((step) => step.id === id);
const kinds = (step: ReturnType<typeof stepOf>) => step?.actions.map(({ kind }) => kind);
const only = (id: string, over: Partial<CookStep>) => (step: CookStep) =>
  step.id === id ? over : {};

test('a cook that keeps to the clock is not drawn this way', () => {
  expect(toPaceView(running as CookState)).toBeNull();
});

test('every step is there in the order it was given, finished or not', () => {
  const view = look();
  expect(view.steps.map(({ id }) => id)).toEqual(own.steps.map(({ id }) => id));
  expect(view.steps.map(({ finished }) => finished)).toEqual(['Done', null, null, null]);
  expect(view.progress).toBe('1 of 4 done');
  expect(view.untouched).toBe(false);
});

test('what to get out is listed once, in the order the steps take it', () => {
  expect(look().needs).toEqual(['1 example onion']);
});

test('a step done by hand has no time and cannot be started', () => {
  const serve = stepOf(look(), 'example-soup/serve');
  expect(serve?.time).toBeNull();
  expect(kinds(serve)).toEqual(['done', 'skip']);
});

test('a finished step can only be taken back', () => {
  expect(kinds(stepOf(look(), 'example-soup/chop'))).toEqual(['undo']);
});

test('a timer nobody has started says how long it takes, and offers to start', () => {
  const cool = stepOf(look(), COOL);
  expect(cool?.time).toEqual({
    ...{ state: 'waiting', text: 'Takes at least 5 min', start: 'Start the timer' },
  });
  expect(cool?.then).toBeNull();
  expect(kinds(cool)).toEqual(['start', 'done', 'skip']);
});

test('a running timer keeps its words, and adds how long is left and what to do then', () => {
  const simmer = stepOf(look(), SIMMER);
  expect(simmer?.text).toBe('Simmer the example soup on a low heat');
  expect(simmer?.time?.state).toBe('running');
  expect(simmer?.time?.text).toMatch(/^18 minutes left, until \d\d:24$/);
  expect(simmer?.then).toBe('When the time is up: Take the example soup off the heat');
  expect(kinds(simmer)).toEqual(['done', 'more', 'stop', 'skip']);
  expect(simmer?.actions).toContainEqual({
    ...{ kind: 'more', label: 'Give it 23 minutes from now', minutes: 23 },
  });
});

test('when its time is up a timer says so, still in its place', () => {
  const view = look(only(SIMMER, { status: 'due' }), '2027-01-03T12:24:00.000Z');
  expect(stepOf(view, SIMMER)).toMatchObject({
    time: { state: 'up', text: 'Time is up' },
    then: 'Take the example soup off the heat',
  });
  expect(view.steps.map(({ id }) => id)).toEqual(own.steps.map(({ id }) => id));
});

test('the step in hand is a timer that has run out, else the first thing still to do', () => {
  const inHand = (view: ReturnType<typeof look>) =>
    view.steps.filter(({ next }) => next).map(({ id }) => id);
  // The soup is simmering by itself, and all that is left waits for it.
  expect(inHand(look())).toEqual([]);
  expect(inHand(look(only(SIMMER, { status: 'done' })))).toEqual([COOL]);
  expect(inHand(look(only(SIMMER, { status: 'due' })))).toEqual([SIMMER]);
  expect(inHand(look(() => ({ status: 'done' })))).toEqual([]);
});

test('probes matter only where something is cooked to a temperature', () => {
  expect(look().usesProbes).toBe(false);
  const probes = [{ number: 1, label: 'Example soup', target: 75 }];
  const view = look(only(SIMMER, { kind: 'probe', probes, status: 'not-started' }));
  expect(view.usesProbes).toBe(true);
  expect(stepOf(view, SIMMER)?.time).toMatchObject({
    ...{ state: 'waiting', text: 'Cooked to temperature', start: 'Start' },
  });
  const begun = look(only(SIMMER, { kind: 'probe', probes, status: 'under-way' }));
  expect(stepOf(begun, SIMMER)?.then).toBe(
    'When it is at temperature: Take the example soup off the heat',
  );
  const reached = look(only(SIMMER, { kind: 'probe', probes, status: 'due', reachedAt: own.now }));
  expect(stepOf(reached, SIMMER)?.time).toEqual({ state: 'up', text: 'It is at temperature' });
  expect(kinds(stepOf(reached, SIMMER))).toEqual(['done', 'stop', 'skip']);
});

/** From a recipe to the lines on the screen: its steps' amounts put on the example cook's steps. */
function cooked(takes: number[]) {
  const chocolate = { id: 'chocolate', item: 'chocolate', quantity: 150, unit: 'g' };
  const steps = takes.map((part, at) =>
    timer(`s${at}`, 5, { uses: ['chocolate'], takes: { chocolate: part } }),
  );
  const { steps: planned } = served([recipe('d', steps, { ingredients: [chocolate] })]);
  const view = look((step) => {
    const { ingredients } = planned[own.steps.indexOf(step)] ?? {};
    return { ingredients: ingredients ?? [] };
  });
  return { needs: view.needs, steps: view.steps.map(({ needs }) => needs) };
}

test('a recipe whose every step takes a share still lists the whole to get out', () => {
  expect(cooked([0.667, 0.333])).toEqual({
    needs: ['150g chocolate'],
    steps: [['100g of the chocolate'], ['50g of the chocolate'], [], []],
  });
});

test('two equal shares are each said on their own step', () => {
  expect(cooked([0.5, 0.5]).steps.slice(0, 2)).toEqual([
    ['75g of the chocolate'],
    ['75g of the chocolate'],
  ]);
});
