import { describe, expect, test } from 'vitest';
import genericKitchen from '../generic-kitchen.ts';
import { cookTimes } from './cook-times.ts';
import type { LiveStep, Mark, Marks } from './types.ts';

const NOW = '2027-01-03T12:00:00.000Z';
const FOOD = 'example-whole-joint';

const step = (id: string, over: Partial<LiveStep> = {}): LiveStep => ({
  ...{ id, recipeId: 'example', text: id, kind: 'fixed', changed: false },
  ...{ start: NOW, end: NOW },
  ...over,
});
const sear = step('sear', { sears: [FOOD] });
const load = step('load', { after: ['sear'] });
const roast = step('roast', { after: ['load'], foods: [FOOD] });

function warnings(steps: LiveStep[], given: Record<string, Mark>) {
  const marks: Marks = Object.fromEntries(
    Object.entries(given).map(([id, mark]) => [id, { mark, at: NOW, by: 'shared' }]),
  );
  const planned = Object.fromEntries(steps.map(({ id, start, end }) => [id, { start, end }]));
  const cook = { steps, marks, planned, kitchen: genericKitchen };
  return cookTimes(cook, () => [], NOW).problems.filter(({ kind }) => kind === 'not-seared');
}

describe('skipping the step that sears a food', () => {
  test('is a problem for a later step that relies on it, and says what to do', () => {
    const [found, ...others] = warnings([sear, load, roast], { sear: 'skipped' });
    expect(others).toEqual([]);
    expect(found).toMatchObject({ severity: 'clash', stepIds: ['sear', 'roast'] });
    expect(found?.message).toContain(
      '“sear” was skipped, and the food in “roast” is only safe to eat',
    );
  });

  test.each<[string, Record<string, Mark>]>([
    ['the steps between are skipped too', { sear: 'skipped', load: 'skipped' }],
    ['the food is already cooked', { sear: 'skipped', load: 'done', roast: 'done' }],
  ])('is still a problem when %s', (_, marks) => {
    expect(warnings([sear, load, roast], marks)).toHaveLength(1);
  });

  test.each<[string, Record<string, Mark>]>([
    ['it was done after all', { sear: 'done' }],
    ['nobody has marked it', {}],
    ['the cooking is skipped as well', { sear: 'skipped', roast: 'skipped' }],
  ])('is no problem when %s', (_, marks) => {
    expect(warnings([sear, load, roast], marks)).toEqual([]);
  });

  test.each<[string, LiveStep]>([
    ['another food', { ...roast, foods: ['example-bird'] }],
    ['something that does not wait for it', { ...roast, after: [] }],
  ])('is no problem for %s', (_, other) => {
    expect(warnings([sear, load, other], { sear: 'skipped' })).toEqual([]);
  });
});

describe('batches, one after another', () => {
  // As the planner lays them out: each batch waits for the one before.
  const batches = (chain: LiveStep[]) =>
    chain.map((one, index) => ({
      ...one,
      after: chain
        .slice(0, index)
        .slice(-1)
        .map(({ id }) => id),
    }));
  const [sear1, sear2] = [1, 2].map((number) => ({ ...sear, id: `sear.${number}` })) as [
    LiveStep,
    LiveStep,
  ];
  const [roast1, roast2] = [1, 2].map((number) => ({ ...roast, id: `roast.${number}` })) as [
    LiveStep,
    LiveStep,
  ];
  const found = (chain: LiveStep[], marks: Record<string, Mark>) =>
    warnings(batches(chain), marks).map(({ stepIds }) => stepIds);
  const each = [sear1, roast1, sear2, roast2];

  test('a batch that was seared does not rely on the one before', () => {
    expect(found(each, { 'sear.1': 'skipped' })).toEqual([['sear.1', 'roast.1']]);
    expect(found(each, { 'sear.2': 'skipped' })).toEqual([['sear.2', 'roast.2']]);
    expect(found(each, { 'sear.1': 'skipped', 'roast.1': 'skipped' })).toEqual([]);
  });

  test('a batch that was not seared either is a problem too', () => {
    const both = { 'sear.1': 'skipped', 'sear.2': 'skipped' } as const;
    expect(found(each, both)).toEqual([
      ['sear.1', 'roast.1', 'roast.2'],
      ['sear.2', 'roast.2'],
    ]);
  });

  test('searing another food makes no difference', () => {
    const other = { ...sear2, sears: ['example-bird'] };
    const marks = { 'sear.1': 'skipped' } as const;
    expect(found([sear1, roast1, other, roast2], marks)).toEqual([
      ['sear.1', 'roast.1', 'roast.2'],
    ]);
  });

  test('searing one food again does nothing for another seared with it', () => {
    const both = { ...sear1, sears: [FOOD, 'example-bird'] };
    const bird = { ...roast2, foods: ['example-bird'] };
    const marks = { 'sear.1': 'skipped' } as const;
    expect(found([both, roast1, sear2, bird], marks)).toEqual([['sear.1', 'roast.1', 'roast.2']]);
    const mixed = { ...roast2, foods: both.sears };
    expect(found([both, mixed], marks)).toEqual([['sear.1', 'roast.2']]);
  });

  test('pieces seared one by one and then cooked together all have to be seared', () => {
    const together = [sear1, sear2, roast];
    expect(found(together, { 'sear.1': 'skipped' })).toEqual([['sear.1', 'roast']]);
  });
});
