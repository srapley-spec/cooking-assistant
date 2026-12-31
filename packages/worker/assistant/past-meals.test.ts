/** What was said, loved and liked before reaches the jobs that decide what to make next. */
import { env } from 'cloudflare:workers';
import type { Coming, Household, Recipe } from '@cooking-assistant/core';
import { beforeEach, expect, test, vi } from 'vitest';
import { menu, recipes } from '../../../tests/fixtures/index.ts';
import config from '../config/assistant.json';
import { addFeedback, type NewFeedback } from '../store/feedback.ts';
import { setHeart } from '../store/hearts.ts';
import { scriptedModel, toldTo } from '../test/model.ts';
import { household, privateClient, type PrivateClient } from '../test/private.ts';
import { runJob } from './run.ts';

let client: PrivateClient;
beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  client = await privateClient();
});

const KIND = 'vegetable-doneness';
const crunchy = { id: 'crunchy', label: 'Crunchy' };
const soft = { id: 'soft', label: 'Soft' };
const JOBS = ['ideas', 'invent'] as const;

const everybody: Coming = {
  ids: [...household.people, ...household.groups].map(({ id }) => id),
  others: 0,
};
const addPeople = (change: Partial<Household> = {}) =>
  client.get('PUT', '/private/people', { revision: 0, household: { ...household, ...change } });
const said = (change: Partial<NewFeedback>) =>
  addFeedback(env, {
    ...{ cook: 'a-cook', by: 'sam', text: 'Good.', verdict: 'keep' as const },
    ...{ target: { level: 'recipe', id: 'example-soup' } },
    ...change,
  });
/** Both answers are refused, because only what the model was told matters here. */
async function told(job: (typeof JOBS)[number], coming?: Coming) {
  const model = scriptedModel(null, null);
  const asked = { job, text: 'Something with carrots.', context: { coming } };
  await expect(runJob(env, model, asked, 'sam')).rejects.toMatchObject({ code: 'unavailable' });
  return { facts: toldTo(model).facts, input: model.asked[0]?.input ?? '' };
}

const about = (facts: Record<string, unknown>) =>
  facts['feedback'] as { about: string; text: string }[];

test.each(JOBS)('%s is told what was said and loved, and never who by', async (job) => {
  await addPeople();
  await said({ text: 'Ash found it salty.', verdict: 'change' });
  await said({ target: { level: 'step', id: 'example-roast/crisp' }, text: 'Lovely skin.' });
  await said({ target: null, text: 'Too much food.', verdict: 'note' });
  await setHeart(env, { by: 'laura', target: { level: 'recipe', id: 'example-roast' } }, true);
  await setHeart(env, { by: 'sam', target: { level: 'recipe', id: 'example-roast' } }, true);
  await setHeart(env, { by: 'sam', target: { level: 'course', id: 'mains' } }, true);
  const { facts, input } = await told(job);
  const roast = recipes['example-roast']?.name;
  expect(facts).toMatchObject({
    feedback: [
      { about: 'the whole meal', verdict: 'note', text: 'Too much food.' },
      { about: roast, verdict: 'keep', text: 'Lovely skin.' },
      { about: recipes['example-soup']?.name, verdict: 'change' },
    ],
    loved: [roast],
  });
  expect(about(facts)[2]?.text).toMatch(/^person-\d found it salty\.$/);
  expect(input).not.toMatch(/\bAsh\b|"sam"|"laura"/);
});

