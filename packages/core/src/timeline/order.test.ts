import { describe, expect, test } from 'vitest';
import { kitchen } from '../../../../tests/fixtures/index.ts';
import { recipe, served, serving, timer, times } from '../../../../tests/fixtures/invent.ts';
import type { ExtraRow, Step } from '../types.ts';

const options = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' },
];

describe('order', () => {
  test('a step follows the one kept before it when the one between is left out', () => {
    const choices = [{ id: 'x', label: 'X', options }];
    const steps = [timer('one', 10), timer('two', 10, { when: { x: 'b' } }), timer('three', 10)];
    const dish = recipe('d', steps, { choices });
    expect(times(served([dish], { choices: { d: { x: 'a' } } }))).toEqual({
      'd/one': ['11:40:00', '11:50:00'],
      'd/three': ['11:50:00', '12:00:00'],
    });
  });

  test('steps that wait for nothing run side by side', () => {
    const dish = recipe('d', [timer('one', 10), timer('two', 20, { after: [] })]);
    expect(times(served([dish]))).toEqual({
      'd/two': ['11:40:00', '12:00:00'],
      'd/one': ['11:50:00', '12:00:00'],
    });
  });

  test('an option that comes after a shared step does not make it wait for itself', () => {
    const steps = [
      timer('early', 10, { when: { x: 'a' } }),
      timer('shared', 10),
      timer('late', 10, { when: { x: 'b' } }),
    ];
    const dish = recipe('d', steps, { choices: [{ id: 'x', label: 'X', split: true, options }] });
    expect(times(served([dish], { choices: { d: { x: { a: 3, b: 3 } } } }))).toEqual({
      'd/early': ['11:30:00', '11:40:00'],
      'd/shared': ['11:40:00', '11:50:00'],
      'd/late': ['11:50:00', '12:00:00'],
    });
  });

  test('an option pinned to serving does not hold up what waits for the other', () => {
    const steps = [
      timer('one', 10, { when: { x: 'a' }, after: [] }),
      timer('two', 10, { when: { x: 'b' }, after: [], anchor: { to: 'serve' } }),
      timer('dress', 5, { after: ['one'] }),
    ];
    const dish = recipe('d', steps, { choices: [{ id: 'x', label: 'X', split: true, options }] });
    expect(times(served([dish], { choices: { d: { x: { a: 3, b: 3 } } } }))).toEqual({
      'd/one': ['11:45:00', '11:55:00'],
      'd/two': ['11:50:00', '12:00:00'],
      'd/dress': ['11:55:00', '12:00:00'],
    });
  });

  test('a circle is refused, naming the steps in it', () => {
    const dish = recipe('d', [timer('one', 10, { after: ['two'] }), timer('two', 10)]);
    expect(serving([dish])).toMatchObject({
      ok: false,
      errors: [{ path: 'd/one' }, { path: 'd/two' }],
    });
  });
});

describe('batches and parts', () => {
  test('batches run one after another, inside one dish and on the clock', () => {
    const steps = [
      timer('heat', 5, { repeat: { times: 2, with: ['bake'] } }),
      timer('bake', { min: 10, max: 15 }),
      timer('cool', 5),
    ];
    const timeline = served([recipe('d', steps)]);
    expect(times(timeline)).toEqual({
      'd/heat.1': ['11:20:00', '11:25:00'],
      'd/bake.1': ['11:25:00', '11:37:30'],
      'd/heat.2': ['11:37:30', '11:42:30'],
      'd/bake.2': ['11:42:30', '11:55:00'],
      'd/cool': ['11:55:00', '12:00:00'],
    });
    expect(timeline.steps[0]?.batch).toEqual({ number: 1, of: 2, label: 'Batch' });
  });

  test('a batch waits for the one before, even when its first step names what it follows', () => {
    const steps = [
      timer('mix', 5),
      timer('fill', 5, { after: ['mix'], repeat: { times: 2, with: ['fry'] } }),
      timer('fry', 10),
    ];
    const found = times(served([recipe('d', steps)]));
    expect(found['d/fry.1']).toEqual(['11:35:00', '11:45:00']);
    expect(found['d/fill.2']).toEqual(['11:45:00', '11:50:00']);
    expect(found['d/mix']).toEqual(['11:25:00', '11:30:00']);
  });

  test('a part used by two dishes appears in both, under different ids', () => {
    const part = recipe('part', [timer('mix', 5)]);
    const dish = (id: string) =>
      recipe(id, [timer('cook', 10, { after: ['part/mix'] })], { parts: [{ recipe: 'part' }] });
    const { steps } = served([dish('d1'), dish('d2')], {}, kitchen, [part]);
    expect(steps.map(({ id }) => id).sort()).toEqual([
      'd1/cook',
      'd1/part/mix',
      'd2/cook',
      'd2/part/mix',
    ]);
  });
});

describe('beforehand', () => {
  const ahead: Step['anchor'] = { to: 'day-before' };
  const atServe: Step['anchor'] = { to: 'serve' };

  test('an anchor carries on until the next one, and what those steps wait for goes too', () => {
    const part = recipe('part', [timer('mix', 5)]);
    const dish = recipe(
      'd',
      [
        timer('soak', 5, { anchor: ahead, after: ['part/mix'] }),
        timer('chill', 60),
        timer('finish', 5, { anchor: atServe }),
      ],
      { parts: [{ recipe: 'part' }] },
    );
    const extraRows: ExtraRow[] = [{ id: 'shop', text: 'Shop', anchor: { to: 'morning' } }];
    const { steps, prep } = served([dish], { extraRows }, kitchen, [part]);
    expect(steps.map(({ id }) => id)).toEqual(['d/finish']);
    expect(prep.map(({ id, when }) => [id, when])).toEqual([
      ['d/part/mix', 'day-before'],
      ['d/soak', 'day-before'],
      ['d/chill', 'day-before'],
      ['extra/shop', 'morning'],
    ]);
  });

  test('a step done beforehand cannot wait for one done at serving', () => {
    const dish = recipe('d', [
      timer('last', 5, { anchor: atServe }),
      timer('first', 5, { anchor: ahead }),
    ]);
    expect(serving([dish])).toMatchObject({ ok: false, errors: [{ path: 'd/last' }] });
  });
});
