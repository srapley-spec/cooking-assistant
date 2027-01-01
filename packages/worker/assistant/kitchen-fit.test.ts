/** Which steps of a new recipe are sent back for not saying what to use, or how to set it. */
import type { Recipe, Step } from '@cooking-assistant/core';
import { expect, test } from 'vitest';
import { recipe } from '../../../tests/fixtures/invent.ts';
import { kitchenGaps } from './kitchen-fit.ts';

const home = {
  isOurKitchen: true,
  equipment: [
    { id: 'example-oven', label: 'Example oven', modes: ['fan', 'grill'] },
    { id: 'example-hob', label: 'Example hob', alsoFor: ['ring'] },
  ],
};
const withStep = (step: Partial<Step>): Recipe =>
  recipe('bake', [{ id: 'one', text: 'Bake it.', kind: 'fixed', minutes: 20, ...step }]);
const gapsIn = (step: Partial<Step>, kitchen = home) =>
  kitchenGaps({ recipe: withStep(step), parts: [] }, kitchen);

test.each<[string, Partial<Step>, string]>([
  ['names nothing to bake in', {}, 'which of your equipment'],
  ['cooks after something else', { text: 'Cover, and gently simmer.' }, 'which of your equipment'],
  [
    'sets something that is not in the kitchen',
    { equipment: 'big-oven', setting: { mode: 'fan', temperature: 180 } },
    'which of your equipment',
  ],
  [
    'gives a temperature and no mode',
    { equipment: 'example-oven', setting: { temperature: 180 } },
    'which setting to use on the example oven',
  ],
  [
    'uses a mode the oven does not have',
    { equipment: 'example-oven', setting: { mode: 'steam', temperature: 180 } },
    'which setting to use on the example oven',
  ],
  [
    'heats the oven without saying how hot',
    { text: 'Heat the oven.', kind: 'action', equipment: 'example-oven', setting: { mode: 'fan' } },
    'how hot',
  ],
])('a step that %s is pointed out', (_, step, said) => {
  const { better, flags } = gapsIn(step);
  expect(better.map(({ path }) => path)).toEqual(['recipe/steps/0']);
  expect(flags).toEqual([{ path: 'steps/0', text: expect.stringContaining(said) as string }]);
});

test.each<[string, Partial<Step>]>([
  ['says all of it', { equipment: 'example-oven', setting: { mode: 'Fan', temperature: 180 } }],
  ['is on the hob, which has no modes', { text: 'Fry it.', equipment: 'ring' }],
  ['uses a pan that is not on the list', { text: 'Fry it.', equipment: 'small-pan' }],
  ['cooks nothing', { text: 'Leave the dough to rise.' }],
  ['turns the heat off', { text: 'Turn off the heat and take the tin out of the oven.' }],
  ['comes before cooking', { text: 'Leave it out of the fridge before you roast it.' }],
  ['waits for something else', { text: 'Rest the joint while the vegetables cook.' }],
  ['only mentions the oven', { text: 'Take the tin out of the oven.', kind: 'action' }],
])('a step that %s is left alone', (_, step) => {
  expect(gapsIn(step)).toEqual({ better: [], flags: [] });
});

test('a part is checked too, and its flag leads to it', () => {
  const content = { recipe: recipe('dish', []), parts: [withStep({})] };
  const { better, flags } = kitchenGaps(content, home);
  expect([better[0]?.path, flags[0]?.path]).toEqual(['parts/0/steps/0', 'parts/0/steps/0']);
});

test('an ordinary kitchen holds nobody to anything', () => {
  expect(gapsIn({}, { ...home, isOurKitchen: false }).flags).toEqual([]);
});
