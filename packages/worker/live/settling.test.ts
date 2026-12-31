/** What a probe says after a person moves it, and food left with no probe in one of its parts. */
import type { LiveStep } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { at, cooking, food, probe } from '../test/cooking.ts';
import { hasSettled } from './settling.ts';

const BIRD = probe(1, 'Bird', 95);
const BEEF = probe(2, 'Beef', 38);
const inBeef = { stepId: 'beef', label: 'Beef' };

test('a probe lifted from hot food into cold counts only once it has stopped falling', () => {
  const cook = cooking(food('bird', [0, 90], BIRD), food('beef', [0, 90], BEEF));
  cook.send({ 1: 85, 2: 8 });
  cook.move(1, inBeef);
  // Left in the bird for two minutes, then falling slowly past what the beef is to reach.
  for (const value of [85, 85.5, 81, 64, 52, 45, 41, 37, 30, 24, 19, 15, 12.5, 10.5]) {
    cook.send({ 1: value });
    expect(cook.isReady('beef')).toBe(false);
    expect(cook.says(1)).toMatchObject({ value: null, forecast: null, settling: { value } });
  }
  cook.send({ 1: 9.8 });
  expect(cook.says(1)).toMatchObject({ value: 9.8 });
  expect(cook.says(1)?.settling).toBeUndefined();
  cook.send({ 1: 38 });
  expect(cook.isReady('beef')).toBe(true);
});

test('what the house sends after a temperature is typed in still has to settle', () => {
  const cook = cooking(food('bird', [0, 90], BIRD), food('beef', [0, 90], BEEF));
  cook.send({ 1: 85, 2: 8 });
  cook.move(1, inBeef);
  cook.wait(0.2);
  cook.type(1, 9);
  cook.send({ 1: 81 });
  cook.send({ 1: 64 });
  expect(cook.isReady('beef')).toBe(false);
  expect(cook.says(1)).toMatchObject({ value: 9 });
});

test('a temperature typed in that agrees with the probe shows that it has settled', () => {
  const cook = cooking(food('bird', [0, 90], BIRD), food('beef', [0, 90], BEEF));
  cook.send({ 1: 45, 2: 40 });
  cook.move(1, { stepId: 'beef', label: 'Beef' });
  cook.send({ 1: 41 });
  cook.type(1, 40);
  expect(cook.says(1)?.settling).toBeUndefined();
  expect(cook.isReady('beef')).toBe(true);
});

test.each([
  ['nothing sent', [], false],
  ['sent once', [[0, 20]], false],
  [
    'steady for less than a minute',
    [
      [0, 20],
      [0.5, 20],
    ],
    false,
  ],
  [
    'steady for a minute',
    [
      [0, 20],
      [1, 20],
    ],
    true,
  ],
  [
    'falling',
    [
      [0, 55],
      [1, 50],
    ],
    false,
  ],
  [
    'hot and never seen to fall',
    [
      [0, 85],
      [5, 86],
    ],
    false,
  ],
  [
    'hot, fallen and steady',
    [
      [0, 85],
      [2, 20],
      [3, 19.5],
    ],
    true,
  ],
])('settled or not: %s', (_, sent, settled) => {
  const points = sent.map(([minute = 0, value = 0]) => ({ at: at(minute), value }));
  expect(hasSettled(points, 60)).toBe(settled);
});

test('a probe wanted for something later goes on counting where it is now', () => {
  const cook = cooking(food('beef', [0, 30], BEEF), food('late', [60, 90], probe(3, 'Late', 30)));
  cook.send({ 2: 20 });
  cook.move(2, { stepId: 'late', label: 'Late' });
  expect(cook.probesIn('beef')).toEqual([2]);
  cook.send({ 2: 30 });
  expect(cook.says(2)).toMatchObject({ label: 'Beef', value: 30 });
  cook.send({ 2: 38 });
  expect(cook.isReady('beef')).toBe(true);
  // Once that has begun, what the probe says of the beef does not count for it.
  cook.wait(60);
  cook.send({ 2: 55 });
  expect(cook.isReady('late')).toBe(false);
});

const BREAST = probe(1, 'Breast', 70);
const THIGH = probe(2, 'Thigh', 75);
const inThigh = { stepId: 'whole', label: 'Thigh' };
const whole = { ...food('whole', [0, 90], BREAST, THIGH), allProbes: true };
const other = food('other', [0, 90], probe(3, 'Other', 95));

test.each([
  ['taken out', null],
  ['put in something else', { stepId: 'other', label: 'Leg', target: 95, food: null }],
])('a part whose probe is %s is not ready because the others are', (_, place) => {
  const cook = cooking(whole, other);
  cook.send({ 1: 71, 2: 60 });
  cook.move(2, place);
  cook.send({ 1: 72 });
  expect(cook.isReady('whole')).toBe(false);
  expect(cook.step('whole')?.places).toContainEqual({ label: 'Thigh', target: 75, emptied: true });
  const [check] = cook.checks().filter(({ stepIds }) => stepIds.includes('whole'));
  expect(check).toMatchObject({ at: at(1) });
  expect(check?.text).toContain('Thigh: it should reach 75 degrees.');
  expect(check?.text).not.toContain('Breast');
  // With a probe there again, that decides.
  cook.move(4, inThigh);
  cook.send({ 1: 73, 4: 66 });
  cook.send({ 1: 73, 4: 67 });
  expect(cook.isReady('whole')).toBe(false);
  cook.send({ 1: 73, 4: 75 });
  expect(cook.isReady('whole')).toBe(true);
});

