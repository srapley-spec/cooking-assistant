import type { CookState } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import cooling from '../../../../tests/contracts/i2/states/food-cooling.json' with { type: 'json' };
import late from '../../../../tests/contracts/i2/states/late.json' with { type: 'json' };
import { toProbeTile } from './probe-view.ts';
import { coolingText, toWarnings } from './warnings-view.ts';

const cool = cooling as CookState;
const behind = late as CookState;

test('a late meal says by how much, and offers to move by that', () => {
  const warnings = toWarnings(behind);
  expect(warnings.behind).toEqual({ minutes: 4, text: 'The meal is 4 minutes behind.' });
  expect(warnings).toMatchObject({ cooling: [], broken: [], noLimit: null });
});

test('a probe that may be out is said after the danger and its time', () => {
  const [probe] = cool.probes;
  if (!probe?.holdSafety) throw new Error('no probe');
  const holdSafety = { ...probe.holdSafety, note: 'The probe may be out' };
  expect(coolingText({ ...probe, holdSafety })).toMatch(
    /, since \d\d:22\. The probe may be out\.$/,
  );
});

test('a meal that could be eaten sooner says so, and offers to move by that', () => {
  const early = { minutes: 20, text: 'Running early. You could eat 20 minutes sooner.' };
  expect(toWarnings({ ...cool, soonerMinutes: 20 }).early).toEqual(early);
  expect(toWarnings(cool).early).toBeNull();
});

test('food kept hot that cools too far is a food safety warning, there and on its tile', () => {
  const [probe] = cool.probes;
  if (!probe) throw new Error('no probe');
  const text = /49°C is below the 50°C that food kept hot must stay at, since \d\d:22\.$/;
  expect(toWarnings(cool).cooling).toEqual([expect.stringMatching(text)]);
  expect(toProbeTile(probe, cool)).toMatchObject({ unsafe: true });
  expect(toProbeTile(probe, cool).meaning).toMatch(text);
});

test('food that was never that hot gives no warning', () => {
  const probes = cool.probes.map((probe) => ({
    ...probe,
    holdSafety: { state: 'never-hot' as const },
  }));
  expect(toWarnings({ ...cool, probes }).cooling).toEqual([]);
});

test('with no lowest temperature set it says there will be no warning, only while food is held', () => {
  const rules = { ...cool.rules, hotHolding: null };
  expect(toWarnings({ ...cool, rules }).noLimit).toContain('Nobody has set');
  expect(toWarnings({ ...behind, rules }).noLimit).toBeNull();
});

test('what the cook has broken is said in the words it came with', () => {
  const problems: CookState['problems'] = [
    { kind: 'equipment-full', severity: 'clash', stepIds: ['a', 'b'], message: 'Two at once' },
  ];
  expect(toWarnings({ ...cool, problems }).broken).toEqual(['Two at once']);
});
