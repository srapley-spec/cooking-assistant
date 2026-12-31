import { describe, expect, test } from 'vitest';
import { recipe, served, timer } from '../../../../tests/fixtures/invent.ts';
import type { Ingredient, Recipe, Step } from '../types.ts';
import { inTimeOrder, jobsOf, type Jobbed } from './jobs.ts';

const byHand = (id: string, minutes: number, more: Partial<Step> = {}): Step => ({
  id,
  text: id,
  kind: 'action',
  activeMinutes: minutes,
  ...more,
});
const ingredient = (id: string, group?: string): Ingredient => ({
  id,
  item: id,
  ...(group !== undefined && { group }),
});
const listed = (steps: readonly Jobbed[], options = {}) =>
  jobsOf(steps, options).map(({ recipeId, topic, steps: rows }) => [
    topic ?? recipeId,
    ...rows.map(({ id }) => id.slice(id.indexOf('/') + 1)),
  ]);

/** A sauce and its rice, where frying starts in the minute that the rice is covered. */
const sauceAndRice = (more: Partial<Recipe> = {}) =>
  recipe(
    'dish',
    [
      byHand('fry', 2, { after: [], uses: ['oil'] }),
      timer('simmer-sauce', 8, { uses: ['sauce'] }),
      byHand('rinse', 5, { after: [], uses: ['rice', 'water'] }),
      timer('cover', 10, { uses: ['rice'] }),
      byHand('serve', 2, { after: ['simmer-sauce', 'cover'], uses: ['rice', 'sauce'] }),
    ],
    {
      ingredients: [
        ingredient('oil', 'Sauce'),
        ingredient('sauce', 'Sauce'),
        ingredient('rice', 'Rice'),
        ingredient('water', 'Rice'),
      ],
      ...more,
    },
  );

describe('what is one job', () => {
  test('a job is finished before another that starts in the same minute', () => {
    const { steps } = served([sauceAndRice()]);
    const start = (id: string) => steps.find((step) => step.id === `dish/${id}`)?.start;
    expect(start('cover')).toBe(start('fry'));
    expect(listed(steps)).toEqual([
      ['Rice', 'rinse', 'cover'],
      ['Sauce', 'fry', 'simmer-sauce'],
      ['dish', 'serve'],
    ]);
  });

  test('so it is where nothing says what each step is about', () => {
    const { steps } = served([
      sauceAndRice({ ingredients: ['oil', 'sauce', 'rice', 'water'].map((id) => ingredient(id)) }),
    ]);
    expect(listed(steps)).toEqual([['dish', 'rinse', 'cover', 'fry', 'simmer-sauce', 'serve']]);
  });

  test('jobs that overlap are not mixed, whichever dish they are for', () => {
    const dish = (id: string, last: number) =>
      recipe(id, [byHand('cut', 5), byHand('fill', 5), timer('bake', last)]);
    const { steps } = served([dish('one', 25), dish('two', 23)]);
    expect(listed(steps)).toEqual([
      ['one', 'cut', 'fill', 'bake'],
      ['two', 'cut', 'fill', 'bake'],
    ]);
  });

  test('a timer ends a job, because it leaves the cook free', () => {
    const long = recipe('long', [byHand('cut', 5), timer('boil', 30), byHand('mash', 5)]);
    const short = recipe('short', [byHand('chop', 5), timer('steam', 10)]);
    expect(listed(served([long, short]).steps)).toEqual([
      ['long', 'cut', 'boil'],
      ['short', 'chop', 'steam'],
      ['long', 'mash'],
    ]);
  });
});

describe('what a job leaves out, and in what order', () => {
  test('a long wait after something done by hand ends a job too', () => {
    const at = (minute: number) => `2031-01-05T12:${String(minute).padStart(2, '0')}:00Z`;
    const step = (id: string, start: number, more: Partial<Jobbed> = {}): Jobbed => ({
      ...{ id: `a/${id}`, recipeId: 'a', kind: 'action', start: at(start), end: at(start + 5) },
      ...more,
    });
    const other = step('other', 7, { recipeId: 'b' });
    const waiting = (minutes: number) =>
      listed([step('cut', 0), step('cook', 5 + minutes, { after: ['a/cut'] }), other]);
    expect(waiting(5)).toEqual([
      ['a', 'cut', 'cook'],
      ['b', 'other'],
    ]);
    expect(waiting(6)).toEqual([
      ['a', 'cut'],
      ['b', 'other'],
      ['a', 'cook'],
    ]);
  });

  test('nothing is listed before a step it waits for', () => {
    const steps = [
      timer('heat', 5, { after: [] }),
      byHand('season', 5, { after: [] }),
      byHand('fill', 5, { after: ['season'] }),
      timer('roast', 30, { after: ['fill', 'heat'] }),
    ];
    expect(listed(served([recipe('d', steps)]).steps)).toEqual([
      ['d', 'season', 'fill', 'heat', 'roast'],
    ]);
  });

  test('every step is in one job, at the time it had', () => {
    const { steps } = served([sauceAndRice()]);
    const found = jobsOf(steps).flatMap((job) => job.steps);
    expect(found).toHaveLength(steps.length);
    expect(new Set(found)).toEqual(new Set(steps));
  });
});

