import { describe, expect, test } from 'vitest';
import { recipe, served, serving, timer } from '../../../../tests/fixtures/invent.ts';
import type { Plan, Recipe, Step } from '../types.ts';

const chop = (more: Partial<Step> = {}): Step => ({
  ...{ id: 'chop', text: 'Chop', kind: 'action', after: [], ahead: 'day-before' },
  ...more,
});
const early = (dishes: Recipe[], ahead?: Plan['ahead']) => {
  const { prep, steps, canGetAhead } = served(dishes, ahead ? { ahead } : {});
  return {
    prep: prep.map(({ id, when }) => [id, when]),
    steps: steps.map(({ id }) => id),
    canGetAhead,
  };
};

describe('getting ahead', () => {
  const curry = recipe('curry', [
    chop(),
    chop({ id: 'grate', ahead: 'morning' }),
    timer('simmer', 20, { after: ['chop', 'grate'] }),
  ]);

  test('prep is timed with the cooking until the plan says otherwise', () => {
    expect(early([curry])).toEqual({
      prep: [],
      steps: ['curry/chop', 'curry/grate', 'curry/simmer'],
      canGetAhead: ['day-before', 'morning'],
    });
  });

  test('each step goes as early as the plan wants, and no earlier than it keeps', () => {
    expect(early([curry], 'day-before').prep).toEqual([
      ['curry/chop', 'day-before'],
      ['curry/grate', 'morning'],
    ]);
    const morning = early([curry], 'morning');
    expect(morning.prep.map(([, when]) => when)).toEqual(['morning', 'morning']);
    expect(morning.steps).toEqual(['curry/simmer']);
    // Still offered, so that it can be changed back.
    expect(morning.canGetAhead).toEqual(['day-before', 'morning']);
  });

  test('what an early step waits for keeps the time that gives it, whatever is chosen', () => {
    const marinate = timer('marinate', 600, {
      ...{ after: ['chop'], anchor: { to: 'day-before', only: true } },
    });
    for (const ahead of ['day-before', 'morning'] as const) {
      const lamb = recipe('lamb', [chop({ ahead }), marinate, timer('roast', 60)]);
      const asWritten = early([lamb]);
      expect(asWritten.prep).toEqual([
        ['lamb/chop', 'day-before'],
        ['lamb/marinate', 'day-before'],
      ]);
      // Nothing would move, so there is nothing to choose.
      expect(asWritten.canGetAhead).toBeUndefined();
      expect(early([lamb], 'morning')).toEqual(asWritten);
      expect(early([lamb], 'day-before')).toEqual(asWritten);
    }
  });

  test('a step goes no earlier than what it waits for, and stays if that stays', () => {
    const mix = chop({ id: 'mix', after: ['grate'] });
    const later = recipe('later', [chop({ id: 'grate', ahead: 'morning' }), mix, timer('cook', 5)]);
    expect(early([later], 'day-before').prep).toEqual([
      ['later/grate', 'morning'],
      ['later/mix', 'morning'],
    ]);
    const stays = recipe('stays', [timer('cook', 5), chop({ id: 'cut', after: ['cook'] })]);
    expect(early([stays], 'day-before')).toEqual({
      ...{ prep: [], steps: ['stays/cook', 'stays/cut'], canGetAhead: undefined },
    });
  });
});

test('an anchor for one step leaves the steps after it with the cooking', () => {
  const only = { to: 'day-before', only: true } as const;
  const beans = recipe('beans', [timer('soak', 600, { anchor: only }), timer('boil', 60)]);
  expect(serving([beans])).toMatchObject({ ok: true });
  expect(early([beans])).toMatchObject({
    prep: [['beans/soak', 'day-before']],
    steps: ['beans/boil'],
  });
});
