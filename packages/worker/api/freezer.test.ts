/** The freezer list, against the agreed examples and the real store. */
import type { FreezerContents, StoredFrozenThing } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { contract, expectKept } from '../test/contracts.ts';
import { privateClient, type PrivateClient } from '../test/private.ts';

const PATH = '/private/freezer';
const example = contract('freezer-add').request.body as FreezerContents;
const [mince, tub] = example.things as [StoredFrozenThing, StoredFrozenThing];
const { id, ...thing } = mince;

let client: PrivateClient;
beforeEach(async () => {
  client = await privateClient();
});

const add = (things: object[] = example.things) => client.ask('POST', PATH, { things });
const list = async () => (await client.get<FreezerContents>('GET', PATH)).things;
const change = (body: object, about = id) => client.ask('PUT', `${PATH}/${about}`, body);
const leave = (gone: string | null, about = id) =>
  client.ask('PUT', `${PATH}/${about}/gone`, { gone });
const less = { ...thing, amount: { quantity: 250, unit: 'g' } };

test('a drawer is saved and read back as agreed', async () => {
  await expectKept(await client.ask('GET', PATH), 'freezer-read', 'nothing');
  await expectKept(await add(), 'freezer-add', 'ok');
  await expectKept(await client.ask('GET', PATH), 'freezer-read', 'ok');
  expect(await list()).toEqual(example.things.map((one) => ({ ...one, revision: 1 })));
});

test('a drawer sent twice is saved once, and does not undo a later change', async () => {
  await add();
  await change({ revision: 1, thing: less });
  expect((await add()).status).toBe(201);
  const things = await list();
  expect(things).toHaveLength(2);
  expect(things[0]).toMatchObject({ revision: 2, amount: { quantity: 250 } });
});

test('a drawer sent again does not bring back what has been used up since', async () => {
  await add();
  await leave('used');
  expect((await add()).status).toBe(201);
  expect(await list()).toEqual([{ ...tub, revision: 1 }]);
});

test('something half used is changed, and a change made from an old copy is refused', async () => {
  await add();
  await expectKept(await change({ revision: 1, thing: less }), 'freezer-change', 'ok');
  await expectKept(await change({ revision: 1, thing }), 'freezer-change', 'conflict');
  await expectKept(await change({ revision: 1, thing }, 'gone'), 'freezer-change', 'not-found');
  expect((await list())[0]?.amount?.quantity).toBe(250);
});

test.each(['used', 'thrown-away', 'mistake'])(
  'what is %s goes, and can be put back',
  async (why) => {
    await add();
    await expectKept(await leave(why), 'freezer-gone', 'ok');
    expect(await list()).toEqual([{ ...tub, revision: 1 }]);
    await expectKept(await change({ revision: 1, thing: less }), 'freezer-change', 'conflict');
    await expectKept(await leave(null), 'freezer-gone', 'ok');
    expect(await list()).toContainEqual({ ...mince, revision: 1 });
  },
);

test('what was never there cannot leave', async () => {
  await expectKept(await leave('used', 'gone'), 'freezer-gone', 'not-found');
  await add();
  await expectKept(await leave('eaten'), 'freezer-gone', 'invalid');
});

test.each([
  ['no name', { name: ' ' }],
  ['no place', { place: '' }],
  ['a very long name', { name: 'x'.repeat(81) }],
  ['none of it', { amount: { quantity: 0 } }],
  ['a kind nobody knows', { kind: 'toString' }],
  ['a day that is not one', { bestBefore: '2031-02-30' }],
  ['days the wrong way round', { frozen: { from: '2031-02-02', to: '2031-02-01' } }],
])('something with %s is refused, and nothing of the drawer is saved', async (_, wrong) => {
  await expectKept(await add([tub, { ...mince, ...wrong }]), 'freezer-add', 'invalid');
  await add();
  const answer = await change({ revision: 1, thing: { ...thing, ...wrong } });
  await expectKept(answer, 'freezer-change', 'invalid');
  expect(await list()).toHaveLength(2);
});

test('an id has to be one nobody else could have picked', async () => {
  await expectKept(await add([{ ...mince, id: '1' }]), 'freezer-add', 'invalid');
  await expectKept(await add([]), 'freezer-add', 'invalid');
});
