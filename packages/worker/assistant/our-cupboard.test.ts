/** What the assistant is told is in the cupboard at home, whenever it says what to cook with. */
import { env } from 'cloudflare:workers';
import type { Cupboard, Recipe, SavedPlan } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { recipeIds, recipes } from '../../../tests/fixtures/index.ts';
import { addToCupboard } from '../store/cupboard.ts';
import { addDraft } from '../store/drafts.ts';
import { keepFrozen } from '../store/freezer-kept.ts';
import { addFrozen, listFrozen } from '../store/freezer.ts';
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

test.each(['ask-step', 'ask-step while cooking', 'change-recipe', 'change-draft'])(
  '%s is told what somebody eating cannot have',
  async (name) => {
    await client.get('PUT', '/private/people', { revision: 0, household });
    expect(await told(name)).toMatchObject({ mustAvoid: ['celery'], mustSuit: ['vegetarian'] });
  },
);

const peas = {
  ...{ id: 'f1', name: 'Example peas', amount: { quantity: 500, unit: 'g' } },
  ...{ place: 'Top drawer', kind: 'vegetables', bestBefore: null, unsure: false },
  frozen: { from: '2030-10-01', to: '2030-10-01' },
};

test.each(every)('%s is told what is in the freezer, and not where it is kept', async (name) => {
  await addFrozen(env, [peas]);
  const { freezer } = await told(name);
  expect(freezer).toEqual([
    {
      ...{ name: 'Example peas', amount: { quantity: 500, unit: 'g' }, kind: 'vegetables' },
      ...{ frozen: peas.frozen, bestBefore: null, unsure: false },
    },
  ]);
});

test.each(every)('%s is told how much a meal is keeping, and not which meal', async (name) => {
  await addFrozen(env, [peas]);
  const share = { plan: client.plan, line: 'peas', quantity: 200, unit: 'g' };
  const [stored] = await listFrozen(env);
  await keepFrozen(env, { id: peas.id, revision: stored?.revision ?? 0 }, [share]);
  const date: unknown = expect.stringMatching(/^2031-01-0\d$/);
  const keptFor = [{ date, quantity: 200, unit: 'g' }];
  expect((await told(name)).freezer).toEqual([expect.objectContaining({ keptFor })]);
});

test.each(['ideas', 'invent', 'change-draft'])(
  '%s is not told a name that somebody wrote on a frozen thing',
  async (name) => {
    await client.get('PUT', '/private/people', { revision: 0, household });
    await addFrozen(env, [{ ...peas, name: 'Peas for Laura' }]);
    expect((await told(name)).freezer).toMatchObject([{ name: 'Peas for person-2' }]);
  },
);

test.each(['ideas', 'invent', 'change-draft'])(
  '%s is not told a name that somebody wrote on a thing in the cupboard',
  async (name) => {
    await client.get('PUT', '/private/people', { revision: 0, household });
    await listOf();
    await addToCupboard(env, 'rub', {
      ...{ name: 'Rub for Laura', alsoCalled: ['Laura rub'], kind: 'Spices' },
      ...{ brand: 'By Laura', pack: 'Jar from Laura', note: 'Laura made it.' },
    });
    const { cupboard } = (await told(name)) as { cupboard?: unknown };
    expect(cupboard).toMatchObject({ things: [{ name: 'Rub for person-2' }] });
    expect(JSON.stringify(cupboard)).not.toContain('Laura');
  },
);

test.each(every)('%s is told nothing of a freezer with nothing listed in it', async (name) => {
  expect(await told(name)).not.toHaveProperty('freezer');
});

test.each(['adjust', 'ask-step', 'ask-step while cooking'])(
  '%s is told nothing of the freezer at home for a meal cooked somewhere else',
  async (name) => {
    await addFrozen(env, [peas]);
    const at = `/plans/${client.plan}`;
    const { plan, revision } = await client.get<SavedPlan>('GET', at);
    await client.get('PUT', at, { revision, plan: { ...plan, kitchen: 'away' } });
    expect(await told(name)).not.toHaveProperty('freezer');
  },
);

test.each(every)('the words for %s say what the freezer list is', (name) => {
  const job = name.split(' ')[0] as keyof typeof PROMPTS;
  expect(PROMPTS[job]).toContain('`facts.freezer`');
});

test('a change to a draft is told the needs of whoever it was made for', async () => {
  await client.get('PUT', '/private/people', { revision: 0, household });
  const source = { text: 'Soup.', images: [] };
  const made = { recipe: soup, parts: [], flags: [], source, isExample: false };
  draft = await addDraft(env, { ...made, eating: { ids: ['ash'], others: 0 } });
  // Somebody else who usually eats here cannot have celery, and is not eating this.
  expect(await told('change-draft')).toMatchObject({ mustAvoid: [], mustSuit: [] });
});

test('what is written from the cupboard never says so in a recipe, which is public', () => {
  for (const job of ['invent', 'change-recipe', 'change-draft', 'adjust'] as const) {
    expect(PROMPTS[job]).toContain('`facts.cupboard`');
    expect(PROMPTS[job]).toContain('never say in a recipe');
  }
});