test('a menu goes by its name, with any person in it hidden, and never by an id', async () => {
  const [dish, path] = ['example-soup', 'recipes/example-soup.json'];
  await addPeople();
  await client.github.commitElsewhere({
    [path]: JSON.stringify({ ...recipes[dish], name: "Robin's soup" }),
    [`menus/${menu.id}.json`]: JSON.stringify({ ...menu, name: 'Lunch for Ash' }),
  });
  const unnamed = { level: 'menu', id: 'cook-of-robin' } as const;
  await said({ target: { level: 'menu', id: menu.id } });
  await said({ target: unnamed });
  await said({ target: { level: 'course', id: 'robin-course' } });
  await said({ target: { level: 'recipe', id: 'robin-pie' } });
  await said({});
  for (const target of [unnamed, { level: 'menu', id: menu.id } as const]) {
    await setHeart(env, { by: 'sam', target }, true);
  }
  await setHeart(env, { by: 'sam', target: { level: 'recipe', id: 'robin-pie' } }, true);
  const { facts } = await told('ideas');
  const names = about(facts).map((one) => one.about);
  expect(names).toEqual([
    expect.stringMatching(/^person-\d's soup$/),
    'a dish that is no longer saved',
    'one course',
    'the whole meal',
    expect.stringMatching(/^Lunch for person-\d$/),
  ]);
  expect(facts['loved']).toEqual([names.at(-1)]);
});

test('long feedback is cut off by its length, oldest first', async () => {
  const each = 500;
  for (let count = 0; count < 20; count += 1) await said({ text: 'x'.repeat(each) });
  const feedback = (await told('ideas')).facts['feedback'] as object[];
  expect(feedback).toHaveLength(config.maxPastFeedbackLength / each);
});

test('only the latest feedback is sent, so that a request does not grow for ever', async () => {
  for (let count = 0; count <= config.maxPastFeedback; count += 1) {
    await said({ text: `Said ${count}.` });
  }
  const feedback = (await told('ideas')).facts['feedback'] as { text: string }[];
  expect(feedback).toHaveLength(config.maxPastFeedback);
  expect(feedback[0]?.text).toBe(`Said ${config.maxPastFeedback}.`);
});

test.each(JOBS)('%s is told how people like their food, and never who', async (job) => {
  await addPeople();
  const { facts, input } = await told(job, everybody);
  expect(facts['tastes']).toEqual([
    { kind: KIND, options: [soft, crunchy] },
    { recipe: recipes['example-steamed-carrots']?.name, options: [crunchy] },
  ]);
  for (const { name } of [...household.people, ...household.groups]) {
    expect(input).not.toMatch(new RegExp(`\\b${name}\\b`));
  }
});

test('only the tastes of whoever is eating count', async () => {
  await addPeople();
  const tastes = async (...ids: string[]) =>
    (await told('invent', { ids, others: 0 })).facts['tastes'];
  expect(await tastes('book-club')).toEqual([{ kind: KIND, options: [soft, crunchy] }]);
  expect(await tastes('robin')).toEqual([]);
  const groups = household.groups.map((one) => ({ ...one, members: [], others: 0 }));
  await client.get('PUT', '/private/people', {
    ...{ revision: 1, household: { ...household, groups } },
  });
  expect(await tastes('robin', 'book-club')).toEqual([{ kind: KIND, options: [crunchy] }]);
});

test('a taste for one dish hides a name in it, and never sends the id of one that is gone', async () => {
  await client.github.commitElsewhere({
    'recipes/example-soup.json': JSON.stringify({
      ...recipes['example-soup'],
      name: "Robin's soup",
    }),
  });
  await addPeople({
    preferences: ['example-soup', 'robin-pie'].map((recipe) => ({
      ...{ id: `likes-${recipe}`, who: 'robin', recipe, option: 'plain' },
    })),
  });
  expect((await told('ideas', everybody)).facts['tastes']).toMatchObject([
    { recipe: expect.stringMatching(/^person-\d's soup$/) as string },
    { recipe: 'a dish that is no longer saved' },
  ]);
});

test('with nobody listed and nothing said, there is nothing to go on', async () => {
  expect((await told('ideas')).facts).toMatchObject({ feedback: [], loved: [], tastes: [] });
});

const { 'example-steamed-carrots': carrots = {} as Recipe } = recipes;
const [doneness, ...others] = carrots.choices ?? [];
const newCarrots = (change: object) => ({
  recipe: {
    ...{ ...carrots, id: 'new-carrots', contains: [], diet: ['vegetarian'] },
    choices: [{ ...doneness, ...change }, ...others],
  },
  ...{ parts: [], flags: [], foodsUsed: [] },
});
const writeCarrots = async (change: object) => {
  const model = scriptedModel(newCarrots(change), newCarrots({}));
  const asked = { job: 'invent' as const, text: 'Carrots.', context: { coming: everybody } };
  const { draft } = await runJob(env, model, asked, 'sam');
  expect(draft).toBeDefined();
  return model;
};

test('a new recipe can be made both ways, so that the plan counts who likes which', async () => {
  await addPeople();
  expect((await writeCarrots({})).asked).toHaveLength(1);
});

test('a choice the plan could not count people by is sent back', async () => {
  await addPeople();
  const model = await writeCarrots({ split: false });
  expect(toldTo(model, 1).lastAnswerWasRefusedBecause).toEqual([
    {
      path: 'recipe/choices/0',
      message: 'has to have split true, and options with these ids: soft, crunchy',
    },
  ]);
});

test('so is one without an option somebody eating likes', async () => {
  const preferences = [...household.preferences];
  await addPeople({
    preferences: [...preferences, { id: 'r', who: 'robin', kind: KIND, option: 'very-soft' }],
  });
  const model = scriptedModel(newCarrots({}), newCarrots({}));
  const asked = { job: 'invent' as const, text: 'Carrots.', context: { coming: everybody } };
  await expect(runJob(env, model, asked, 'sam')).rejects.toMatchObject({ code: 'unavailable' });
  expect(JSON.stringify(toldTo(model, 1).lastAnswerWasRefusedBecause)).toContain('very-soft');
});
