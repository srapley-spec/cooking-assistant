/** Talking through what to cook: what the model is told, what is refused, and what it can cost. */
import { env } from 'cloudflare:workers';
import {
  answerInWords,
  askToWrite,
  MAX_MESSAGES,
  type Household,
  type MealIdea,
  type Recipe,
  type Said,
} from '@cooking-assistant/core';
import { beforeEach, expect, test, vi } from 'vitest';
import config from '../config/assistant.json';
import { scriptedModel, toldTo, type ScriptedModel } from '../test/model.ts';
import { household, privateClient, type PrivateClient } from '../test/private.ts';
import { runJob } from './run.ts';

let client: PrivateClient;
beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  client = await privateClient();
});

const pie: MealIdea = {
  name: 'Leek pie',
  about: 'Leeks in a light sauce under pastry.',
  minutes: 60,
  uses: ['leeks', 'pastry'],
};
const suggested = (change: object = {}) => ({
  ...{ ...pie, contains: [], diet: ['vegetarian'] },
  ...change,
});
const reply = (...ideas: object[]) => ({ answer: 'Is the oven free?', ideas });
const ask = (model: ScriptedModel, text = 'I have leeks.', said?: Said[]) =>
  runJob(env, model, { job: 'ideas', text, context: { said } }, 'sam');
const addPeople = (change: Partial<Household> = {}) =>
  client.get('PUT', '/private/people', { revision: 0, household: { ...household, ...change } });
async function refusal(...ideas: object[]): Promise<string> {
  const model = scriptedModel(reply(...ideas), reply(...ideas));
  await expect(ask(model)).rejects.toMatchObject({ code: 'unavailable' });
  return JSON.stringify(toldTo(model, 1).lastAnswerWasRefusedBecause);
}
const send = (context: object, text = 'And something lighter?') =>
  client.ask('POST', '/assistant', { job: 'ideas', text, context });
const talk = (messages: number): Said[] =>
  Array.from({ length: messages }, (): Said[] => [
    { by: 'person', text: 'Another.' },
    { by: 'assistant', text: 'Here.' },
  ]).flat();

test('ideas come back in words, and nothing is saved or left as a draft', async () => {
  expect(await ask(scriptedModel(reply(suggested())))).toEqual({
    answer: 'Is the oven free?',
    ideas: [pie],
  });
  expect(await client.get('GET', '/drafts')).toMatchObject({ drafts: [] });
});

test('the model is told what was said before, without anybody’s name', async () => {
  await addPeople();
  const model = scriptedModel(reply(suggested()));
  await ask(model, 'Robin wants less.', [
    { by: 'person', text: 'Leeks, for Robin.' },
    { by: 'assistant', text: answerInWords('Here is one.', [pie]) },
  ]);
  const told = toldTo(model);
  expect(told.saidBefore?.map(({ by }) => by)).toEqual(['person', 'assistant']);
  expect(told.saidBefore?.[1]?.text).toContain('Leek pie');
  expect(model.asked[0]?.input).not.toContain('Robin');
});

test('picking an idea writes the recipe with the whole conversation behind it', async () => {
  await addPeople();
  const model = scriptedModel(null, null);
  const said: Said[] = [{ by: 'person', text: 'Leeks, for Robin, and no oven.' }];
  const asked = { job: 'invent' as const, text: askToWrite(pie), context: { said } };
  await expect(runJob(env, model, asked, 'sam')).rejects.toMatchObject({ code: 'unavailable' });
  const told = toldTo(model);
  expect(told.person).toContain('Leek pie');
  expect(told.saidBefore?.[0]?.text).toMatch(/^Leeks, for person-\d, and no oven\.$/);
});

test.each([
  ['in what it uses', { uses: ['celery'] }],
  ['in its name', { name: 'Celery pie' }],
  ['in what it says about it', { about: 'Topped with crunchy celery.' }],
  ['in what it contains', { contains: ['celery'] }],
  ['by diet', { diet: [] }],
])('an idea somebody cannot eat is refused: %s', async (_, change) => {
  await addPeople();
  const said = await refusal(suggested(change));
  expect(said).toMatch(/celery|vegetarian/);
  for (const { name } of household.people) expect(said).not.toContain(name);
});

test.each([{ avoid: ['gluten'] }, { diet: ['gluten-free'] }])(
  'for %j an idea has to claim it, and nothing in its words may say otherwise',
  async (need) => {
    await addPeople({ needs: [{ id: 'n', who: 'robin', label: 'Need', ...need }] });
    const free = {
      ...{ name: 'Leek risotto', about: 'Leeks in creamy rice.' },
      ...{ uses: ['leeks', 'rice'], diet: ['gluten-free'] },
    };
    expect(await refusal(suggested({ ...free, diet: [] }))).toContain('list that in diet');
    const floury = { ...free, about: 'Rice with a spoon of plain flour.' };
    expect(await refusal(suggested(floury))).toContain('plain flour');
    const { ideas } = await ask(scriptedModel(reply(suggested(free))));
    expect(ideas).toHaveLength(1);
  },
);

