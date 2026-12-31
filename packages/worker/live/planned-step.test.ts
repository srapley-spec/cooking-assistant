import type { TimelineStep } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { liveStep } from './planned-step.ts';

const FOOD = 'example-whole-joint';
const step: TimelineStep = {
  ...{
    id: 'd/roast',
    recipeId: 'd',
    dishId: 'd',
    courseId: 'main',
    stepId: 'roast',
    text: 'Roast',
  },
  ...{ start: '2031-01-05T12:00:00Z', end: '2031-01-05T13:00:00Z', kind: 'probe', after: [] },
  ...{ minutes: { min: 60, max: 60, planned: 60 }, detail: [], options: [], probes: [] },
  ...{ allProbes: false, changed: false, certainty: 'confirmed', estimated: true },
};
const probe = { id: 'middle', place: 'Middle', target: 54, food: FOOD };

test('a step keeps the foods it measures, also when no probe was free for one', () => {
  const probes = [
    { ...probe, number: 1 },
    { ...probe, number: null },
    { id: 'bird', place: 'Bird', target: 70, food: 'example-bird', number: null },
  ];
  const kept = liveStep({ ...step, probes });
  expect(kept.foods).toEqual([FOOD, 'example-bird']);
  expect(kept.probes).toEqual([{ number: 1, label: 'Middle', target: 54 }]);
});

test('a probe keeps how long its food has to stay hot', () => {
  const hold = { minimum: 70, minutes: 2 };
  const kept = liveStep({ ...step, probes: [{ ...probe, number: 1, hold }] });
  expect(kept.probes).toEqual([{ number: 1, label: 'Middle', target: 54, hold }]);
});

test('a step keeps the foods it sears, and says nothing of foods when there are none', () => {
  expect(liveStep({ ...step, sears: [FOOD] }).sears).toEqual([FOOD]);
  expect(liveStep(step)).not.toHaveProperty('sears');
  expect(liveStep(step)).not.toHaveProperty('foods');
});

test('a step keeps which part of its dish it is about', () => {
  expect(liveStep({ ...step, topic: 'Rice' }).topic).toBe('Rice');
  expect(liveStep(step)).not.toHaveProperty('topic');
});