describe('once a step is marked in a live cook', () => {
  test('a job done ahead of time stays together, however early each step was marked', () => {
    const { steps } = served([sauceAndRice()]);
    const early = '2030-12-31T12:00:00Z';
    const markEarly = (id: string) =>
      steps.map((step) => {
        if (step.id !== `dish/${id}`) return step;
        const was = { from: step.start, until: step.end };
        return { ...step, start: early, end: early, marked: { was } };
      });
    const timeOf = ({ start, marked }: Jobbed) => marked?.was?.from ?? start;
    for (const id of ['rinse', 'cover', 'fry']) {
      expect(listed(markEarly(id), { timeOf }), id).toEqual(listed(steps));
    }
  });

  test('which of two steps goes on with a job does not change when one is marked early', () => {
    const steps = served([
      recipe('d', [
        byHand('cut', 5),
        byHand('mix', 5, { after: ['cut'] }),
        byHand('wipe', 3, { after: ['cut'] }),
        timer('bake', 20, { after: ['mix', 'wipe'] }),
      ]),
    ]).steps;
    const marked = steps.map((step) =>
      step.stepId === 'wipe'
        ? {
            ...{ ...step, start: steps[0]?.start ?? '', end: steps[0]?.start ?? '' },
            marked: { was: { from: step.start, until: step.end } },
          }
        : step,
    );
    const timeOf = ({ start, marked: mark }: Jobbed) => mark?.was?.from ?? start;
    expect(listed(marked, { timeOf })).toEqual(listed(steps));
  });
});

test('jobs that start together are listed the same way, whatever order the steps come in', () => {
  const dish = (id: string) => recipe(id, [byHand('cut', 5), timer('bake', 20)]);
  const { steps } = served([dish('one'), dish('two')]);
  expect(listed(steps.toReversed())).toEqual(listed(steps));
});

describe('listing some of them', () => {
  const { steps } = served([sauceAndRice()]);

  test('a job goes on without the steps that are not listed', () => {
    const isListed = ({ id }: Jobbed) => id !== 'dish/rinse';
    expect(listed(steps, { isListed })[0]).toEqual(['Rice', 'cover']);
    expect(listed(steps, { isListed: () => false })).toEqual([]);
  });

  test('a step can be listed by another time than its start', () => {
    const timeOf = ({ id, start, end }: Jobbed) => (id === 'dish/cover' ? end : start);
    const isListed = ({ id }: Jobbed) => id !== 'dish/rinse';
    expect(listed(steps, { isListed, timeOf })).toEqual([
      ['Sauce', 'fry', 'simmer-sauce'],
      ['Rice', 'cover'],
      ['dish', 'serve'],
    ]);
  });
});

test('by the clock, what is under way goes on before something else starts', () => {
  const ids = inTimeOrder(served([sauceAndRice()]).steps).map(({ id }) => id);
  expect(ids).toEqual(['rinse', 'cover', 'fry', 'simmer-sauce', 'serve'].map((id) => `dish/${id}`));
});

describe('what a step is about', () => {
  const topics = (dish: Recipe) =>
    Object.fromEntries(served([dish]).steps.map(({ stepId, topic }) => [stepId, topic]));

  test('a step that names no ingredients is about what it is done for', () => {
    const { steps, ingredients } = sauceAndRice();
    const heat = timer('heat', 5, { after: [] });
    const all = steps.map((step) =>
      step.id === 'cover' ? { ...step, after: ['rinse', 'heat'] } : step,
    );
    expect(topics(recipe('dish', [heat, ...all], { ingredients }))).toEqual({
      ...{ heat: 'Rice', rinse: 'Rice', cover: 'Rice' },
      ...{ fry: 'Sauce', 'simmer-sauce': 'Sauce', serve: undefined },
    });
  });

  test('a group that is only got ready is not a topic, and one topic is none', () => {
    const dish = recipe(
      'd',
      [byHand('fill-tin', 5, { uses: ['onion'] }), timer('roast', 30, { uses: ['bird'] })],
      { ingredients: [ingredient('onion', 'For the tin'), ingredient('bird', 'Bird')] },
    );
    expect(topics(dish)).toEqual({ 'fill-tin': undefined, roast: undefined });
  });
});
