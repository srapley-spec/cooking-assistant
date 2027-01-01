/** The assistant and what comes after a meal, against the examples the screens are built from. */
import { env } from 'cloudflare:workers';
import { whatIsChecked, type HeartList } from '@cooking-assistant/core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { recipes } from '../../../tests/fixtures/index.ts';
import config from '../config/assistant.json';
import { propose } from '../proposals/propose.ts';
import { addDraft } from '../store/drafts.ts';
import { contract, expectKept } from '../test/contracts.ts';
import { cooking, type CookedClient } from '../test/cooked.ts';
import { household } from '../test/private.ts';

let client: CookedClient;
beforeEach(async () => {
  client = await cooking();
});
afterEach(() => vi.useRealTimers());

/** Swaps the ids in an example for the ones made for this test. */
function own(value: unknown): unknown {
  const text = JSON.stringify(value)
    .replaceAll('"example-lunch-plan"', JSON.stringify(client.plan))
    .replaceAll('"example-1"', JSON.stringify(client.cook));
  return JSON.parse(text) as unknown;
}

function send(name: string, id = client.cook) {
  const { method, path, body } = contract(name).request;
  return client.ask(method, path.replace(':id', id), body === undefined ? undefined : own(body));
}

const newDraft = (isExample = false) =>
  addDraft(env, {
    recipe: { ...recipes['example-soup'], id: 'example-new-soup' } as never,
    ...{ parts: [], flags: [{ path: 'serves', text: 'Check.' }] },
    ...{
      source: { link: 'https://recipes.example.test/soup', text: 'Soup.', images: [] },
      isExample,
    },
  });

async function newProposal(value = 20): Promise<string> {
  const change = { recipe: 'example-roast', path: 'steps/crisp/minutes', value };
  const [stored] = await propose(
    env,
    { kind: 'recipe', cook: client.cook, ...change },
    { reason: 'Said so.', from: 'app' },
  );
  return stored?.id ?? '';
}

test.each([
  'adjust',
  'change-recipe',
  'capture',
  'capture-photos',
  'debrief',
  'ideas',
  'invent',
  'list-freezer',
  'preference',
  'ask-step',
])('asking the assistant to %s answers as agreed', async (job) => {
  if (job === 'invent' || job === 'ideas') {
    await client.ask('PUT', '/private/people', { revision: 0, household });
  }
  if (job === 'capture') {
    client.github.elsewhere = () =>
      new Response('<p>Soup</p>', { headers: { 'Content-Type': 'text/html' } });
  }
  await expectKept(await send(`assistant-${job}`), `assistant-${job}`, 'ok');
});

test('the assistant refuses as agreed', async () => {
  const { path, body } = contract('assistant-adjust').request;
  const gone = { ...(body as object), context: { plan: 'gone' } };
  await expectKept(await client.ask('POST', path, gone), 'assistant-adjust', 'not-found');
  await env.DB.prepare("INSERT INTO model_usage VALUES ('x', '2031-01', 'adjust', 'x', 1, 1, ?, 1)")
    .bind(config.monthlyCap * 1_000_000)
    .run();
  await expectKept(await send('assistant-adjust'), 'assistant-adjust', 'cap-reached');
  client.github.isDown = true;
  await env.DB.prepare('DELETE FROM data_head').run();
  await expectKept(await send('assistant-adjust'), 'assistant-adjust', 'unavailable');
});

test('drafts answer as agreed', async () => {
  const [example, first, second] = [await newDraft(true), await newDraft(), await newDraft()];
  await expectKept(await send('drafts-read', example), 'drafts-read', 'ok');
  await expectKept(await send('drafts-reject', example), 'drafts-reject', 'ok');
  await expectKept(await send('drafts-list'), 'drafts-list', 'ok');
  await expectKept(await send('drafts-confirm', first), 'drafts-confirm', 'ok');
  await expectKept(await send('drafts-confirm', second), 'drafts-confirm', 'conflict');
  client.github.isDown = true;
  await env.DB.prepare('DELETE FROM data_head').run();
  await expectKept(await send('drafts-confirm', second), 'drafts-confirm', 'unavailable');
  await expectKept(await send('drafts-reject', second), 'drafts-reject', 'ok');
});

