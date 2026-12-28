import { describe, expect, test } from 'vitest';
import { kitchen } from '../../../../tests/fixtures/index.ts';
import { clock, recipe, served, timer } from '../../../../tests/fixtures/invent.ts';
import type { Recipe, Step } from '../types.ts';
import { findClashes } from './clashes.ts';
import { prepBlocks, startPrep, type Busy } from './start-prep.ts';

const morning: Step['anchor'] = { to: 'morning' };
const oven = (temperature: number): Partial<Step> => ({
  equipment: 'small-oven',
  setting: { temperature },
});
const blocksOf = (...dishes: Recipe[]) => prepBlocks(served(dishes).prep);
const at = (time: string) => `2031-01-05T${time}:00+01:00`;
const started = (dish: Recipe, others: Busy[] = []) => {
  const [block] = blocksOf(dish);
  if (!block) throw new Error('nothing to do beforehand');
  return startPrep(block, { at: at('09:00'), kitchen, others });
};
const times = (steps: ReturnType<typeof started>) =>
  Object.fromEntries(steps.map(({ stepId, start, end }) => [stepId, [clock(start), clock(end)]]));

test('steps that wait for one another are one block, and the day before is another', () => {
  const cake = recipe('cake', [
    timer('soak', 5, { anchor: { to: 'day-before' } }),
    timer('mix', 5, { anchor: morning, after: ['soak'] }),
    timer('line', 5, { after: [], anchor: morning }),
    timer('bake', 30, { after: ['mix', 'line'] }),
  ]);
  const blocks = blocksOf(cake, recipe('sauce', [timer('stir', 5, { anchor: morning })]));
  expect(blocks.map(({ id, when, steps }) => [id, when, steps.length])).toEqual([
    ['cake/soak', 'day-before', 1],
    ['cake/mix', 'morning', 3],
    ['sauce/stir', 'morning', 1],
  ]);
});

describe('starting a block', () => {
  test('its steps run on from when it was started, batch by batch', () => {
    const cake = recipe('cake', [
      timer('fill', 5, { anchor: morning, repeat: { times: 2, with: ['bake'] } }),
      timer('bake', 20, oven(180)),
      timer('cool', 10),
    ]);
    const steps = started(cake);
    expect(steps.map(({ id, start }) => [id, clock(start)])).toEqual([
      ['cake/fill.1', '09:00:00'],
      ['cake/bake.1', '09:05:00'],
      ['cake/fill.2', '09:25:00'],
      ['cake/bake.2', '09:30:00'],
      ['cake/cool', '09:50:00'],
    ]);
    expect(steps[0]).not.toHaveProperty('when');
    expect(findClashes(steps, kitchen)).toEqual([]);
  });

  test('a step waits for equipment something else is using, or wants set differently', () => {
    const cake = recipe('cake', [
      timer('mix', 5, { anchor: morning }),
      timer('bake', 20, oven(180)),
    ]);
    const roast = { id: 'roast', start: at('09:20'), end: at('10:00'), equipment: 'small-oven' };
    expect(times(started(cake, [roast]))).toEqual({
      mix: ['09:00:00', '09:05:00'],
      bake: ['10:00:00', '10:20:00'],
    });
    const wide = { ...roast, equipment: 'main-oven', setting: { temperature: 220 } };
    const tray = recipe('tray', [
      timer('bake', 20, { anchor: morning, equipment: 'main-oven', setting: { temperature: 180 } }),
    ]);
    const early = { ...wide, start: at('08:30'), end: at('09:30') };
    expect(times(started(tray, [early]))).toEqual({ bake: ['09:30:00', '09:50:00'] });
    expect(times(started(tray, [wide]))).toEqual({ bake: ['09:00:00', '09:20:00'] });
  });
});

describe('what a block waits for', () => {
  test('its own steps take turns too, and come back in time order', () => {
    const cake = recipe('cake', [
      timer('mix', 5, { anchor: morning }),
      timer('bake', 20, { ...oven(180), after: ['mix'] }),
      timer('toast', 10, { ...oven(180), after: ['mix'] }),
      timer('stir', 15, { after: ['mix'] }),
      timer('finish', 5, { after: ['bake', 'toast', 'stir'] }),
    ]);
    const busy = (id: string, start: string, end: string): Busy => ({
      id,
      start: at(start),
      end: at(end),
      equipment: 'small-oven',
    });
    const others = [busy('late', '10:30', '11:00'), busy('early', '09:00', '09:20')];
    expect(started(cake, others).map(({ stepId, start }) => [stepId, clock(start)])).toEqual([
      ['mix', '09:00:00'],
      ['stir', '09:05:00'],
      ['bake', '09:20:00'],
      ['toast', '09:40:00'],
      ['finish', '09:50:00'],
    ]);
  });

  test('it waits for a step of another block that is under way', () => {
    const cake = recipe('cake', [
      timer('soak', 5, { anchor: { to: 'day-before' } }),
      timer('mix', 5, { anchor: morning }),
    ]);
    const mixing = (others: Busy[]) => {
      const block = blocksOf(cake)[1];
      return block && startPrep(block, { at: at('09:00'), kitchen, others })[0]?.start;
    };
    expect(mixing([])).toBe(at('09:00'));
    expect(mixing([{ id: 'cake/soak', start: at('08:00'), end: at('09:30') }])).toBe(at('09:30'));
  });

  test('it uses a probe nothing else needs at the time, and its end is an estimate', () => {
    const probes = [{ place: 'middle', target: 70, safeMinimum: 70 }];
    const ham = recipe('ham', [
      { id: 'boil', text: 'boil', kind: 'probe', minutes: 60, probes, anchor: morning },
      timer('peel', 5),
    ]);
    const using = (number: number, start: string, end: string): Busy => ({
      id: `other-${number}`,
      start: at(start),
      end: at(end),
      probes: [{ number }],
    });
    const steps = started(ham, [using(1, '08:00', '09:30'), using(2, '10:00', '11:00')]);
    expect(steps[0]?.probes[0]?.number).toBe(2);
    expect(steps.map(({ estimated }) => estimated)).toEqual([true, true]);
  });
});
