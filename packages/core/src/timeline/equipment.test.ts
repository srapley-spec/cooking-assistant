import { describe, expect, test } from 'vitest';
import { kitchen } from '../../../../tests/fixtures/index.ts';
import { recipe, served, timer, times } from '../../../../tests/fixtures/invent.ts';
import genericKitchen from '../generic-kitchen.ts';
import type { Step } from '../types.ts';
import { findClashes } from './clashes.ts';

const oven = (id: string, minutes: number, temperature = 160) =>
  timer(id, minutes, { equipment: 'small-oven', setting: { mode: 'fan', temperature } });
const hold = (minutes: number, maxMinutes: number): Step => ({
  id: 'rest',
  text: 'rest',
  kind: 'hold',
  minutes,
  maxMinutes,
});

describe('a busy oven', () => {
  test('a busy oven moves a dish earlier, and a hold after it takes up the gap', () => {
    const timeline = served([
      recipe('a', [oven('bake', 20)]),
      recipe('b', [oven('roast', 30), timer('glaze', 5), hold(10, 60)]),
    ]);
    // Without the clash, b would roast from 11:15 to 11:45, over the end of a's 11:40 start.
    expect(times(timeline)).toEqual({
      'b/roast': ['11:10:00', '11:40:00'],
      'b/glaze': ['11:40:00', '11:45:00'],
      'b/rest': ['11:45:00', '12:00:00'],
      'a/bake': ['11:40:00', '12:00:00'],
    });
    expect(findClashes(timeline.steps, kitchen)).toEqual([]);
  });

  test('a hold stretches no further than it can, and the rest of the gap is reported', () => {
    const timeline = served([
      recipe('a', [oven('bake', 20)]),
      recipe('b', [oven('roast', 30), hold(10, 15)]),
    ]);
    expect(times(timeline)['b/rest']).toEqual(['11:45:00', '12:00:00']);
    expect(findClashes(timeline.steps, kitchen)).toMatchObject([
      { kind: 'gap', severity: 'clash', stepIds: ['b/roast'], minutes: 5 },
    ]);
  });
});

describe('what a gap cannot be closed with', () => {
  const busy = recipe('a', [oven('bake', 20)]);

  test('a hold stretches until its oven is wanted differently, and the rest is reported', () => {
    const wide = (id: string, minutes: number, temperature: number, more: Partial<Step> = {}) =>
      timer(id, minutes, { equipment: 'main-oven', setting: { temperature }, ...more });
    const prepare: Step = {
      id: 'prepare',
      text: 'prepare',
      kind: 'action',
      activeMinutes: 5,
      anchor: { to: 'serve', offsetMinutes: 40 },
    };
    const steps = [prepare, wide('keep', 5, 180, { kind: 'hold' })];
    const other = recipe('b', [
      wide('grill', 10, 230, { anchor: { to: 'serve', offsetMinutes: 20 } }),
    ]);
    const timeline = served([recipe('c', steps), other]);
    expect(times(timeline)).toMatchObject({
      'c/prepare': ['11:15:00', '11:20:00'],
      'b/grill': ['11:30:00', '11:40:00'],
      'c/keep': ['11:40:00', '12:00:00'],
    });
    expect(findClashes(timeline.steps, kitchen)).toMatchObject([
      { kind: 'gap', severity: 'warning', stepIds: ['c/prepare'], minutes: 20 },
    ]);
  });

  test('a hold does not start before everything it waits for', () => {
    const steps = [
      oven('roast', 30),
      timer('mash', 5, { after: [] }),
      { ...hold(10, 60), after: ['roast', 'mash'] },
    ];
    const found = times(served([busy, recipe('b', steps)]));
    expect(found['b/roast']).toEqual(['11:10:00', '11:40:00']);
    expect(found['b/mash']).toEqual(['11:45:00', '11:50:00']);
    expect(found['b/rest']).toEqual(['11:50:00', '12:00:00']);
  });

  test('a step pinned to serving is not moved', () => {
    const pinned = timer('glaze', 5, { anchor: { to: 'serve', offsetMinutes: 10 } });
    const found = times(served([busy, recipe('b', [oven('roast', 30), pinned, hold(5, 60)])]));
    expect(found['b/roast']).toEqual(['11:10:00', '11:40:00']);
    expect(found['b/glaze']).toEqual(['11:45:00', '11:50:00']);
  });
});

describe('sharing', () => {
  test('steps share an oven up to its shelves when they want the same of it', () => {
    const at = (id: string, temperature: number) =>
      recipe(id, [
        timer('bake', 20, { equipment: 'main-oven', setting: { mode: 'fan', temperature } }),
      ]);
    const same = served([at('a', 160), at('b', 160)]);
    expect(times(same)['a/bake']).toEqual(times(same)['b/bake']);
    expect(findClashes(same.steps, kitchen)).toEqual([]);

    const three = served([at('a', 160), at('b', 160), at('c', 160)]);
    expect(three.steps[0]?.end).toBe('2031-01-05T11:40:00+01:00');

    const different = served([at('a', 160), at('b', 200)]);
    expect(times(different)['a/bake']).toEqual(times(different)['b/bake']);
    expect(findClashes(different.steps, kitchen)).toMatchObject([
      { kind: 'equipment-setting', equipment: 'main-oven', stepIds: ['a/bake', 'b/bake'] },
    ]);
  });

  test('away from home, one oven stands in for the other', () => {
    const timeline = served([recipe('a', [oven('bake', 20)])], { kitchen: 'away' }, genericKitchen);
    expect(timeline.steps[0]?.equipment).toBe('main-oven');
    expect(findClashes(timeline.steps, genericKitchen)).toEqual([]);
  });

  test('a fifth probe has no number, and one is used again once its step is done', () => {
    const probed = (id: string, count: number, more: Partial<Step> = {}): Step => ({
      id,
      text: id,
      kind: 'probe',
      minutes: 30,
      probes: Array.from({ length: count }, (_, index) => ({
        place: `place ${index}`,
        target: 70,
        safeMinimum: 70,
      })),
      ...more,
    });
    const again = served([recipe('a', [probed('one', 4), probed('two', 1)])]);
    expect(again.steps[1]?.probes[0]?.number).toBe(1);
    const many = served([recipe('a', [probed('one', 3)]), recipe('b', [probed('one', 2)])]);
    expect(findClashes(many.steps, kitchen).map(({ kind }) => kind)).toEqual(['no-probe-free']);
  });
});