test('a draft changed by the assistant answers as agreed, and can be put back', async () => {
  const draft = await newDraft(true);
  const { path, body } = contract('assistant-change-draft').request;
  const { context } = body as { context: object };
  const change = (id: string) =>
    client.ask('POST', path, { ...(body as object), context: { ...context, draft: id } });
  await expectKept(await send('drafts-put-back', draft), 'drafts-put-back', 'conflict');
  const changed = await change(draft);
  await expectKept(changed.clone(), 'assistant-change-draft', 'ok');
  await expectKept(changed, 'assistant-talk-draft-over', 'ok');
  await expectKept(await send('drafts-with-change', draft), 'drafts-with-change', 'ok');
  await expectKept(await send('drafts-with-talk', draft), 'drafts-with-talk', 'ok');
  await expectKept(await send('drafts-put-back', draft), 'drafts-put-back', 'ok');
  await expectKept(await change('gone'), 'assistant-change-draft', 'not-found');
});

test('proposals answer as agreed', async () => {
  const [first, second, third] = [await newProposal(), await newProposal(25), await newProposal()];
  await expectKept(await send('proposals-list'), 'proposals-list', 'ok');
  await expectKept(await send('proposals-accept', first), 'proposals-accept', 'ok');
  await expectKept(await send('proposals-accept', second), 'proposals-accept', 'conflict');
  await expectKept(await send('proposals-reject', third), 'proposals-reject', 'ok');
  const { path } = contract('proposals-accept-together').request;
  const together = async (ids: string[]) => client.ask('POST', path, { ids });
  await expectKept(await together([await newProposal(30)]), 'proposals-accept-together', 'ok');
  await expectKept(await together([first]), 'proposals-accept-together', 'conflict');
  const asNew = contract('proposals-accept-as-new').request;
  const add = async (ids: string[]) =>
    client.ask('POST', asNew.path, { ...(asNew.body as object), recipe: 'example-roast', ids });
  await expectKept(await add([await newProposal(35)]), 'proposals-accept-as-new', 'ok');
  await expectKept(await add([first]), 'proposals-accept-as-new', 'conflict');
});

test('hearts, feedback and notes answer as agreed', async () => {
  for (const name of ['hearts-set', 'hearts-list', 'cooks-feedback', 'cooks-notes']) {
    await expectKept(await send(name), name, 'ok');
  }
  await expectKept(await send('feedback-list'), 'feedback-list', 'ok');
  const nobody = { ...(contract('hearts-set').request.body as object), by: 'nobody' };
  await expectKept(await client.ask('POST', '/hearts', nobody), 'hearts-set', 'invalid');
});

test('somebody given a heart in the list of people is listed with it', async () => {
  const save = contract('people-save-with-heart');
  await expectKept(await client.ask('PUT', save.request.path, save.request.body), save.name, 'ok');
  await client.ask('PUT', '/devices/me', { person: 'sam' });
  await client.ask('PUT', '/devices/me/face', { face: 'hooded' });
  for (const by of ['sam', 'kit']) {
    const heart = { ...(contract('hearts-set').request.body as object), by };
    await expectKept(await client.ask('POST', '/hearts', heart), 'hearts-set', 'ok');
  }
  const wanted = contract('hearts-list-with-people');
  const answered = await client.ask('GET', wanted.request.path);
  const body = await answered.json<HeartList>();
  const example = wanted.responses['ok']?.body as HeartList;
  expect(body.people).toEqual(example.people);
  expect(body.hearts).toEqual(expect.arrayContaining(example.hearts));
});

test('photos, the debrief and the record answer as agreed', async () => {
  const added = await send('photos-add');
  const { id } = await added.clone().json<{ id: string }>();
  await expectKept(added, 'photos-add', 'ok');
  await expectKept(await send('cooks-debrief'), 'cooks-debrief', 'ok');
  await expectKept(await send('cooks-publish'), 'cooks-publish', 'conflict');
  await client.ask('POST', `/cooks/${client.cook}/finish`);
  await expectKept(await send('cooks-unpublished'), 'cooks-unpublished', 'ok');
  await expectKept(await send('cooks-saved'), 'cooks-saved', 'ok');
  await send('cooks-feedback');
  const everything = `/cooks/${client.cook}/record-preview?feedback=true&photos=${id}`;
  await expectKept(await client.ask('GET', everything), 'cooks-record-preview', 'ok');
  const { path, body } = contract('cooks-publish').request;
  const publishing = path.replace(':id', client.cook);
  await expectKept(await client.ask('POST', publishing, body), 'cooks-publish', 'conflict');
  const seen = await client.get<{ fingerprint: string }>(
    'GET',
    `/cooks/${client.cook}/record-preview`,
  );
  const { fingerprint } = seen;
  const agreed = await client.ask('POST', publishing, { ...(body as object), fingerprint });
  await expectKept(agreed, 'cooks-publish', 'ok');
  await expectKept(await send('photos-remove', id), 'photos-remove', 'ok');
});

