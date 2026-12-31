/** One probe that the plan has in several foods in turn: which has it, and what counts there. */
import type { LiveStep } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { cooking, food, probe } from '../test/cooking.ts';

const BEEF = probe(2, 'Beef', 38);
const inBeef = { stepId: 'beef', label: 'Beef' };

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
  cook.mark('beef', 'skipped');
  cook.send({ 1: 70 });
  expect(cook.isReady('bird')).toBe(true);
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

/** The bird is meant to be ready at minute 20, when the beef goes in. */
const inTurn = () =>
  cooking(
    food('bird', [0, 20], probe(1, 'Bird', 70)),
    food('beef', [20, 120], probe(1, 'Beef', 38)),
  );

test('a person can say the probe has gone on to the next food before the first was ready', () => {
  const cook = inTurn();
  cook.send({ 1: 60 });
  cook.wait(20);
  cook.send({ 1: 60 });
  cook.move(1, inBeef);
  expect(cook.probesIn('bird')).toEqual([]);
  for (const value of [60, 30, 12, 9]) cook.send({ 1: value });
  expect(cook.isReady('beef')).toBe(false);
  cook.send({ 1: 9 });
  expect(cook.says(1)).toMatchObject({ label: 'Beef', value: 9 });
  cook.send({ 1: 38 });
  expect(cook.isReady('beef')).toBe(true);
});

test('saying where a probe will go next changes nothing until that begins', () => {
  const cook = inTurn();
  cook.send({ 1: 30 });
  cook.move(1, inBeef);
  expect(cook.probesIn('bird')).toEqual([1]);
  cook.send({ 1: 70 });
  expect(cook.isReady('bird')).toBe(true);
});

test('a mark taken back gives the probe back, and what it says then is not about the next food', () => {
  const cook = inTurn();
  cook.send({ 1: 10 });
  cook.wait(20);
  cook.mark('bird', 'done');
  for (const value of [10, 10, 10]) cook.send({ 1: value });
  expect(cook.says(1)).toMatchObject({ label: 'Beef', value: 10 });
  cook.unmark('bird');
  cook.send({ 1: 50 });
  expect(cook.says(1)).toMatchObject({ label: 'Bird', value: 50 });
  expect(cook.isReady('beef')).toBe(false);
});
