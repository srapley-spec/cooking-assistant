import type { Kitchen, Recipe, Step } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { recipe } from '../../../../tests/fixtures/invent.ts';
import { neededFor, toEquipmentView } from './equipment-view.ts';

const kitchen: Kitchen = {
  v: 1,
  probes: 2,
  equipment: [
    { id: 'main-oven', label: 'Big oven', modes: ['fan'] },
    { id: 'saucepan', label: 'Saucepans' },
    { id: 'stand-mixer', label: 'Mixer' },
    { id: 'deep-tin', label: 'Yorkshire pudding tin' },
  ],
};
const oven = (id: string, temperature: number): Step => ({
  ...{ id, text: 'Bake.', kind: 'fixed', minutes: 10, equipment: 'main-oven' },
  setting: { mode: 'fan', temperature },
});
const needing = (equipment: string[], steps: Step[] = []): Recipe =>
  recipe('dish', steps, { equipment });
const shown = (one: Recipe, where: Kitchen | null = kitchen) =>
  toEquipmentView(neededFor([one]), where);

test('each piece is shown once, by the name on the list, with every way it is set', () => {
  const steps = [oven('a', 180), oven('b', 160), oven('c', 160)];
  expect(shown(needing(['main-oven'], steps))).toEqual({
    listed: ['Big oven: 180°C fan, then 160°C fan'],
    notListed: [],
    everyday: [],
  });
});

test('what is not on the list is shown apart, and everyday words are matched to it', () => {
  const words = ['large saucepan', 'six-hole Yorkshire pudding tin', 'hand mixer', 'loaf tin'];
  words.push('large mixing bowl', 'foil');
  expect(shown(needing(words))).toEqual({
    listed: ['Large saucepan', 'Six hole Yorkshire pudding tin'],
    notListed: ['Hand mixer', 'Loaf tin'],
    everyday: ['Large mixing bowl', 'Foil'],
  });
});

test('the plural is the same piece, and the longest name on the list wins', () => {
  const both: Kitchen = {
    ...kitchen,
    equipment: [...kitchen.equipment, { id: 'tin', label: 'Tins' }],
  };
  expect(shown(needing(['two medium saucepans'])).listed).toEqual(['Two medium saucepans']);
  expect(shown(needing(['deep-tin', 'tin']), both).listed).toEqual([
    'Yorkshire pudding tin',
    'Tins',
  ]);
});

test('the probes a step reads are needed too, once, and are on the list if there are any', () => {
  const probes = [{ place: 'breast' }, { place: 'thigh' }];
  const roast: Step = { ...oven('a', 180), kind: 'probe', probes };
  expect(shown(needing([], [roast])).listed).toContain('2 temperature probes');
  expect(shown(needing([], [roast]), { ...kitchen, probes: 0 }).notListed).toEqual([
    '2 temperature probes',
  ]);
  expect(shown(needing(['two temperature probes'], [roast])).listed).toHaveLength(2);
});

test('without a list to compare with, it is what the recipe says', () => {
  const everything = { listed: ['Main oven', 'Loaf tin'], notListed: [], everyday: [] };
  expect(shown(needing(['main-oven', 'loaf tin']), null)).toEqual(everything);
  expect(shown(needing(['main-oven', 'loaf tin']), { ...kitchen, equipment: [] })).toEqual(
    everything,
  );
});
