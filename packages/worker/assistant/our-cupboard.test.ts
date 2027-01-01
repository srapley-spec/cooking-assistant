/** What the assistant is told is in the cupboard at home, whenever it says what to cook with. */
import { env } from 'cloudflare:workers';
import type { Cupboard, Recipe, SavedPlan } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { recipeIds, recipes } from '../../../tests/fixtures/index.ts';
import { addDraft } from '../store/drafts.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { scriptedModel, toldTo } from '../test/model.ts';
import { household } from '../test/private.ts';
import { PROMPTS } from './prompts/index.ts';
import { runJob, type AskedJob } from './run.ts';

const PATH = 'config/cupboard.json';
const step = 'example-roast/crisp';

let client: CookedClient;
beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  client = await cooking();
  const source = { text: 'Soup.', images: [] };
  draft = await addDraft(env, { recipe: soup, parts: [], flags: [], source, isExample: false });
});
afterEach(() => vi.useRealTimers());

let draft: string;
const soup = { ...recipes[recipeIds.soup], id: 'new-soup', name: 'New soup' } as Recipe;
const nothing = { changes: [], answer: 'Nothing to change.' };
/** Made when a test runs, because a plan has no id before that. */
const jobs: Record<string, () => [AskedJob, object]> = {
  ideas: () => [
    { job: 'ideas', text: 'Check the cupboard.', context: {} },
    { answer: 'Here.', ideas: [] },
  ],
  invent: () => [
    { job: 'invent', text: 'A soup.', context: {} },
    {
      recipe: { ...soup, contains: [], diet: ['vegetarian'] },
      ...{ parts: [], flags: [], foodsUsed: [] },
    },
  ],
  'change-recipe': () => [
    { job: 'change-recipe', text: 'No stock.', context: { recipe: recipeIds.soup } },
    nothing,
  ],
  'change-draft': () => [
    { job: 'change-draft', text: 'No stock.', context: { draft, recipe: soup, parts: [] } },
    nothing,
  ],
  adjust: () => [{ job: 'adjust', text: 'No stock.', context: { plan: client.plan } }, nothing],
  'ask-step': () => [
    { job: 'ask-step', text: 'No stock?', context: { plan: client.plan, step } },
    { answer: 'Use honey.' },
  ],
  'ask-step while cooking': () => [
    { job: 'ask-step', text: 'No stock?', context: { cook: client.cook, step } },
    { answer: 'Use honey.' },
  ],
};
const every = Object.keys(jobs);

async function told(name: string) {
  const [asked, answer] = jobs[name]?.() ?? [];
  if (!asked) throw new Error(`There is no job ${name}`);
  const model = scriptedModel(answer);
  await runJob(env, model, asked, 'sam');
  return toldTo(model).facts;
}

async function putCupboard(text: string | null) {
  await client.github.commitElsewhere({ [PATH]: text });
  await env.DB.prepare('DELETE FROM data_head').run();
}
const listOf = (...items: Cupboard['items']) =>
  putCupboard(JSON.stringify({ v: 1, checkedOn: '2031-01-02', items }));

test.each(every)('%s is told what was seen in the cupboard, and when', async (name) => {
  expect((await told(name))['cupboard']).toEqual({
    seenOn: '2031-01-02',
    things: [
      {
        ...{ name: 'Bouillon', alsoCalled: ['Stock'], brand: 'Example', pack: '500ml', count: 2 },
        ...{ dateOnLid: '2030-11', isDatePast: true },
      },
      { name: 'Honey', isDatePast: false },
    ],
  });
});

test.each(every)('%s is told nothing with no list, or one with a mistake', async (name) => {
  await putCupboard('{ "v": 1 }');
  expect(await told(name)).not.toHaveProperty('cupboard');
  await putCupboard(null);
  expect(await told(name)).not.toHaveProperty('cupboard');
});

test.each(every)('%s is not told of what somebody eating cannot have', async (name) => {
  await client.get('PUT', '/private/people', { revision: 0, household });
  await listOf(
    { name: 'Celery salt', kind: 'Spices' },
    { name: 'Example rub', kind: 'Spices', note: 'With celery.' },
    { name: 'Honey', kind: 'Sauces' },
  );
  expect(await told(name)).toMatchObject({ cupboard: { things: [{ name: 'Honey' }] } });
});

test.each(['adjust', 'ask-step', 'ask-step while cooking'])(
  '%s is told nothing of the cupboard at home for a meal cooked somewhere else',
  async (name) => {
    const at = `/plans/${client.plan}`;
    const { plan, revision } = await client.get<SavedPlan>('GET', at);
    await client.get('PUT', at, { revision, plan: { ...plan, kitchen: 'away' } });
    expect(await told(name)).not.toHaveProperty('cupboard');
  },
);

test.each(['ask-step', 'ask-step while cooking'])(
  '%s is told what somebody eating cannot have',
  async (name) => {
    await client.get('PUT', '/private/people', { revision: 0, household });
    expect(await told(name)).toMatchObject({ mustAvoid: ['celery'], mustSuit: ['vegetarian'] });
  },
);

test('what is written from the cupboard never says so in a recipe, which is public', () => {
  for (const job of ['invent', 'change-recipe', 'change-draft', 'adjust'] as const) {
    expect(PROMPTS[job]).toContain('`facts.cupboard`');
    expect(PROMPTS[job]).toContain('never say in a recipe');
  }
});