test('a photo of a dish, with a small copy, is in the library as agreed', async () => {
  await expectKept(await send('photos-add-with-small'), 'photos-add-with-small', 'ok');
  await expectKept(await send('library-with-photos'), 'library-with-photos', 'ok');
});

test('saying a recipe has been cooked answers as agreed', async () => {
  await expectKept(await send('recipes-cooked', 'example-soup'), 'recipes-cooked', 'ok');
  await expectKept(await send('recipes-cooked', 'gone'), 'recipes-cooked', 'not-found');
});

test('saying a recipe has not been cooked after all answers as agreed', async () => {
  await expectKept(await send('recipes-not-cooked', 'example-soup'), 'recipes-not-cooked', 'ok');
  await expectKept(await send('recipes-not-cooked', 'gone'), 'recipes-not-cooked', 'not-found');
});

test('saving a draft of something cooked already answers as agreed', async () => {
  const response = await send('drafts-confirm-cooked', await newDraft());
  await expectKept(response, 'drafts-confirm-cooked', 'ok');
});

test('filing a recipe answers as agreed', async () => {
  await expectKept(await send('recipes-file', 'example-soup'), 'recipes-file', 'ok');
  await expectKept(await send('recipes-file', 'gone'), 'recipes-file', 'not-found');
});

test('the library as stored now answers as agreed', async () => {
  await expectKept(await send('library-read'), 'library-read', 'ok');
  await expectKept(await send('library-with-lists'), 'library-with-lists', 'ok');
  await send('recipes-not-cooked', 'example-soup');
  await expectKept(await send('library-with-cooked'), 'library-with-cooked', 'ok');
});

test('saving recipes and menus answers as agreed', async () => {
  for (const what of ['recipes', 'menus']) {
    await expectKept(await send(`${what}-add`), `${what}-add`, 'ok');
    await expectKept(await send(`${what}-add`), `${what}-add`, 'conflict');
    const { body } = contract(`${what}-change`).request;
    const { id } = body as { id: string };
    await expectKept(await send(`${what}-change`, id), `${what}-change`, 'ok');
  }
});

const aboutOneThing = [
  ...[
    'drafts-read',
    'drafts-confirm',
    'drafts-reject',
    'drafts-put-back',
    'proposals-accept',
    'proposals-reject',
  ],
  ...['photos-read', 'photos-remove', 'cooks-debrief', 'cooks-record-preview', 'cooks-publish'],
];
test.each(aboutOneThing)('%s about nothing answers as agreed', async (name) => {
  await expectKept(await send(name, 'gone'), name, 'not-found');
});

test.each(['recipes-change', 'menus-change'])(
  '%s about nothing answers as agreed',
  async (name) => {
    const { method, path, body } = contract(name).request;
    const gone = { ...(body as object), id: 'gone' };
    const response = await client.ask(method, path.replace(':id', 'gone'), gone);
    await expectKept(response, name, 'not-found');
  },
);

test('saying a recipe was checked is answered as agreed', async () => {
  const name = 'recipes-mark-checked';
  const { method, path, body } = contract(name).request;
  const say = (change: object) =>
    client.ask(method, path.replace(':id', 'example-soup'), { ...(body as object), ...change });
  const { 'example-soup': soup } = recipes;
  if (!soup) throw new Error('There is no such example');
  await expectKept(await say({}), name, 'conflict');
  await expectKept(await say({ entry: 'moonlight' }), name, 'invalid');
  await expectKept(await say({ seen: whatIsChecked(soup) }), name, 'ok');
});

test('what a recipe contains and suits is changed as agreed', async () => {
  await expectKept(await send('recipes-declare', 'example-soup'), 'recipes-declare', 'ok');
  await expectKept(await send('recipes-declare', 'gone'), 'recipes-declare', 'not-found');
});

test('deleting a cook and putting it back answer as agreed', async () => {
  await expectKept(await send('cooks-restore'), 'cooks-restore', 'conflict');
  await expectKept(await send('cooks-delete'), 'cooks-delete', 'ok');
  await expectKept(await send('cooks-restore'), 'cooks-restore', 'ok');
  await expectKept(await send('cooks-delete', 'no-such-cook'), 'cooks-delete', 'not-found');
  await expectKept(await send('cooks-restore', 'no-such-cook'), 'cooks-restore', 'not-found');
});
