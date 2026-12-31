/** The private store against the agreed examples the screens are built from. */
import { env } from 'cloudflare:workers';
import type { SavedPlan } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { contract, expectKept } from '../test/contracts.ts';
import { household, newPlan, privateClient, type PrivateClient } from '../test/private.ts';

let client: PrivateClient;
let id: string;
beforeEach(async () => {
  client = await privateClient();
  ({
    plan: { id },
  } = await client.get<SavedPlan>('POST', '/plans', { plan: newPlan }));
});

/** As if the data repository had never been read, and could not be now. */
async function loseRecipes() {
  client.github.isDown = true;
  await env.DB.prepare('DELETE FROM data_head').run();
}

/** Sends the example request as agreed, about the plan made for this test. */
function send(name: string, change: object = {}, about = id) {
  const { method, path, body } = contract(name).request;
  const address = path
    .replace(':id', about)
    .replace(':lineId', 'leeks-count')
    .replace(':blockId', encodeURIComponent('example-batch-puddings/batter'))
    .replace(':stepId', encodeURIComponent('example-roast/example-butter/mix'));
  return client.ask(method, address, body === undefined ? undefined : { ...body, ...change });
}
const addPeople = () => client.get('PUT', '/private/people', { revision: 0, household });

test.each(['people', 'kitchen'])('the %s list answers as agreed', async (what) => {
  await expectKept(await send(`${what}-read`), `${what}-read`, 'nothing');
  await expectKept(await send(`${what}-save`), `${what}-save`, 'ok');
  await expectKept(await send(`${what}-read`), `${what}-read`, 'ok');
  await expectKept(await send(`${what}-save`), `${what}-save`, 'conflict');
});

test('a plan answers as agreed', async () => {
  const plan = { ...newPlan, id };
  await send('kitchen-save');
  await expectKept(await send('plans-add'), 'plans-add', 'ok');
  await expectKept(await send('plans-list'), 'plans-list', 'ok');
  await expectKept(await send('plans-list'), 'plans-list-with-cook', 'ok');
  await expectKept(await send('plans-save', { plan }), 'plans-save', 'ok');
  await expectKept(await send('plans-save', { plan }), 'plans-save', 'conflict');
  await addPeople();
  await expectKept(await send('plans-coming', { revision: 2 }), 'plans-coming', 'ok');
  await expectKept(await send('plans-coming', { revision: 2 }), 'plans-coming', 'conflict');
  await expectKept(await send('plans-read'), 'plans-read', 'ok');
  await expectKept(await send('plans-meal'), 'plans-meal', 'ok');
  await expectKept(await send('plans-meal-dated'), 'plans-meal-dated', 'ok');
  await expectKept(await send('plans-mark-step'), 'plans-mark-step', 'ok');
  await expectKept(await send('plans-start-prep'), 'plans-start-prep', 'ok');
  await expectKept(await send('plans-timeline'), 'plans-timeline', 'ok');
  await expectKept(await send('plans-timeline-with-amounts'), 'plans-timeline-with-amounts', 'ok');
  await expectKept(await send('plans-shopping'), 'plans-shopping', 'ok');
  await expectKept(await send('plans-shopping-have'), 'plans-shopping-have', 'ok');
  await expectKept(await send('plans-remove'), 'plans-remove', 'ok');
});

test('one list for several meals answers as agreed', async () => {
  const list = (query: string) => client.ask('GET', `/shopping${query}`);
  await expectKept(await send('shopping-sent'), 'shopping-sent', 'ok');
  await expectKept(await send('shopping-sent', { lines: [] }), 'shopping-sent', 'invalid');
  await expectKept(await send('shopping-mark'), 'shopping-mark', 'ok');
  await expectKept(await send('shopping-mark', { mark: 'gone' }), 'shopping-mark', 'invalid');
  await expectKept(
    await send('shopping-use-spare', { plans: [id] }),
    'shopping-use-spare',
    'conflict',
  );
  await expectKept(await send('shopping-bought'), 'shopping-bought', 'ok');
  await expectKept(await send('shopping-bought', { lines: [] }), 'shopping-bought', 'invalid');
  await expectKept(await send('shopping-clear-spare'), 'shopping-clear-spare', 'ok');
  await expectKept(await list('?from=2031-01-05'), 'shopping-list', 'ok');
  await expectKept(await list('?from=2031-01-05'), 'shopping-list-with-spare', 'ok');
  await expectKept(await list(''), 'shopping-list', 'invalid');
  await expectKept(await list('?plan=gone'), 'shopping-list', 'not-found');
  await loseRecipes();
  await expectKept(await list('?from=2031-01-05'), 'shopping-list', 'unavailable');
});

const aboutOnePlan = [
  'plans-read',
  'plans-save',
  'plans-remove',
  'plans-coming',
  'plans-meal',
  'plans-meal-dated',
  'plans-timeline',
  'plans-mark-step',
  'plans-start-prep',
  'plans-shopping',
  'plans-shopping-have',
];
test.each(aboutOnePlan)('%s about no plan answers as agreed', async (name) => {
  await expectKept(await send(name, {}, 'gone'), name, 'not-found');
});

test.each([
  'plans-add',
  'plans-save',
  'plans-coming',
  'plans-timeline',
  'plans-mark-step',
  'plans-start-prep',
  'plans-shopping',
])('%s without the recipes answers as agreed', async (name) => {
  await addPeople();
  await loseRecipes();
  const plan = { ...newPlan, id };
  await expectKept(await send(name, name === 'plans-save' ? { plan } : {}), name, 'unavailable');
});

test('a new plan ignores an id it is given', async () => {
  const { plan } = await client.get<SavedPlan>('POST', '/plans', { plan: { ...newPlan, id } });
  expect(plan.id).not.toBe(id);
});
