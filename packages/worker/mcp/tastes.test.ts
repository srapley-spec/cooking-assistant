/** Suggesting how a person or a family likes their food. Everybody here is invented. */
import type { Household, Proposal } from '@cooking-assistant/core';
import { beforeEach, expect, test } from 'vitest';
import { household, privateClient, type PrivateClient } from '../test/private.ts';
import { assistantsPage, connect, use, wordsOf } from '../test/voice.ts';

let client: PrivateClient;
let token: string;
beforeEach(async () => {
  client = await privateClient();
  client.github.elsewhere = assistantsPage;
  token = await connect();
});

const soft = { who: 'Ash’s family', isGroup: true, kind: 'vegetable-doneness', option: 'soft' };
const suggest = (change: object = {}) => use(token, 'suggest_taste', { ...soft, ...change });
const refusal = async (change: object = {}) => {
  const answer = await suggest(change);
  expect(answer.result.isError).toBe(true);
  return wordsOf(answer);
};
const waiting = async () =>
  (await client.get<{ proposals: Proposal[] }>('GET', '/proposals')).proposals;
const accept = async (id = '') => (await client.ask('POST', `/proposals/${id}/accept`)).status;
const list = async () =>
  (await client.get<{ household: Household | null }>('GET', '/private/people')).household;
const addPeople = () => client.get('PUT', '/private/people', { revision: 0, household });

test('a family nobody has listed is added with its taste, once a person says yes', async () => {
  expect(wordsOf(await suggest())).toContain(
    'Waiting for a yes in the app. Ash’s family (a new group)',
  );
  expect(await list()).toBeNull();
  const [proposal] = await waiting();
  expect(proposal).toMatchObject({ kind: 'preference', after: 'Soft', from: 'voice' });
  expect(await accept(proposal?.id)).toBe(204);
  const { groups, preferences } = (await list()) ?? {};
  expect(groups).toEqual([{ id: 'ash-s-family', name: 'Ash’s family', members: [] }]);
  expect(preferences).toMatchObject([
    { who: 'ash-s-family', kind: 'vegetable-doneness', option: 'soft' },
  ]);
});

test('who is in a new family is said, so that its taste counts when they eat', async () => {
  await addPeople();
  const said = wordsOf(await suggest({ members: ['ash', 'Kit', 'Ash'] }));
  expect(said).toContain('Ash’s family (a new group: Ash, Kit)');
  await accept((await waiting())[0]?.id);
  expect((await list())?.groups.at(-1)?.members).toEqual(['ash', 'kit']);
});

test('whoever signs in can be in a family before anybody has been listed', async () => {
  await suggest({ members: ['Sam'] });
  await accept((await waiting())[0]?.id);
  expect((await list())?.groups).toMatchObject([{ members: ['sam'] }]);
});

test('a second suggestion can say who is in a family the first one added empty', async () => {
  await addPeople();
  await suggest();
  await suggest({ option: 'crunchy', members: ['Kit'] });
  for (const { id } of await waiting()) await accept(id);
  const saved = await list();
  expect(saved?.groups.filter(({ name }) => name === soft.who)).toMatchObject([
    { members: ['kit'] },
  ]);
});

test('somebody taken off the list meanwhile is left out of it', async () => {
  await addPeople();
  await suggest({ members: ['Robin', 'Kit'] });
  const people = household.people.filter(({ id }) => id !== 'robin');
  const left = { ...household, people, needs: [] };
  await client.get('PUT', '/private/people', { revision: 1, household: left });
  expect(await accept((await waiting())[0]?.id)).toBe(204);
  expect((await list())?.groups.at(-1)?.members).toEqual(['kit']);
});

test('two families are added side by side, and nobody else is changed', async () => {
  await addPeople();
  await suggest();
  await suggest({ who: 'Robin’s family', option: 'crunchy' });
  for (const { id } of await waiting()) expect(await accept(id)).toBe(204);
  const saved = await list();
  expect(saved?.groups.map(({ name }) => name)).toEqual([
    ...household.groups.map(({ name }) => name),
    'Ash’s family',
    'Robin’s family',
  ]);
  expect(saved?.preferences.slice(0, household.preferences.length)).toEqual(household.preferences);
  expect(saved?.preferences.slice(household.preferences.length)).toMatchObject([
    { who: 'ash-s-family', option: 'soft' },
    { who: 'robin-s-family', option: 'crunchy' },
  ]);
});

test('a family added in the meantime is used, not added twice', async () => {
  await suggest();
  const theirs = { id: 'theirs', name: "Ash's family", members: [] };
  const added = { ...household, groups: [...household.groups, theirs] };
  await client.get('PUT', '/private/people', { revision: 0, household: added });
  expect(await accept((await waiting())[0]?.id)).toBe(204);
  const saved = await list();
  expect(saved?.groups).toEqual(added.groups);
  expect(saved?.preferences.at(-1)).toMatchObject({ who: 'theirs', option: 'soft' });
});

test('it says so if the taste is stored, or waiting, already', async () => {
  await addPeople();
  expect(await refusal({ who: 'hill walkers' })).toContain('in the app already');
  await suggest({ who: 'hill walkers', option: 'crunchy' });
  expect(await refusal({ who: 'hill walkers', option: 'crunchy' })).toContain('waiting');
  expect(await waiting()).toHaveLength(1);
});

test('a changed mind replaces what was stored', async () => {
  await addPeople();
  await suggest({ who: 'Hill walkers', option: 'crunchy' });
  await accept((await waiting())[0]?.id);
  const theirs = (await list())?.preferences.filter(({ who }) => who === 'hill-walkers');
  expect(theirs).toMatchObject([{ option: 'crunchy' }]);
});

test.each([
  ['a person nobody has listed', { who: 'Somebody', isGroup: false }, 'not in the list'],
  ['a member nobody has listed', { members: ['Somebody'] }, 'not in the list'],
  ['an option no recipe offers', { option: 'raw' }, 'vegetable-doneness: crunchy'],
  ['a kind no recipe offers', { kind: 'steak' }, 'No recipe offers that'],
])('%s is refused, and nothing waits', async (_, change, says) => {
  await addPeople();
  expect(await refusal(change)).toContain(says);
  expect(await waiting()).toEqual([]);
});

test('a listed person can be named', async () => {
  await addPeople();
  await suggest({ who: 'robin', isGroup: false });
  await accept((await waiting())[0]?.id);
  expect((await list())?.preferences.at(-1)).toMatchObject({ who: 'robin', option: 'soft' });
});
