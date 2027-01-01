import type { OrderFailure, OvenBlock, OvenState } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { settingToSend, toOvenControls } from './oven-control.ts';

const SETTING = { mode: 'fan', temperature: 160 };
const CONTROL = {
  modes: ['fan', 'grill'],
  temperature: { min: 30, max: 250 },
  blocked: null,
  order: null,
};
const oven = (id: string, over: Partial<OvenState> = {}): OvenState => ({
  ...{ id, reported: null, expected: null, matches: null, control: CONTROL },
  ...over,
});
const ORDER = {
  ...{ id: 'o-1', at: '2027-01-03T12:06:00.000Z', do: 'set' as const },
  ...SETTING,
};
const only = (over: Partial<OvenState['control'] & object>) =>
  toOvenControls([oven('small-oven', { control: { ...CONTROL, ...over } })])['small-oven'];

test('an oven starts from what its step needs, and the other oven can do the same step', () => {
  const views = toOvenControls([oven('main-oven', { expected: SETTING }), oven('small-oven')]);
  const start = { mode: 'fan', temperature: '160' };
  expect(views['main-oven']).toMatchObject({ name: 'main oven', start });
  expect(views['small-oven']).toMatchObject({ start });
});

test('a mode the oven cannot be sent is left for the person to choose', () => {
  const expected = { mode: 'added steam', temperature: 160 };
  expect(toOvenControls([oven('main-oven', { expected })])['main-oven']?.start.mode).toBe('');
});

test('an oven the house cannot be told about has nothing to press', () => {
  const silent = oven('main-oven');
  delete silent.control;
  expect(toOvenControls([silent])).toEqual({});
});

test('an order says where it has got to', () => {
  expect(only({ order: { ...ORDER, status: 'sending' } })?.order?.text).toBe('Sending: 160°C fan');
  expect(only({ order: { ...ORDER, status: 'done' } })?.order?.text).toMatch(
    /^Set to 160°C fan from here at \d\d:06$/,
  );
});

test.each<[OrderFailure, RegExp]>([
  ['timeout', /has not confirmed that\. Go and check it/],
  ['refused', /did not accept/],
  ['not-collected', /Not sent/],
])('after %s it says what to do', (why, words) => {
  const flag = only({ order: { ...ORDER, status: 'failed', why } })?.order;
  expect(flag).toMatchObject({ tone: 'unconfirmed' });
  expect(flag?.text).toMatch(words);
});

test.each<[OvenBlock | null, boolean]>([
  [null, true],
  ['remote-off', true],
  ['busy', true],
  ['unreachable', false],
])('with %s, whether it can be stopped is %s', (blocked, canStop) => {
  expect(only({ blocked })).toMatchObject({ canStop });
});

test.each([
  ['160', 160],
  ['250', 250],
  ['251', null],
  ['29', null],
  ['160.5', null],
  ['', null],
])('%s typed in sends %s', (temperature, sent) => {
  const view = only({});
  if (!view) throw new Error('no control');
  expect(settingToSend(view, { mode: 'fan', temperature })?.temperature ?? null).toBe(sent);
  expect(settingToSend(view, { mode: '', temperature })).toBeNull();
});