const noGluten = { needs: [{ id: 'n', who: 'robin', label: 'Need', avoid: ['gluten'] }] };
const soupIdea = { recipe: 'example-soup', name: 'Soup', about: 'Good.', uses: ['leeks'] };

test('a recipe nobody has checked has to claim to be free of an allergen in its own record', async () => {
  await addPeople(noGluten);
  const claim = suggested({ ...soupIdea, diet: ['gluten-free'] });
  expect(await refusal(claim)).toContain('cannot be used');
});

test('a recipe a person has checked needs no claim', async () => {
  await addPeople(noGluten);
  const path = 'recipes/example-soup.json';
  const checked = { ...client.github.json<Recipe>(path), checkedFree: ['gluten'] };
  await client.github.commitElsewhere({ [path]: JSON.stringify(checked) });
  const { ideas } = await ask(scriptedModel(reply(suggested({ ...soupIdea, diet: [] }))));
  expect(ideas).toMatchObject([{ recipe: 'example-soup' }]);
});

test('only recipes that suit whoever is eating are offered to the model', async () => {
  const offered = async () => {
    const model = scriptedModel(reply());
    await ask(model);
    return JSON.stringify(toldTo(model).facts['existingRecipes']);
  };
  expect(await offered()).toContain('example-soup');
  await addPeople({
    needs: [{ id: 'robin-leeks', who: 'robin', label: 'No leeks', avoid: ['leeks'] }],
  });
  expect(await offered()).not.toContain('example-soup');
});

test('an idea can be a recipe there is already, by its own name, and no other id is accepted', async () => {
  const { ideas } = await ask(scriptedModel(reply(suggested({ recipe: 'example-soup' }))));
  expect(ideas?.[0]).toMatchObject({ recipe: 'example-soup' });
  expect(ideas?.[0]?.name).not.toBe(pie.name);
  expect(await refusal(suggested({ recipe: 'no-such-recipe' }))).toContain('existingRecipes');
});

test('a recipe there is already is checked by what it says, not by what the model says', async () => {
  await addPeople({
    needs: [{ id: 'robin-leeks', who: 'robin', label: 'No leeks', avoid: ['leeks'] }],
  });
  const claim = { recipe: 'example-soup', name: 'Broth', uses: ['stock'] };
  expect(await refusal(suggested(claim))).toContain('cannot have: leeks');
});

test('a recipe with a part that cannot be found is never called safe', async () => {
  const path = 'recipes/example-soup.json';
  const soup = { ...client.github.json<Recipe>(path), parts: [{ recipe: 'no-such-part' }] };
  await client.github.commitElsewhere({ [path]: JSON.stringify(soup) });
  expect(await refusal(suggested({ recipe: 'example-soup' }))).toContain('cannot be found');
});

test('an answer too long to send back with the next message is refused', async () => {
  const about = 'a'.repeat(config.maxSaidLength);
  expect(await refusal(suggested({ about }))).toContain('too long');
});

test.each([
  ['a temperature', { about: 'Roast it to 60°C.' }, 'temperature'],
  ['more ideas than fit', {}, 'ideas'],
])('%s is refused', async (_, change, says) => {
  const many = Array.from({ length: says === 'ideas' ? config.maxIdeas + 1 : 1 }, () =>
    suggested(change),
  );
  expect(await refusal(...many)).toContain(says);
});

test('a made-up id for a person is never shown', async () => {
  await addPeople();
  expect(await refusal(suggested({ about: 'Just right for person-1.' }))).toContain('person-1');
});

test('a message has less room to spend in than writing a recipe', async () => {
  const model = scriptedModel(reply(suggested()));
  await ask(model);
  expect(model.asked[0]?.maxOutputTokens).toBe(config.jobs.ideas.maxOutputTokens);
  expect(config.jobs.ideas.maxOutputTokens).toBeLessThan(config.maxOutputTokens);
});

test('a conversation has a last message, and an idea can still be written after it', async () => {
  expect((await send({ said: talk(MAX_MESSAGES - 1) })).status).toBe(200);
  expect((await send({ said: talk(MAX_MESSAGES) })).status).toBe(422);
  const invent = { job: 'invent', text: 'Leek pie.', context: { said: talk(MAX_MESSAGES) } };
  expect((await client.ask('POST', '/assistant', invent)).status).toBe(200);
});

test('one message is too long before it costs anything', async () => {
  expect((await send({}, 'a'.repeat(config.maxSaidLength + 1))).status).toBe(422);
});