test('while another part is still cooking, both are to be checked at the planned end', () => {
  const cook = cooking(whole);
  cook.send({ 1: 40, 2: 40 });
  cook.move(2, null);
  const [check] = cook.checks();
  expect(check?.text).toContain('Breast');
  expect(check?.text).toContain('Thigh');
  expect(check).toMatchObject({ at: at(90) });
});

test('a part the plan never had a probe for does not keep food waiting', () => {
  const places = [...(whole.places ?? [])];
  const cook = cooking({ ...whole, places, probes: [BREAST] });
  cook.send({ 1: 71 });
  expect(cook.isReady('whole')).toBe(true);
});

test('a probe the plan hands from hot food to cold settles in the second before it counts', () => {
  const next = food('beef', [60, 120], probe(1, 'Beef', 38));
  const cook = cooking(food('bird', [0, 60], probe(1, 'Bird', 70)), next);
  for (const value of [9, 9, 30, 71]) cook.send({ 1: value });
  expect(cook.isReady('bird')).toBe(true);
  cook.wait(57);
  // Still in the bird as the beef goes in, and then on its way down.
  for (const value of [72, 71, 60, 45, 36, 25, 16, 11]) {
    cook.send({ 1: value });
    expect(cook.isReady('beef')).toBe(false);
  }
  cook.send({ 1: 10.5 });
  expect(cook.says(1)).toMatchObject({ label: 'Beef', value: 10.5 });
  cook.send({ 1: 38 });
  expect(cook.isReady('beef')).toBe(true);
});

test('a probe the plan uses only once counts from the first thing it says', () => {
  const cook = cooking(food('beef', [0, 60], BEEF));
  cook.send({ 2: 38 });
  expect(cook.isReady('beef')).toBe(true);
});

test('food that was skipped never had the probe, so that goes on counting where it was', () => {
  const next = food('beef', [20, 120], probe(1, 'Beef', 38));
  const cook = cooking(food('bird', [0, 60], probe(1, 'Bird', 70)), next);
  for (const value of [9, 9]) cook.send({ 1: value });
  cook.wait(20);
  cook.skip('beef');
  cook.send({ 1: 70 });
  expect(cook.isReady('bird')).toBe(true);
});

test('a temperature typed in long after the probe last said anything does not vouch for it', () => {
  const cook = cooking(food('bird', [0, 90], BIRD), food('beef', [0, 90], BEEF));
  cook.move(1, inBeef);
  cook.send({ 1: 30 });
  cook.wait(20);
  cook.type(1, 30);
  expect(cook.says(1)?.settling).toBeDefined();
});

test('the first food to have a probe needs no settling, even when first heard of hot', () => {
  const next = food('beef', [60, 120], probe(1, 'Beef', 38));
  const cook = cooking(food('bird', [0, 60], probe(1, 'Bird', 70)), next);
  cook.send({ 1: 73 });
  expect(cook.isReady('bird')).toBe(true);
});

test('food that runs late keeps its probe when the next thing begins by the clock', () => {
  const next = food('beef', [20, 120], probe(1, 'Beef', 38));
  const cook = cooking(food('bird', [0, 20], probe(1, 'Bird', 70)), next);
  cook.send({ 1: 30 });
  cook.wait(20);
  cook.send({ 1: 60 });
  cook.send({ 1: 65 });
  expect(cook.says(1)).toMatchObject({ label: 'Bird', value: 65 });
  expect(cook.isReady('beef')).toBe(false);
  cook.send({ 1: 70 });
  expect(cook.isReady('bird')).toBe(true);
  for (const value of [71, 40, 15, 9]) {
    cook.send({ 1: value });
    expect(cook.isReady('beef')).toBe(false);
  }
  cook.send({ 1: 9 });
  expect(cook.says(1)).toMatchObject({ label: 'Beef', value: 9 });
});

test('a meal that joins prep already going on settles its probes as any other does', () => {
  const chop: LiveStep = { ...food('chop', [0, 5]), kind: 'action' };
  const cook = cooking(chop);
  cook.join(
    food('bird', [0, 50], probe(1, 'Bird', 70)),
    food('beef', [60, 140], probe(1, 'Beef', 38)),
  );
  cook.send({ 1: 72 });
  expect(cook.isReady('bird')).toBe(true);
  cook.wait(60);
  cook.send({ 1: 72 });
  cook.send({ 1: 72 });
  expect(cook.isReady('beef')).toBe(false);
});
