/** What the assistant is told about the kitchen at home when it writes, reads or changes a recipe. */
import { env } from 'cloudflare:workers';
import { validateKitchen, type Draft, type Kitchen } from '@cooking-assistant/core';
import { beforeEach, expect, test, vi } from 'vitest';
import { recipeIds, recipes } from '../../../tests/fixtures/index.ts';
import homeKitchen from '../config/home-kitchen.json';
import { scriptedModel, toldTo } from '../test/model.ts';
import { privateClient, type PrivateClient } from '../test/private.ts';
import { PROMPTS } from './prompts/index.ts';
import { runJob } from './run.ts';

const MODEL = 'Invented 9000X';
const NOTES = 'Invented: cooks meat faster than recipes say.';
const kitchen: Kitchen = {
  v: 1,
  probes: 1,
  equipment: [
    { id: 'example-oven', label: 'Example oven', model: MODEL, modes: ['fan'], notes: NOTES },
  ],
};

let client: PrivateClient;
beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  client = await privateClient();
});

const written = { ...recipes[recipeIds.soup], id: 'new-soup', name: 'New soup' };
const recipe = { ...written, contains: [], diet: ['vegetarian'] };
const newRecipe = { recipe, parts: [], flags: [] };
type Request = Parameters<typeof runJob>[2];
const jobs: [[Request, object], ...[Request, object][]] = [
  [
    { job: 'invent', text: 'A soup.', context: {} },
    { ...newRecipe, foodsUsed: [] },
  ],
  [{ job: 'capture', text: 'Leek soup.', context: {} }, newRecipe],
  [
    { job: 'change-recipe', text: 'For our kitchen.', context: { recipe: recipeIds.soup } },
    { changes: [], answer: 'Nothing to change.' },
  ],
  [
    { job: 'ideas', text: 'Soup?', context: {} },
    { answer: 'Not today.', ideas: [] },
  ],
];
async function told([request, answer]: (typeof jobs)[number]) {
  const model = scriptedModel(answer);
  await runJob(env, model, request, 'sam');
  return { facts: toldTo(model).facts, input: model.asked[0]?.input ?? '' };
}
const saveList = (list: Kitchen) =>
  client.get('PUT', '/private/kitchen', { revision: 0, kitchen: list });

test.each(jobs)(
  '$job knows the equipment at home and how it behaves, never its model',
  async (...job) => {
    await saveList(kitchen);
    const { facts, input } = await told(job);
    expect(facts).toMatchObject({
      isOurKitchen: true,
      probes: 1,
      equipment: [{ id: 'example-oven', label: 'Example oven', modes: ['fan'], notes: NOTES }],
    });
    expect(input).not.toContain(MODEL);
  },
);

test.each(jobs)(
  '$job knows the list in the repository until somebody changes it',
  async (...job) => {
    const { facts } = await told(job);
    expect(facts).toMatchObject({ isOurKitchen: true, equipment: homeKitchen.equipment });
  },
);

test('a list somebody emptied is an ordinary kitchen, never no kitchen', async () => {
  await saveList({ ...kitchen, equipment: [] });
  const [job] = jobs;
  const { facts } = await told(job);
  expect(facts).toMatchObject({ isOurKitchen: false });
  expect(JSON.stringify(facts['equipment'])).toContain('main-oven');
});

test('a recipe read from a source points out meat that nothing checks', async () => {
  const model = scriptedModel({ ...newRecipe, foodsUsed: ['example-bird'] });
  const { draft } = await runJob(env, model, { job: 'capture', text: 'Pie.', context: {} }, 'sam');
  const { flags } = await client.get<Draft>('GET', `/drafts/${draft?.id}`);
  expect(flags.map(({ text }) => text).join()).toContain('no step checks the temperature');
});

test('the list in the repository is a kitchen the app can use', () => {
  expect(validateKitchen(homeKitchen).errors).toEqual([]);
});

test('every job that writes a recipe is told that a fast oven changes no safe temperature', () => {
  for (const job of ['invent', 'capture', 'change-recipe'] as const) {
    expect(PROMPTS[job]).toContain('A faster oven never changes a `target`');
    expect(PROMPTS[job]).toContain('Never shorten the time of a step that cooks meat');
    expect(PROMPTS[job]).toContain('Never copy its `notes`');
  }
});

const bakedIn = (setting: object) => ({
  ...newRecipe,
  foodsUsed: [],
  recipe: {
    ...recipe,
    steps: [
      {
        ...{ id: 'bake', text: 'Bake it.', kind: 'fixed', minutes: 20 },
        ...{ equipment: 'main-oven', setting },
      },
    ],
  },
});
const noMode = bakedIn({ temperature: 180 });
const draftFrom = async (job: 'invent' | 'capture', ...answers: unknown[]) => {
  const model = scriptedModel(...answers);
  const { draft } = await runJob(env, model, { job, text: 'A bake.', context: {} }, 'sam');
  return { model, draft: await client.get<Draft>('GET', `/drafts/${draft?.id}`) };
};
const said = ({ flags }: Draft) => flags.map(({ text }) => text).join();
const NO_MODE = 'which setting to use on the main oven';

test.each(['invent', 'capture'] as const)(
  '%s is asked once more when an oven step leaves out the mode',
  async (job) => {
    const fitted = bakedIn({ mode: 'fan', temperature: 160 });
    const { model, draft } = await draftFrom(job, noMode, fitted);
    expect(toldTo(model, 1).lastAnswerWasRefusedBecause).toEqual([
      { path: 'recipe/steps/0', message: expect.stringContaining('fan') as string },
    ]);
    expect(toldTo(model, 1).lastAnswer).toMatchObject({ recipe: noMode.recipe });
    expect(draft.recipe.steps[0]?.setting).toEqual({ mode: 'fan', temperature: 160 });
    expect(said(draft)).not.toContain(NO_MODE);
  },
);

test.each<[string, unknown]>([
  ['says the same again', noMode],
  ['is no recipe at all', { nothing: true }],
  ['never comes', new Error('no answer')],
])('the recipe is kept and marked when the second answer %s', async (_, second) => {
  const { model, draft } = await draftFrom('invent', noMode, second);
  expect(model.asked).toHaveLength(2);
  expect(draft.recipe.steps[0]?.setting).toEqual({ temperature: 180 });
  expect(said(draft)).toContain(NO_MODE);
});
