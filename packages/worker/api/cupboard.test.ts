/** Keeping the cupboard up to date, over the public list it started from. All of it is invented. */
import type { CupboardItem, KeptCupboard } from '@cooking-assistant/core';
import { env } from 'cloudflare:workers';
import { beforeEach, expect, test } from 'vitest';
import { foodAtHome } from '../assistant/cupboard.ts';
import { contract, expectKept } from '../test/contracts.ts';
import { twoMeals } from '../test/meals.ts';
import { privateClient, type PrivateClient } from '../test/private.ts';

const PATH = '/private/cupboard';
const LIST = 'config/cupboard.json';
const BOUILLON = 'listed-bouillon_example_500ml';
const GAP = 'gap-a-jar-with-no-label';
const added = contract('cupboard-add').request.body as { id: string; thing: CupboardItem };
const { thing: fewer } = contract('cupboard-change').request.body as { thing: CupboardItem };

let client: PrivateClient;
beforeEach(async () => {
  client = await privateClient();
});

const read = () => client.get<KeptCupboard>('GET', PATH);
const names = async () => (await read()).things.map(({ name }) => name);
const add = (thing: object = added.thing, id = added.id) => client.ask('POST', PATH, { id, thing });
const change = (revision: number, thing: object = fewer, id = BOUILLON) =>
  client.ask('PUT', `${PATH}/${id}`, { revision, thing });
const leave = (gone: string | null, id = BOUILLON) =>
  client.ask('PUT', `${PATH}/${id}/gone`, { gone });

async function putList(content: string | null) {
  await client.github.commitElsewhere({ [LIST]: content });
  await env.DB.prepare('DELETE FROM data_head').run();
}

test('it starts as the public list, and with no list there is nothing', async () => {
  await expectKept(await client.ask('GET', PATH), 'cupboard-read', 'ok');
  expect(await names()).toEqual(['Bouillon', 'Honey', 'Salt']);
  await putList(null);
  await expectKept(await client.ask('GET', PATH), 'cupboard-read', 'nothing');
  expect(await names()).toEqual([]);
});

test('something added is there once, however often it is sent', async () => {
  await expectKept(await add(), 'cupboard-add', 'ok');
  expect((await add()).status).toBe(201);
  expect(await names()).toEqual(['Bouillon', 'Honey', 'Salt', 'Mace']);
  await leave('used-up', added.id);
  await add();
  expect(await names()).not.toContain('Mace');
});

test('something on the list is changed, and a change made from an old copy is refused', async () => {
  await expectKept(await change(0), 'cupboard-change', 'ok');
  await expectKept(await change(0), 'cupboard-change', 'conflict');
  expect((await read()).things[0]).toEqual({ ...fewer, id: BOUILLON, revision: 1 });
  expect((await change(1, { ...fewer, count: 5 })).status).toBe(200);
  expect((await change(3)).status).toBe(409);
  expect((await change(7, fewer, 'listed-honey')).status).toBe(409);
});

test('none of it is written to the public list', async () => {
  const before = JSON.stringify(client.github.files());
  await add();
  await change(0);
  await leave('used-up', 'listed-honey');
  expect(JSON.stringify(client.github.files())).toBe(before);
});

test('what ran out is kept apart, and comes back as it was or as it was bought', async () => {
  await expectKept(await leave('used-up'), 'cupboard-gone', 'ok');
  expect((await read()).ranOut).toMatchObject([{ id: BOUILLON, revision: 1, count: 2 }]);
  // Saving what was open before it went does not bring it back.
  expect((await change(0)).status).toBe(409);
  await leave(null);
  expect(await names()).toEqual(['Bouillon', 'Honey', 'Salt']);
  await leave('used-up');
  expect((await change(3)).status).toBe(200);
  expect(await read()).toMatchObject({ things: [{ count: 1 }, {}, {}], ranOut: [] });
});

test('something that was a mistake, or a label since read, is on neither list', async () => {
  await leave('removed');
  expect((await leave('removed', GAP)).status).toBe(200);
  expect(await read()).toMatchObject({ things: [{}, {}], ranOut: [], gaps: [] });
  await leave(null, GAP);
  expect((await read()).gaps).toHaveLength(1);
});

test('what was never there cannot be changed, and neither can what nobody could read', async () => {
  await expectKept(await change(0, fewer, 'nothing'), 'cupboard-change', 'not-found');
  await expectKept(await leave('used-up', 'nothing'), 'cupboard-gone', 'not-found');
  await expectKept(await leave('eaten'), 'cupboard-gone', 'invalid');
  expect((await change(0, fewer, GAP)).status).toBe(422);
  await leave('removed', GAP);
  expect((await change(1, fewer, GAP)).status).toBe(422);
});

test.each([
  ['no name', { name: ' ' }],
  ['a very long name', { name: 'x'.repeat(81) }],
  ['no kind', { kind: '' }],
  ['none of it', { count: 0 }],
  ['half of one', { count: 0.5 }],
  ['a month there is not', { dateOnLid: '2031-13' }],
  ['a day there is not', { dateOnLid: '2031-02-30' }],
  ['a date in words', { dateOnLid: 'August' }],
  ['the same other name twice', { alsoCalled: ['Stock', 'Stock'] }],
])('something with %s is refused', async (_, wrong) => {
  await expectKept(await add({ ...added.thing, ...wrong }), 'cupboard-add', 'invalid');
  await expectKept(await change(0, { ...fewer, ...wrong }), 'cupboard-change', 'invalid');
  expect(await names()).toEqual(['Bouillon', 'Honey', 'Salt']);
});

test('the shopping list and the assistant go by what has been changed', async () => {
  const meals = await twoMeals();
  ({ client } = meals);
  const stock = async () => (await meals.line('stock-ml')).cupboard;
  const told = async () => (await foodAtHome(env)).cupboard;
  await change(0);
  expect(await stock()).toMatchObject({
    seenOn: '2031-01-04',
    things: [{ text: 'Bouillon, Example, 500ml' }],
  });
  await leave('used-up');
  expect(await stock()).toBeUndefined();
  expect((await told())?.things).toEqual([{ name: 'Honey', isDatePast: false }]);

  const jar = { name: 'Stock', kind: 'Invented', seenOn: '2031-01-04' };
  await add(jar);
  expect(await stock()).toMatchObject({ things: [{ text: 'Stock' }] });
  expect((await told())?.things).toMatchObject([
    { name: 'Honey' },
    { name: 'Stock', seenOn: '2031-01-04' },
  ]);
  // Once somebody says what the salt is, it counts too.
  await change(0, { name: 'Salt', kind: 'Spices' }, 'listed-salt');
  expect((await told())?.things).toHaveLength(3);
});

test('what was added is used even with no public list', async () => {
  await putList(null);
  expect(await foodAtHome(env)).toEqual({});
  await add();
  expect(await foodAtHome(env)).toMatchObject({
    cupboard: { seenOn: '2031-01-04', things: [{ name: 'Mace' }] },
  });
});
